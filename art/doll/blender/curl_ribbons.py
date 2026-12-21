"""Curl ribbons: an untextured sculpt made of spiral strips (tijerin_art's
Victorian afro: about 600 ringlets, each a ribbon of triangulated quads)
brought to a game budget without losing its curls. For refit_hair.py's
`curls` option, on the fitted hair object:

  * rejoins the strips the source's exporter cut at its 10k-vertex mesh
    splits (the cut vertices sit on top of each other),
  * pairs each ribbon's triangles back into quads (a triangle's longest
    edge is its quad's diagonal) and walks each ribbon end to end,
  * keeps every other rung: a ringlet keeps its turns, on half the quads,
  * drops the quads no ray from outside the hair reaches (the inside of the
    cloud, under the outer curls), keeping each seen quad's neighbors along
    its ribbon so a gap in the sampling never opens a hole,
  * gives every ribbon UVs across its width (u) and along its length (v), so
    the strand image runs along each curl like a lock of hair.

Faces that are not part of a clean ribbon (a stray triangle, a branching
join) are kept as they are, with a small planar UV.
"""

import math

import bmesh
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree


def _quads(bm):
    """Dissolves each quad's diagonal: the longest edge of both triangles
    beside it."""
    longest = {f: max(f.edges, key=lambda e: e.calc_length()) for f in bm.faces if len(f.verts) == 3}
    diagonals = {e for f, e in longest.items() if len(e.link_faces) == 2 and all(longest.get(g) is e for g in e.link_faces)}
    bmesh.ops.dissolve_edges(bm, edges=list(diagonals), use_verts=False)


def _neighbors(f):
    """The quads across `f`'s shared edges."""
    return [g for e in f.edges if len(e.link_faces) == 2 for g in e.link_faces if g is not f and len(g.verts) == 4]


def _opposite(f, edge):
    """The edge of quad `f` that shares no vertex with `edge`."""
    vs = set(edge.verts)
    return next(e for e in f.edges if not vs & set(e.verts))


def strips(bm):
    """Each ribbon as its rungs end to end: a list of (a, b) vertex pairs,
    every `a` on one rail and every `b` on the other, plus the faces of the
    mesh outside any clean ribbon (anything but quads with at most two
    quad neighbors)."""
    bm.faces.index_update()
    # in index order, so a rebuild walks every ribbon the same way
    clean = [f for f in bm.faces if len(f.verts) == 4 and len(_neighbors(f)) <= 2]
    done, out = set(), []
    # ends first; what is left after them is closed rings, broken anywhere
    clean_set = set(clean)
    starts = [f for f in clean if len([g for g in _neighbors(f) if g in clean_set]) <= 1]
    for f0 in starts + clean:
        if f0 in done:
            continue
        chain = [f0]
        done.add(f0)
        while True:
            nxt = [g for g in _neighbors(chain[-1]) if g in clean_set and g not in done]
            if not nxt:
                break
            chain.append(nxt[0])
            done.add(nxt[0])
        if len(chain) == 1:
            # a lone quad: its first edge and the one across it
            e0 = chain[0].edges[0]
            shared = [e0, _opposite(chain[0], e0)]
        else:
            shared = [next(e for e in a.edges if b in e.link_faces) for a, b in zip(chain, chain[1:])]
            shared = [_opposite(chain[0], shared[0]), *shared, _opposite(chain[-1], shared[-1])]
        rungs = [tuple(shared[0].verts)]
        for f, e in zip(chain, shared[1:]):
            a, _ = rungs[-1]
            # the rail from `a` along this quad reaches the next rung's `a`
            rail = next(x for x in f.edges if a in x.verts and x is not shared[len(rungs) - 1])
            na = rail.other_vert(a)
            rungs.append((na, e.other_vert(na)))
        out.append((rungs, chain))
    rest = [f for f in bm.faces if f not in done]
    return out, rest


