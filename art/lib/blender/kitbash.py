"""Import, normalize, recolor and combine downloaded 3D parts inside Blender.

Pairs with acquire.py: acquire finds and downloads, this makes the download
usable. Everything is bake-friendly: one Principled BSDF per material fed by
image textures, Y-up glTF out, 1 unit = 1 meter, transforms applied.

Run headless (never run it from inside a download directory):
    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/kitbash.py -- --in /tmp/acquire/barrel/x.gltf \
      --height 0.9 --hue 0.08 --png /tmp/acquire/barrel.png [--glb out.glb]

Library use (from another Blender script): add this directory to sys.path,
then `import kitbash`.
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

import bmesh  # type: ignore[import-not-found]
import bpy  # type: ignore[import-not-found]
import numpy as np
from mathutils import Matrix, Vector  # type: ignore[import-not-found]

# Axis the asset's front currently faces -> Z rotation (radians) that makes it
# face -Y (Blender's front view; glTF +Z forward imports as -Y).
_FORWARD_TO_NEG_Y = {"-Y": 0.0, "+Y": math.pi, "+X": math.pi / 2, "-X": -math.pi / 2}

# Principled BSDF socket for each slot name used by swap_texture.
_SLOT_SOCKET = {
    "base_color": "Base Color",
    "roughness": "Roughness",
    "metallic": "Metallic",
    "normal": "Normal",
}


def clean_scene(force: bool = False) -> None:
    """Empty the file (``read_factory_settings(use_empty=True)``): no default Cube, camera or light.

    Call it as the FIRST line of a CLI entry point or throwaway script that starts
    from ``--factory-startup``, before ``import_asset``, or the Cube is normalized,
    baked and exported with the model. NEVER call it from a library function: it
    destroys all open data and resets preferences, and invalidates every object,
    mesh and material reference you hold. Refuses (ValueError) when a saved .blend
    has unsaved changes, unless ``force=True``.
    """
    if bpy.data.filepath and bpy.data.is_dirty and not force:
        raise ValueError("clean_scene would discard unsaved changes to the open .blend: save it or pass force=True")
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_asset(path: str | Path) -> list[bpy.types.Object]:
    """Import a .gltf/.glb/.fbx/.blend and return the objects it added."""
    p = Path(path)
    before = set(bpy.data.objects)
    ext = p.suffix.lower()
    if ext in (".gltf", ".glb"):
        bpy.ops.import_scene.gltf(filepath=str(p))
    elif ext == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(p))
    elif ext == ".blend":
        with bpy.data.libraries.load(str(p), link=False) as (src, dst):
            dst.objects = list(src.objects)
        for ob in dst.objects:
            if ob is not None:
                bpy.context.scene.collection.objects.link(ob)
    else:
        raise ValueError(f"unsupported asset type {ext!r}")
    return [o for o in bpy.data.objects if o not in before]


def world_bbox(objs: list[bpy.types.Object]) -> tuple[Vector, Vector]:
    """Min and max corners of the meshes' world-space bounding box."""
    # Read vertices, not bound_box: bound_box is stale right after data.transform().
    lo = np.full(3, np.inf)
    hi = np.full(3, -np.inf)
    for o in objs:
        if o.type != "MESH" or not o.data.vertices:
            continue
        co = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
        o.data.vertices.foreach_get("co", co)
        pts = co.reshape(-1, 3).astype(np.float64)
        m = np.array(o.matrix_world)
        pts = pts @ m[:3, :3].T + m[:3, 3]
        lo, hi = np.minimum(lo, pts.min(0)), np.maximum(hi, pts.max(0))
    if not np.isfinite(lo).all():
        raise ValueError("no mesh objects")
    return Vector(lo.tolist()), Vector(hi.tolist())


def _material_signature(m: bpy.types.Material) -> tuple[object, ...]:
    """What makes two materials the same: their image textures, else the flat base color."""
    imgs = tuple(sorted(n.image.name for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image)) if m.use_nodes and m.node_tree else ()
    if imgs:
        return imgs
    pr = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if m.use_nodes and m.node_tree else None
    return (tuple(round(c, 4) for c in pr.inputs["Base Color"].default_value),) if pr else ()


