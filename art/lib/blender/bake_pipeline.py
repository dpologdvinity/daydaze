"""High-poly to low-poly texture bake for Blender 5.3 (headless, CPU Cycles).

Entry point: ``bake_high_to_low(high_objs, low_obj, size, out_dir, maps=...)``.

What it does, in order:
  1. Cycles on CPU (max 3 threads, fixed seed, no denoise) so it is headless-safe
     and deterministic.
  2. Selected-to-active bakes with a ray cage (extrusion + max ray distance,
     scaled from the bounding box unless given): tangent-space NORMAL (OpenGL,
     +Y up, what glTF wants) and AO from the high-poly shape.
  3. Base color, roughness, metallic and emission come from the high-poly
     Principled materials through the "emission trick": each input is routed
     into a temporary Emission shader and baked with the EMIT pass, then the
     material is restored. A DIFFUSE bake would be black for a fully metallic
     material; EMIT avoids that, so metallic never has to be zeroed.
  4. Every bake uses a float, Non-Color target image; pixels are read back with
     numpy and written by us as PNG (16-bit for normal/ORM, sRGB-encoded for
     base/emit), so Blender's view transform never touches the data.
  5. ORM is packed R=AO, G=roughness, B=metallic (glTF standard).
  6. The low-poly gets one plain Principled material built from the PNGs
     (single atlas: the low mesh's UVs must not overlap, one material).

Run inside Blender; ``bpy`` is not importable elsewhere.
"""

from __future__ import annotations

import contextlib
import os
import struct
import zlib
from collections.abc import Callable, Iterator, Sequence
from typing import Any

import bpy
import numpy as np

# 3 threads: other agents share the CPU.
MAX_THREADS = 3


# --------------------------------------------------------------------------
# PNG writing (16-bit capable, independent of Blender's color management)
# --------------------------------------------------------------------------
def _srgb_encode(lin: np.ndarray) -> np.ndarray:
    """Linear 0..1 to sRGB-encoded 0..1 (alpha must be handled by the caller)."""
    lin = np.clip(lin, 0.0, 1.0)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)


def write_png(path: str, rgba: np.ndarray, bits: int = 16) -> None:
    """Write an HxWx4 float array (0..1, row 0 = bottom like Blender) as RGBA PNG."""
    h, w, _ = rgba.shape
    top_down = np.flipud(np.clip(rgba, 0.0, 1.0))
    if bits == 16:
        raw = np.rint(top_down * 65535.0).astype(">u2").tobytes()
    else:
        raw = np.rint(top_down * 255.0).astype(np.uint8).tobytes()
    bpp = 8 if bits == 16 else 4
    rows = b"".join(b"\x00" + raw[y * w * bpp : (y + 1) * w * bpp] for y in range(h))

    def chunk(tag: bytes, data: bytes) -> bytes:
        body = tag + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body))

    ihdr = struct.pack(">IIBBBBB", w, h, bits, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(rows, 6)) + chunk(b"IEND", b"")
    with open(path, "wb") as fh:
        fh.write(png)


# --------------------------------------------------------------------------
# Scene / bake plumbing
# --------------------------------------------------------------------------
def _configure_cycles(scene: Any, samples: int) -> None:
    """Set Cycles to CPU with the given samples and denoising off (denoising smears baked maps)."""
    scene.render.engine = "CYCLES"
    cy = scene.cycles
    cy.device = "CPU"
    cy.samples = samples
    cy.use_denoising = False
    cy.use_adaptive_sampling = False
    cy.seed = 0
    scene.render.threads_mode = "FIXED"
    scene.render.threads = MAX_THREADS


def _bbox_diagonal(objs: Sequence[Any]) -> float:
    """World-space diagonal of all objects' bounding boxes, in scene units."""
    from mathutils import Vector

    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p[i] for p in pts) for i in range(3)))
    hi = Vector((max(p[i] for p in pts) for i in range(3)))
    return (hi - lo).length


