"""Splits Vincent Page's "Male Fashion Hair collection 08 lowpoly haircard"
(CC-BY, credits in docs/assets.md) into one hair mesh and one head mesh per
figure, for refit_hair.py.

Sketchfab merged the whole scene (twelve identical mannequins in two rows of
six, each wearing one cut) into one material and cut it into 65,532-vertex
chunks, so a body, and many strand cards, straddle two meshes. This script
welds the chunks back together and sorts the loose islands by figure: the
big island is the mannequin (its top 24 cm is kept as `head_<n>`, to fit
by), islands every figure repeats in the same place are its eyes, brows and
lashes (dropped), and the rest is that figure's hair (`hair_<n>`, with its
UVs). Figures are numbered 0 to 5 along the front row, left to right, and 6
to 11 along the back row.

build_doll.py creates the split automatically when required. To split the
source on its own (writes <folder>/split/cuts-with-material.glb):
  blender --background --factory-startup --python-exit-code 1 \
    --python art/doll/blender/split_vp08.py -- <folder>
"""

import os
import sys

import bmesh
import bpy
import numpy as np

# a mannequin is about 14k vertices; no strand card or eye comes near
BODY = 3000
# the head band, in the scene's units (centimeters, imported as meters)
HEAD_BAND = 24.0
# an island in this many figures at the same place belongs to the mannequin
SHARED = 10
# The new filename keeps legacy cached splits without the source material out of refits.
CUTS_FILE = os.path.join("split", "cuts-with-material.glb")


def components(n, edges):
    """Connected-component label of each of `n` vertices: label propagation
    with pointer jumping, in numpy (a Python union-find over half a million
    vertices takes minutes)."""
    label = np.arange(n)
    a, b = edges[:, 0], edges[:, 1]
    while True:
        low = np.minimum(label[a], label[b])
        before = label.copy()
        np.minimum.at(label, a, low)
        np.minimum.at(label, b, low)
        label = label[label]
        if np.array_equal(label, before):
            return label


def split(folder):
    """Welds the source scene and writes <folder>/split/cuts-with-material.glb: hair_NN and
    head_NN per figure (see the module docstring)."""
    source = os.path.join(folder, "extracted", "scene.gltf")
    if not os.path.isfile(source):
        raise FileNotFoundError(f"VP08 source missing: {source}; run fetch_hair.sh first")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=source)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    # The archived chunks share a single opaque, untextured material.
    material = bpy.data.materials["defaultMat"]
    # BMesh carries imported custom loop normals and face smoothing while it
    # welds the glTF's vertex-limited chunks back together. The extraction
    # below must copy both explicitly into each newly allocated cut mesh.
    bm = bmesh.new()
    for ob in meshes:
        imported = ob.data.copy()
        imported.transform(ob.matrix_world)
        bm.from_mesh(imported)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob)
    me = bpy.data.meshes.new("scene")
    bm.to_mesh(me)
    bm.free()
    normal = np.array([corner.vector[:] for corner in me.corner_normals])
    smooth = np.array([poly.use_smooth for poly in me.polygons])
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    edges = np.empty(len(me.edges) * 2, np.int64)
    me.edges.foreach_get("vertices", edges)
    label = components(len(co), edges.reshape(-1, 2))
    roots, inverse, sizes = np.unique(label, return_inverse=True, return_counts=True)
    centre = np.zeros((len(roots), 3))
    np.add.at(centre, inverse, co)
    centre /= sizes[:, None]
    bodies = np.nonzero(sizes > BODY)[0]
    print(f"{len(roots)} islands, {len(bodies)} mannequins", flush=True)
    # each island belongs to the mannequin whose middle is nearest across
    # the floor (x and depth; heights are all alike)
    ground = [0, 1]
    figure = np.argmin(np.linalg.norm(centre[:, None, ground] - centre[None, bodies][:, :, ground], axis=2), axis=1)
    # sort the figures into rows (by depth), then left to right
    depth = np.round(centre[bodies, 1] / 10)
    order = np.lexsort((centre[bodies, 0], depth))
    number = np.empty(len(bodies), int)
    number[order] = np.arange(len(bodies))
    # the mannequin's own islands: same size, same place on every figure
    sig = [(int(sizes[i]), *np.round(centre[i] - centre[bodies[figure[i]]], 0).astype(int)) for i in range(len(roots))]
    seen = {}
    for s in sig:
        seen[s] = seen.get(s, 0) + 1
    loop_start = np.empty(len(me.polygons), np.int64)
    me.polygons.foreach_get("loop_start", loop_start)
    loop_vert = np.empty(len(me.loops), np.int64)
    me.loops.foreach_get("vertex_index", loop_vert)
    uv = np.empty(len(me.loops) * 2)
    me.uv_layers.active.data.foreach_get("uv", uv)
    mesh = (co, loop_start, loop_vert, uv.reshape(-1, 2), normal, smooth)
    poly_island = inverse[loop_vert[loop_start]]
    low = np.minimum.reduceat(co[loop_vert, 2], loop_start)
    is_body = np.isin(np.arange(len(roots)), bodies)
    shared = np.array([seen[s] >= SHARED for s in sig]) & ~is_body
    print(f"{int(shared.sum())} mannequin islands (eyes, brows) dropped", flush=True)
    hair = ~shared & ~is_body
    for k, b in enumerate(bodies):
        n = number[k]
        cut = subset(mesh, f"hair_{n:02d}", hair[poly_island] & (figure[poly_island] == k))
        cut.data.materials.append(material)
        body_top = co[inverse == b, 2].max()
        subset(mesh, f"head_{n:02d}", (poly_island == b) & (low > body_top - HEAD_BAND))
    out = os.path.join(folder, CUTS_FILE)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    temporary = os.path.join(os.path.dirname(out), f"cuts-{os.getpid()}.glb")
    bpy.ops.export_scene.gltf(filepath=temporary, export_format="GLB")
    os.replace(temporary, out)
    print("wrote", out)


def subset(mesh, name, faces):
    """A new object of the faces of `mesh` (vertices, loop starts, loop
    vertices, loop UVs) where `faces` is true, with its UVs."""
    co, loop_start, loop_vert, uv, normal, smooth = mesh
    ends = np.append(loop_start[1:], len(loop_vert))
    picked = np.nonzero(faces)[0]
    loops = np.concatenate([np.arange(loop_start[f], ends[f]) for f in picked])
    used, local = np.unique(loop_vert[loops], return_inverse=True)
    sizes = (ends - loop_start)[picked]
    out = bpy.data.meshes.new(name)
    out.vertices.add(len(used))
    out.vertices.foreach_set("co", co[used].ravel())
    out.loops.add(len(loops))
    out.loops.foreach_set("vertex_index", local.astype(np.int32))
    out.polygons.add(len(picked))
    out.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
    out.polygons.foreach_set("loop_total", sizes.astype(np.int32))
    out.uv_layers.new(name="UVMap").data.foreach_set("uv", uv[loops].ravel())
    for poly, value in zip(out.polygons, smooth[picked]):
        poly.use_smooth = bool(value)
    out.update(calc_edges=True)
    out.validate()
    out.normals_split_custom_set(normal[loops])
    ob = bpy.data.objects.new(name, out)
    bpy.context.scene.collection.objects.link(ob)
    print(f"  {name}: {int((sizes - 2).sum())} triangles", flush=True)
    return ob


if __name__ == "__main__":
    split(sys.argv[sys.argv.index("--") + 1])
