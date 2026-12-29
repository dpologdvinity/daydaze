"""Benchmark 13: a furnished living room assembled from earlier benchmark GLBs plus downloads.

Runs inside headless Blender 5.3 (CLI entry point, it starts with kitbash.clean_scene()):

    blender --background --factory-startup --python art/benchmark/room/build.py -- \
        --work /tmp/benchmark/room --out /tmp/benchmark/room/out [--tier draft|review|final] [--no-render]

Inputs (all paths come from `ASSETS` below; ship.py fetches and optimizes the downloads first):
  earlier GLBs   chair, plant, mug, watch, cat  (/tmp/benchmark/<task>/...)
  downloads      sofa, coffee table, bookshelf (Sketchfab CC0, optimized by optimize_model), floor lamp (Poly Pizza),
                 side table (Poly Haven), PBR sets for floor, wall and rug (ambientCG)
  built here     shell (floor, walls with window and door openings, ceiling, baseboards, frames), glass, light shaft
                 card, rug texture, books, cushions and picture frames (shared meshes -> EXT_mesh_gpu_instancing)

Coordinates: Blender Z up, room x -2.5..2.5 (5 m), y -2..2 (4 m), z 0..2.6. Window in the west wall, door in the
south wall. Writes `<out>/room.glb` (raw), `<out>/room.opt.glb` (gltf-transform optimized), renders and
`<out>/build_info.json`.
"""

from __future__ import annotations

import argparse
import json
import math
import os
import random
import subprocess
import sys
from typing import Any

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

LIB = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "lib", "blender"))
sys.path.insert(0, LIB)
import fast_preview  # noqa: E402
import kitbash  # noqa: E402
import lookdev  # noqa: E402
from recipes import paint_glass  # noqa: E402

# Room size in meters (x, y, z); the room is centered on the origin in x and y.
ROOM_X, ROOM_Y, ROOM_Z = 5.0, 4.0, 2.6
HX, HY = ROOM_X / 2, ROOM_Y / 2
# Wall thickness in meters (walls extend outward from the room volume).
WALL_T = 0.12
WIN = {"y": 0.4, "w": 1.7, "sill": 0.9, "head": 2.1}  # window in the west wall (x = -HX)
DOOR = {"x0": 1.15, "x1": 2.05, "head": 2.05}  # door opening in the south wall (y = -HY)
SUN_DIR = Vector((0.80, -0.20, -0.60)).normalized()  # direction the sunlight travels (from the west window)
# gltf-transform CLI version, pinned for repeatable output.
GLTF_TRANSFORM = "@gltf-transform/cli@4.5.1"

# asset id -> (path template, texture cap px). {work} is --work.
ASSETS: dict[str, tuple[str, int]] = {
    "sofa": ("{work}/opt/sofa/sofa.opt.glb", 1024),
    "ctable": ("{work}/opt/ctable/ctable.opt.glb", 512),
    "shelf": ("{work}/opt/shelf/shelf.opt.glb", 512),
    "lamp": ("{work}/lamp/8LiDIfXVLi.glb", 256),
    "desk": ("{work}/desk/WoodenTable_01_1k.gltf", 512),
    "side": ("{work}/desk2/WoodenTable_02_1k.gltf", 512),
    "chair": ("/tmp/benchmark/chair/work/chair.opt.glb", 512),
    "plant": ("/tmp/benchmark/plant/work/shipped/plant_lod0.opt.glb", 512),
    "mug": ("/tmp/benchmark/mug/ship/mug.opt.glb", 256),
    "watch": ("/tmp/benchmark/watch/ship1k/watch.opt.glb", 256),
    "cat": ("/tmp/benchmark/cat/ship/cat_static.opt.glb", 512),
}
# Material key -> (folder under --work, ambientCG asset id) for the floor, wall and rug weave.
PBR = {"floor": ("floor", "WoodFloor051"), "wall": ("wall", "PaintedPlaster017"), "rug": ("rug", "Fabric087")}


# ----------------------------------------------------------------------------- materials