def _new_float_image(name: str, size: int, color: Sequence[float]) -> Any:
    """Float, Non-Color target image filled with ``color`` (RGBA)."""
    img = bpy.data.images.new(name, size, size, alpha=True, float_buffer=True)
    img.colorspace_settings.name = "Non-Color"
    img.generated_color = tuple(color)
    img.generated_type = "BLANK"
    img.generated_width = img.generated_height = size
    return img


def ray_miss_fraction(highs: Sequence[Any], low: Any, extrusion: float, max_ray: float, samples: int = 4000) -> float:
    """Fraction of sample points on `low` whose inward ray hits no high-poly surface (a stand-in for the bake's rays).

    Points are random barycentric spots on random low triangles (so sparse faces that drift away from a displaced
    high show up, which face centers alone would miss). Each ray starts `extrusion` above the face and runs
    `max_ray` inward, like the bake's ray cage. Deterministic (fixed seed).
    """
    import random

    from mathutils.bvhtree import BVHTree

    dg = bpy.context.evaluated_depsgraph_get()
    trees = [(BVHTree.FromObject(o, dg), o.matrix_world.inverted()) for o in highs]  # one tree per high, in its local space
    lme = low.evaluated_get(dg).to_mesh()
    lme.calc_loop_triangles()
    ltris = list(lme.loop_triangles)
    if not ltris:
        low.evaluated_get(dg).to_mesh_clear()
        raise ValueError(f"low-poly {low.name!r} has no faces to bake onto")
    rng, miss = random.Random(0), 0
    n = min(samples, max(1, len(ltris) * 8))
    for _ in range(n):
        t = rng.choice(ltris)
        a, b = rng.random(), rng.random()
        if a + b > 1:
            a, b = 1 - a, 1 - b
        p0, p1, p2 = (low.matrix_world @ lme.vertices[i].co for i in t.vertices)
        pt = p0 + (p1 - p0) * a + (p2 - p0) * b
        nrm = (low.matrix_world.to_3x3() @ t.normal).normalized()
        o0 = pt + nrm * extrusion
        o1 = o0 - nrm * (extrusion + max_ray)
        hit = False
        for tree, inv in trees:
            lo, lend = inv @ o0, inv @ o1
            d = lend - lo
            hit = hit or tree.ray_cast(lo, d.normalized(), d.length)[0] is not None
        miss += not hit
    low.evaluated_get(dg).to_mesh_clear()
    return miss / n


def warn_on_ray_misses(highs: Sequence[Any], low: Any, extrusion: float, max_ray: float, limit: float = 0.02) -> float:
    """Print a warning with a suggested fix when more than `limit` of the bake rays miss; returns the miss fraction.

    Typical cause: the low mesh is too sparse where the high is bent or displaced (a seat waterfall), so its flat
    faces drift past `max_ray_distance`; misses bake as dark bands. Subdivide the low there, or raise
    `extrusion` / `max_ray_distance`.
    """
    frac = ray_miss_fraction(highs, low, extrusion, max_ray)
    if frac > limit:
        print(f"[bake] WARNING: {frac:.0%} of sampled rays miss the high-poly (extrusion {extrusion:.4g}, max ray {max_ray:.4g}); "
              f"expect dark bands in the maps. Subdivide the low-poly where the high bends, or try extrusion "
              f"{extrusion * 2:.4g} / max_ray_distance {max_ray * 2:.4g}.", flush=True)
    return frac


def _read(img: Any) -> np.ndarray:
    """Pixels of an image as an (h, w, 4) float32 array."""
    w, h = img.size
    buf = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(buf)
    return buf.reshape(h, w, 4)


def _ensure_material(low: Any, name: str) -> Any:
    """Give ``low`` exactly one fresh node material (atlas workflow)."""
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    low.data.materials.clear()
    low.data.materials.append(mat)
    return mat


