"""Self-check for the garment cutting and the leg-pull budget in doll_outfits.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_outfits.py

Arm holes and hems are cut where a field crosses a limit (clip), so they are
smooth curves and flat lines instead of rows of teeth; the leg skin that
garments draw in to the leg's axis (LEG_SHARE) must never be drawn past it
by the garments worn together.
"""

import importlib
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
outfits = importlib.import_module("doll_outfits")

# a unit square on the XY plane, one quad, weights one bone per corner pair
pos = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], dtype=float)
wts = np.array([[1, 0], [0, 1], [0, 1], [1, 0]], dtype=float)
quad = [[0, 1, 2, 3]]

# cut where x > 0.25: the left quarter-width strip stays, with new vertices on
# the two edges the cut crosses, weights mixed by how far along they are
kept, kept_w, polys = outfits.clip(pos, wts, quad, pos[:, 0], 0.25)
assert len(polys) == 1 and len(polys[0]) == 4, f"expected one quad, got {polys}"
assert np.allclose(sorted(kept[:, 0]), [0, 0, 0.25, 0.25]), f"cut not on x = 0.25: {kept}"
assert np.allclose(kept_w.sum(axis=1), 1), f"weights no longer sum to one: {kept_w}"
cut = kept[:, 0] > 0.1
assert np.allclose(kept_w[cut][:, 1], 0.25), f"cut vertices not mixed 1/4 along: {kept_w[cut]}"

# a limit past every value cuts nothing; one below every value drops it all
whole, _w, polys = outfits.clip(pos, wts, quad, pos[:, 0], 1.0)
assert len(whole) == 4 and polys == [[0, 1, 2, 3]], "a limit nothing crosses changed the polygon"
none, _w, polys = outfits.clip(pos, wts, quad, pos[:, 0] + 2, 1.0)
assert len(none) == 0 and polys == [], "a polygon wholly over the limit was kept"

# two polygons sharing an edge share the vertex cut on it (no crack)
pos2 = np.array([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [2, 0, 0], [2, 1, 0]], dtype=float)
wts2 = np.zeros((6, 2))
wts2[:, 0] = 1
kept2, _w, polys2 = outfits.clip(pos2, wts2, [[0, 1, 2, 3], [1, 4, 5, 2]], pos2[:, 0], 1.5)
assert len(polys2) == 2
ends = {tuple(np.round(kept2[i], 6)) for p in polys2 for i in p if kept2[i][0] > 1.2}
assert ends == {(1.5, 0.0, 0.0), (1.5, 1.0, 0.0)}, f"shared cut edge was split: {ends}"

# the roomy push: loose below, snug above, easing between
push = outfits.roomy(0.7, 0.9, 0.022, 0.01)
assert np.isclose(push(0.5), 0.022) and np.isclose(push(1.0), 0.01) and 0.01 < push(0.8) < 0.022

# the leg-pull shares of garments that can be worn on the same skin stay under 1
share = outfits.LEG_SHARE
for stack in (("Bottom", "Legwear", "Shoes"), ("Bottom", "Legwear", "Top", "Outer"), ("Dress", "Legwear", "Shoes")):
    total = sum(share[k] for k in stack)
    assert total < 1, f"{stack} draws the skin {total} of the way in: past the axis it shows through"
# the skirt's thigh weights ease across the midline: a hem point on the left
# edge stays on the left thigh, one on the midline shares, and the leg total
# is never changed
x = np.array([0.3, 0.0, -0.3, 0.05])
wl, wr = np.array([1, 0.5, 0, 0.8]), np.array([0, 0.5, 1, 0])
nl, nr = outfits.swing_legs(x, wl, wr)
assert np.allclose(nl[:3], wl[:3]) and np.allclose(nr[:3], wr[:3]), f"edges or midline of the hem moved: {nl}, {nr}"
assert np.allclose(nl + nr, wl + wr), "the legs' total weight changed"
assert 0.5 < nl[3] / 0.8 < 1, f"a point just left of the midline should lean left, not jump: {nl[3]}"
# a fully snug skirt vertex beside loose ones keeps its full share; a loose
# one next to it still picks up some (no nick in the hem)
snug = outfits.snug_share([0.0, None, None], np.array([[0, 1], [1, 2]]))
assert snug[0] == 1 and 0 < snug[1] < 1 and snug[2] < snug[1], f"snug share smoothed away: {snug}"
# a strip of cloth with its two ends pinned (1, 0) and (0, 1) hands over from
# one to the other gradually, each vertex's shares still adding up to one
strip = np.array([[1, 0]] + [[0.5, 0.5]] * 3 + [[0, 1]], dtype=float)
edges = np.array([[i, i + 1] for i in range(4)])
pinned = np.array([True, False, False, False, True])
mixed = outfits.blend_loose(strip, pinned, edges, 10)
assert np.allclose(mixed[[0, 4]], strip[[0, 4]]), f"pinned vertices moved: {mixed}"
assert np.allclose(mixed.sum(axis=1), 1), f"shares stopped adding up to one: {mixed}"
assert mixed[1, 0] > mixed[2, 0] > mixed[3, 0], f"the hand-over is not monotonic: {mixed[:, 0]}"
assert np.allclose(outfits.blend_loose(strip, pinned, edges, 0), strip), "no passes changed the rows"
# the two thigh weights together stay within their room of the base (a swing
# from one thigh to the other moves both, so each alone within it is not
# enough), and a vertex with no room keeps the base
base = np.array([[0.5, 0.5], [0.5, 0.5], [0.5, 0.5]])
held = outfits.limit_drift(np.array([[0.2, 0.9], [0.7, 0.3], [0.7, 0.3]]), base, np.array([0.0, 0.1, 1.0]))
assert np.allclose(held[0], base[0]), f"a vertex with no room moved: {held[0]}"
assert np.allclose(held[1], [0.55, 0.45]), f"a left-to-right shift moved past its room: {held[1]}"
assert np.allclose(held[2], [0.7, 0.3]), f"a change inside its room was cut: {held[2]}"
assert (np.abs(held - base).sum(axis=1) <= [0.0, 0.1 + 1e-9, 1.0]).all(), f"combined drift over the room: {held}"
print("test_outfits: ok")
