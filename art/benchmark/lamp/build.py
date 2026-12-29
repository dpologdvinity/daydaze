"""Build the articulated desk lamp: a game-ready GLB with a posable node hierarchy.

Source: "Anglepoise Lamp" by Evawarrive (https://sketchfab.com/dragonfiretaco), CC-BY 4.0,
https://sketchfab.com/3d-models/anglepoise-lamp-3cb8bc24e7f34ab8be795909a2e65ec1
(Sketchfab uid 3cb8bc24e7f34ab8be795909a2e65ec1; 27k tris, six named parts, one untextured material.)

What this does (run through ship.py, which fetches, calls ``build`` and exports):
  * imports the parts, normalizes to a 0.5 m lamp standing on z=0,
  * reduces the dense parts (base 22.6k tris, shade 3.8k, bulb 0.8k) with collapse decimation and
    leaves the thin arm bars (128 + 128 + 28 tris) untouched: decimating a 6 mm bar tears it,
  * gives the lamp three plain PBR materials (paint, steel, emissive bulb), no textures: the source
    has none, so there is nothing to bake and the glow can never end up in a base color,
  * re-parents the parts into a chain with every origin at its joint:
        lamp_base (floor center) > lower_arm (shoulder) > upper_arm (elbow) > head (wrist) > bulb
    so rotating one node about its local X bends the arm and carries everything beyond it.
"""

from __future__ import annotations

import math
import sys
from dataclasses import dataclass
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[3]
sys.path[:0] = [str(ROOT / "art/lib/blender")]
import bake_pipeline  # noqa: E402
import kitbash  # noqa: E402
import optimize_model  # noqa: E402

# Normalized lamp height in meters.
LAMP_HEIGHT_M = 0.5
# Triangle targets per part; the three thin arm pieces are kept as imported.
TARGETS = {"Base": 1800, "Lamp_Head": 1400, "Bulb": 300}
THIN = ("Arm1_A", "Arm1_B", "Arm_2")
PAINT = (0.01, 0.1, 0.42, 1.0)  # blue enamel, like the museum Type 75 reference
STEEL = (0.78, 0.78, 0.8, 1.0)
GLOW = (1.0, 0.8, 0.5, 1.0)  # warm LED
# Bulb scale about its center so the emissive sphere stays inside the shade wall.
BULB_SHRINK = 0.88
POKE_MM = 6.0  # a ray hit closer than this means the face sits just under the outer skin
INNER_COS = 0.35  # a face is shade interior when its normal points at the bulb within ~70 degrees
GLOW_STRENGTH = 4.0  # KHR_materials_emissive_strength; the base color stays dim so the glow is not baked in


@dataclass
class Lamp:
    """Hierarchy objects by role, joint positions (world, m) and per-part numbers."""

    base: bpy.types.Object
    lower_arm: bpy.types.Object
    upper_arm: bpy.types.Object
    head: bpy.types.Object
    bulb: bpy.types.Object
    joints: dict[str, Vector]
    stats: dict[str, object]

    @property
    def parts(self) -> list[bpy.types.Object]:
        return [self.base, self.lower_arm, self.upper_arm, self.head, self.bulb]


def _verts(obj: bpy.types.Object) -> np.ndarray:
    """World-space vertices (n, 3); valid because normalize applied every transform."""
    co = np.empty(len(obj.data.vertices) * 3)
    obj.data.vertices.foreach_get("co", co)
    return co.reshape(-1, 3)


def _find(prefix: str) -> bpy.types.Object:
    """The single mesh object whose name starts with prefix; raise if there is not exactly one."""
    hits = [o for o in bpy.data.objects if o.type == "MESH" and o.name.startswith(prefix)]
    if len(hits) != 1:
        raise RuntimeError(f"expected one part named {prefix}*, found {[o.name for o in hits]}")
    return hits[0]