def _do_bake(
    scene: Any,
    low: Any,
    highs: Sequence[Any],
    node_tree: Any,
    img: Any,
    bake_type: str,
    *,
    extrusion: float,
    max_ray: float,
    margin: int,
    normal: bool = False,
) -> None:
    """Run one selected-to-active bake of ``bake_type`` into ``img``."""
    node = node_tree.nodes.new("ShaderNodeTexImage")
    node.image = img
    node.select = True
    node_tree.nodes.active = node  # the bake writes to the ACTIVE image node
    b = scene.render.bake
    b.target = "IMAGE_TEXTURES"
    b.use_selected_to_active = True
    b.use_cage = False
    b.cage_extrusion = extrusion
    b.max_ray_distance = max_ray
    b.margin = margin
    b.margin_type = "EXTEND"
    b.use_clear = False  # image is pre-filled with the neutral value
    if normal:
        b.normal_space = "TANGENT"
        b.normal_r, b.normal_g, b.normal_b = "POS_X", "POS_Y", "POS_Z"
    vl = bpy.context.view_layer
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for h in highs:
        h.select_set(True)
    low.select_set(True)
    vl.objects.active = low
    # temp_override keeps this working when no window/area exists (background).
    try:
        with bpy.context.temp_override(
            scene=scene, view_layer=vl, active_object=low, selected_objects=list(highs) + [low]
        ):
            bpy.ops.object.bake(type=bake_type)
    finally:
        node_tree.nodes.remove(node)  # never leave the temp image node behind


@contextlib.contextmanager
def _emission_override(highs: Sequence[Any], input_name: str) -> Iterator[None]:
    """Route a Principled input into an Emission shader on every high material.

    Restores the original Surface link and deletes the temp node on exit, even
    on error. Linked inputs (textures, procedurals) are followed; unlinked
    inputs use the socket's default value.
    """
    saved: list[tuple[Any, Any, Any, Any]] = []  # (tree, output, orig from_socket, emission node)
    seen: set[str] = set()
    try:
        for o in highs:
            for slot in o.material_slots:
                mat = slot.material
                if mat is None or mat.name in seen or not mat.use_nodes:
                    continue
                seen.add(mat.name)
                nt = mat.node_tree
                out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
                bsdf = next((n for n in nt.nodes if n.type == "BSDF_PRINCIPLED"), None)
                if out is None or bsdf is None:
                    raise ValueError(f"material {mat.name!r} needs a Principled BSDF + Material Output")
                orig = out.inputs["Surface"].links[0].from_socket if out.inputs["Surface"].is_linked else None
                src = bsdf.inputs[input_name]
                em = nt.nodes.new("ShaderNodeEmission")
                if src.is_linked:
                    nt.links.new(src.links[0].from_socket, em.inputs["Color"])
                elif src.type == "VALUE":
                    v = src.default_value
                    em.inputs["Color"].default_value = (v, v, v, 1.0)
                else:
                    em.inputs["Color"].default_value = tuple(src.default_value)
                if input_name == "Emission Color":
                    # Strength stays out of the map (8-bit PNG would clip a glow above 1): the color is baked at 1.0 and the
                    # strength rides on the low material (see ``_emission_strength``).
                    em.inputs["Strength"].default_value = 1.0
                nt.links.new(em.outputs["Emission"], out.inputs["Surface"])
                saved.append((nt, out, orig, em))
        yield
    finally:
        for nt, out, orig, em in saved:
            nt.nodes.remove(em)
            if orig is not None:
                nt.links.new(orig, out.inputs["Surface"])


def _has_emission(highs: Sequence[Any]) -> bool:
    """True when any high-poly material has a non-black emission, so the bake needs an emission pass."""
    for o in highs:
        for slot in o.material_slots:
            mat = slot.material
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat and mat.use_nodes else None
            if bsdf is None:
                continue
            ec, es = bsdf.inputs["Emission Color"], bsdf.inputs["Emission Strength"]
            if es.is_linked or (es.default_value > 0 and (ec.is_linked or max(ec.default_value[:3]) > 0)):
                return True
    return False