def merge_duplicate_materials() -> int:
    """Collapse `Name.001` onto `Name` only when the textures (or flat color) match too; returns count.

    `Material.001` and `Material.002` (different leaf atlases) stay separate.
    """
    merged = 0
    for ob in bpy.data.objects:
        for slot in ob.material_slots:
            m = slot.material
            if m and re.search(r"\.\d{3}$", m.name):
                base = bpy.data.materials.get(m.name.rsplit(".", 1)[0])
                if base and base is not m and _material_signature(base) == _material_signature(m):
                    slot.material = base
                    merged += 1
    return merged


def ensure_principled(mat: bpy.types.Material) -> bpy.types.Node:
    """Return the material's Principled BSDF, building one if it uses other shaders.

    Non-Principled imports (FBX Phong etc.) get a Principled node that takes
    the first Image Texture found as Base Color.
    """
    mat.use_nodes = True
    nt = mat.node_tree
    for n in nt.nodes:
        if n.type == "BSDF_PRINCIPLED":
            return n
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"), None) or nt.nodes.new("ShaderNodeOutputMaterial")
    pr = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(pr.outputs["BSDF"], out.inputs["Surface"])
    tex = next((n for n in nt.nodes if n.type == "TEX_IMAGE"), None)
    if tex:
        nt.links.new(tex.outputs["Color"], pr.inputs["Base Color"])
    return pr


def normalize(
    objs: list[bpy.types.Object],
    target_height_m: float | None = None,
    real_size_m: tuple[float, float, float] | None = None,
    origin: str = "bottom_center",
    forward: str = "-Y",
    length_m: float | None = None,
    long_axis: str | None = None,
) -> dict[str, object]:
    """Bring imported parts to meters, upright, facing -Y, origin at the base.

    Flattens hierarchy (empties are deleted, meshes keep world position), makes
    mesh data single-user, applies all transforms, scales uniformly to either
    `target_height_m` (Z), `length_m` (the longest extent, for cars and planes)
    or `real_size_m` (largest-ratio fit, keeps shape); give at most one.
    `long_axis` ("X", "Y" or "Z") first turns the model 90 degrees about the
    third axis so its longest extent lies on that axis (a car that imports
    sideways); `forward` then applies to the turned model. Rotates the front to
    -Y and moves the origin to "bottom_center" or "center".
    ``objs`` is edited in place to hold only the live mesh objects (the deleted
    empties are removed from it). Returns {"no_uv": [...], "materials_merged": n,
    "objects": [live meshes]}.
    shortcut: armatures/skinned meshes are not handled, rig after kitbashing.
    """
    if forward not in _FORWARD_TO_NEG_Y:
        raise ValueError(f"forward must be one of {sorted(_FORWARD_TO_NEG_Y)}")
    if origin not in ("bottom_center", "center"):
        raise ValueError("origin must be bottom_center or center")
    if long_axis not in (None, "X", "Y", "Z"):
        raise ValueError("long_axis must be X, Y or Z")
    if sum(x is not None for x in (target_height_m, length_m, real_size_m)) > 1:
        raise ValueError("give only one of target_height_m, length_m, real_size_m")
    meshes = [o for o in objs if o.type == "MESH"]
    if not meshes:
        raise ValueError("normalize: no mesh objects in objs")
    unit = bpy.context.scene.unit_settings.scale_length  # applied so 1 unit = 1 m
    for o in meshes:
        o.data = o.data.copy()  # break sharing so each mesh can be transformed
    bpy.context.view_layer.update()
    for o in meshes:
        o.data.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = Matrix.Identity(4)
    bpy.context.scene.unit_settings.scale_length = 1.0
    lo, hi = world_bbox(meshes)
    size = hi - lo
    turn = Matrix.Identity(4)
    if long_axis:
        cur, want = max(range(3), key=lambda i: size[i]), "XYZ".index(long_axis)
        if cur != want:  # swap the two axes: a quarter turn about the third
            third = 3 - cur - want
            turn = Matrix.Rotation(math.pi / 2, 4, "XYZ"[third])
            size = Vector(abs(c) for c in (turn.to_3x3() @ size))
    scale = unit
    if target_height_m and size.z > 1e-9:
        scale = target_height_m / size.z
    elif length_m and max(size) > 1e-9:
        scale = length_m / max(size)
    elif real_size_m:
        scale = min(t / s for t, s in zip(real_size_m, size, strict=True) if s > 1e-9)
    rot = Matrix.Rotation(_FORWARD_TO_NEG_Y[forward], 4, "Z")
    xf = Matrix.Scale(scale, 4) @ rot @ turn
    for o in meshes:
        o.data.transform(xf)
    lo, hi = world_bbox(meshes)
    cz = lo.z if origin == "bottom_center" else (lo.z + hi.z) / 2
    shift = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, cz))
    for o in meshes:
        o.data.transform(Matrix.Translation(-shift))
    for o in objs:
        if o.type == "EMPTY":
            bpy.data.objects.remove(o)
    objs[:] = meshes  # the removed empties are freed objects: touching them raises ReferenceError
    merged = merge_duplicate_materials()
    for o in meshes:
        for slot in o.material_slots:
            if slot.material:
                ensure_principled(slot.material)
    return {
        "no_uv": [o.name for o in meshes if not o.data.uv_layers],
        "materials_merged": merged,
        "objects": list(meshes),
    }