def _material(name: str, base: tuple[float, ...], metal: float, rough: float, glow: float = 0.0) -> bpy.types.Material:
    """Principled material with base color, metallic, roughness and optional emissive glow."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = base
    bsdf.inputs["Metallic"].default_value = metal
    bsdf.inputs["Roughness"].default_value = rough
    if glow:
        bsdf.inputs["Emission Color"].default_value = GLOW
        bsdf.inputs["Emission Strength"].default_value = glow
    return mat


def _end(verts: np.ndarray, anchor: np.ndarray, far: bool, frac: float = 0.04) -> Vector:
    """Centroid of the vertices within ``frac`` of the extent nearest (or farthest from) ``anchor``."""
    d = np.linalg.norm(verts - anchor, axis=1)
    sel = d >= d.max() * (1 - frac) if far else d <= d.min() + d.max() * frac
    return Vector(verts[sel].mean(axis=0))


def _recenter(obj: bpy.types.Object, pivot: Vector) -> None:
    """Move the object origin to ``pivot`` (world) without moving the geometry."""
    obj.data.transform(Matrix.Translation(-pivot))
    obj.location = pivot


def thin_test(obj: bpy.types.Object, ratio: float) -> dict[str, float]:
    """Collapse a copy of a thin part to ``ratio`` of its triangles; report volume and extent kept."""
    cp = obj.copy()
    cp.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(cp)
    mod = cp.modifiers.new("c", "DECIMATE")
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(cp.evaluated_get(dg))

    def vol(m: bpy.types.Mesh) -> float:
        bm = bmesh.new()
        bm.from_mesh(m)
        v = abs(bm.calc_volume(signed=True))
        bm.free()
        return v

    out = {"tris": float(sum(len(p.vertices) - 2 for p in me.polygons)), "volume_kept": vol(me) / max(vol(obj.data), 1e-12)}
    bpy.data.objects.remove(cp)
    bpy.data.meshes.remove(me)
    return out


def add_pin(obj: bpy.types.Object, center: Vector, length: float, radius: float = 0.0045, material_index: int = 0) -> int:
    """Append a hinge pin (10-sided cylinder along X) at ``center`` to ``obj``'s mesh; returns its triangles."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    rot = Matrix.Rotation(math.radians(90), 4, "Y")
    geom = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=10, radius1=radius, radius2=radius,
                                 depth=length, matrix=Matrix.Translation(center) @ rot)
    new_faces = list({f for v in geom["verts"] for f in v.link_faces})
    for f in new_faces:
        f.material_index = material_index
        f.smooth = True
    tris = bmesh.ops.triangulate(bm, faces=new_faces)["faces"]
    bm.to_mesh(obj.data)
    bm.free()
    return len(tris)


