"""Self-check for ribbons.py (plain Python with numpy, no Blender needed):

    python art/doll/blender/test_ribbons.py

A straight ribbon keeps only its two end rows, a bent one keeps its corner,
a mesh that isn't a two-wide strip passes through untouched, widening
spreads each row about its middle, and the simplified ribbon faces the
same way as its source.
"""

import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ribbons  # noqa: E402


def strip(centers, width=0.004, start=0):
    """A ribbon along `centers` (rows, 3) in the x-z plane: per row a vertex
    at u 0 (left) and u 1 (right), v rising along the strand, quads split
    the way FiberMesh exports them."""
    n = len(centers)
    co = np.concatenate([[c - (width / 2, 0, 0), c + (width / 2, 0, 0)] for c in centers])
    uv = np.array([(u, r / (n - 1)) for r in range(n) for u in (0.0, 1.0)])
    faces = []
    for r in range(n - 1):
        a, b = start + 2 * r, start + 2 * r + 2
        faces += [[a, a + 1, b + 1], [a, b + 1, b]]
    return co, faces, uv


def loops(faces, uv, start=0):
    """Per-loop UVs for `faces`, from per-vertex `uv` (indices minus `start`)."""
    return np.concatenate([uv[np.array(f) - start] for f in faces])


def normal(co, f):
    """The (unnormalized) normal of face `f`'s first three vertices."""
    return np.cross(co[f[1]] - co[f[0]], co[f[2]] - co[f[0]])


# a straight strand: every row between the ends goes
line = np.array([(0, 0, z) for z in np.linspace(0, 0.1, 10)], float)
co, faces, uv = strip(line)
co2, faces2, uv2 = ribbons.simplify(co, faces, loops(faces, uv), tol=0.001)
assert len(faces2) == 2, f"straight ribbon kept {len(faces2)} faces"
assert sorted({i for f in faces2 for i in f}) == [0, 1, 18, 19], "kept the wrong rows"
assert np.allclose(uv2, loops(faces2, uv)), "uvs no longer follow their vertices"
assert float(normal(co, faces[0]) @ normal(co2, faces2[0])) > 0, "ribbon flipped"

# FiberMesh's end rows sit at v 2 (root) and -1 (tip): rows follow the faces
uv_ends = uv.copy()
uv_ends[:2, 1], uv_ends[-2:, 1] = 2.0, -1.0
_, faces2, _ = ribbons.simplify(co, faces, loops(faces, uv_ends), tol=0.001)
assert len(faces2) == 2, f"ribbon with out-of-range end rows kept {len(faces2)} faces"

# a bend: the corner row stays, the rows along each straight leg go
bent = np.array([(0, 0, z) for z in np.linspace(0, 0.05, 6)] + [(0, y, 0.05) for y in np.linspace(0.01, 0.05, 5)], float)
co, faces, uv = strip(bent)
_, faces2, _ = ribbons.simplify(co, faces, loops(faces, uv), tol=0.001)
kept_rows = sorted({i // 2 for f in faces2 for i in f})
assert kept_rows == [0, 5, 10], f"bent ribbon kept rows {kept_rows}"

# a loose quad that isn't a strip passes through as it was
odd_co = np.array([(1, 0, 0), (1.1, 0, 0), (1, 0.1, 0), (1, 0, 0.1)], float)
odd_faces = [[0, 1, 2], [0, 2, 3], [0, 3, 1]]
odd_uv = np.array([(0.2, 0.1), (0.4, 0.1), (0.2, 0.3), (0.3, 0.5)])
_, faces2, _ = ribbons.simplify(odd_co, odd_faces, loops(odd_faces, odd_uv), tol=0.001)
assert faces2 == odd_faces, "a non-strip island changed"

# widening doubles each row's width about its middle
co, faces, uv = strip(line, width=0.004)
co2, _, _ = ribbons.simplify(co, faces, loops(faces, uv), tol=0.001, widen=2.0)
assert np.allclose(co2[1::2, 0] - co2[0::2, 0], 0.008), "rows not widened"
assert np.allclose((co2[1::2] + co2[0::2]) / 2, line), "rows moved off the strand"

# a straight hexagonal tube (seam column doubled at u 1) becomes a
# triangular one: two rows, three quads round
rings, cols = 8, 7
ang = np.linspace(0, 2 * np.pi, cols)
co = np.array([(0.002 * np.cos(a), 0.002 * np.sin(a), z) for z in np.linspace(0, 0.1, rings) for a in ang])
uv = np.array([(c / (cols - 1), r / (rings - 1)) for r in range(rings) for c in range(cols)])
faces = []
for r in range(rings - 1):
    for c in range(cols - 1):
        a, b = r * cols + c, (r + 1) * cols + c
        faces += [[a, a + 1, b + 1], [a, b + 1, b]]
_, faces2, _ = ribbons.simplify(co, faces, loops(faces, uv), tol=0.001, sides=2)
assert len(faces2) == 6, f"tube kept {len(faces2)} faces"
assert sorted({i % cols for f in faces2 for i in f}) == [0, 2, 4, 6], "tube kept the wrong columns"


def outward(co, fs):
    """Each face's normal dotted with its middle's radial direction."""
    return [float(normal(co, f) @ (co[f].mean(axis=0) * (1, 1, 0))) for f in fs]


# every face of the tube keeps facing the way the source does where it sits,
# even when the source's first face lies on the far side of the tube
src_side = np.sign(outward(co, faces))
assert len(set(src_side)) == 1, "test tube is not consistently wound"
rolled = faces[6:] + faces[:6]
_, faces2, _ = ribbons.simplify(co, rolled, loops(rolled, uv), tol=0.001, sides=2)
assert set(np.sign(outward(co, faces2))) == {src_side[0]}, "tube faces flipped"

# sides that don't leave a ring of three or more keep every column: 3 on a
# hexagon would make a flat sheet, 6 zero-area triangles
for sides in (3, 6, 7):
    _, faces2, _ = ribbons.simplify(co, faces, loops(faces, uv), tol=0.001, sides=sides)
    assert len(faces2) == 12, f"sides={sides} kept {len(faces2)} faces"

# a strand missing a triangle passes through instead of being patched
co, faces, uv = strip(line)
holed = faces[:6] + faces[7:]
_, faces2, _ = ribbons.simplify(co, holed, loops(holed, uv), tol=0.001)
assert faces2 == holed, "a strand with a hole was rebuilt"

# an island with a uv seam (one vertex, two uvs) keeps its faces and loop uvs
co, faces, uv = strip(line)
seam_uv = loops(faces, uv)
seam_uv[0] = (0.5, 0.5)
_, faces2, uv2 = ribbons.simplify(co, faces, seam_uv, tol=0.001)
assert faces2 == faces and np.allclose(uv2, seam_uv), "a seamed island changed"

print("ribbons: ok")