def _emission_strength(highs: Sequence[Any]) -> float:
    """Largest unlinked Emission Strength of the emissive Principled materials (1.0 when linked or none)."""
    best = 0.0
    for o in highs:
        for slot in o.material_slots:
            mat = slot.material
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None) if mat and mat.use_nodes else None
            if bsdf is not None and not bsdf.inputs["Emission Strength"].is_linked:
                ec = bsdf.inputs["Emission Color"]
                if ec.is_linked or max(ec.default_value[:3]) > 0:
                    best = max(best, float(bsdf.inputs["Emission Strength"].default_value))
    return best if best > 0 else 1.0


# --------------------------------------------------------------------------
# Low-poly material
# --------------------------------------------------------------------------
def _load(path: str, colorspace: str) -> Any:
    """Load an image, tag its colorspace and pack it into the .blend so export can encode it."""
    img = bpy.data.images.load(path, check_existing=False)
    img.colorspace_settings.name = colorspace
    img.pack()  # survive save/reload and let the exporter encode it
    return img


def wire_orm(nt: Any, bsdf: Any, image: Any) -> None:
    """Feed ``bsdf`` from one ORM image (R=AO, G=roughness, B=metallic, glTF standard).

    Roughness and metallic come through a Separate Color node; AO goes to the "Occlusion" input of the
    "glTF Material Output" group, which is where the glTF exporter reads it. ``image`` should be Non-Color.
    """
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = image
    n.location = (-700, -500)
    sep = nt.nodes.new("ShaderNodeSeparateColor")
    nt.links.new(n.outputs["Color"], sep.inputs["Color"])
    nt.links.new(sep.outputs["Green"], bsdf.inputs["Roughness"])
    nt.links.new(sep.outputs["Blue"], bsdf.inputs["Metallic"])
    grp = bpy.data.node_groups.get("glTF Material Output") or bpy.data.node_groups.new("glTF Material Output", "ShaderNodeTree")
    if "Occlusion" not in [i.name for i in grp.interface.items_tree]:
        grp.interface.new_socket("Occlusion", socket_type="NodeSocketFloat", in_out="INPUT")
    # reuse an existing glTF Material Output node: a second one would leave the exporter reading the stale first (AO lost)
    g = next((n for n in nt.nodes if n.type == "GROUP" and "Occlusion" in n.inputs), None)
    if g is None:
        g = nt.nodes.new("ShaderNodeGroup")
        g.node_tree = grp
    for lk in list(g.inputs["Occlusion"].links):
        nt.links.remove(lk)
    nt.links.new(sep.outputs["Red"], g.inputs["Occlusion"])