def build(ctx, ob, rays=48, seen=2):
    """Rebuilds `ob`'s mesh as halved, culled, UV'd curl ribbons."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    before = len(bm.faces)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
    _quads(bm)
    bm.faces.ensure_lookup_table()
    ribbons, rest = strips(bm)
    verts, faces, uvs, normals, link = [], [], [], [], []
    for rungs, chain in ribbons:
        keep = list(range(0, len(rungs), 2))
        if keep[-1] != len(rungs) - 1:
            keep.append(len(rungs) - 1)
        mids = np.array([(r[0].co + r[1].co) / 2 for r in rungs])
        along = np.concatenate([[0.0], np.cumsum(np.linalg.norm(np.diff(mids, axis=0), axis=1))])
        along /= max(along[-1], 1e-9)
        base = len(verts)
        for k in keep:
            verts += [rungs[k][0].co[:], rungs[k][1].co[:]]
        for j, (k0, k1) in enumerate(zip(keep, keep[1:])):
            i = base + 2 * j
            faces.append((i, i + 2, i + 3, i + 1))
            # scaled, never clamped: a clamped row of UVs has no area (the
            # strand shine runs along the UV tangent; strands.comb_cap)
            v0, v1 = along[k0] * 0.8, along[k1] * 0.8
            uvs.append(((0, 1 - v0), (0, 1 - v1), (1, 1 - v1), (1, 1 - v0)))
            normals.append(chain[min(k0, len(chain) - 1)].normal.copy())
            # the quad before it on its ribbon, for the cull's margin
            link.append(len(faces) - 2 if j else -1)
    for f in rest:
        idx = []
        for v in f.verts:
            idx.append(len(verts))
            verts.append(v.co[:])
        faces.append(tuple(idx))
        # small planar UVs: these few faces have no ribbon to follow
        uvs.append(tuple((v.co.x * 20, v.co.z * 20) for v in f.verts))
        normals.append(f.normal.copy())
        link.append(-1)
    bm.free()
    co = np.array(verts)
    # wind each face like the source quad it came from
    for n, f in enumerate(faces):
        a, b, c = (Vector(co[i]) for i in f[:3])
        if (b - a).cross(c - a).dot(normals[n]) < 0:
            faces[n] = tuple(reversed(f))
            uvs[n] = tuple(reversed(uvs[n]))
    keep = _seen(ctx, co, faces, rays, seen)
    # a quad beside a seen quad on its ribbon stays, so no hole opens
    margin = keep.copy()
    for n, p in enumerate(link):
        if p >= 0 and (keep[n] or keep[p]):
            margin[n] = margin[p] = True
    faces = [f for f, k in zip(faces, margin) if k]
    uvs = [u for u, k in zip(uvs, margin) if k]
    me = ob.data
    me.clear_geometry()
    me.from_pydata([tuple(v) for v in co], [], faces)
    layer = me.uv_layers.new(name="UVMap")
    layer.data.foreach_set("uv", np.array([c for u in uvs for c in u], np.float32).ravel())
    tris = sum(len(f) - 2 for f in faces)
    print(f"  curls: {before} triangles -> {len(ribbons)} ribbons, {tris} triangles kept")
    return ob


def _seen(ctx, co, faces, rays, seen):
    """Which faces at least `seen` of `rays` directions reach from outside:
    a ray from the face's middle escapes both the hair and the body."""
    hair = BVHTree.FromPolygons([tuple(v) for v in co], faces)
    body = BVHTree.FromPolygons([tuple(p) for p in ctx.PB], [tuple(int(i) for i in f) for f in ctx.FACES["body"]])
    i = np.arange(rays) + 0.5
    polar, azim = np.arccos(1 - 2 * i / rays), math.pi * (1 + 5**0.5) * i
    dirs = [Vector(d) for d in np.stack([np.cos(azim) * np.sin(polar), np.sin(azim) * np.sin(polar), np.cos(polar)], 1)]
    out = np.zeros(len(faces), bool)
    for n, f in enumerate(faces):
        c = Vector(co[list(f)].mean(axis=0))
        hits = 0
        for d in dirs:
            o = c + d * 2e-4
            if hair.ray_cast(o, d, 2.0)[0] is None and body.ray_cast(o, d, 2.0)[0] is None:
                hits += 1
                if hits >= seen:
                    out[n] = True
                    break
    return out