def hex_rgb(h: str) -> tuple[float, float, float, float]:
    """'rrggbb' sRGB hex to a linear RGBA tuple."""
    c = [int(h[i : i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [(v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c]
    return (lin[0], lin[1], lin[2], 1.0)


def new_mat(name: str) -> bpy.types.Material:
    """New node material with a Principled BSDF."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m


def flat_material(name: str, color: str, rough: float = 0.6, metal: float = 0.0) -> bpy.types.Material:
    """Untextured Principled material (exports as factors only: no VRAM)."""
    m = new_mat(name)
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hex_rgb(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def load_image(path: str, srgb: bool, cap: int) -> bpy.types.Image:
    """Load an image, shrink it to `cap` px (square, POT sources) and pack it so the exporter embeds the pixels."""
    im = bpy.data.images.load(path)
    im.colorspace_settings.name = "sRGB" if srgb else "Non-Color"
    if max(im.size) > cap:
        im.scale(cap, cap)
    im.pack()
    return im


def tex_node(nt: bpy.types.NodeTree, im: bpy.types.Image) -> Any:
    """Image Texture node for `im`."""
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = im
    return n


def pbr_material(name: str, folder: str, asset: str, cap: int, work: str, normal: bool = True) -> bpy.types.Material:
    """ambientCG set (Color, NormalGL, Roughness) as a Principled material. The exporter packs roughness itself."""
    base = f"{work}/{folder}/{asset}_1K-JPG_"
    m = new_mat(name)
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    nt.links.new(tex_node(nt, load_image(base + "Color.jpg", True, cap)).outputs["Color"], b.inputs["Base Color"])
    if normal:  # painted plaster's normal map is nearly flat (R/G stdev 1.4 of 255) and fails qa_glb: skip it there
        nm = nt.nodes.new("ShaderNodeNormalMap")
        nt.links.new(tex_node(nt, load_image(base + "NormalGL.jpg", False, cap)).outputs["Color"], nm.inputs["Color"])
        nt.links.new(nm.outputs["Normal"], b.inputs["Normal"])
    nt.links.new(tex_node(nt, load_image(base + "Roughness.jpg", False, cap)).outputs["Color"], b.inputs["Roughness"])
    return m


def generated_image(name: str, rgba: np.ndarray, srgb: bool = True) -> bpy.types.Image:
    """Pack a float RGBA array (h, w, 4; values in the stored colorspace) as a Blender image."""
    h, w = rgba.shape[:2]
    im = bpy.data.images.new(name, w, h, alpha=True)
    return kitbash.set_image_pixels(im, rgba, "sRGB" if srgb else "Non-Color")  # colorspace BEFORE pixels


def rug_texture(work: str, cap: int) -> bpy.types.Image:
    """Unique-UV rug: fabric weave tiled and multiplied by a border, lattice and center field (numpy, no download)."""
    src = bpy.data.images.load(f"{work}/rug/Fabric087_1K-JPG_Color.jpg")
    a = np.array(src.pixels[:], dtype=np.float32).reshape(src.size[1], src.size[0], 4)[:, :, :3]
    lum = a.mean(axis=2, keepdims=True)
    weave = np.tile(lum / max(lum.mean(), 1e-4), (2, 2, 1))[:cap, :cap]  # weave detail around 1.0
    h = w = weave.shape[0]
    u, v = np.meshgrid(np.linspace(-1, 1, w), np.linspace(-1, 1, h))
    cream, rust, navy, ochre = (np.array(c) for c in ((0.86, 0.80, 0.68), (0.62, 0.27, 0.16), (0.12, 0.20, 0.30), (0.78, 0.55, 0.20)))
    d = np.maximum(np.abs(u), np.abs(v))  # square rings from the edge
    diamond = np.abs(u) * 0.8 + np.abs(v)  # lattice rings
    col = np.tile(cream, (h, w, 1))
    col[(d > 0.90)] = navy
    col[(d > 0.84) & (d <= 0.90)] = cream
    col[(d > 0.76) & (d <= 0.84)] = rust
    inner = d <= 0.76
    col[inner & (np.sin(diamond * 22) > 0.35)] = rust
    col[inner & (np.sin(diamond * 22) < -0.7)] = ochre
    col[inner & (diamond < 0.12)] = navy
    out = np.concatenate([np.clip(col * weave, 0, 1), np.ones((h, w, 1), np.float32)], axis=2)
    bpy.data.images.remove(src)
    return generated_image("rug_base", out)


def art_texture(cap: int) -> bpy.types.Image:
    """Abstract print for the picture frames: soft color blocks (own generation, no license)."""
    rnd = np.random.default_rng(7)
    n = 256
    img = np.ones((n, n, 3), np.float32) * np.array([0.93, 0.90, 0.84], np.float32)
    for _ in range(7):
        x0, y0 = rnd.integers(10, n - 60, 2)
        w, h = rnd.integers(40, 110, 2)
        c = rnd.choice([0, 1, 2, 3])
        img[y0 : y0 + h, x0 : x0 + w] = [(0.78, 0.38, 0.22), (0.18, 0.36, 0.42), (0.86, 0.68, 0.30), (0.30, 0.42, 0.28)][c]
    return generated_image("art_base", np.concatenate([img, np.ones((n, n, 1), np.float32)], axis=2))


def shaft_texture() -> bpy.types.Image:
    """4 x 64 warm-white strip with alpha fading along V (V=0 at the window, 1 at the floor), for the light shaft card."""
    ramp = np.linspace(0, 1, 64, dtype=np.float32)
    alpha = (0.05 * (1 - ramp) ** 2.0)[:, None].repeat(4, axis=1)
    rgba = np.zeros((64, 4, 4), np.float32)
    rgba[..., 0], rgba[..., 1], rgba[..., 2], rgba[..., 3] = 1.0, 0.93, 0.78, alpha
    return generated_image("shaft_alpha", rgba)


# ----------------------------------------------------------------------------- shell geometry


class Shell:
    """Accumulates axis-aligned boxes into one mesh per named object, with world-space box-projected UVs."""

    def __init__(self) -> None:
        """Start with no accumulated parts (each is a bmesh, material and roughness)."""
        self.parts: dict[str, tuple[bmesh.types.BMesh, bpy.types.Material, float]] = {}

    def box(self, obj: str, mat: bpy.types.Material, lo: tuple[float, float, float], hi: tuple[float, float, float],
            tile: float = 1.0, rot_deg: float = 0.0, pivot: tuple[float, float] = (0.0, 0.0)) -> None:
        """Add box lo..hi to object `obj` (created on first use); `tile` = meters per UV unit; optional turn about Z."""
        bm, _, _ = self.parts.setdefault(obj, (bmesh.new(), mat, tile))
        res = bmesh.ops.create_cube(bm, size=1.0)
        verts = res["verts"]
        c = [(lo[i] + hi[i]) / 2 for i in range(3)]
        s = [hi[i] - lo[i] for i in range(3)]
        for v in verts:
            v.co = Vector((v.co.x * s[0] + c[0], v.co.y * s[1] + c[1], v.co.z * s[2] + c[2]))
        faces = {f for v in verts for f in v.link_faces}
        uv = bm.loops.layers.uv.verify()
        for f in faces:  # box-project in the unrotated frame so planks and plaster stay aligned
            n = f.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for lp in f.loops:
                p = lp.vert.co
                a, b = [i for i in range(3) if i != ax]
                lp[uv].uv = (p[a] / tile, p[b] / tile)
        if rot_deg:
            rot = Matrix.Rotation(math.radians(rot_deg), 3, "Z")
            pv = Vector((pivot[0], pivot[1], 0.0))
            for v in verts:
                v.co = rot @ (v.co - pv) + pv

    def build(self, collection: bpy.types.Collection) -> dict[str, bpy.types.Object]:
        """Create the mesh objects (flat normals per face are kept: boxes)."""
        made = {}
        for name, (bm, mat, _) in self.parts.items():
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            me = bpy.data.meshes.new(name)
            bm.to_mesh(me)
            bm.free()
            me.materials.append(mat)
            o = bpy.data.objects.new(name, me)
            collection.objects.link(o)
            made[name] = o
        return made


def build_shell(mats: dict[str, bpy.types.Material], col: bpy.types.Collection) -> dict[str, bpy.types.Object]:
    """Floor, four walls with the window and door openings, ceiling, baseboards, window and door frames, glass, door leaf."""
    s = Shell()
    wl, wh = WIN["y"] - WIN["w"] / 2, WIN["y"] + WIN["w"] / 2
    T = WALL_T
    # floor (top at z = 0) and ceiling
    s.box("Floor", mats["floor"], (-HX - T, -HY - T, -0.06), (HX + T, HY + T, 0.0), tile=1.2)
    s.box("Ceiling", mats["ceiling"], (-HX - T, -HY - T, ROOM_Z), (HX + T, HY + T, ROOM_Z + 0.06), tile=1.2)
    W = mats["wall"]
    # north and east walls solid
    s.box("Walls", W, (-HX - T, HY, 0), (HX + T, HY + T, ROOM_Z), tile=1.2)
    s.box("Walls", W, (HX, -HY, 0), (HX + T, HY, ROOM_Z), tile=1.2)
    # west wall: below sill, above head, and the two piers beside the window
    s.box("Walls", W, (-HX - T, -HY, 0), (-HX, HY, WIN["sill"]), tile=1.2)
    s.box("Walls", W, (-HX - T, -HY, WIN["head"]), (-HX, HY, ROOM_Z), tile=1.2)
    s.box("Walls", W, (-HX - T, -HY, WIN["sill"]), (-HX, wl, WIN["head"]), tile=1.2)
    s.box("Walls", W, (-HX - T, wh, WIN["sill"]), (-HX, HY, WIN["head"]), tile=1.2)
    # south wall: left of the door, right of the door, above the door
    s.box("Walls", W, (-HX - T, -HY - T, 0), (DOOR["x0"], -HY, ROOM_Z), tile=1.2)
    s.box("Walls", W, (DOOR["x1"], -HY - T, 0), (HX + T, -HY, ROOM_Z), tile=1.2)
    s.box("Walls", W, (DOOR["x0"], -HY - T, DOOR["head"]), (DOOR["x1"], -HY, ROOM_Z), tile=1.2)
    # baseboards (painted wood), skipping the door opening
    P = mats["trim"]
    bh, bt = 0.11, 0.02
    s.box("Baseboards", P, (-HX, HY - bt, 0), (HX, HY, bh), tile=1.0)
    s.box("Baseboards", P, (HX - bt, -HY, 0), (HX, HY - bt, bh), tile=1.0)
    s.box("Baseboards", P, (-HX, -HY, 0), (-HX + bt, HY - bt, bh), tile=1.0)
    s.box("Baseboards", P, (-HX + bt, -HY, 0), (DOOR["x0"], -HY + bt, bh), tile=1.0)
    s.box("Baseboards", P, (DOOR["x1"], -HY, 0), (HX - bt, -HY + bt, bh), tile=1.0)
    # crown molding strip
    s.box("Baseboards", P, (-HX, HY - 0.03, ROOM_Z - 0.07), (HX, HY, ROOM_Z), tile=1.0)
    s.box("Baseboards", P, (-HX, -HY, ROOM_Z - 0.07), (HX, -HY + 0.03, ROOM_Z), tile=1.0)
    s.box("Baseboards", P, (-HX, -HY + 0.03, ROOM_Z - 0.07), (-HX + 0.03, HY - 0.03, ROOM_Z), tile=1.0)
    s.box("Baseboards", P, (HX - 0.03, -HY + 0.03, ROOM_Z - 0.07), (HX, HY - 0.03, ROOM_Z), tile=1.0)
    # door frame (jambs + head, inside face) and a leaf swung open 75 degrees about its hinge side
    d0, d1, fw = DOOR["x0"], DOOR["x1"], 0.07
    s.box("DoorFrame", P, (d0 - fw, -HY - 0.02, 0), (d0, -HY + 0.05, DOOR["head"] + fw), tile=1.0)
    s.box("DoorFrame", P, (d1, -HY - 0.02, 0), (d1 + fw, -HY + 0.05, DOOR["head"] + fw), tile=1.0)
    s.box("DoorFrame", P, (d0, -HY - 0.02, DOOR["head"]), (d1, -HY + 0.05, DOOR["head"] + fw), tile=1.0)
    s.box("DoorLeaf", mats["door"], (d0 + 0.005, -HY + 0.0, 0.0), (d1 - 0.005, -HY + 0.04, DOOR["head"] - 0.01), tile=1.0,
          rot_deg=-75.0, pivot=(d1 - 0.005, -HY + 0.02))
    # window frame, muntins, sill, glass
    fx0, fx1 = -HX, -HX + 0.07
    F = mats["trim"]
    s.box("WindowFrame", F, (fx0, wl - 0.05, WIN["sill"] - 0.0), (fx1, wh + 0.05, WIN["sill"] + 0.05), tile=1.0)
    s.box("WindowFrame", F, (fx0, wl - 0.05, WIN["head"] - 0.05), (fx1, wh + 0.05, WIN["head"]), tile=1.0)
    s.box("WindowFrame", F, (fx0, wl - 0.05, WIN["sill"]), (fx1, wl, WIN["head"]), tile=1.0)
    s.box("WindowFrame", F, (fx0, wh, WIN["sill"]), (fx1, wh + 0.05, WIN["head"]), tile=1.0)
    s.box("WindowFrame", F, (fx0 + 0.02, WIN["y"] - 0.015, WIN["sill"]), (fx0 + 0.05, WIN["y"] + 0.015, WIN["head"]), tile=1.0)
    zc = (WIN["sill"] + WIN["head"]) / 2
    s.box("WindowFrame", F, (fx0 + 0.02, wl, zc - 0.015), (fx0 + 0.05, wh, zc + 0.015), tile=1.0)
    s.box("WindowFrame", F, (fx0, wl - 0.07, WIN["sill"] - 0.04), (fx1 + 0.10, wh + 0.07, WIN["sill"]), tile=1.0)  # stool
    s.box("WindowGlass", mats["glass"], (fx0 + 0.03, wl, WIN["sill"] + 0.05), (fx0 + 0.036, wh, WIN["head"] - 0.05), tile=1.0)
    return s.build(col)


def build_shaft(col: bpy.types.Collection, mat: bpy.types.Material) -> bpy.types.Object:
    """Open frustum from the window rectangle to its sunlit footprint on the floor, UV V = distance along the ray."""
    wl, wh = WIN["y"] - WIN["w"] / 2, WIN["y"] + WIN["w"] / 2
    x = -HX + 0.04
    top = [Vector((x, wl, WIN["head"] - 0.05)), Vector((x, wh, WIN["head"] - 0.05)), Vector((x, wh, WIN["sill"] + 0.05)), Vector((x, wl, WIN["sill"] + 0.05))]
    foot = [p + SUN_DIR * (p.z / -SUN_DIR.z) for p in top]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    va = [bm.verts.new(p) for p in top]
    vb = [bm.verts.new(p + Vector((0, 0, 0.01))) for p in foot]
    for i in range(4):
        j = (i + 1) % 4
        f = bm.faces.new([va[i], va[j], vb[j], vb[i]])  # one winding; the material is double sided
        for lp, (u, v) in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1)), strict=True):
            lp[uv].uv = (u, v)  # V is rewritten from height below
    me = bpy.data.meshes.new("LightShaft")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new("LightShaft", me)
    col.objects.link(o)
    # V must be 0 at the window and 1 at the floor for BOTH windings: fix per vertex from height
    for poly in me.polygons:
        for li in poly.loop_indices:
            z = me.vertices[me.loops[li].vertex_index].co.z
            me.uv_layers.active.data[li].uv[1] = 1.0 - min(1.0, max(0.0, z / (WIN["head"] - 0.05)))
    return o


# ----------------------------------------------------------------------------- assets


def import_meshes(path: str, tex_cap: int) -> list[bpy.types.Object]:
    """Import a glTF, keep only mesh objects (detached from importer empties), shrink textures to `tex_cap`."""
    objs = kitbash.import_asset(path)
    meshes = [o for o in objs if o.type == "MESH"]
    for o in objs:
        if o.type != "MESH":
            bpy.data.objects.remove(o)
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.data.transform(mw)
        o.matrix_world = Matrix.Identity(4)
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == "TEX_IMAGE" and n.image and max(n.image.size) > tex_cap:
                        n.image.scale(tex_cap, tex_cap)
                        n.image.pack()
    return meshes


def place(meshes: list[bpy.types.Object], name: str, parent: bpy.types.Object, col: bpy.types.Collection,
          pos: tuple[float, float], z0: float = 0.0, rot_deg: float = 0.0, height: float | None = None,
          dims: tuple[float, float, float] | None = None, wall: str | None = None, gap: float = 0.02) -> tuple[bpy.types.Object, Vector]:
    """Center `meshes` on a new Empty `name` (bbox bottom center at the origin), scale, then put it at `pos`.

    `height` scales uniformly, `dims` = exact (x, y, z) size in meters (non-uniform). `wall` in N,S,E,W slides the
    empty so the rotated footprint sits `gap` away from that wall (pos then only gives the position ALONG the wall).
    Returns (empty, size after scale in the local frame)."""
    lo, hi = kitbash.world_bbox(meshes)
    size = hi - lo
    if dims:
        sc = Vector((dims[0] / size.x, dims[1] / size.y, dims[2] / size.z))
    else:
        k = (height / size.z) if height else 1.0
        sc = Vector((k, k, k))
    ctr = Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    m = Matrix.Diagonal((*sc, 1.0)) @ Matrix.Translation(-ctr)
    for o in meshes:
        o.data.transform(m)
        o.data.update()
    emp = bpy.data.objects.new(name, None)
    emp.empty_display_size = 0.2
    col.objects.link(emp)
    emp.parent = parent
    final = Vector((size.x * sc.x, size.y * sc.y, size.z * sc.z))
    r = math.radians(rot_deg)
    ex = abs(math.cos(r)) * final.x + abs(math.sin(r)) * final.y  # world footprint extents of the turned box
    ey = abs(math.sin(r)) * final.x + abs(math.cos(r)) * final.y
    x, y = pos
    if wall == "N":
        y = HY - ey / 2 - gap
    elif wall == "S":
        y = -HY + ey / 2 + gap
    elif wall == "E":
        x = HX - ex / 2 - gap
    elif wall == "W":
        x = -HX + ex / 2 + gap
    emp.location = (x, y, z0)
    emp.rotation_euler = (0, 0, r)
    for o in meshes:
        o.parent = emp
        col.objects.unlink(o) if o.name in col.objects else None
        col.objects.link(o)
    return emp, final


def rename(meshes: list[bpy.types.Object], base: str) -> None:
    """Give every mesh object a stable, readable name `<base>_<n>` (glTF node names)."""
    for i, o in enumerate(meshes):
        o.name = f"{base}_{i}"
        o.data.name = f"{base}_{i}_mesh"


def surfaces_z(obj: bpy.types.Object, min_area: float = 0.04) -> list[tuple[float, float, float, float, float]]:
    """Large upward-facing surfaces of `obj` in world space: (z, xmin, xmax, ymin, ymax), clustered by 2 cm height."""
    me = obj.data
    out: dict[int, list[float]] = {}
    for p in me.polygons:
        n = obj.matrix_world.to_3x3() @ p.normal
        if n.z < 0.95:
            continue
        pts = [obj.matrix_world @ me.vertices[i].co for i in p.vertices]
        key = round(pts[0].z * 50)
        e = out.setdefault(key, [pts[0].z, 1e9, -1e9, 1e9, -1e9, 0.0])
        for q in pts:
            e[1], e[2] = min(e[1], q.x), max(e[2], q.x)
            e[3], e[4] = min(e[3], q.y), max(e[4], q.y)
        e[5] += p.area
    return sorted((v[0], v[1], v[2], v[3], v[4]) for v in out.values() if v[5] >= min_area)


# ----------------------------------------------------------------------------- instanced sets


def linked_dups(root_name: str, parent: bpy.types.Object, col: bpy.types.Collection, base_mesh: bpy.types.Mesh,
                items: list[tuple[tuple[float, float, float], float, tuple[float, float, float]]], names: str) -> bpy.types.Object:
    """Empty `root_name` (identity, under `parent`) with one linked duplicate (shared mesh) per (loc, z_rot, scale)."""
    root = bpy.data.objects.new(root_name, None)
    col.objects.link(root)
    root.parent = parent
    for i, (loc, rz, sc) in enumerate(items):
        o = bpy.data.objects.new(f"{names}_{i:02d}", base_mesh)
        o.location, o.rotation_euler, o.scale = loc, (0, 0, rz), sc
        o.parent = root
        col.objects.link(o)
    return root


def unit_box_mesh(name: str, mat: bpy.types.Material) -> bpy.types.Mesh:
    """1 x 1 x 1 m box with its origin at bottom center (instances scale it per item)."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.translate(bm, verts=bm.verts, vec=(0, 0, 0.5))
    uv = bm.loops.layers.uv.verify()
    for f in bm.faces:
        for lp in f.loops:
            lp[uv].uv = (0.5, 0.5)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    return me


def cushion_mesh(mat: bpy.types.Material) -> bpy.types.Mesh:
    """Pillow: subdivided box smoothed by Catmull-Clark, 0.42 x 0.42 x 0.13 m, origin at the bottom center."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, verts=bm.verts, vec=(0.40, 0.11, 0.40))
    me = bpy.data.meshes.new("cushion")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new("tmp_cushion", me)
    bpy.context.scene.collection.objects.link(obj)
    sub = obj.modifiers.new("sub", "SUBSURF")
    sub.levels = sub.render_levels = 2
    dg = bpy.context.evaluated_depsgraph_get()
    out = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    bpy.data.objects.remove(obj)
    bpy.data.meshes.remove(me)
    out.name = "cushion"
    out.transform(Matrix.Rotation(math.radians(90), 4, "X"))  # thin axis to Z
    zmin = min(v.co.z for v in out.vertices)
    out.transform(Matrix.Translation((0, 0, -zmin)))
    uv = out.uv_layers.new(name="UVMap")
    for poly in out.polygons:  # planar UV from XY keeps the weave readable
        for li in poly.loop_indices:
            p = out.vertices[out.loops[li].vertex_index].co
            uv.data[li].uv = (p.x * 1.4 + 0.5, p.y * 1.4 + 0.5)
    out.materials.append(mat)
    for p in out.polygons:
        p.use_smooth = True
    return out


def frame_mesh(art: bpy.types.Material, wood: bpy.types.Material, w: float = 0.40, h: float = 0.55) -> bpy.types.Mesh:
    """Picture frame: 4 bars + a recessed print plane, facing -Y (hangs on the north wall), origin at bottom center."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()

    def quad_box(lo: tuple[float, float, float], hi: tuple[float, float, float], mat_i: int) -> None:
        r = bmesh.ops.create_cube(bm, size=1.0)
        for v in r["verts"]:
            v.co = Vector(((lo[0] + hi[0]) / 2 + v.co.x * (hi[0] - lo[0]), (lo[1] + hi[1]) / 2 + v.co.y * (hi[1] - lo[1]), (lo[2] + hi[2]) / 2 + v.co.z * (hi[2] - lo[2])))
        for f in {f for v in r["verts"] for f in v.link_faces}:
            f.material_index = mat_i
            for lp in f.loops:
                lp[uv].uv = (lp.vert.co.x / 0.4 + 0.5, lp.vert.co.z / 0.55) if mat_i == 1 else (0.5, 0.5)

    bar, d = 0.03, 0.025
    quad_box((-w / 2, 0, 0), (w / 2, d, bar), 0)
    quad_box((-w / 2, 0, h - bar), (w / 2, d, h), 0)
    quad_box((-w / 2, 0, bar), (-w / 2 + bar, d, h - bar), 0)
    quad_box((w / 2 - bar, 0, bar), (w / 2, d, h - bar), 0)
    quad_box((-w / 2 + bar, 0.008, bar), (w / 2 - bar, 0.012, h - bar), 1)  # print, its -Y face is the visible one
    me = bpy.data.meshes.new("frame")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(wood)
    me.materials.append(art)
    return me


# ----------------------------------------------------------------------------- lights and cameras


def sun_euler(direction: Vector) -> Any:
    """Euler that points a Sun (or any light looking down its -Z) along `direction`."""
    return direction.to_track_quat("-Z", "Y").to_euler()


def add_lights(parent: bpy.types.Object, col: bpy.types.Collection, lamp_head: Vector) -> list[bpy.types.Object]:
    """The three real lights of the exported plan: window sun, sky fill, warm lamp (+ render-only portal added elsewhere)."""
    made = []
    sun = bpy.data.lights.new("Light_Sun", "SUN")
    sun.energy, sun.color, sun.angle = 5.0, (1.0, 0.93, 0.80), math.radians(1.2)
    o = bpy.data.objects.new("Light_Sun", sun)
    o.rotation_euler = sun_euler(SUN_DIR)
    o.location = (-HX - 2.0, 0, 3)
    made.append(o)
    fill = bpy.data.lights.new("Light_SkyFill", "SUN")  # shadowless sky fill in the game (a hemisphere is not a glTF light)
    fill.energy, fill.color, fill.angle = 1.2, (0.72, 0.82, 1.0), math.radians(40)
    o = bpy.data.objects.new("Light_SkyFill", fill)
    o.rotation_euler = sun_euler(Vector((0.35, -0.1, -1.0)).normalized())
    o.location = (0, 0, 4)
    made.append(o)
    lamp = bpy.data.lights.new("Light_Lamp", "POINT")
    lamp.energy, lamp.color, lamp.shadow_soft_size = 120.0, (1.0, 0.70, 0.42), 0.09  # watts, ~2700 K
    o = bpy.data.objects.new("Light_Lamp", lamp)
    o.location = lamp_head
    made.append(o)
    for o in made:
        o.parent = parent
        col.objects.link(o)
    return made


def look_at(cam: bpy.types.Object, target: tuple[float, float, float]) -> None:
    """Aim a camera (looks down -Z, up +Y) at `target`."""
    cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()


VIEWS: dict[str, tuple[tuple[float, float, float], tuple[float, float, float], float]] = {
    "entry": ((1.55, -1.85, 1.55), (-0.5, 1.4, 0.85), 20.0),
    "sofa": ((0.55, 1.20, 1.05), (-1.9, -0.9, 0.85), 21.0),
    "window": ((0.45, -1.75, 1.35), (-2.4, 0.9, 1.1), 21.0),
}


def render_views(out: str, tier: str, ceiling: bpy.types.Object, only: list[str] | None = None) -> dict[str, float]:
    """Render entry / sofa / window views and a top-down plan; returns seconds per view."""
    sc = bpy.context.scene
    cam_d = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_d)
    bpy.context.scene.collection.objects.link(cam)
    sc.camera = cam
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    fast_preview.apply_fast_preview(sc, tier, threads=3)
    secs: dict[str, float] = {}
    for name, (loc, tgt, lens) in VIEWS.items():
        if only and name not in only:
            continue
        cam.location = loc
        cam_d.lens = lens
        look_at(cam, tgt)
        secs[name] = fast_preview.timed_render(sc, os.path.join(out, f"room_{name}.png"), tier)
    if not only or "plan" in only:
        cam_d.type, cam_d.ortho_scale = "ORTHO", 5.8
        cam.location, cam.rotation_euler = (0, 0, 8), (0, 0, 0)
        ceiling.hide_render = True
        sc.render.resolution_x, sc.render.resolution_y = 1280, 1024
        secs["plan"] = fast_preview.timed_render(sc, os.path.join(out, "room_plan.png"), tier)
        ceiling.hide_render = False
    return secs


# ----------------------------------------------------------------------------- main


def build(work: str, out: str, tier: str, render: bool, only: list[str] | None, world_kind: str) -> dict[str, Any]:
    """Build the whole scene from scratch, export it and (optionally) render. Returns the info dict."""
    kitbash.clean_scene()
    os.makedirs(out, exist_ok=True)
    rnd = random.Random(13)
    sc = bpy.context.scene
    col = sc.collection
    groups = {}
    for g in ("Room", "Furniture", "Props", "Lights"):
        e = bpy.data.objects.new(g, None)
        col.objects.link(e)
        groups[g] = e
    info: dict[str, Any] = {"placements": {}}

    # materials
    mats = {
        "floor": pbr_material("mat_floor_wood", *PBR["floor"], 1024, work, normal=False),
        "wall": pbr_material("mat_wall_plaster", *PBR["wall"], 512, work, normal=False),
        "ceiling": flat_material("mat_ceiling", "efece4", 0.9),
        "trim": flat_material("mat_trim_paint", "f1eee6", 0.45),
        "door": flat_material("mat_door_paint", "8a9a8c", 0.5),
        "glass": paint_glass.make_glass_material(tint="eef6f4", seed=3),
    }
    mats["glass"].name = "mat_window_glass"
    shell = build_shell(mats, col)
    for o in shell.values():
        o.parent = groups["Room"]
    shell["WindowGlass"].visible_shadow = False  # Cycles would block the sun behind a transmissive pane
    shaft_mat = new_mat("mat_light_shaft")
    sb = shaft_mat.node_tree.nodes["Principled BSDF"]
    sb.inputs["Base Color"].default_value = (1.0, 0.9, 0.7, 1)
    sb.inputs["Emission Color"].default_value = (1.0, 0.9, 0.7, 1)
    sb.inputs["Emission Strength"].default_value = 1.0
    sb.inputs["Roughness"].default_value = 1.0
    shaft_mat.surface_render_method = "BLENDED"
    shaft_mat.use_backface_culling = False
    shaft_mat.node_tree.links.new(tex_node(shaft_mat.node_tree, shaft_texture()).outputs["Alpha"], sb.inputs["Alpha"])
    shaft = build_shaft(col, shaft_mat)
    shaft.parent = groups["Room"]
    shaft.visible_shadow = False
    shaft.visible_glossy = False

    def get(asset: str) -> list[bpy.types.Object]:
        path, cap = ASSETS[asset]
        meshes = import_meshes(path.format(work=work), cap)
        rename(meshes, asset)
        return meshes

    def put(asset: str, name: str, parent: str, **kw: Any) -> tuple[bpy.types.Object, Vector]:
        emp, size = place(get(asset), name, groups[parent], col, **kw)
        info["placements"][name] = {"asset": asset, "pos": [round(v, 3) for v in emp.location], "size_m": [round(v, 3) for v in size]}
        return emp, size

    # furniture (real sizes: sofa 2.1 m, coffee table 1.1 m, bookshelf 1.9 m tall, desk 1.2 m)
    sofa, ss = put("sofa", "Sofa", "Furniture", pos=(0.2, 0), wall="N", gap=0.04)
    ctab, cs = put("ctable", "CoffeeTable", "Furniture", pos=(0.2, 0.30))
    shelf, shs = put("shelf", "Bookshelf", "Furniture", pos=(0, -0.35), rot_deg=90, wall="E", gap=0.02)
    desk, ds = put("desk", "Desk", "Furniture", pos=(0, -1.30), rot_deg=90, dims=(1.2, 0.70, 0.74), wall="W", gap=0.03)
    chair, _ = put("chair", "OfficeChair", "Furniture", pos=(-1.35, -1.35), rot_deg=90 + 20)
    side, ss2 = put("side", "SideTable", "Furniture", pos=(-1.25, 1.68), height=0.52)
    # props
    put("plant", "PottedPlant", "Props", pos=(-2.05, 1.60), height=1.15)
    lamp, ls = put("lamp", "FloorLamp", "Props", pos=(1.65, 1.70), height=1.55)
    ctop = cs.z
    put("watch", "Watch", "Props", pos=(0.45, 0.22), z0=ctop + 0.006, rot_deg=25)
    put("mug", "Mug", "Props", pos=(-1.25, 1.66), z0=0.52)
    put("cat", "Cat", "Props", pos=(-0.55, 0.15), rot_deg=-35)

    # rug (unique-UV texture, 2.6 x 1.8 m, 1.5 cm thick)
    rug_mat = new_mat("mat_rug_wool")
    rb = rug_mat.node_tree.nodes["Principled BSDF"]
    rb.inputs["Roughness"].default_value = 0.95
    rug_mat.node_tree.links.new(tex_node(rug_mat.node_tree, rug_texture(work, 1024)).outputs["Color"], rb.inputs["Base Color"])
    rs = Shell()
    rs.box("Rug", rug_mat, (-1.1, -0.5, 0.0), (1.5, 1.3, 0.015), tile=1.0)
    rug = rs.build(col)["Rug"]
    me = rug.data
    uvl = me.uv_layers.active
    for poly in me.polygons:  # unique UV over the whole rug top; the sides reuse the border row
        for li in poly.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = ((p.x + 1.1) / 2.6, (p.y + 0.5) / 1.8)
    rug.parent = groups["Props"]

    # picture frames (3 identical prints above the sofa, shared mesh)
    art = new_mat("mat_art_print")
    ab = art.node_tree.nodes["Principled BSDF"]
    ab.inputs["Roughness"].default_value = 0.7
    art.node_tree.links.new(tex_node(art.node_tree, art_texture(256)).outputs["Color"], ab.inputs["Base Color"])
    fmesh = frame_mesh(art, flat_material("mat_frame_wood", "2c2018", 0.5))
    fy = HY - 0.03
    linked_dups("Frames", groups["Props"], col, fmesh, [((sofa.location.x + dx, fy - 0.0, 1.25), math.radians(180) * 0 + 0.0, (1, 1, 1)) for dx in (-0.55, 0.0, 0.55)], "Frame")
    # cushions on the sofa (shared mesh), leaning on the backrest
    cmat = pbr_material("mat_cushion_fabric", *PBR["rug"], 512, work, normal=False)
    cn = cmat.node_tree.nodes["Principled BSDF"]
    cmesh = cushion_mesh(cmat)
    seat_z = ss.z * 0.42
    sx = sofa.location.x
    cu = [((sx - 0.55, HY - 0.30, seat_z), math.radians(8), (1, 1, 1)), ((sx + 0.50, HY - 0.31, seat_z), math.radians(-14), (1, 1, 1))]
    cush = linked_dups("Cushions", groups["Props"], col, cmesh, cu, "Cushion")
    for o in cush.children:
        o.rotation_euler = (math.radians(-68), 0, o.rotation_euler[2])  # lean back against the backrest
    cn.inputs["Base Color"].default_value = (0.55, 0.62, 0.62, 1)
    # books on every shelf board
    boards = surfaces_z([o for o in shelf.children if o.type == "MESH"][0], 0.03)
    info["shelf_boards"] = [[round(v, 3) for v in b] for b in boards]
    book_cols = ["7a2420", "1f3a5f", "c8963c", "2f5a3a", "d8d2c4", "4a3a52"]
    bmats = [flat_material(f"mat_book_{c}", c, 0.55) for c in book_cols]
    bmeshes = [unit_box_mesh(f"book_{c}", m) for c, m in zip(book_cols, bmats, strict=True)]
    per_color: list[list[tuple[tuple[float, float, float], float, tuple[float, float, float]]]] = [[] for _ in book_cols]
    for i, (z, x0, x1, y0, y1) in enumerate(boards):
        top = boards[i + 1][0] if i + 1 < len(boards) else z + 0.32
        clear = min(0.34, top - z - 0.03)
        if clear < 0.16 or (y1 - y0) < 0.3:
            continue
        depth = min(0.24, (x1 - x0) * 0.8)
        y = y0 + 0.04 + rnd.uniform(0, 0.05) if i % 2 == 0 else y0 + (y1 - y0) * 0.45
        end = y1 - 0.04 if i % 2 == 0 else y1 - 0.03
        while y < end - 0.05:
            th, hh = rnd.uniform(0.022, 0.05), rnd.uniform(0.18, clear)
            if y + th > end:
                break
            c = rnd.randrange(len(book_cols))
            per_color[c].append((((x1 - depth / 2 - 0.02), y + th / 2, z), math.radians(90), (th, depth, hh)))
            y += th + rnd.choice([0.0, 0.0, 0.002, 0.01])
    books = 0
    for c, items in enumerate(per_color):
        if items:
            linked_dups(f"Books_{book_cols[c]}", groups["Props"], col, bmeshes[c], items, f"Book_{book_cols[c]}")
            books += len(items)
    info["books"] = books
    # lights
    head = lamp.location + Vector((0, 0, ls.z * 0.88))
    lights = add_lights(groups["Lights"], col, head)
    groups["Lights"]["note"] = "Real lights in the export: Light_Sun (window), Light_SkyFill, Light_Lamp. Render-only: world sky + window portal."

    # world: procedural sky through the window; one portal on the window helps Cycles find the sun-sky light
    lookdev.studio(sc, world_kind, strength=2.5)
    portal = bpy.data.lights.new("Portal", "AREA")
    portal.size, portal.size_y = WIN["w"], WIN["head"] - WIN["sill"]
    portal.cycles.is_portal = True
    po = bpy.data.objects.new("Portal", portal)
    po.location = (-HX - 0.02, WIN["y"], (WIN["sill"] + WIN["head"]) / 2)
    po.rotation_euler = (0, math.radians(90), 0)
    col.objects.link(po)  # render only: removed before export
    # AgX is the default view transform in 5.x; keep it and a slightly lifted exposure for an interior
    sc.view_settings.view_transform = "AgX"
    sc.view_settings.exposure = 0.7

    if render:
        info["render_s"] = render_views(out, tier, shell["Ceiling"], only)

    # export: everything but the portal, cameras and generated helpers
    bpy.data.objects.remove(po)
    for o in list(bpy.data.objects):
        if o.name.startswith("cam"):
            bpy.data.objects.remove(o)
    raw = os.path.join(out, "room.glb")
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=raw, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="AUTO",
        export_gpu_instances=True, export_cameras=False, export_lights=True, export_extras=True,
    )
    opt = os.path.join(out, "room.opt.glb")
    cmd = ["npx", "-y", GLTF_TRANSFORM, "optimize", raw, opt, "--compress", "meshopt", "--texture-compress", "webp",
           "--flatten", "false", "--palette", "false", "--prune-attributes", "false", "--simplify", "false", "--instance", "false"]
    proc = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if proc.returncode != 0:
        raise RuntimeError(f"gltf-transform optimize failed:\n{proc.stderr[-800:]}")
    info["raw_kb"], info["opt_kb"] = round(os.path.getsize(raw) / 1024, 1), round(os.path.getsize(opt) / 1024, 1)
    info["lights"] = [o.name for o in lights]
    with open(os.path.join(out, "build_info.json"), "w", encoding="utf-8") as f:
        json.dump(info, f, indent=2)
    print("BUILD_INFO", json.dumps({k: v for k, v in info.items() if k != "placements"}))
    return info


def main() -> None:
    """CLI entry (args after `--`)."""
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default="/tmp/benchmark/room")
    ap.add_argument("--out", default="/tmp/benchmark/room/out")
    ap.add_argument("--tier", default="draft", choices=sorted(fast_preview.TIERS))
    ap.add_argument("--no-render", action="store_true")
    ap.add_argument("--only", nargs="*", help="render only these views (entry sofa window plan)")
    ap.add_argument("--world", default="outdoor_overcast", choices=sorted(lookdev.RIGS))
    a = ap.parse_args(sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else [])
    build(a.work, a.out, a.tier, not a.no_render, a.only, a.world)


if __name__ == "__main__":
    main()