def build_low_material(
    mat: Any,
    paths: dict[str, str],
    *,
    alpha: str = "OPAQUE",
    alpha_cutoff: float = 0.5,
    emit_strength: float = 1.0,
) -> None:
    """Rebuild ``mat`` as a plain Principled BSDF fed by the baked PNGs.

    ``paths`` may hold base / normal / orm / emit. ``alpha``: OPAQUE, MASK
    (base texture alpha > cutoff through a Math node, which the glTF exporter
    emits as alphaMode MASK + alphaCutoff) or BLEND (alpha wired straight in).
    """
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    bsdf.inputs["Roughness"].default_value = 1.0
    bsdf.inputs["Metallic"].default_value = 1.0  # exporter multiplies by the ORM texture

    def tex(key: str, cs: str, x: float, y: float) -> Any:
        n = nt.nodes.new("ShaderNodeTexImage")
        n.image = _load(paths[key], cs)
        n.location = (x, y)
        return n

    if "base" in paths:
        base = tex("base", "sRGB", -700, 300)
        nt.links.new(base.outputs["Color"], bsdf.inputs["Base Color"])
        if alpha == "BLEND":
            nt.links.new(base.outputs["Alpha"], bsdf.inputs["Alpha"])
        elif alpha == "MASK":
            gt = nt.nodes.new("ShaderNodeMath")
            gt.operation = "GREATER_THAN"
            gt.inputs[1].default_value = alpha_cutoff
            nt.links.new(base.outputs["Alpha"], gt.inputs[0])
            nt.links.new(gt.outputs["Value"], bsdf.inputs["Alpha"])
    if "normal" in paths:
        nrm = tex("normal", "Non-Color", -700, -100)
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nm.space = "TANGENT"
        nt.links.new(nrm.outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    if "orm" in paths:
        wire_orm(nt, bsdf, _load(paths["orm"], "Non-Color"))
    if "emit" in paths:
        em = tex("emit", "sRGB", -700, -900)
        nt.links.new(em.outputs["Color"], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = emit_strength  # above 1: KHR_materials_emissive_strength


# --------------------------------------------------------------------------
# UVs and shading helpers for the low-poly
# --------------------------------------------------------------------------
def auto_uv(low_obj: Any, angle_limit: float = 1.15, island_margin: float = 0.003) -> None:
    """Smart-project UV unwrap of ``low_obj`` (non-overlapping islands, one atlas).

    Edit-mode operators fail their poll inside ``temp_override`` ("context is
    incorrect"), so this sets the active object through the view layer and
    uses plain ``mode_set``. Always returns to object mode.
    """
    view_layer = bpy.context.view_layer
    for o in view_layer.objects:
        o.select_set(False)
    low_obj.select_set(True)
    view_layer.objects.active = low_obj
    bpy.ops.object.mode_set(mode="EDIT")
    try:
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=angle_limit, island_margin=island_margin)
    finally:
        bpy.ops.object.mode_set(mode="OBJECT")


def smooth_by_angle(obj: Any, angle: float = 0.5236) -> None:
    """Smooth-shade ``obj`` but keep edges sharper than ``angle`` radians (30 deg) hard.

    Bevelled low-poly with per-polygon smooth shading reads as chamfered
    facets; this is the data-API form of Blender's "Smooth by Angle".
    """
    import bmesh

    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) == 2 and e.calc_face_angle(0.0) > angle)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


# --------------------------------------------------------------------------
# Public API
# --------------------------------------------------------------------------
def default_ao_samples(high_tris: int, size: int) -> int:
    """AO samples that keep a bake tractable: 24 for dense highs or 2k maps, up to 64 for small jobs."""
    if high_tris > 20_000 or size >= 2048:
        return 24
    return 32 if high_tris > 5_000 else 64


def estimate_minutes(high_tris: int, size: int, ao_samples: int) -> tuple[float, float]:
    """(idle, loaded) rough wall minutes for a full bake; fitted to measured 1k/2k bakes, within about 2x."""
    s2 = (size / 1024) ** 2
    loaded = 2.0 * s2 + 0.35 * s2 * (ao_samples / 24) * (1 + high_tris / 50_000)
    return loaded / 4, loaded


