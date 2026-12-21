"""Strand ribbons simplified along their length (no bpy, so test_ribbons.py
runs it in plain Python).

A ZBrush FiberMesh export (the MotionStudioArts hair) is thousands of
ribbons: loose strips two vertices wide (or tubes, a ring of columns), a row
per step along the strand, its texture's v running from root to tip across
rows and u from 0 to 1 across the strip or round the tube. A curl needs its rows where the strand turns and
few where it runs straight, so each ribbon's middle line is simplified with
Douglas-Peucker: a row goes when the line through the rows kept on either
side passes within `tol` meters of it. Decimating the mesh instead collapses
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


def _rows(verts, uv, faces):
    """A strand's vertices as (rows, columns) ids, or None when the island
    isn't such a grid. A row is the vertices sharing one texture v, its
    columns ordered along u; rows are ordered by the faces joining them, end
    to end (not by v: FiberMesh gives the end rows v values outside 0..1)."""
    v = np.round(uv[verts, 1], 4)
    levels, row_of, count = np.unique(v, return_inverse=True, return_counts=True)
    if len(levels) < 3 or count.min() != count.max() or count[0] < 2:
        return None
    row = dict(zip(verts.tolist(), row_of.tolist()))
    links = {r: set() for r in range(len(levels))}
    for f in faces:
        rs = {row[i] for i in f}
        if len(rs) != 2:
            return None
        r0, r1 = rs
        links[r0].add(r1)
        links[r1].add(r0)
    ends = [r for r, n in links.items() if len(n) == 1]
    if len(ends) != 2 or any(len(n) > 2 for n in links.values()):
        return None
    order, prev = [ends[0]], None
    while len(order) < len(levels):
        nxt = [r for r in links[order[-1]] if r != prev]
        if len(nxt) != 1:
            return None
        prev = order[-1]
        order.append(nxt[0])
    grid = np.empty((len(levels), count[0]), np.int64)
    for n, r in enumerate(order):
        ids = verts[row_of == r]
        grid[n] = ids[np.argsort(uv[ids, 0], kind="stable")]
    return grid


def simplify(co, faces, loop_uv, tol, widen=1.0, sides=1):
    """Ribbons of the mesh (co, faces, per-loop uvs) on fewer rows, each kept
    row spread `widen` times as wide about its middle (fewer strands drawn
    wider keep the cover when cards are thinned too). A tube (a ring of
    columns per row) keeps every `sides`-th column and its seam: 2 turns a
    hexagonal tube into a triangular one. Faces of any island that isn't a
    grid of rows pass through untouched.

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
        grid = _rows(verts, uv, [faces[n] for n in members])
        if grid is None:
            out += [faces[n] for n in members]
            continue
        mid = co[grid].mean(axis=1)
        if widen != 1.0:
            co[grid] = mid[:, None] + (co[grid] - mid[:, None]) * widen
        cols = sorted({*range(0, grid.shape[1], sides), grid.shape[1] - 1})
        grid = grid[keep_rows(mid, tol)][:, cols]
        tris = []
        for a, b in zip(grid[:-1], grid[1:]):
            for c in range(len(cols) - 1):
                tris += [[a[c], a[c + 1], b[c + 1]], [a[c], b[c + 1], b[c]]]
        # face the same way as the source ribbon, so its normals don't flip
        f0 = faces[members[0]]
        n_src = np.cross(co[f0[1]] - co[f0[0]], co[f0[2]] - co[f0[0]])
        n_new = np.cross(co[tris[0][1]] - co[tris[0][0]], co[tris[0][2]] - co[tris[0][0]])
        if float(n_src @ n_new) < 0:
            tris = [t[::-1] for t in tris]
        out += tris
    out = [[int(i) for i in f] for f in out]
    return co, out, np.concatenate([uv[f] for f in out]) if out else loop_uv[:0]
