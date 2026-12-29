"""Builds every recipe in Blender 5.3, renders a 480x360 preview, asserts sanity.

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
        --python art/lib/blender/recipes/test_recipes.py -- [topic ...]

Previews land in /tmp/blender-recipes/<topic>.png. Exits nonzero on failure.
"""

from __future__ import annotations

import math
import os
import sys
import traceback
from collections.abc import Callable

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))

from blender.recipes import common as c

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
    """Three planks (oak, walnut, pine) with different finishes; bad species or finish must raise ValueError."""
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
    """One sphere per metal kind (brushed, scratched, galvanized, rusted)."""
    from blender.recipes import metal

    c.studio(cam_loc=(0.5, -5.2, 2.2), target=(0, 0, 0.4))
    for i, k in enumerate(metal.KINDS):
        m = metal.make_metal_material(seed=i + 2, kind=k)
        check_material(m)
        o = c.sphere((-1.65 + i * 1.1, 0, 0.5), 0.5)
        o.data.materials.append(m)


def t_leather() -> None:
    """Two leather and one fabric cushion in different colors."""
    from blender.recipes import leather

    c.studio(cam_loc=(0.4, -2.9, 1.7), target=(0, 0, 0.15))
    for i, (kind, color) in enumerate((("leather", "6b3a1e"), ("fabric", "2f4a7a"), ("leather", "1a1a1c"))):
        m = leather.make_leather_material(seed=i, color=color) if kind == "leather" else leather.make_fabric_material(seed=i, color=color)
        check_material(m)
        o = leather.build_cushion(f"c{i}", 0.85)
        o.location = (-0.95 + i * 0.95, 0, 0.15)
        o.data.materials.append(m)


def t_paint_glass() -> None:
    """Car paint spheres (plain and pearl) and clear versus dirty glass tumblers in front of a checker backdrop."""
    from blender.recipes import paint_glass

    c.studio(cam_loc=(0.3, -2.2, 0.8), target=(0, 0, 0.22), key=500.0)
    # Striped backdrop so refraction and clarity are judgeable.
    bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 1.6, 0.8), rotation=(1.5708, 0, 0))
    bd = bpy.context.active_object
    bm = c.new_material("backdrop")
    chk = bm.node_tree.nodes.new("ShaderNodeTexChecker")
    chk.inputs["Scale"].default_value = 14.0
    bm.node_tree.links.new(chk.outputs["Color"], c.principled(bm).inputs["Base Color"])
    bd.data.materials.append(bm)
    paints = (paint_glass.make_car_paint_material(1, "7a0c14", flake_scale=300.0), paint_glass.make_car_paint_material(2, "0b2a5c", flake_scale=300.0, pearl="3fd0c0"))
    for i, m in enumerate(paints):
        check_material(m, procedural=False)
        o = c.sphere((-1.0 + i * 0.6, 0, 0.25), 0.25)
        o.data.materials.append(m)
    clear = paint_glass.make_glass_material()
    dirty = paint_glass.make_glass_material(dirt=0.8)
    for m in (clear, dirty):
        check_material(m, procedural=False)
    g1 = paint_glass.build_tumbler("g1")
    g1.location = (0.15, 0, 0)
    g1.scale = (2.2, 2.2, 2.2)
    g1.data.materials.append(clear)
    g2 = paint_glass.build_tumbler("g2")
    g2.location = (0.5, 0, 0)
    g2.scale = (2.2, 2.2, 2.2)
    g2.data.materials.append(dirty)
    s3 = c.sphere((0.9, 0, 0.25), 0.25)
    s3.data.materials.append(clear)
    assert len(g1.data.polygons) > 100


