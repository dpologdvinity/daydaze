"""Self-test (and benchmark) for appearance.py, fast_preview.py and lookdev.py.

Run inside Blender (numpy is Blender's; system Python has none). Exits nonzero on failure:
    nice -n 19 blender --background --factory-startup --python-exit-code 1 \\
      --python art/lib/blender/test_appearance.py [-- --bench] [--out /tmp/appearance-test]

`--bench` also prints the tier timing/noise table (renders a 512 spp reference, slow).
Timing targets are checked within 2x of 15 s (draft) and 60 s (review) on the
test scene; machine load changes them, so the actual seconds are printed.
"""

from __future__ import annotations

import importlib
import math
import sys
import time
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
ap = importlib.import_module("appearance")
fp = importlib.import_module("fast_preview")
ld = importlib.import_module("lookdev")
rm = importlib.import_module("ref_match")

FAILS: list[str] = []
ARGV = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = Path(ARGV[ARGV.index("--out") + 1]) if "--out" in ARGV else Path("/tmp/appearance-test")
TARGET_S = {"draft": 15.0, "review": 60.0}


def check(name: str, ok: bool, detail: str = "") -> None:
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""), flush=True)
    if not ok:
        FAILS.append(name)


# ------------------------------------------------------------ synthetic images
def blob(color: tuple[float, float, float], noise: float = 0.0, seed: int = 1) -> np.ndarray:
    """White 400x300 image with a filled ellipse of `color` plus optional per-pixel noise."""
    h, w = 300, 400
    yy, xx = np.mgrid[0:h, 0:w] + 0.5
    m = ((xx - 200) / 150) ** 2 + ((yy - 150) / 100) ** 2 <= 1
    img = np.ones((h, w, 3), np.float32)
    rng = np.random.default_rng(seed)
    img[m] = np.clip(np.array(color) + rng.normal(0, noise, (int(m.sum()), 3)), 0, 1)
    return img


def grain(amount: float) -> np.ndarray:
    """Stretched-stripe 'wood' of fixed mean color; `amount` scales the stripe contrast."""
    img = blob((0.55, 0.30, 0.12))
    rng = np.random.default_rng(3)
    stripes = np.repeat(rng.normal(0, 1, (1, 400)), 300, axis=0) * amount
    stripes += rng.normal(0, 1, (300, 400)) * amount * 0.4
    m = img[..., 2] < 0.9
    img[m] = np.clip(img[m] * (1 + stripes[m][:, None]), 0, 1)
    return img


def save(name: str, img: np.ndarray) -> Path:
    """Write an image into the output dir via ref_match.save_image and return its path."""
    OUT.mkdir(parents=True, exist_ok=True)
    p = OUT / name
    rm.save_image(p, img)
    return p


