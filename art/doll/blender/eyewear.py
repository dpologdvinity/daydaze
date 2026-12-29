"""Glasses frames for the Daydaze doll, from MakeHuman's eyewear packs.

Each frame in src/eyewear.json (pack -> style -> [folder, decimate ratio]) is
a MakeHuman proxy made for the base mesh, so it is fitted to the shaped body
like any garment (proxies.build) and follows the face sliders through the
same shape keys. It is then bound rigidly to the head: glasses don't bend
with the cheeks.

The packs paint lenses and frame into one texture, with the lenses see-
through. Each face is sorted by the texture's alpha at its UV center:
opaque faces are the frame, see-through ones the lens. The two parts carry
the materials "frame" and "lens", which the client tints for the look's frame
color and lens tint (Glasses.tsx), so a frame is clear glasses or sunglasses.
Exported as glasses-<style>[-m].glb.
"""

import json
import os
from pathlib import Path

import bpy
import numpy as np

import proxies

# pack -> style -> [proxy folder, optional decimate ratio, optional mode flag]
SPEC = Path(__file__).resolve().parent / "src" / "eyewear.json"
# a face is lens when the texture at its UV center is more see-through than
# this (the packs' lens paint is 10-70% opaque, their frames fully)
LENS_ALPHA = 0.9


def styles():
    """Each style's proxy folder, decimate ratio and how its lens is found
    ("faces": face by face, for a frame and lens made as one piece)."""
    for _pack, entries in json.loads(SPEC.read_text()).items():
        for style, (folder, *rest) in entries.items():
            ratio = next((r for r in rest if isinstance(r, float)), 1.0)
            yield style, folder, ratio, next((m for m in ("color", "faces") if m in rest), "pieces")


def texture_alpha(folder, color=False):
    """The alpha channel of the proxy's diffuse texture, as rows of floats."""
    root = Path(proxies.ASSETS) / "clothes" / folder
    mhmat = next(root.glob("*.mhmat"))
    name = next(
        line.split(None, 1)[1].strip()
        for line in mhmat.read_text().splitlines()
        if line.startswith("diffuseTexture")
    )
    image = bpy.data.images.load(str(root / os.path.basename(name)))
    w, h = image.size
    pixels = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, 4)
    # These two sources paint their frames green or blue and their lenses
    # neutral gray. Their alpha channels do not distinguish the two parts.
    alpha = (np.ptp(pixels[..., :3], axis=2) > 0.08).astype(np.float32) if color else pixels[..., 3]
    bpy.data.images.remove(image)
    return alpha