def t_masonry() -> None:
    """Concrete, brick and plaster walls with ground grime; an unknown concrete kind must raise ValueError."""
    from blender.recipes import masonry

    c.studio(cam_loc=(0.0, -7.5, 1.8), target=(0, 0, 0.9), key=900.0)
    specs = (
        (masonry.make_concrete_material(1, "concrete"), -2.1),
        (masonry.make_brick_material(2), 0.0),
        (masonry.make_concrete_material(3, "plaster", "d8cfc0"), 2.1),
    )
    for m, x in specs:
        masonry.add_ground_grime(m, height=0.25, z_zero=-0.9)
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
    """Grooved panel: triangle count and width in range, painted material valid."""
    from blender.recipes import hardsurface

    c.studio(cam_loc=(0.5, -1.6, 0.9), target=(0, 0, 0.25), key=250.0)
    p = hardsurface.build_panel(cols=2, rows=2)
    st = hardsurface.surface_stats(p)
    assert 500 < st["tris"] < 60000, st
    assert abs(st["x"] - 0.8) < 0.08, st
    m = hardsurface.make_painted_panel_material("3d5a45", wear=0.7)
    check_material(m)
    p.data.materials.append(m)
    p.location = (0, 0, 0.0)


def t_lighting() -> None:
    """Softbox rig, depth-of-field camera and AgX color management over a wood floor; an unknown style must raise ValueError."""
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


def _solid(name: str, rgba: tuple[float, float, float, float], rough: float = 0.5, metallic: float = 0.0) -> bpy.types.Material:
    """Flat Principled material with the given RGBA, roughness and metallic (for parts that need no recipe)."""
    m = c.new_material(name)
    b = c.principled(m)
    b.inputs["Base Color"].default_value = rgba
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metallic
    return m


def t_vehicle() -> None:
    """Car body: polygon count, 4.2 x 1.8 m footprint, two material slots; impossible proportions must raise ValueError."""
    from blender.recipes import paint_glass, vehicle

    c.studio(cam_loc=(5.5, -6.5, 2.4), target=(0, 0, 0.7), key=1000.0)
    parts = vehicle.build_car_body()
    paint = paint_glass.make_car_paint_material(3, "9a1c1c", flake=0.15, flake_scale=800.0)
    glass = _solid("cabin_glass", (0.02, 0.03, 0.04, 1), 0.05)
    tire = _solid("tire", (0.02, 0.02, 0.02, 1), 0.8)
    lamp = _solid("lamp", (1, 0.9, 0.7, 1), 0.1)
    parts["body"].data.materials[0] = paint
    parts["body"].data.materials[1] = glass
    for k, o in parts.items():
        if k != "body":
            o.data.materials.append(tire if k.startswith("wheel") else lamp)
    assert 500 < len(parts["body"].data.polygons) < 40000
    assert abs(parts["body"].dimensions.x - 4.2) < 0.2 and abs(parts["body"].dimensions.y - 1.8) < 0.2, parts["body"].dimensions
    try:
        vehicle.build_car_body(length=3.0, wheelbase=2.9)
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def t_architecture() -> None:
    """A townhouse and an office from footprints; a 2-point footprint must raise ValueError."""
    from blender.recipes import architecture, masonry

    c.studio(cam_loc=(14.0, -16.0, 7.0), target=(0, 0, 4.0), key=30000.0)
    for i, (fp, fl, st) in enumerate((([(-9, 0), (-3, 0), (-3, 6), (-9, 6)], 3, "townhouse"), ([(1, 0), (9, 0), (9, 5), (1, 5)], 4, "office"))):
        o = architecture.build_building(fp, fl, st, f"b{i}")
        o.data.materials[0] = masonry.make_brick_material(i + 1, scale=0.5) if i == 0 else masonry.make_concrete_material(5, "plaster", "d8cfc0")
        o.data.materials[1] = _solid("wg", (0.05, 0.1, 0.15, 1), 0.05)
        o.data.materials[2] = _solid("trim", (0.7, 0.68, 0.64, 1), 0.7)
        assert len(o.data.polygons) > 100
        assert abs(o.dimensions.z - (fl * architecture.STYLES[st][0] + (1.6 if st == "townhouse" else 0))) < 0.5, o.dimensions
    try:
        architecture.build_building([(0, 0), (1, 0)], 1)
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def t_skin() -> None:
    """Skin spheres in three tones with subsurface scattering."""
    from blender.recipes import skin

    c.studio(cam_loc=(0.2, -1.9, 0.6), target=(0, 0, 0.45), key=300.0, floor=False)
    for i, tone in enumerate(("pale", "tan", "deep")):
        m = skin.make_skin_material(i + 1, tone, height=0.3)
        check_material(m)
        o = c.sphere((-0.65 + i * 0.65, 0, 0.45), 0.28, 5)
        o.scale = (0.8, 0.9, 1.1)
        o.data.materials.append(m)


