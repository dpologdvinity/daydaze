"""Strand ribbons simplified along their length (no bpy, so test_ribbons.py
runs it in plain Python).

A ZBrush FiberMesh export (the MotionStudioArts hair) is thousands of
ribbons: loose strips two vertices wide, a row of two per step along the
strand, its texture's v running from root to tip across rows and u from 0
to 1 across the strip. A curl needs its rows where the strand turns and
few where it runs straight, so each ribbon's middle line is simplified with
Douglas-Peucker: a row goes when the line through the rows kept on either
side passes within `tol` metres of it. Decimating the mesh instead collapses
the two-vertex-wide strips into slivers and frays the curls.
"""

import numpy as np


def islands(faces):
    """Each face's loose island (a strand card, or a whole sculpt): the
    root vertex of the faces it connects to."""
    parent = {}

    def root(i):
        while parent.setdefault(i, i) != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for f in faces:
        for i in f[1:]:
            parent[root(i)] = root(f[0])
    return [root(f[0]) for f in faces]


def keep_rows(points, tol):
    """Douglas-Peucker: indices of the points of a polyline to keep (both ends
    always) so that no dropped point lies more than `tol` from the line."""
    keep = np.zeros(len(points), bool)
    keep[[0, -1]] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        seg = points[b] - points[a]
        rel = points[a + 1 : b] - points[a]
        length = float(seg @ seg)
        t = np.clip(rel @ seg / length, 0.0, 1.0) if length > 0 else np.zeros(len(rel))
        dist = np.linalg.norm(rel - t[:, None] * seg, axis=1)
        i = int(dist.argmax())
        if dist[i] > tol:
            m = a + 1 + i
            keep[m] = True
            stack += [(a, m), (m, b)]
    return np.flatnonzero(keep)


def _rows(verts, uv):
    """A ribbon's vertices as (rows, 2) [u-low, u-high] ids ordered along v,
    or None when the island isn't a two-wide strip."""
    v = np.round(uv[verts, 1], 4)
    order = np.argsort(v, kind="stable")
    verts, v = verts[order], v[order]
    if len(verts) % 2 or len(verts) < 6 or np.any(v[0::2] != v[1::2]) or np.any(np.diff(v[0::2]) == 0):
        return None
    pairs = verts.reshape(-1, 2)
    low = uv[pairs[:, 0], 0] > uv[pairs[:, 1], 0]
    pairs[low] = pairs[low][:, ::-1]
    return pairs


def simplify(co, faces, loop_uv, tol, widen=1.0):
    """Ribbons of the mesh (co, faces, per-loop uvs) on fewer rows, each kept
    row spread `widen` times as wide about its middle (fewer strands drawn
    wider keep the cover when cards are thinned too). Faces of any island
    that isn't a two-wide strip pass through untouched.

    Returns (co, faces, loop_uv); dropped vertices stay in co, unused."""
    co = co.copy()
    uv = np.zeros((len(co), 2))
    uv[np.concatenate(faces)] = loop_uv
    by_island = {}
    for n, r in enumerate(islands(faces)):
        by_island.setdefault(r, []).append(n)
    out = []
    for members in by_island.values():
        verts = np.unique(np.concatenate([faces[n] for n in members]))
        pairs = _rows(verts, uv)
        if pairs is None:
            out += [faces[n] for n in members]
            continue
        mid = co[pairs].mean(axis=1)
        if widen != 1.0:
            for side in (0, 1):
                co[pairs[:, side]] = mid + (co[pairs[:, side]] - mid) * widen
        pairs = pairs[keep_rows(mid, tol)]
        tris = []
        for (a0, a1), (b0, b1) in zip(pairs[:-1], pairs[1:]):
            tris += [[a0, a1, b1], [a0, b1, b0]]
        # face the same way as the source ribbon, so its normals don't flip
        f0 = faces[members[0]]
        n_src = np.cross(co[f0[1]] - co[f0[0]], co[f0[2]] - co[f0[0]])
        n_new = np.cross(co[tris[0][1]] - co[tris[0][0]], co[tris[0][2]] - co[tris[0][0]])
        if float(n_src @ n_new) < 0:
            tris = [t[::-1] for t in tris]
        out += tris
    out = [[int(i) for i in f] for f in out]
    return co, out, np.concatenate([uv[f] for f in out]) if out else loop_uv[:0]