def _rgb_to_hsv(rgb: np.ndarray) -> np.ndarray:
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    mx, mn = rgb.max(-1), rgb.min(-1)
    d = mx - mn
    h = np.zeros_like(mx)
    nz = d > 1e-9
    rr = nz & (mx == r)
    gg = nz & (mx == g) & ~rr
    bb = nz & ~rr & ~gg
    h[rr] = ((g - b)[rr] / d[rr]) % 6
    h[gg] = (b - r)[gg] / d[gg] + 2
    h[bb] = (r - g)[bb] / d[bb] + 4
    s = np.where(mx > 1e-9, d / np.maximum(mx, 1e-9), 0)
    return np.stack([h / 6, s, mx], -1)


def _hsv_to_rgb(hsv: np.ndarray) -> np.ndarray:
    h, s, v = hsv[..., 0] % 1.0, hsv[..., 1], hsv[..., 2]
    k = (np.array([5, 3, 1]) + h[..., None] * 6) % 6
    return v[..., None] - v[..., None] * s[..., None] * np.clip(np.minimum(k, 4 - k), 0, 1)


def _socket_image(mat: bpy.types.Material, socket: str) -> bpy.types.Image | None:
    pr = ensure_principled(mat)
    link = pr.inputs[socket].links[0] if pr.inputs[socket].is_linked else None
    node = link.from_node if link else None
    while node is not None and node.type != "TEX_IMAGE":  # skip Mix/HSV nodes
        ins = [i.links[0].from_node for i in node.inputs if i.is_linked]
        node = ins[0] if ins else None
    return node.image if node else None


