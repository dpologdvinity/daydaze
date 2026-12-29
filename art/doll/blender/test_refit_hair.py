"""Self-check for refit_hair.py's thin() and in_boxes() helpers:

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_refit_hair.py

Checks that thin() is deterministic for a fixed seed and drops islands when
keep_share < 1, and that in_boxes() keeps only the cube whose center lies
inside the box.
"""

import importlib
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
refit_hair = importlib.import_module("refit_hair")


def cube(cx, cy, cz, half=0.1, offset=0):
    """An axis-aligned cube of six quads centered on (cx, cy, cz); `offset`
    shifts its vertex indices so two cubes can share one array."""
    verts = np.array(
        [
            [cx - half, cy - half, cz - half],
            [cx + half, cy - half, cz - half],
            [cx + half, cy + half, cz - half],
            [cx - half, cy + half, cz - half],
            [cx - half, cy - half, cz + half],
            [cx + half, cy - half, cz + half],
            [cx + half, cy + half, cz + half],
            [cx - half, cy + half, cz + half],
        ],
        dtype=np.float64,
    )
    quads = [
        [0, 1, 2, 3],
        [4, 5, 6, 7],
        [0, 1, 5, 4],
        [2, 3, 7, 6],
        [0, 3, 7, 4],
        [1, 2, 6, 5],
    ]
    faces = [[v + offset for v in q] for q in quads]
    return verts, faces


v0, f0 = cube(0.0, 0.0, 0.0, offset=0)
v1, f1 = cube(1.0, 0.0, 0.0, offset=len(v0))
co = np.concatenate([v0, v1], axis=0)
faces = f0 + f1

# in_boxes keeps exactly one of two separate cubes
kept = refit_hair.in_boxes(co, faces, [((-0.5, -0.5, -0.5), (0.5, 0.5, 0.5))])
assert kept == list(range(len(f0))), f"expected first cube faces only, got {kept}"

# thin is deterministic for a fixed seed
many_faces = []
for i in range(20):
    base = i * 3
    many_faces.append([base, base + 1, base + 2])
run_a = refit_hair.thin(many_faces, 0.5, seed=42)
run_b = refit_hair.thin(many_faces, 0.5, seed=42)
assert run_a == run_b, f"thin() not deterministic: {run_a} != {run_b}"
assert 0 < len(run_a) < len(many_faces), f"unexpected thin() count: {len(run_a)}"

print("refit_hair self-check passed")
