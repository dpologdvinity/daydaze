"""Benchmark #11: cheeseburger, DOWNLOAD path (Blender 5.3, headless).

Source : "Cheeseburger / Burger - Low Poly" by wallstreetgoat
Id     : sketchfab:41219efc13364449ae0471c8b6418be1
URL    : https://sketchfab.com/3d-models/cheeseburger-burger-low-poly-41219efc13364449ae0471c8b6418be1
License: CC-BY 4.0 (credit required).
Credit : This work is based on "Cheeseburger / Burger - Low Poly" by wallstreetgoat, licensed CC-BY-4.0.
Found with decide.py / acquire.py search (2026-12-04); picked by eye from six candidates (Poly by Google
cheeseburger, two 13k-50k Sketchfab burgers, a platter): the only one with sesame seeds, lettuce frills,
a cheese slice draping off the patty and a tomato slice in a single 3.7k-tri mesh with PBR maps.

Stages (repo root; each Blender call: nice -n 19 timeout 900 blender -b --factory-startup --python-exit-code 1):
  fetch   bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch sketchfab:41219efc13364449ae0471c8b6418be1 /tmp/benchmark/burger/dl
  polish  --python art/benchmark/burger/build.py -- --stage polish --dl /tmp/benchmark/burger/dl --out /tmp/benchmark/burger/work
          (texture polish of the source maps, then optimize_to_budget -> work/burger.glb raw + burger.opt.glb)
  finish  --python art/benchmark/burger/build.py -- --stage finish --out /tmp/benchmark/burger/work
          (fake translucency: faint warm emissive texture on cheese, tomato and lettuce, re-export -> work/burger_final.opt.glb)
`ship.py` runs the whole chain, QA and renders.

The polish edits the SOURCE maps in memory before the bake (the bake reads them), so the shipped atlas carries it:
  * roughness by color class (tomato and cheese glossy, lettuce satin, patty damp, bun matte-ish),
  * patty: darker with a noisy sear and char specks, since the source patty is a flat purple-brown.
Units: meters, Z up, front -Y, origin at the base center, 0.12 m wide, 0.09 m tall.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "lib" / "blender"))
import export_pipeline as ep  # noqa: E402
import kitbash  # noqa: E402
import optimize_model  # noqa: E402

# Longest side of the shipped burger in meters (12 cm).
LENGTH_M = 0.12
# Fixed seed so the sear and char pattern is identical on every run.
RNG_SEED = 7


def hsv(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Vectorized RGB (0..1, shape (...,3)) to (h, s, v), each 0..1."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    s = np.where(mx > 1e-6, d / np.maximum(mx, 1e-6), 0.0)
    dd = np.maximum(d, 1e-6)
    h = np.where(mx == r, ((g - b) / dd) % 6, np.where(mx == g, (b - r) / dd + 2, (r - g) / dd + 4)) / 6.0
    return np.where(d < 1e-6, 0.0, h), s, mx


def masks(rgb: np.ndarray) -> dict[str, np.ndarray]:
    """Food classes by texel color (the atlas has no per-part ids): tomato, cheese, lettuce, patty."""
    h, s, v = hsv(rgb)
    return {
        "tomato": ((h < 0.045) | (h > 0.95)) & (s > 0.5) & (v > 0.45),
        "cheese": (h > 0.105) & (h < 0.18) & (s > 0.55) & (v > 0.7),
        "lettuce": (h >= 0.18) & (h < 0.45) & (s > 0.3),
        "patty": (v < 0.42) & (h < 0.1) & (s > 0.2),
    }


def smooth_noise(shape: tuple[int, int], rng: np.random.Generator, cells: int) -> np.ndarray:
    """Value noise 0..1: random grid upsampled bilinearly (cheap, tileless enough for a sear)."""
    g = rng.random((cells + 1, cells + 1))
    y = np.linspace(0, cells, shape[0], endpoint=False)
    x = np.linspace(0, cells, shape[1], endpoint=False)
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = (y - y0)[:, None], (x - x0)[None, :]
    a, b = g[y0][:, x0], g[y0][:, x0 + 1]
    c, d = g[y0 + 1][:, x0], g[y0 + 1][:, x0 + 1]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy


def read(img: bpy.types.Image) -> np.ndarray:
    """Read an image into a float32 (h, w, 4) array."""
    a = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(a)
    return a.reshape(img.size[1], img.size[0], 4)


def write(img: bpy.types.Image, a: np.ndarray) -> None:
    """Write a float32 (h, w, 4) array back into an image."""
    img.pixels.foreach_set(a.astype(np.float32).ravel())
    img.update()


def source_images(obj: bpy.types.Object) -> dict[str, bpy.types.Image]:
    """base color and metallic-roughness images of the single source material."""
    out: dict[str, bpy.types.Image] = {}
    mat = obj.material_slots[0].material
    for n in mat.node_tree.nodes:
        if n.type == "TEX_IMAGE" and n.image:
            for link in n.outputs["Color"].links:
                sock = link.to_socket.name
                if sock == "Base Color":
                    out["base"] = n.image
                elif sock in ("Roughness", "Metallic") or link.to_node.type == "SEPARATE_COLOR":
                    out["mr"] = n.image
    return out


def polish(imgs: dict[str, bpy.types.Image]) -> dict[str, Any]:
    """Edit the source maps in memory: roughness by class, seared patty. Returns the class coverage."""
    rng = np.random.default_rng(RNG_SEED)
    base = read(imgs["base"])
    m = masks(base[..., :3])
    cover = {k: round(float(v.mean()), 3) for k, v in m.items()}
    # Patty: noisy darker sear with sparse char specks (photo patty: near black crust, red-brown between).
    h, w = base.shape[:2]
    n = 0.6 * smooth_noise((h, w), rng, 48) + 0.4 * smooth_noise((h, w), rng, 160)
    sear = np.clip(0.55 + 0.7 * (n - 0.5), 0.25, 1.0)
    char = (rng.random((h, w)) > 0.992).astype(np.float32)
    pat = m["patty"]
    base[..., :3] = np.where(pat[..., None], base[..., :3] * sear[..., None] * (1 - 0.7 * char[..., None]), base[..., :3])
    write(imgs["base"], base)
    # Roughness (glTF MR: G = roughness, B = metallic); the source holds it in the green channel.
    mr = read(imgs["mr"])
    target = np.full(mr.shape[:2], 0.62, dtype=np.float32)  # bun: soft sheen, not plastic
    for k, v in (("tomato", 0.20), ("cheese", 0.28), ("lettuce", 0.42), ("patty", 0.72)):
        target[m[k]] = v
    mr[..., 1] = 0.35 * mr[..., 1] + 0.65 * target  # keep a third of the scan's own variation
    mr[..., 2] = 0.0  # food is never metallic
    write(imgs["mr"], mr)
    return cover


def stage_polish(dl: Path, out: Path) -> None:
    """Polish stage: import the downloaded burger, normalize it and clean its textures."""
    kitbash.clean_scene()
    objs = kitbash.import_asset(dl / "scene.gltf")
    kitbash.normalize(objs, length_m=LENGTH_M, long_axis="any")
    print("REPORT", json.dumps(kitbash.report(objs), default=str))
    cover = polish(source_images(next(o for o in objs if o.type == "MESH")))
    print("POLISH_COVER", json.dumps(cover))
    res = optimize_model.optimize_to_budget(
        [o for o in objs if o.type == "MESH"], budget="hero", method="auto", max_tris=5000, atlas=1024,
        max_materials=3, out_dir=str(out), name="burger",
    )
    print("OPTIMIZE_RESULT", json.dumps(res, default=str))


def stage_finish(out: Path) -> None:
    """Fake translucency: a faint warm emissive map on cheese, tomato and lettuce so thin parts do not go dead in shade.

    glTF carries transmission/volume per MATERIAL, not per texel, so a real translucent cheese would need its own
    material (extra draw call and a transmission pass); one baked material plus emissive costs nothing.
    """
    kitbash.clean_scene()
    objs = kitbash.import_asset(out / "burger.glb")
    ob = next(o for o in objs if o.type == "MESH")
    mat = ob.material_slots[0].material
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    base_img = next(n.image for n in nt.nodes if n.type == "TEX_IMAGE" and any(link.to_socket.name == "Base Color" for link in n.outputs["Color"].links))
    base = read(base_img)
    m = masks(base[..., :3])
    glow = {"cheese": 0.16, "tomato": 0.10, "lettuce": 0.07}
    em = np.zeros_like(base)
    em[..., 3] = 1.0
    for k, f in glow.items():
        em[..., :3] = np.where(m[k][..., None], base[..., :3] * f, em[..., :3])
    img = bpy.data.images.new("burger_emissive", base.shape[1], base.shape[0])
    img.colorspace_settings.name = "sRGB"
    write(img, em)
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Emission Color"])
    bsdf.inputs["Emission Strength"].default_value = 1.0
    ep.export_glb([ob], str(out / "burger_final.glb"))


def main() -> None:
    """Entry point: `--stage polish|finish` with --dl (download dir) and --out."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", choices=("polish", "finish"), required=True)
    ap.add_argument("--dl")
    ap.add_argument("--out", required=True)
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    if a.stage == "polish":
        if not a.dl:
            ap.error("--dl is required for the polish stage")
        stage_polish(Path(a.dl), out)
    else:
        stage_finish(out)


if __name__ == "__main__":
    main()