def retint(
    material: bpy.types.Material,
    hue_shift: float = 0.0,
    sat: float = 1.0,
    val: float = 1.0,
    bake: bool = True,
) -> None:
    """Recolor a material's base color: hue_shift in turns (-0.5..0.5), sat/val multipliers.

    bake=True rewrites a COPY of the base color image's pixels (named
    `<image>_tint`), which survives glTF export and later baking untouched.
    bake=False inserts a Hue/Saturation/Value node (reversible, but the glTF
    exporter drops it, so bake before export). With no texture, the flat Base
    Color value is tinted instead.
    """
    pr = ensure_principled(material)
    img = _socket_image(material, "Base Color")
    if img is None:
        c = list(pr.inputs["Base Color"].default_value)
        hsv = _rgb_to_hsv(np.array(c[:3]))
        hsv = np.array([hsv[0] + hue_shift, min(hsv[1] * sat, 1.0), hsv[2] * val])
        pr.inputs["Base Color"].default_value = (*_hsv_to_rgb(hsv).tolist(), c[3])
        return
    nt = material.node_tree
    if not bake:
        node = nt.nodes.new("ShaderNodeHueSaturation")
        node.inputs["Hue"].default_value = (0.5 + hue_shift) % 1.0
        node.inputs["Saturation"].default_value = sat
        node.inputs["Value"].default_value = val
        link = pr.inputs["Base Color"].links[0]
        nt.links.new(link.from_socket, node.inputs["Color"])
        nt.links.new(node.outputs["Color"], pr.inputs["Base Color"])
        return
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(-1, 4)
    hsv = _rgb_to_hsv(px[:, :3])
    hsv[:, 0] += hue_shift
    hsv[:, 1] = np.clip(hsv[:, 1] * sat, 0, 1)
    hsv[:, 2] *= val
    px[:, :3] = np.clip(_hsv_to_rgb(hsv), 0, 1)
    new = bpy.data.images.new(img.name + "_tint", w, h, alpha=True)
    new.colorspace_settings.name = img.colorspace_settings.name
    new.pixels.foreach_set(px.reshape(-1))
    new.pack()
    for n in nt.nodes:
        if n.type == "TEX_IMAGE" and n.image == img:
            n.image = new


def swap_texture(material: bpy.types.Material, slot: str, path: str | Path) -> None:
    """Replace (or add) the image feeding `slot`: base_color/roughness/metallic/normal."""
    if slot not in _SLOT_SOCKET:
        raise ValueError(f"slot must be one of {sorted(_SLOT_SOCKET)}")
    pr = ensure_principled(material)
    nt = material.node_tree
    sock = pr.inputs[_SLOT_SOCKET[slot]]
    img = bpy.data.images.load(str(path), check_existing=True)
    if slot != "base_color":
        img.colorspace_settings.name = "Non-Color"
    node = None
    if sock.is_linked:
        node = sock.links[0].from_node
        if node.type == "NORMAL_MAP":
            node = node.inputs["Color"].links[0].from_node if node.inputs["Color"].is_linked else None
    if node is not None and node.type == "TEX_IMAGE":
        node.image = img
        return
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = img
    if slot == "normal":
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tex.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], sock)
    else:
        nt.links.new(tex.outputs["Color"], sock)


def set_clearcoat(material: bpy.types.Material, weight: float = 1.0, roughness: float = 0.05) -> None:
    """Add a clear coat (car paint, lacquer): Principled Coat Weight/Roughness.

    The glTF exporter writes it as KHR_materials_clearcoat. The optimizer's bake
    does not carry it (it re-bakes to base/normal/ORM), so pass
    ``optimize_to_budget(clearcoat=(weight, roughness))`` (CLI ``--clearcoat W R``)
    instead of calling this before optimizing.
    """
    if not (0.0 <= weight <= 1.0 and 0.0 <= roughness <= 1.0):
        raise ValueError("weight and roughness must be in 0..1")
    pr = ensure_principled(material)
    pr.inputs["Coat Weight"].default_value = weight
    pr.inputs["Coat Roughness"].default_value = roughness


def dark_face_mask(obj: bpy.types.Object, max_value: float = 0.15, max_saturation: float = 0.4) -> np.ndarray:
    """Boolean mask over polygons whose base color (texture at the face's UV center, else flat) is dark and gray.

    Heuristic for glass painted into a single-material model's texture. It also
    catches tires, black trim, grilles and dark interiors, so look at a render of
    the mask (or intersect it with a height range) before trusting it. Values are
    the texture's stored sRGB numbers, not linear.
    """
    me = obj.data
    npoly = len(me.polygons)
    mat = obj.material_slots[0].material if obj.material_slots else None
    img = _socket_image(mat, "Base Color") if mat else None
    if img is not None and max(img.size) > 4096:
        raise ValueError(f"base color image is {img.size[0]}x{img.size[1]}: shrink it to 4096 px or less first (memory)")
    if img is None or not me.uv_layers or img.size[0] == 0:
        pr = ensure_principled(mat) if mat else None
        rgb = np.array(pr.inputs["Base Color"].default_value[:3]) if pr else np.ones(3)
        hsv = _rgb_to_hsv(rgb[None])[0]
        return np.full(npoly, bool(hsv[2] <= max_value and hsv[1] <= max_saturation))
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    uv = np.empty(len(me.loops) * 2, dtype=np.float32)
    me.uv_layers.active.uv.foreach_get("vector", uv)
    uv = uv.reshape(-1, 2)
    start = np.empty(npoly, dtype=np.int64)
    total = np.empty(npoly, dtype=np.int64)
    me.polygons.foreach_get("loop_start", start)
    me.polygons.foreach_get("loop_total", total)
    ctr = np.add.reduceat(uv, start) / total[:, None]
    x = np.clip((ctr[:, 0] % 1.0 * w).astype(np.int64), 0, w - 1)
    y = np.clip((ctr[:, 1] % 1.0 * h).astype(np.int64), 0, h - 1)
    hsv = _rgb_to_hsv(px[y, x, :3])
    return (hsv[:, 2] <= max_value) & (hsv[:, 1] <= max_saturation)