def islands(ob):
    """One entry per polygon: the union-find root vertex of the connected
    piece it belongs to (faces sharing a vertex are one piece)."""
    parent = list(range(len(ob.data.vertices)))

    def root(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for poly in ob.data.polygons:
        first = root(poly.vertices[0])
        for v in poly.vertices[1:]:
            parent[root(v)] = first
    return [root(poly.vertices[0]) for poly in ob.data.polygons]


def split_lens(ob, alpha, mode="pieces"):
    """Give each piece of the mesh the frame (0) or lens (1) material by its
    texture's mean alpha over every corner: a lens is its own piece, and a
    single sample per face misses on the large fans some lenses are. A lens
    sits at the front, so see-through bits at the temples stay frame. With
    `mode` "faces", or when no piece is a lens, faces are sorted one by one."""
    h, w = alpha.shape
    uv = ob.data.uv_layers[0].data
    piece = islands(ob)
    depth = np.array([v.co.y for v in ob.data.vertices])
    front = depth.min() + 0.35 * (depth.max() - depth.min())
    ahead, sizes = {}, {}
    for poly, key in zip(ob.data.polygons, piece, strict=True):
        ahead[key] = ahead.get(key, 0.0) + poly.center.y
        sizes[key] = sizes.get(key, 0) + 1
    sums, counts = {}, {}
    for poly, key in zip(ob.data.polygons, piece, strict=True):
        for i in range(poly.loop_start, poly.loop_start + poly.loop_total):
            u, v = uv[i].uv
            x = min(w - 1, max(0, int(u % 1.0 * w)))
            y = min(h - 1, max(0, int(v % 1.0 * h)))
            sums[key] = sums.get(key, 0.0) + float(alpha[y, x])
            counts[key] = counts.get(key, 0) + 1
    for poly, key in zip(ob.data.polygons, piece, strict=True):
        lens = sums[key] / counts[key] < LENS_ALPHA and ahead[key] / sizes[key] < front
        poly.material_index = 1 if lens else 0
    if mode != "faces" and any(p.material_index for p in ob.data.polygons):
        return
    # one solid piece (a shield, a sport wrap): sort its faces one by one
    for poly in ob.data.polygons:
        loops = range(poly.loop_start, poly.loop_start + poly.loop_total)
        u, v = np.mean([uv[i].uv[:] for i in loops], axis=0)
        x = min(w - 1, max(0, int(u % 1.0 * w)))
        y = min(h - 1, max(0, int(v % 1.0 * h)))
        poly.material_index = 1 if alpha[y, x] < LENS_ALPHA else 0


def fill_lenses(ob, cell=0.001):
    """Lenses for a frame sold without them: the openings its front encloses,
    seen from ahead, filled flat a little behind the rim. Each new vertex
    takes the shape keys of the frame vertex nearest it, so the lens keeps up
    with the face sliders."""
    import bmesh
    from mathutils.kdtree import KDTree

    co = np.array([v.co[:] for v in ob.data.vertices])
    # Blender space: x across, -y ahead, z up; look along +y
    lo, hi = co[:, [0, 2]].min(axis=0) - cell * 2, co[:, [0, 2]].max(axis=0) + cell * 2
    nx, nz = (np.ceil((hi - lo) / cell)).astype(int)
    solid = np.zeros((nz, nx), bool)
    for poly in ob.data.polygons:
        pts = co[list(poly.vertices)][:, [0, 2]]
        (x0, z0), (x1, z1) = ((pts.min(axis=0) - lo) / cell).astype(int), ((pts.max(axis=0) - lo) / cell).astype(int)
        solid[z0 : z1 + 1, x0 : x1 + 1] = True
    # flood the open air from the border; what it can't reach is enclosed
    outside = np.zeros_like(solid)
    stack = [(z, x) for z in range(nz) for x in (0, nx - 1)] + [(z, x) for x in range(nx) for z in (0, nz - 1)]
    while stack:
        z, x = stack.pop()
        if 0 <= z < nz and 0 <= x < nx and not solid[z, x] and not outside[z, x]:
            outside[z, x] = True
            stack += [(z + 1, x), (z - 1, x), (z, x + 1), (z, x - 1)]
    hole = ~solid & ~outside
    # tuck the lens a cell under the rim all round
    grown = hole.copy()
    grown[1:, :] |= hole[:-1, :]
    grown[:-1, :] |= hole[1:, :]
    grown[:, 1:] |= hole[:, :-1]
    grown[:, :-1] |= hole[:, 1:]
    if not hole.any():
        return 0
    # the lens plane: just behind the rim's front (the temples, reaching back
    # to the ears, are left out)
    rim = co[co[:, 1] < co[:, 1].min() + 0.012, 1]
    depth = float(np.median(rim)) + 0.001
    # each opening's outline, as its convex hull pushed out under the rim, so
    # the lens edge is smooth rather than the grid's steps
    bm = bmesh.new()
    for offset, side in ((0, grown[:, : nx // 2]), (nx // 2, grown[:, nx // 2 :])):
        zs, xs = np.nonzero(side)
        if not len(xs):
            continue
        pts = np.stack([lo[0] + (xs + offset + 0.5) * cell, lo[1] + (zs + 0.5) * cell], 1)
        ring = hull(pts)
        mid = ring.mean(axis=0)
        ring = mid + (ring - mid) * (1 + 2 * cell / np.ptp(ring, axis=0).mean())
        bm.faces.new([bm.verts.new((x, depth, z)) for x, z in ring])
    bmesh.ops.triangulate(bm, faces=bm.faces)
    lens = bpy.data.meshes.new("lens")
    bm.to_mesh(lens)
    bm.free()
    # join into the frame, borrowing the nearest frame vertex's shape keys
    tree = KDTree(len(co))
    for i, c in enumerate(co):
        tree.insert(c, i)
    tree.balance()
    near = [tree.find(v.co)[1] for v in lens.vertices]
    for poly in lens.polygons:
        poly.material_index = 1
    piece = bpy.data.objects.new("lens", lens)
    bpy.context.scene.collection.objects.link(piece)
    lens.materials.append(ob.data.materials[0])
    lens.materials.append(ob.data.materials[1])
    if ob.data.shape_keys:
        frame_keys = ob.data.shape_keys.key_blocks
        basis = [v.co.copy() for v in lens.vertices]
        for fk in frame_keys:
            key = piece.shape_key_add(name=fk.name, from_mix=False)
            for i, n in enumerate(near):
                key.data[i].co = basis[i] + (fk.data[n].co - frame_keys[0].data[n].co)
    faces = len(lens.polygons)
    bpy.ops.object.select_all(action="DESELECT")
    piece.select_set(True)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.join()
    return faces


def hull(pts):
    """The convex hull of 2D points, counter-clockwise (monotone chain)."""
    pts = sorted(map(tuple, pts))

    def half(points):
        out = []
        for p in points:
            while len(out) >= 2 and (
                (out[-1][0] - out[-2][0]) * (p[1] - out[-2][1]) - (out[-1][1] - out[-2][1]) * (p[0] - out[-2][0])
            ) <= 0:
                out.pop()
            out.append(p)
        return out

    lower, upper = half(pts), half(reversed(pts))
    return np.array(lower[:-1] + upper[:-1])


def material(name):
    """A plain material: the client replaces it, matching on the name. The two
    differ in color, or the glTF optimizer's dedup merges them into one."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.02, 0.02, 0.02, 1) if name == "frame" else (0.8, 0.9, 1.0, 1)
    return mat


def build(ctx):
    """Every frame, fitted, split into frame and lens, bound to the head."""
    for style, folder, ratio, mode in styles():
        ob = proxies.build(
            ctx, f"Glasses_{style}", f"clothes/{folder}/{folder}.mhclo", material("frame"), ratio=ratio
        )
        ob.data.materials.append(material("lens"))
        split_lens(ob, texture_alpha(folder, color=mode == "color"), "faces" if mode == "color" else mode)
        if not any(p.material_index for p in ob.data.polygons):
            fill_lenses(ob)
        # rigid on the head: one group, full weight (the face keys stay)
        for group in list(ob.vertex_groups):
            ob.vertex_groups.remove(group)
        head = ob.vertex_groups.new(name=ctx.HEAD)
        head.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
        for poly in ob.data.polygons:
            poly.use_smooth = True
        lens = sum(p.material_index for p in ob.data.polygons)
        print(f"glasses {style}: {len(ob.data.polygons)} faces, {lens} lens", flush=True)
        yield ob
