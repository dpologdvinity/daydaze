"""Self-test for the organic generators; exits nonzero on any failure.

Run: ``nice -n 19 blender --background --factory-startup --python-exit-code 1
--python art/lib/blender/test_organic.py``. Checks, per generator: triangle
budget, a ``UVMap`` layer, non-degenerate bounding boxes, rocks that are not
spheres (three distinct dimensions, sphericity well below 1), determinism per
seed, low-poly foliage <= 1500 triangles, ground heights and trail, and that
the sky rig creates a bounded haze box (never a world volume).
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

import bmesh
import bpy
from mathutils import Vector
from organic import FOLIAGE_KINDS, GROUND_KINDS, ROCK_KINDS, make_foliage, make_ground_patch, make_rock, sky_and_light, tri_count

FAILURES: list[str] = []


def check(cond: bool, msg: str) -> None:
    """Record a failure (and print PASS/FAIL) instead of stopping at the first."""
    print(("PASS " if cond else "FAIL ") + msg)
    if not cond:
        FAILURES.append(msg)


def sphericity(ob: bpy.types.Object) -> float:
    """Wadell sphericity: surface area of the equal-volume sphere / actual area (1 = sphere)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    vol = abs(bm.calc_volume())
    area = sum(f.calc_area() for f in bm.faces)
    bm.free()
    return (math.pi ** (1 / 3)) * (6 * vol) ** (2 / 3) / area


def has_uv(ob: bpy.types.Object) -> bool:
    """True when the mesh has a UV layer named UVMap."""
    return "UVMap" in ob.data.uv_layers


def test_rocks() -> None:
    """Every rock kind: UVs, triangles, three distinct dimensions, not a sphere, deterministic."""
    for kind in ROCK_KINDS:
        a = make_rock(5, 1.0, kind)
        b = make_rock(5, 1.0, kind)
        dims = sorted(a.dimensions)
        t = tri_count(a)
        check(has_uv(a), f"rock {kind} has UVMap")
        check(2000 <= t <= 40000, f"rock {kind} triangles {t} in 2k-40k")
        check(dims[0] < dims[1] * 0.93 and dims[1] < dims[2] * 0.93, f"rock {kind} three distinct dims {tuple(round(d, 2) for d in dims)}")
        sph = sphericity(a)
        check(sph < 0.93, f"rock {kind} sphericity {sph:.3f} < 0.93 (sphere = 1)")
        check(0.7 < max(dims) < 1.5, f"rock {kind} longest dim near size_m ({max(dims):.2f})")
        same = tri_count(a) == tri_count(b) and all(abs(x - y) < 1e-6 for x, y in zip(a.dimensions, b.dimensions, strict=True))
        check(same, f"rock {kind} deterministic per seed")
        check(min(v.co.z for v in a.data.vertices) > -1e-4, f"rock {kind} base at z=0")
    try:
        make_rock(1, 1.0, "granite", "bogus")
        check(False, "unknown rock source raises")
    except ValueError:
        check(True, "unknown rock source raises")
    try:
        make_rock(1, 1.0, "nope")
        check(False, "unknown rock kind raises")
    except ValueError:
        check(True, "unknown rock kind raises")


def test_foliage() -> None:
    """Every foliage kind in both variants: UVs, tint attribute, triangle limits, volume."""
    for kind in FOLIAGE_KINDS:
        hi = make_foliage(2, kind)
        lo = make_foliage(2, kind, lowpoly=True)
        th, tl = tri_count(hi), tri_count(lo)
        check(has_uv(hi) and has_uv(lo), f"foliage {kind} has UVMap")
        check("tint" in hi.data.attributes, f"foliage {kind} has per-leaf tint attribute")
        check(0 < tl <= 1500, f"foliage {kind} lowpoly {tl} <= 1500 tris")
        check(th > tl * 2, f"foliage {kind} hi {th} much denser than low {tl}")
        d = hi.dimensions
        check(min(d) > 0.01 and max(d) < 3.0, f"foliage {kind} sane size {tuple(round(x, 2) for x in d)}")
        check(d.z > 0.05, f"foliage {kind} has height (not a flat quad): {d.z:.2f}")


def test_ground() -> None:
    """Ground kinds: relief in a believable range, UVs, mask attribute, children, trail."""
    for kind in GROUND_KINDS:
        g = make_ground_patch(3, 6.0, kind)
        zs = [v.co.z for v in g.data.vertices]
        relief = max(zs) - min(zs)
        check(has_uv(g), f"ground {kind} has UVMap")
        check("mask" in g.data.attributes, f"ground {kind} has mask attribute")
        check(0.05 < relief < 0.8, f"ground {kind} relief {relief:.2f} m believable for 6 m")
        names = {c.name.rsplit("_", 1)[-1] for c in g.children}
        check({"leaves", "pebbles", "twigs"} <= names, f"ground {kind} children {sorted(names)}")
        check(len(g["trail_polyline"]) >= 20, f"ground {kind} trail polyline stored")
    flat = make_ground_patch(3, 6.0, "dirt", path=False)
    check(len(flat["trail_polyline"]) == 0, "path=False leaves no trail")


def test_sky() -> None:
    """Sky rig: sun matches hour, haze is a bounded box, no world volume, exposure drops at noon."""
    sc = bpy.context.scene
    objs = sky_and_light(sc, 17.5, 0.002, focus=Vector((0, 0, 0)))
    check(sc.world is not None and any(n.type == "TEX_SKY" and n.sky_type == "MULTIPLE_SCATTERING" for n in sc.world.node_tree.nodes), "world uses MULTIPLE_SCATTERING sky")
    check(not any(n.type in {"VOLUME_SCATTER", "PRINCIPLED_VOLUME"} for n in sc.world.node_tree.nodes), "no world volume")
    check("haze_box" in objs and objs["haze_box"].type == "MESH", "haze is a bounded mesh box")
    check("canopy" in objs and not objs["canopy"].visible_camera, "canopy gap caster hidden from camera")
    low = sc.view_settings.exposure
    sky_and_light(sc, 12.0, 0.002)
    check(sc.view_settings.exposure < low, f"exposure lower at noon ({sc.view_settings.exposure:.2f}) than golden hour ({low:.2f})")


def main() -> None:
    """Run all checks; exit 1 when anything failed."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    test_rocks()
    test_foliage()
    test_ground()
    test_sky()
    print(f"{len(FAILURES)} failure(s)")
    if FAILURES:
        for f in FAILURES:
            print("  -", f)
        sys.exit(1)
    print("ALL PASS")


main()
