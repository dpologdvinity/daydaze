"""Benchmark #6, comparison path: the same house from the architecture recipe plus hand-added parts.

Source:  own work (art/lib/blender/recipes/architecture.py townhouse style, masonry brick, paint_glass glass);
         nothing downloaded, so no ledger entry. Compared against the download path in SKILL_GAPS.md.
Run:     nice -n 19 blender -b --factory-startup --python-exit-code 1 --python art/benchmark/house/recipe_build.py -- --out /tmp/benchmark/house/recipe
Output:  recipe_{front,front34,back34,closeup}.png and a triangle count; Z up, door toward -Y, 10 m wide.
"""

from __future__ import annotations

import argparse
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "art" / "lib"))
sys.path.insert(0, str(ROOT / "art" / "lib" / "blender"))
import fast_preview  # noqa: E402
import kitbash  # noqa: E402
import lookdev  # noqa: E402
from blender.recipes import architecture, masonry, paint_glass  # noqa: E402

# Same camera views as build.py: (azimuth deg from -Y, elevation deg, distance m, look-at height m, lens mm).
VIEWS = {
    "front": (0.0, 6.0, 24.0, 3.5, 50),
    "front34": (40.0, 12.0, 24.0, 3.5, 50),
    "back34": (215.0, 14.0, 24.0, 3.5, 50),
    "closeup": (15.0, 4.0, 7.5, 1.8, 50),
}


def flat_mat(name: str, rgb: tuple[float, float, float], rough: float = 0.8) -> bpy.types.Material:
    """Plain Principled material."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes["Principled BSDF"]
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = rough
    return m


def box(name: str, cx: float, cy: float, z0: float, sx: float, sy: float, sz: float, mat: bpy.types.Material) -> bpy.types.Object:
    """Axis-aligned box from z0 up, centered on (cx, cy)."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, cy, z0 + sz / 2))
    o = bpy.context.object
    o.name = name
    o.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    o.data.materials.append(mat)
    return o


def build() -> list[bpy.types.Object]:
    """Two-floor 10 x 7 m townhouse body (recipe) plus door, porch, chimney."""
    body = architecture.build_building([(-5, -3.5), (5, -3.5), (5, 3.5), (-5, 3.5)], floors=2, style="townhouse", name="body")
    body.data.materials[0] = masonry.make_brick_material(scale=2.5)
    body.data.materials[1] = paint_glass.make_glass_material()
    trim = flat_mat("trim", (0.9, 0.9, 0.88))
    roof = flat_mat("roof", (0.18, 0.18, 0.2), 0.9)
    body.data.materials[2] = roof
    parts = [body]
    parts.append(box("door", 0, -3.55, 0, 1.0, 0.1, 2.1, flat_mat("door", (0.08, 0.2, 0.15))))
    parts.append(box("porch", 0, -4.3, 0, 3.0, 1.6, 0.25, trim))
    parts.append(box("porch_roof", 0, -4.3, 2.7, 3.2, 1.8, 0.15, roof))
    for x in (-1.3, 1.3):
        parts.append(box("post", x, -4.9, 0.25, 0.15, 0.15, 2.45, trim))
    parts.append(box("chimney", 3.8, 0.0, 5.0, 0.9, 0.9, 2.2, masonry.make_brick_material(seed=2, scale=3.0)))
    return parts


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", required=True)
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1:])
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    kitbash.clean_scene()
    parts = build()
    tris = sum(len(p.data.polygons) + sum(max(0, len(poly.vertices) - 3) for poly in p.data.polygons) for p in parts)
    print("@@RECIPE_TRIS", tris)
    sc = bpy.context.scene
    lookdev.studio(sc, "outdoor_overcast", ambient=0.9)
    bpy.ops.mesh.primitive_plane_add(size=80, location=(0, 0, -0.001))
    g = bpy.context.object
    g.data.materials.append(flat_mat("lawn", (0.12, 0.22, 0.07), 0.95))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1280, 800
    for name, (az, el, d, tz, lens) in VIEWS.items():
        cam.data.lens = lens
        ar, er = math.radians(az), math.radians(el)
        tgt = Vector((0, 0, tz))
        cam.location = tgt + Vector((d * math.sin(ar) * math.cos(er), -d * math.cos(ar) * math.cos(er), d * math.sin(er)))
        cam.rotation_euler = (tgt - cam.location).to_track_quat("-Z", "Y").to_euler()
        fast_preview.apply_fast_preview(sc, "draft", threads=3)
        sc.render.filepath = str(out / f"recipe_{name}.png")
        bpy.ops.render.render(write_still=True)


main()
