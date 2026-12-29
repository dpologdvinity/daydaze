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

Used by refit_hair.py (its `ribbons` and island helpers). Pure numpy: no
Blender needed, so `python art/doll/blender/test_ribbons.py` checks it.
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
    # every quad between neighboring rows present, or the strand has holes
    if len(faces) != 2 * (len(levels) - 1) * (count[0] - 1):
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
    columns per row) keeps every `sides`-th column when that splits it
    evenly into three or more sides: 2 turns a hexagonal tube into a
    triangular one. Faces of any island that isn't a
    grid of rows pass through untouched.

    Returns (co, faces, loop_uv); dropped vertices stay in co, unused."""
    co = co.copy()
    flat = np.concatenate(faces)
    uv = np.zeros((len(co), 2))
    uv[flat] = loop_uv
    # a vertex whose loops disagree on its uv sits on a seam: its island is
    # no FiberMesh strand, and keeps its own loop uvs
    seam = set(flat[~np.all(np.isclose(uv[flat], loop_uv), axis=1)].tolist())
    starts = np.cumsum([0] + [len(f) for f in faces])
    by_island = {}
    for n, r in enumerate(islands(faces)):
        by_island.setdefault(r, []).append(n)
    out, out_uv = [], []
    for members in by_island.values():
        verts = np.unique(np.concatenate([faces[n] for n in members]))
        grid = None if seam.intersection(verts.tolist()) else _rows(verts, uv, [faces[n] for n in members])
        if grid is None:
            out += [faces[n] for n in members]
            out_uv += [loop_uv[starts[n] : starts[n + 1]] for n in members]
            continue
        # which way round the source's faces turn in (column, row) terms: a
        # new triangle (c, r), (c+1, r), (c+1, r+1) turns counterclockwise
        cell = {int(i): (c, r) for r, row in enumerate(grid) for c, i in enumerate(row)}
        (x0, y0), (x1, y1), (x2, y2) = (cell[int(i)] for i in faces[members[0]][:3])
        flip = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0) < 0
        mid = co[grid].mean(axis=1)
        if widen != 1.0:
            co[grid] = mid[:, None] + (co[grid] - mid[:, None]) * widen
        # fewer sides only when they split the ring evenly into three or more
        # (a 7-column hexagon at sides 3 would be a flat, z-fighting sheet)
        quads = grid.shape[1] - 1
        step = sides if sides > 1 and quads % sides == 0 and quads // sides >= 3 else 1
        cols = list(range(0, grid.shape[1], step))
        grid = grid[keep_rows(mid, tol)][:, cols]
        for a, b in zip(grid[:-1], grid[1:]):
            for c in range(len(cols) - 1):
                for t in ([a[c], a[c + 1], b[c + 1]], [a[c], b[c + 1], b[c]]):
                    t = [int(i) for i in (t[::-1] if flip else t)]
                    out.append(t)
                    out_uv.append(uv[t])
    return co, out, np.concatenate(out_uv) if out_uv else loop_uv[:0]