def split_material_by_faces(obj: bpy.types.Object, select: object, new_material: bpy.types.Material) -> int:
    """Give some faces of ``obj`` their own material (glass or lights on a one-material car).

    ``select`` is a boolean sequence with one entry per polygon (see
    ``dark_face_mask``) or a callable taking a ``MeshPolygon`` and returning bool.
    Returns the number of faces reassigned. The new material is appended as a slot
    when ``obj`` does not already have it. Set glass up (Transmission or Alpha < 0.9)
    before optimizing so the optimizer keeps it out of the baked atlas.
    """
    if obj.mode != "OBJECT":
        raise ValueError("split_material_by_faces needs Object mode (edit-mode changes are not in the mesh data yet)")
    me = obj.data
    if callable(select):
        mask = np.array([bool(select(p)) for p in me.polygons], dtype=bool)
    else:
        mask = np.asarray(select, dtype=bool)
    if mask.shape != (len(me.polygons),):
        raise ValueError(f"mask has {mask.size} entries for {len(me.polygons)} polygons")
    if new_material.name not in [m.name for m in me.materials if m]:
        me.materials.append(new_material)
    idx = next(i for i, m in enumerate(me.materials) if m is new_material)
    cur = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("material_index", cur)
    cur[mask] = idx
    me.polygons.foreach_set("material_index", cur)
    me.update()
    return int(mask.sum())


def snap(obj_group: list[bpy.types.Object], target: list[bpy.types.Object], face: str = "top", gap: float = 0.0) -> None:
    """Move `obj_group` so its bounding box touches a face of `target`'s box.

    face: top/bottom (Z), left/right (-X/+X), front/back (-Y/+Y). The group is
    centered on the target in the other two axes.
    """
    t_lo, t_hi = world_bbox(target)
    g_lo, g_hi = world_bbox(obj_group)
    axis, sign = {
        "top": (2, 1), "bottom": (2, -1), "right": (0, 1), "left": (0, -1), "back": (1, 1), "front": (1, -1),
    }[face]
    d = Vector((0.0, 0.0, 0.0))
    for i in range(3):
        d[i] = (t_lo[i] + t_hi[i]) / 2 - (g_lo[i] + g_hi[i]) / 2
    d[axis] = (t_hi[axis] + gap - g_lo[axis]) if sign > 0 else (t_lo[axis] - gap - g_hi[axis])
    for o in obj_group:
        o.location += d


def socket(name: str, location: tuple[float, float, float]) -> bpy.types.Object:
    """Create a plain-axes empty used as a placement socket."""
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "PLAIN_AXES"
    e.location = location
    bpy.context.scene.collection.objects.link(e)
    return e