def build(src: str) -> Lamp:
    """Import ``src`` (a glTF of the Anglepoise lamp) and return the posable low-poly lamp."""
    kitbash.clean_scene()
    objs = kitbash.import_asset(src)
    kitbash.normalize(objs, target_height_m=LAMP_HEIGHT_M, long_axis="any")
    parts = {p: _find(p) for p in (*TARGETS, *THIN)}
    stats: dict[str, object] = {"source_tris": {k: len(o.data.polygons) for k, o in parts.items()}}

    # Thin bars: record what collapse would do to them (evidence for the budget they need).
    stats["thin_collapse_test"] = {"Arm1_A@25%": thin_test(parts["Arm1_A"], 0.25), "Arm1_A@50%": thin_test(parts["Arm1_A"], 0.5)}

    # Reduce the dense parts; compare silhouettes against the untouched originals.
    ious = {}
    for name, target in TARGETS.items():
        high = parts[name]
        low = high.copy()
        low.data = high.data.copy()
        bpy.context.scene.collection.objects.link(low)
        optimize_model.reduce_mesh(low, target, "collapse", high)
        bake_pipeline.smooth_by_angle(low, 0.6)
        ious[name] = round(optimize_model._silhouette_iou([high], [low]), 4)
        low.name = name + "_low"
        parts[name + "_orig"] = high
        parts[name] = low
    stats["silhouette_iou"] = ious

    # Joints from the geometry itself: bar ends of the lower arm, far end of the upper arm.
    lower = np.vstack([_verts(parts["Arm1_A"]), _verts(parts["Arm1_B"])])
    zmin, zmax = lower[:, 2].min(), lower[:, 2].max()
    shoulder = Vector(lower[lower[:, 2] <= zmin + 0.04 * (zmax - zmin)].mean(axis=0))
    elbow = Vector(lower[lower[:, 2] >= zmax - 0.04 * (zmax - zmin)].mean(axis=0))
    wrist = _end(_verts(parts["Arm_2"]), np.array(elbow), far=True)
    foot = _verts(parts["Base"])
    foot = foot[foot[:, 2] <= foot[:, 2].min() + 0.01]
    floor = Vector((foot[:, 0].mean(), foot[:, 1].mean(), 0.0))
    joints = {"base": floor, "shoulder": shoulder, "elbow": elbow, "wrist": wrist}

    # Materials: paint on the shade, steel on base, arms and the shade interior, glow on the bulb.
    paint = _material("lamp_paint", PAINT, 0.0, 0.3)
    steel = _material("lamp_steel", STEEL, 1.0, 0.3)
    glow = _material("lamp_bulb", (0.1, 0.08, 0.05, 1.0), 0.0, 0.3, GLOW_STRENGTH)
    for name in ("Base", "Lamp_Head", "Bulb", *THIN):
        parts[name].data.materials.clear()
    parts["Base"].data.materials.append(steel)
    parts["Bulb"].data.materials.append(glow)
    for n in THIN:
        parts[n].data.materials.append(steel)
    head = parts["Lamp_Head"]
    head.data.materials.append(paint)
    head.data.materials.append(steel)
    bulb_c = Vector(_verts(parts["Bulb"]).mean(axis=0))
    me = head.data
    me.calc_loop_triangles()
    inner = 0
    # The source shade has an inner wall that pokes through the outer paint near the waist; a poking face
    # also points at the bulb but a ray along its normal hits the paint within a few mm, so it stays paint.
    tree = BVHTree.FromObject(head, bpy.context.evaluated_depsgraph_get())
    for p in me.polygons:  # normal pointing toward the bulb = inside of the shade
        if p.normal.dot((bulb_c - p.center).normalized()) > INNER_COS:
            hit = tree.ray_cast(p.center + p.normal * 1e-4, p.normal)
            if hit[0] is None or hit[3] > POKE_MM / 1000:
                p.material_index = 1
                inner += 1
    stats["head_interior_faces"] = inner

    # The bulb's equator touches the shade wall; the decimated wall dips inside it, so the emissive sphere
    # shows through as a ring of bright dots. Shrink the bulb about its center (it stays inside the shade).
    c = Vector(_verts(parts["Bulb"]).mean(axis=0))
    parts["Bulb"].data.transform(Matrix.Translation(c) @ Matrix.Scale(BULB_SHRINK, 4) @ Matrix.Translation(-c))

    # Hinge pins at the three joints (steel), so the joints read as joints at game distance.
    pin_tris = add_pin(parts["Arm1_A"], shoulder, 0.052) + add_pin(parts["Arm_2"], elbow, 0.040) \
        + add_pin(head, wrist, 0.040, material_index=1)
    stats["pin_tris"] = pin_tris

    # Merge the two parallel lower-arm bars into one node.
    la = parts["Arm1_A"]
    with bpy.context.temp_override(active_object=la, selected_editable_objects=[la, parts["Arm1_B"]], selected_objects=[la, parts["Arm1_B"]]):
        bpy.ops.object.join()
    for k in ("Base_orig", "Lamp_Head_orig", "Bulb_orig"):
        bpy.data.objects.remove(parts[k])

    base, lower_o, upper, head, bulb = parts["Base"], la, parts["Arm_2"], parts["Lamp_Head"], parts["Bulb"]
    for o, nm, piv in ((base, "lamp_base", floor), (lower_o, "lower_arm", shoulder), (upper, "upper_arm", elbow),
                       (head, "head", wrist), (bulb, "bulb", wrist)):
        o.name = nm
        o.data.name = nm
        _recenter(o, piv)
    # Chain: local translation = pivot - parent pivot, identity rotation, so a game rotates about X.
    world = {o: o.location.copy() for o in (base, lower_o, upper, head, bulb)}  # parent locations change below
    for child, parent in ((lower_o, base), (upper, lower_o), (head, upper), (bulb, head)):
        child.parent = parent
        child.matrix_parent_inverse.identity()
        child.location = world[child] - world[parent]
    bpy.context.view_layer.update()
    lamp = Lamp(base, lower_o, upper, head, bulb, joints, stats)
    stats["triangles"] = sum(len(p.vertices) - 2 for o in lamp.parts for p in o.data.polygons)
    return lamp
