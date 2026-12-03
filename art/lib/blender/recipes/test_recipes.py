"""Builds every recipe in Blender 5.3, renders a 480x360 preview, asserts sanity.

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
        --python art/lib/blender/recipes/test_recipes.py -- [topic ...]

Previews land in /tmp/blender-recipes/<topic>.png. Exits nonzero on failure.
"""

from __future__ import annotations

import os
import sys
import traceback
from collections.abc import Callable

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))

from blender.recipes import common as c  # noqa: E402  (needs the sys.path tweak above)

OUT = "/tmp/blender-recipes"


def check_material(mat: bpy.types.Material, procedural: bool = True) -> None:
    """Material must have a Principled BSDF wired to the output and no dangling bad links."""
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    assert bsdf.outputs["BSDF"].links, f"{mat.name}: BSDF not linked to output"
    if procedural:
        assert bsdf.inputs["Base Color"].links, f"{mat.name}: base color not procedural"
    assert not [lk for lk in nt.links if not lk.is_valid], f"{mat.name}: invalid links"


def t_wood() -> None:
    from blender.recipes import wood

    c.studio(cam_loc=(1.6, -2.4, 1.6), target=(0, 0, 0.03))
    for i, (sp, fin) in enumerate((("oak", "oiled"), ("walnut", "varnished"), ("pine", "raw"))):
        m = wood.make_wood_material(seed=i + 1, species=sp, finish=fin)
        check_material(m)
        p = wood.build_plank(f"p{i}", 2.0, 0.28, 0.05)
        p.location = (0, (i - 1) * 0.32, 0.025)
        p.data.materials.append(m)
    for bad in (("x", "oiled"), ("oak", "x")):
        try:
            wood.make_wood_material(1, *bad)
        except ValueError:
            continue
        raise AssertionError("expected ValueError")


def t_metal() -> None:
    from blender.recipes import metal

    c.studio(cam_loc=(0.5, -5.2, 2.2), target=(0, 0, 0.4))
    for i, k in enumerate(metal.KINDS):
        m = metal.make_metal_material(seed=i + 2, kind=k)
        check_material(m)
        o = c.sphere((-1.65 + i * 1.1, 0, 0.5), 0.5)
        o.data.materials.append(m)


def t_leather() -> None:
    from blender.recipes import leather

    c.studio(cam_loc=(0.4, -2.9, 1.7), target=(0, 0, 0.15))
    for i, (kind, color) in enumerate((("leather", "6b3a1e"), ("fabric", "2f4a7a"), ("leather", "1a1a1c"))):
        m = leather.make_leather_material(seed=i, color=color) if kind == "leather" else leather.make_fabric_material(seed=i, color=color)
        check_material(m)
        o = leather.build_cushion(f"c{i}", 0.85)
        o.location = (-0.95 + i * 0.95, 0, 0.15)
        o.data.materials.append(m)


def t_paint_glass() -> None:
    from blender.recipes import paint_glass

    c.studio(cam_loc=(0.5, -5.0, 2.2), target=(0, 0, 0.5))
    mats = (
        paint_glass.make_car_paint_material(1, "7a0c14", flake_scale=300.0),
        paint_glass.make_car_paint_material(2, "0b2a5c", flake_scale=300.0, pearl="3fd0c0"),
        paint_glass.make_glass_material(dirt=0.8),
    )
    for i, m in enumerate(mats):
        check_material(m, procedural=False)
        o = c.sphere((-1.2 + i * 1.2, 0, 0.5), 0.5)
        o.data.materials.append(m)
    # something behind the glass sphere so refraction is visible
    bpy.ops.mesh.primitive_cube_add(size=0.3, location=(1.2, 0.9, 0.15))


def t_masonry() -> None:
    from blender.recipes import masonry

    c.studio(cam_loc=(0.0, -7.5, 1.8), target=(0, 0, 0.9), key=900.0)
    specs = (
        (masonry.make_concrete_material(1, "concrete"), -2.1),
        (masonry.make_brick_material(2), 0.0),
        (masonry.make_concrete_material(3, "plaster", "d8cfc0"), 2.1),
    )
    for m, x in specs:
        masonry.add_ground_grime(m, height=0.4)
        check_material(m)
        w = masonry.build_wall(w=1.9, h=1.8, d=0.3)
        w.location = (x, 0, 0.9)
        w.data.materials.append(m)
    try:
        masonry.make_concrete_material(1, "x")
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def t_hardsurface() -> None:
    from blender.recipes import hardsurface, metal

    c.studio(cam_loc=(0.8, -2.6, 1.0), target=(0, 0, 0.25))
    p = hardsurface.build_panel(cols=2, rows=2)
    st = hardsurface.surface_stats(p)
    assert 500 < st["tris"] < 60000, st
    assert abs(st["x"] - 0.8) < 0.08, st
    m = metal.make_metal_material(4, "scratched", "steel")
    p.data.materials.append(m)
    p.location = (0, 0, 0.0)


def t_lighting() -> None:
    from blender.recipes import lighting, paint_glass, wood

    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device, sc.cycles.samples, sc.cycles.use_denoising = "CPU", 24, True
    sc.render.threads_mode, sc.render.threads = "FIXED", 2
    sc.render.resolution_x, sc.render.resolution_y = 480, 360
    bpy.ops.mesh.primitive_plane_add(size=20)
    bpy.context.active_object.data.materials.append(wood.make_wood_material(9, "oak", "oiled", knots=False))
    subject = c.sphere((0, 0, 0.5), 0.5)
    subject.data.materials.append(paint_glass.make_car_paint_material(5, "7a0c14", flake_scale=300.0))
    for k in range(1, 4):
        o = c.sphere((-0.9 * k, 1.6 * k, 0.3), 0.3, 4)
        o.data.materials.append(paint_glass.make_car_paint_material(6 + k, "d8d2c4", flake_scale=300.0))
    assert len(lighting.setup_lighting("softbox")) == 3
    lighting.setup_camera(subject, loc=(2.6, -3.4, 1.3), target=(0, 0, 0.5))
    lighting.setup_color("AgX - Medium High Contrast", exposure=0.3, glare=0.15)
    assert sc.view_settings.view_transform == "AgX"
    assert sc.camera.data.dof.use_dof
    try:
        lighting.setup_lighting("nope")
    except ValueError:
        return
    raise AssertionError("expected ValueError")


TESTS: dict[str, Callable[[], None]] = {
    "wood": t_wood,
    "metal": t_metal,
    "leather": t_leather,
    "paint_glass": t_paint_glass,
    "masonry": t_masonry,
    "hardsurface": t_hardsurface,
    "lighting": t_lighting,
}


def main() -> int:
    """Run the named tests (default all); return a process exit code."""
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    names = argv or list(TESTS)
    os.makedirs(OUT, exist_ok=True)
    failed: list[str] = []
    for n in names:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        try:
            TESTS[n]()
            c.render(f"{OUT}/{n}.png")
            assert os.path.getsize(f"{OUT}/{n}.png") > 5000, "preview too small"
            print(f"PASS {n}")
        except Exception:
            traceback.print_exc()
            print(f"FAIL {n}")
            failed.append(n)
    return 1 if failed else 0


if __name__ == "__main__":
    code = main()
    sys.stdout.flush()
    if code:
        sys.exit(code)