def join_kit(
    parts: list[tuple[list[bpy.types.Object], bpy.types.Object | str]],
    join: bool = False,
) -> list[bpy.types.Object]:
    """Place each part group on "ground" (base at z=0) or on a socket empty.

    A group is positioned so its bottom-center lands on the socket. With
    join=True the meshes are merged into one object (materials stay as slots).
    """
    placed: list[bpy.types.Object] = []
    for group, where in parts:
        lo, hi = world_bbox(group)
        base = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
        dest = Vector((base.x, base.y, 0.0)) if where == "ground" else where.matrix_world.translation
        for o in group:
            o.location += dest - base
        placed += group
    meshes = [o for o in placed if o.type == "MESH"]
    if join and len(meshes) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in meshes:
            o.select_set(True)
        bpy.context.view_layer.objects.active = meshes[0]
        bpy.ops.object.join()
        return [bpy.context.view_layer.objects.active]
    return placed


def report(objs: list[bpy.types.Object]) -> dict[str, object]:
    """Numbers the bake/QA tools care about; also printed as JSON by the CLI."""
    meshes = [o for o in objs if o.type == "MESH" and o.name in bpy.data.objects]
    lo, hi = world_bbox(meshes)
    mats = {s.material for o in meshes for s in o.material_slots if s.material}
    images = {
        n.image for m in mats if m.node_tree for n in m.node_tree.nodes if n.type == "TEX_IMAGE" and n.image
    }
    return {
        "triangles": sum(max(len(p.vertices) - 2, 0) for o in meshes for p in o.data.polygons),
        "objects": len(meshes),
        "materials": sorted(m.name for m in mats),
        "draw_calls_est": sum(len(o.material_slots) or 1 for o in meshes),
        "textures": {i.name: list(i.size) for i in images},
        "bbox_m": [round(v, 4) for v in (hi - lo)],
        "min_z": round(lo.z, 4),
        "no_uv": [o.name for o in meshes if not o.data.uv_layers],
        "unapplied_scale": [o.name for o in meshes if tuple(round(s, 4) for s in o.scale) != (1.0, 1.0, 1.0)],
    }


def render_preview(png: str | Path, objs: list[bpy.types.Object], w: int = 480, h: int = 360) -> None:
    """Cycles CPU preview: sun, ground disc, 3/4 camera auto-framed on `objs`."""
    sc = bpy.context.scene
    lo, hi = world_bbox([o for o in objs if o.type == "MESH"])
    ctr, rad = (lo + hi) / 2, max((hi - lo).length, 0.1)
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=rad * 3, segments=32)
    ground = bpy.data.meshes.new("preview_ground")
    bm.to_mesh(ground)
    bm.free()
    gob = bpy.data.objects.new("preview_ground", ground)
    gob.location.z = lo.z
    sc.collection.objects.link(gob)
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 4.0
    sun.rotation_euler = (math.radians(50), 0, math.radians(35))
    sc.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    sc.collection.objects.link(cam)
    cam.location = ctr + Vector((rad * 1.1, -rad * 1.5, rad * 0.8))
    cam.rotation_euler = (ctr - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sc.world = sc.world or bpy.data.worlds.new("w")
    sc.world.use_nodes = True
    sc.world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.65, 0.8, 1)
    sc.render.engine = "CYCLES"
    sc.cycles.samples = 24
    sc.cycles.use_denoising = False
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.render.filepath = str(png)
    bpy.ops.render.render(write_still=True)


def _cli(argv: list[str]) -> None:
    import argparse

    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", required=True)
    ap.add_argument("--height", type=float)
    ap.add_argument("--hue", type=float, default=0.0)
    ap.add_argument("--sat", type=float, default=1.0)
    ap.add_argument("--val", type=float, default=1.0)
    ap.add_argument("--png")
    ap.add_argument("--glb")
    a = ap.parse_args(argv)
    clean_scene()
    objs = import_asset(a.src)
    issues = normalize(objs, target_height_m=a.height)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    if a.hue or a.sat != 1.0 or a.val != 1.0:
        for m in {s.material for o in meshes for s in o.material_slots if s.material}:
            retint(m, a.hue, a.sat, a.val)
    print("KITBASH_REPORT " + json.dumps({"issues": issues, **report(meshes)}))
    if a.glb:
        bpy.ops.export_scene.gltf(filepath=a.glb, export_format="GLB", use_selection=False)
    if a.png:  # last: adds a ground disc, sun and camera to the scene
        render_preview(a.png, meshes)


if __name__ == "__main__":
    _cli(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