def t_organic() -> None:
    """Two ribbed gourds under the 700-vertex cage budget; ribs below 3 must raise ValueError."""
    from blender.recipes import organic

    c.studio(cam_loc=(1.6, -2.2, 1.1), target=(0, 0, 0.35), key=300.0)
    for i, ribs in enumerate((8, 12)):
        g = organic.build_gourd(seed=i + 1, ribs=ribs)
        g.location = (-0.7 + i * 1.4, 0, 0.42)
        assert len(g.data.vertices) < 700
        g.data.materials.append(_solid("pumpkin", (0.8, 0.3, 0.04, 1), 0.45))
        for ch in g.children:
            ch.data.materials.append(_solid("stem", (0.16, 0.22, 0.05, 1), 0.7))
    try:
        organic.build_gourd(ribs=2)
    except ValueError:
        return
    raise AssertionError("expected ValueError")


def t_plastic_mesh() -> None:
    """Plastic and mesh-fabric recipes build, wire alpha/normal, and mesh holes hit the requested open area."""
    from blender.recipes import plastic

    c.studio(cam_loc=(1.6, -2.4, 1.6), target=(0, 0, 0.3))
    m = plastic.make_plastic_material("1c1c1e", 0.4)
    check_material(m, procedural=False)
    assert m.node_tree.nodes["Principled BSDF"].inputs["Normal"].links, "orange-peel bump not wired"
    flat = plastic.make_plastic_material("1c1c1e", 0.4, textured=False)
    assert not flat.node_tree.nodes["Principled BSDF"].inputs["Normal"].links
    ma = plastic.make_mesh_fabric(mode="alpha")
    assert ma.node_tree.nodes["Principled BSDF"].inputs["Alpha"].links, "alpha holes not wired"
    mb = plastic.make_mesh_fabric(mode="bump")
    assert mb.node_tree.nodes["Principled BSDF"].inputs["Normal"].links, "hole bump not wired"
    assert abs(sum(abs(math.sin(i * 0.1) * math.sin(j * 0.1)) > plastic._hole_threshold(0.5) for i in range(1, 32) for j in range(1, 32)) / 961 - 0.5) < 0.12
    for bad in (lambda: plastic.make_plastic_material(roughness=2.0), lambda: plastic.make_mesh_fabric(mode="x"),
                lambda: plastic.make_mesh_fabric(hole_ratio=1.0)):
        try:
            bad()
        except ValueError:
            continue
        raise AssertionError("expected ValueError")
    for i, mat in enumerate((m, ma, mb)):
        o = c.sphere((i - 1, 0, 0.5), 0.4)
        o.data.materials.append(mat)
    # the Alpha socket must clip in Cycles previews
    ma.surface_render_method = "DITHERED"