def bake_high_to_low(
    high_objs: Sequence[Any],
    low_obj: Any,
    size: int,
    out_dir: str,
    maps: Sequence[str] = ("base", "normal", "orm", "emit"),
    *,
    name: str | None = None,
    extrusion: float | None = None,
    max_ray_distance: float | None = None,
    margin: int | None = None,
    ao_samples: int | None = None,
    alpha: str = "OPAQUE",
    warn_ray_miss: bool = True,
    edit_maps: Callable[[dict[str, np.ndarray]], dict[str, np.ndarray] | None] | None = None,
) -> dict[str, Any]:
    """Bake ``high_objs`` onto ``low_obj`` and give it a textured material.

    ``low_obj`` needs non-overlapping UVs (smart-projected by ``auto_uv`` if it has none); ``high_objs`` need Principled
    materials. ``maps`` picks from base, normal, orm, emit (emit is skipped
    when no high material emits). Returns ``{"paths": {...}, "stats":
    {"normal_std": float, ...}, "material": Material}``. PNGs are
    ``<out_dir>/<name>_{base,normal,orm,emit}.png``. ``alpha`` MASK/BLEND bakes the high
    materials' Alpha (alpha texture or constant) into the base map's A channel (emission trick), so alpha-cut
    cards keep their cut-out. ``warn_ray_miss=False`` skips the pre-bake ray-miss check
    (``stats["ray_miss_fraction"]`` is then absent).

    ``edit_maps(maps)`` is called once with the baked maps as float RGBA numpy arrays (h, w, 4, row 0 = bottom;
    keys among base, normal, orm, emit; base and emit already sRGB-encoded, normal, orm raw) after all bakes and
    before the PNGs are written. Edit the arrays in place or return a dict of replacements (same keys and shape), e.g. to
    classify texels by hue in ``base`` and set roughness in ``orm`` (food: tomato, cheese, patty) or to add a glow
    in ``emit``. An emissive high material also sets ``stats["emit_strength"]`` (its largest Emission Strength) and
    the low material's strength, so a strength above 1 exports KHR_materials_emissive_strength instead of being
    clipped into the 8-bit map.
    """
    if alpha not in ("OPAQUE", "MASK", "BLEND"):
        raise ValueError(f"alpha must be OPAQUE, MASK or BLEND, got {alpha!r}")
    if alpha != "OPAQUE" and "base" not in maps:
        raise ValueError("alpha MASK/BLEND is stored in the base map: add 'base' to maps")
    if not high_objs:
        raise ValueError("need at least one high-poly object")
    if low_obj.type != "MESH":
        raise ValueError(f"{low_obj.name!r} must be a mesh")
    if size < 64 or size & (size - 1):
        raise ValueError(f"size {size} must be a power of two (qa_glb rejects others); hero props: 1024 for base+normal+ORM")
    if not low_obj.data.uv_layers:
        auto_uv(low_obj)  # no UVs yet: smart project (author UVs yourself for hero assets)
    for o in high_objs:
        if not o.material_slots or any(s.material is None for s in o.material_slots):
            raise ValueError(f"high-poly {o.name!r} needs materials in every slot (Principled BSDF)")
    os.makedirs(out_dir, exist_ok=True)
    scene = bpy.context.scene
    name = name or low_obj.name
    diag = _bbox_diagonal([*high_objs, low_obj])
    extrusion = extrusion if extrusion is not None else 0.01 * diag
    max_ray = max_ray_distance if max_ray_distance is not None else 2.5 * extrusion
    margin = margin if margin is not None else max(4, size // 64)
    high_tris = sum(len(p.vertices) - 2 for o in high_objs for p in o.data.polygons)
    ao_samples = ao_samples if ao_samples is not None else default_ao_samples(high_tris, size)
    idle, loaded = estimate_minutes(high_tris, size, ao_samples)
    print(f"[bake] {name}: {high_tris} high tris, {size}px, AO {ao_samples} spp; rough estimate "
          f"{idle:.0f} min idle, {loaded:.0f} min under load (use 1024 while iterating)", flush=True)

    mat = _ensure_material(low_obj, f"MI_{name}")
    nt = mat.node_tree
    paths: dict[str, str] = {}
    maps_px: dict[str, tuple[np.ndarray, int]] = {}  # tag -> (pixels, PNG bits), written after the optional edit hook
    stats: dict[str, float] = {}
    if warn_ray_miss:
        stats["ray_miss_fraction"] = warn_on_ray_misses(high_objs, low_obj, extrusion, max_ray)
    kw = {"extrusion": extrusion, "max_ray": max_ray, "margin": margin}

    def emit_pass(input_name: str, tag: str, fill: Sequence[float]) -> np.ndarray:
        """Bake one Principled input via emission; returns linear RGBA."""
        _configure_cycles(scene, 4)
        img = _new_float_image(f"bake_{name}_{tag}", size, fill)
        with _emission_override(high_objs, input_name):
            _do_bake(scene, low_obj, high_objs, nt, img, "EMIT", **kw)
        px = _read(img)
        bpy.data.images.remove(img)
        return px

    unknown = set(maps) - {"base", "normal", "orm", "emit"}
    if unknown:
        raise ValueError(f"unknown maps {sorted(unknown)}")

    if "normal" in maps:
        _configure_cycles(scene, 4)
        img = _new_float_image(f"bake_{name}_n", size, (0.5, 0.5, 1.0, 1.0))
        _do_bake(scene, low_obj, high_objs, nt, img, "NORMAL", normal=True, **kw)
        px = _read(img)
        bpy.data.images.remove(img)
        px[..., 3] = 1.0
        stats["normal_std"] = float(px[..., :2].std())
        paths["normal"] = os.path.join(out_dir, f"{name}_normal.png")
        maps_px["normal"] = (px, 16)

    if "base" in maps:
        px = emit_pass("Base Color", "base", (0.0, 0.0, 0.0, 1.0))
        px[..., :3] = _srgb_encode(px[..., :3])
        if alpha == "OPAQUE":
            px[..., 3] = 1.0
        else:  # MASK/BLEND: bake the high materials' Alpha (texture alpha or constant) into the A channel
            px[..., 3] = np.clip(emit_pass("Alpha", "alpha", (0.0, 0.0, 0.0, 1.0))[..., 0], 0.0, 1.0)
            stats["alpha_mean"] = float(px[..., 3].mean())
        paths["base"] = os.path.join(out_dir, f"{name}_base.png")
        maps_px["base"] = (px, 8)

    if "orm" in maps:
        _configure_cycles(scene, ao_samples)
        img = _new_float_image(f"bake_{name}_ao", size, (1.0, 1.0, 1.0, 1.0))
        _do_bake(scene, low_obj, high_objs, nt, img, "AO", **kw)
        ao = _read(img)[..., 0]
        bpy.data.images.remove(img)
        rough = emit_pass("Roughness", "rough", (1.0, 1.0, 1.0, 1.0))[..., 0]
        metal = emit_pass("Metallic", "metal", (0.0, 0.0, 0.0, 1.0))[..., 0]
        orm = np.stack([ao, rough, metal, np.ones_like(ao)], axis=-1)
        stats.update(
            ao_min=float(ao.min()), ao_mean=float(ao.mean()),
            rough_mean=float(rough.mean()), metal_mean=float(metal.mean()),
        )
        paths["orm"] = os.path.join(out_dir, f"{name}_orm.png")
        maps_px["orm"] = (orm, 16)

    if "emit" in maps and _has_emission(high_objs):
        px = emit_pass("Emission Color", "emit", (0.0, 0.0, 0.0, 1.0))
        px[..., :3] = _srgb_encode(px[..., :3])
        px[..., 3] = 1.0
        paths["emit"] = os.path.join(out_dir, f"{name}_emit.png")
        maps_px["emit"] = (px, 8)
        stats["emit_strength"] = _emission_strength(high_objs)

    if edit_maps is not None:
        arrays = {k: v[0] for k, v in maps_px.items()}
        replaced = edit_maps(arrays)
        for k, arr in (replaced or arrays).items():
            if k not in maps_px or arr.shape != maps_px[k][0].shape:
                raise ValueError(f"edit_maps returned {k!r} with shape {getattr(arr, 'shape', None)}; expected keys {sorted(maps_px)} with unchanged shapes")
            maps_px[k] = (np.asarray(arr, dtype=np.float32), maps_px[k][1])
    for k, (arr, bits) in maps_px.items():
        write_png(paths[k], arr, bits)

    build_low_material(mat, paths, alpha=alpha, emit_strength=stats.get("emit_strength", 1.0))
    return {"paths": paths, "stats": stats, "material": mat}