# --------------------------------------------------------------- test scene
def build_scene(chrome: bool = False) -> bpy.types.Scene:
    """Glossy sphere, wood-textured cube, floor, one area light, flat world. `chrome` = just a chrome sphere on transparent film."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.resolution_x, sc.render.resolution_y = 960, 540
    sc.view_settings.view_transform = "Standard"

    def mat(name: str, color: tuple[float, float, float], rough: float, metal: float = 0.0) -> bpy.types.Material:
        m = bpy.data.materials.new(name)
        b = m.node_tree.nodes["Principled BSDF"]
        b.inputs["Base Color"].default_value = (*color, 1)
        b.inputs["Roughness"].default_value = rough
        b.inputs["Metallic"].default_value = metal
        return m

    if chrome:
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, segments=64, ring_count=32, location=(0, 0, 0.5))
        bpy.context.active_object.data.materials.append(mat("chrome", (0.86, 0.87, 0.88), 0.2, 1.0))
        bpy.ops.object.shade_smooth()  # flat shading shows up as blocky reflections
        cam_loc, tgt = (0, -3.2, 0.9), (0, 0, 0.5)
        sc.render.film_transparent = True
        sc.render.resolution_x, sc.render.resolution_y = 480, 480
    else:
        bpy.ops.mesh.primitive_plane_add(size=12, location=(0, 0, 0))
        bpy.context.active_object.data.materials.append(mat("floor", (0.6, 0.6, 0.6), 0.6))
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.5, segments=64, ring_count=32, location=(-0.8, 0, 0.5))
        bpy.context.active_object.data.materials.append(mat("glossy", (0.7, 0.05, 0.04), 0.12))
        bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_cube_add(size=0.9, location=(0.7, 0, 0.45))
        wood = bpy.data.materials.new("wood")
        nt, b = wood.node_tree, wood.node_tree.nodes["Principled BSDF"]
        wv = nt.nodes.new("ShaderNodeTexWave")
        wv.inputs["Scale"].default_value, wv.inputs["Distortion"].default_value = 6, 6
        nz = nt.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = 8
        nt.links.new(nz.outputs["Fac"], wv.inputs["Phase Offset"])
        cr = nt.nodes.new("ShaderNodeValToRGB")
        cr.color_ramp.elements[0].color = (0.30, 0.13, 0.04, 1)
        cr.color_ramp.elements[1].color = (0.62, 0.34, 0.14, 1)
        nt.links.new(wv.outputs["Fac"], cr.inputs["Fac"])
        nt.links.new(cr.outputs["Color"], b.inputs["Base Color"])
        b.inputs["Roughness"].default_value = 0.35
        bpy.context.active_object.data.materials.append(wood)
        ld_ = bpy.data.lights.new("key", "AREA")
        ld_.energy, ld_.size = 400, 2.0
        lo = bpy.data.objects.new("key", ld_)
        lo.location, lo.rotation_euler = (-2, -2.5, 3.5), (math.radians(45), 0, math.radians(-35))
        sc.collection.objects.link(lo)
        w = bpy.data.worlds.new("flat")
        w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.3, 0.3, 0.32, 1)
        w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.5
        sc.world = w
        cam_loc, tgt = (0, -4.2, 2.0), (0, 0, 0.4)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.location = cam_loc
    cam.rotation_euler = (Vector(tgt) - Vector(cam_loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 50
    sc.camera = cam
    return sc


def patch_noise(png: Path, box: tuple[float, float, float, float] = (0.42, 0.15, 0.52, 0.25)) -> tuple[float, float]:
    """(std after removing a fitted plane, mean) of a flat floor patch given as fractions x0, y0, x1, y1 of the frame."""
    rgb, _ = ap._load(png)
    h, w = rgb.shape[:2]
    p = ap.luminance(rgb)[int(box[1] * h):int(box[3] * h), int(box[0] * w):int(box[2] * w)]
    yy, xx = np.mgrid[0:p.shape[0], 0:p.shape[1]]
    A = np.stack([xx.ravel(), yy.ravel(), np.ones(p.size)], 1)
    coef, *_ = np.linalg.lstsq(A, p.ravel(), rcond=None)
    return float((p.ravel() - A @ coef).std()), float(p.mean())


# ------------------------------------------------------------------ the tests
def test_appearance() -> None:
    """Palette, detail, lighting-hint and color-space checks on synthetic images."""
    base = blob((0.55, 0.30, 0.12), 0.01)
    r = ap.report(save("a.png", base), save("b.png", base))
    check("identical images: delta ~ 0", r["palette"]["delta"] < 1.0, f"delta {r['palette']['delta']:.2f}")
    check("identical images: no hints", not ap.verdict(r), str(ap.verdict(r)))

    red = save("red.png", blob((0.80, 0.10, 0.05), 0.01))
    orange = save("orange.png", blob((0.90, 0.40, 0.05), 0.01))
    r = ap.report(red, orange)
    worst = r["palette"]["worst"]
    check("red vs orange: hue note", "hue" in worst and "red" in worst and "orange" in worst, worst)
    check("red vs orange: large delta", r["palette"]["delta"] > 15, f"{r['palette']['delta']:.1f}")

    smooth, rough = save("smooth.png", grain(0.0)), save("rough.png", grain(0.25))
    r = ap.report(rough, smooth)
    check("smooth vs grainy: detail ratio < 0.3", r["ratios"]["detail"] < 0.3, f"ratio {r['ratios']['detail']:.2f}")
    check("smooth vs grainy: 'too smooth' hint", any("TOO SMOOTH" in h for h in ap.verdict(r)))
    rough_base = blob((0.55, 0.30, 0.12), 0.06)
    r = ap.report(save("a2.png", rough_base), save("dim.png", rough_base * 0.6))
    check("dimmer copy: rel_contrast ~ 1", 0.8 <= r["ratios"]["rel_contrast"] <= 1.25, f"{r['ratios']['rel_contrast']:.2f}")
    check("dimmer copy: says lighting differs", any(h.startswith("LIGHTING differs") for h in ap.verdict(r)), str(ap.verdict(r)))
    full = np.ones((300, 400), bool)
    r = ap.report(save("a3.png", base), save("b3.png", base), mask_ref=full, mask_model=full)
    check("full-frame mask: warns", len(r["warnings"]) == 2 and ap.verdict(r)[0].startswith("WARNING"))
    ap.write_report_png(OUT / "report_selftest.png", rough, smooth, r)
    check("report png written", (OUT / "report_selftest.png").exists())

    # sRGB round trip and a known value: sRGB 0.5 -> linear 0.2140
    x = np.linspace(0, 1, 11)
    check("srgb<->linear round trip", np.allclose(ap.linear_to_srgb(ap.srgb_to_linear(x)), x, atol=1e-6))
    check("srgb 0.5 is linear 0.214", abs(float(ap.srgb_to_linear(np.array(0.5))) - 0.2140) < 5e-4)
    lab = ap.rgb_to_lab(np.array([1.0, 1.0, 1.0]))
    check("white is L 100", abs(lab[0] - 100) < 0.1 and abs(lab[1]) < 0.1 and abs(lab[2]) < 0.1, str(lab.round(2)))


def test_auto_visible() -> None:
    """mask_model='auto_visible' masks the spheres/cube, not the opaque floor that fills the lower frame."""
    sc = build_scene()
    sc.render.engine, sc.render.resolution_percentage = "BLENDER_WORKBENCH", 100
    sc.render.filepath = str(OUT / "auto_visible.png")
    bpy.ops.render.render(write_still=True)
    png = OUT / "auto_visible.png"
    auto = ap.report(png, png, mask_model="auto_visible")
    m = ap._model_mask("auto_visible", np.zeros((540, 960, 3), np.float32), None)
    check("auto_visible: floor excluded", 0.01 < m.mean() < 0.5, f"covers {m.mean():.0%}")
    check("auto_visible: report runs", "palette" in auto)
    verdicts = {}
    for name in ("Floor.001", "shadow_catcher", "BackdropWall", "bicycle", "motorcycle", "recycle_bin", "background_lamp", "ground_plane"):
        verdicts[name] = ap._is_floor(bpy.data.objects.new(name, bpy.data.meshes.new(name)))
    check("_is_floor matches whole tokens", [n for n, v in verdicts.items() if v] == ["Floor.001", "shadow_catcher", "BackdropWall", "ground_plane"],
          str(verdicts))
    try:
        ap._model_mask("bogus", np.zeros((2, 2, 3), np.float32), None)
        check("bad mask_model string raises", False)
    except ValueError:
        check("bad mask_model string raises", True)


def test_suggest_tier() -> None:
    """fast_preview.suggest_tier picks draft on a busy machine and review on an idle one."""
    check("busy machine picks draft", fp.suggest_tier(load=11.0, cpus=8) == "draft")
    check("idle machine picks review", fp.suggest_tier(load=0.5, cpus=8) == "review")


def test_chrome() -> None:
    """Studio lookdev must light a chrome sphere (a dark world renders it black)."""
    res = {}
    for label in ("dark", "studio"):
        sc = build_scene(chrome=True)
        if label == "dark":
            w = bpy.data.worlds.new("dark")
            w.node_tree.nodes["Background"].inputs["Color"].default_value = (0.02, 0.02, 0.02, 1)
            sc.world = w
        else:
            ld.studio(sc, "product")
        p = OUT / f"chrome_{label}.png"
        secs = fp.timed_render(sc, p, "draft")
        rgb, a = ap._load(p)
        m = a > 0.5
        res[label] = float(ap.rgb_to_lab(rgb[m])[:, 0].mean())
        print(f"  chrome {label}: mean L* {res[label]:.1f} ({secs:.1f}s)")
    check("studio chrome is not black", res["studio"] > 35 and res["studio"] > res["dark"] + 20,
          f"L* dark {res['dark']:.1f} -> studio {res['studio']:.1f}")


def test_tiers() -> dict[str, float]:
    """Render the test scene at the draft and review tiers and check the idle-machine time estimate against TARGET_S."""
    times = {}
    for tier in ("draft", "review"):
        sc = build_scene()
        wall, cpu = fp.timed_render_stats(sc, OUT / f"tier_{tier}.png", tier)
        times[tier] = wall
        est = cpu / sc.render.threads  # wall time on an idle machine; other jobs only inflate `wall`
        check(f"tier {tier} within 2x of {TARGET_S[tier]:.0f}s", est <= 2 * TARGET_S[tier],
              f"idle-machine estimate {est:.1f}s, wall {wall:.1f}s (load inflates wall), cpu {cpu:.0f}s")
    return times


def bench() -> None:
    """Timing and noise table: each tier vs a 512 spp, no-denoise reference at 640x360 (flat patch, plane-fit std)."""
    rows = []
    sc = build_scene()
    fp.apply_fast_preview(sc, "draft")
    sc.cycles.samples, sc.cycles.use_denoising, sc.cycles.use_adaptive_sampling = 512, False, False
    t0 = time.perf_counter()
    sc.render.filepath = str(OUT / "bench_ref.png")
    bpy.ops.render.render(write_still=True)
    ref_s = time.perf_counter() - t0
    ref_std, ref_mean = patch_noise(OUT / "bench_ref.png")
    rows.append(("ref 512spp raw 640", ref_s, ref_std, 0.0))
    for tier in ("draft", "review", "final"):
        sc = build_scene()
        if tier == "final":
            sc.render.resolution_x, sc.render.resolution_y = 960, 540
        secs, cpu = fp.timed_render_stats(sc, OUT / f"bench_{tier}.png", tier)
        std, mean = patch_noise(OUT / f"bench_{tier}.png")
        rows.append((f"{tier} (cpu {cpu:.0f}s)", secs, std, abs(mean - ref_mean) / ref_mean * 100))
    print("\n| tier | seconds | patch noise (linear std) | mean bias vs ref % |\n|---|---|---|---|")
    for n, s, sd, b in rows:
        print(f"| {n} | {s:.1f} | {sd:.5f} | {b:.2f} |")


def main() -> None:
    """Run all checks (plus the benchmark with --bench) and exit 1 on any failure."""
    OUT.mkdir(parents=True, exist_ok=True)
    test_appearance()
    test_suggest_tier()
    test_auto_visible()
    test_chrome()
    times = test_tiers()
    print("tier seconds:", {k: round(v, 1) for k, v in times.items()})
    if "--bench" in ARGV:
        bench()
    if FAILS:
        print("FAILED:", FAILS)
        sys.exit(1)
    print("ALL PASSED")


if __name__ == "__main__":
    main()