def t_ceramic_soft() -> None:
    """Ceramic, coffee, knit, foam and rubber recipes build valid graphs and honor scale_m."""
    from blender.recipes import ceramic_liquid as cl
    from blender.recipes import soft_goods as sg

    c.studio(cam_loc=(2.4, -3.0, 1.6), target=(0, 0, 0.4))
    mats = [cl.make_ceramic_material(foot_height=0.02, scale_m=0.1), cl.make_coffee_material(scale_m=0.1),
            sg.make_knit_material(), sg.make_foam_material(scale_m=0.3), sg.make_rubber_material(scale_m=0.3)]
    for i, m in enumerate(mats):
        check_material(m, procedural=True)
        o = c.sphere((i * 0.9 - 1.8, 0, 0.4), 0.4)
        o.data.materials.append(m)

    def first_mapping(m: bpy.types.Material) -> float:
        return next(n.inputs["Scale"].default_value[0] for n in m.node_tree.nodes if n.bl_idname == "ShaderNodeMapping")

    assert abs(first_mapping(cl.make_coffee_material(scale_m=0.1)) / first_mapping(cl.make_coffee_material()) - 10) < 1e-3
    assert abs(first_mapping(sg.make_foam_material(scale_m=0.05)) / first_mapping(sg.make_foam_material()) - 20) < 1e-3
    for bad in (lambda: cl.make_coffee_material(roast=2), lambda: cl.make_ceramic_material(speckle=-1),
                lambda: sg.make_knit_material(stitch_m=0), lambda: sg.make_rubber_material(rib_pitch_m=-1)):
        try:
            bad()
        except ValueError:
            continue
        raise AssertionError("expected ValueError")


def t_coffee_gradient() -> None:
    """Rendered coffee disc (radius 36 mm) is darker at the center than at the crema ring (regression: flat beige)."""
    import numpy as np
    from blender.recipes import ceramic_liquid as cl, preview

    os.makedirs("/tmp/gaps3", exist_ok=True)
    preview.flat_render(lambda: cl.make_coffee_material(seed=3, roast=0.55, scale_m=0.1, radius_m=0.036), "/tmp/gaps3/coffee.png", width=0.08)
    a = preview._load("/tmp/gaps3/coffee.png")[::-1, :, :3].mean(axis=2)
    h, w = a.shape
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(xx - w / 2, yy - h / 2) / (w / 0.08) / 0.036  # radius as a fraction of the cup radius
    center, ring = a[r < 0.35].mean(), a[(r > 0.8) & (r < 0.95)].mean()
    assert ring > center * 1.3, f"crema ring {ring:.3f} not lighter than center {center:.3f}"


def t_scale() -> None:
    """scale_m multiplies every Mapping frequency by 1/scale_m and shrinks bump distances with the object."""
    from blender.recipes import leather, metal

    c.studio(cam_loc=(1.6, -2.4, 1.6), target=(0, 0, 0.5))

    def mappings(mat: bpy.types.Material) -> list[float]:
        return [n.inputs["Scale"].default_value[1] for n in mat.node_tree.nodes if n.bl_idname == "ShaderNodeMapping"]

    big, small = leather.make_leather_material(seed=1), leather.make_leather_material(seed=1, scale_m=0.02)
    assert all(abs(s / b - 50.0) < 1e-3 for b, s in zip(mappings(big), mappings(small), strict=True)), (mappings(big), mappings(small))
    mb, ms = metal.make_metal_material(1, "scratched"), metal.make_metal_material(1, "scratched", scale_m=0.05)
    assert all(abs(s / b - 20.0) < 1e-3 for b, s in zip(mappings(mb), mappings(ms), strict=True)), (mappings(mb), mappings(ms))
    fa, fb = leather.make_fabric_material(1), leather.make_fabric_material(1, scale_m=0.1)
    assert all(abs(s / b - 10.0) < 1e-3 for b, s in zip(mappings(fa), mappings(fb), strict=True))
    try:
        leather.make_leather_material(scale_m=0.0)
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")
    for i, mat in enumerate((big, small)):
        o = c.sphere((i - 0.5, 0, 0.5), 0.4)
        o.data.materials.append(mat)


TESTS: dict[str, Callable[[], None]] = {
    "wood": t_wood,
    "metal": t_metal,
    "leather": t_leather,
    "paint_glass": t_paint_glass,
    "masonry": t_masonry,
    "hardsurface": t_hardsurface,
    "lighting": t_lighting,
    "vehicle": t_vehicle,
    "architecture": t_architecture,
    "skin": t_skin,
    "organic": t_organic,
    "plastic_mesh": t_plastic_mesh,
    "scale": t_scale,
    "ceramic_soft": t_ceramic_soft,
    "coffee_gradient": t_coffee_gradient,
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
