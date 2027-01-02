"""Self-check for the garment cutting, layering and cover masks in doll_outfits.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_outfits.py

Arm holes and hems are cut where a field crosses a limit (clip), so they are
smooth curves and flat lines instead of rows of teeth. Under a jacket every top is pressed in to
UNDER and every jacket stands OVER off the skin (layer), a downloaded
bottom's waistband sits within BELT of the skin in every body shape, cloth
staying over a shoe clears it by OVER_SHOE (over_shoe), straight jeans
stay inside knee-high shafts and any leg tucked into a shoe goes in whole
(tuck_shaft), a skirt cut from the helper never runs inside the skin
(clear_skin), outerwear hangs over the legs' outline and the trousers under
it (drape), a skirt is pressed in around the hips under a coat, and the
Filipiniana's butterfly sleeves stand up off the shoulders, mirrored, and
cover_skin encodes covered interior skin without hiding bare borders,
opposing arm normals under torso garments, or sheer garments; tuck() gives
every garment that mask and never a key that moves the skin (#1182); and a
closed shoe also masks a foot or ankle that pokes through its toe box or
shaft, never skin above it or in an open shoe.

Runs top to bottom as a script (plain asserts, no test framework) inside
headless Blender, on tiny stand-in meshes (spheres, tubes, quad grids)
instead of the shipped doll, so it needs no downloaded assets. Prints
"test_outfits: ok" on success; a failed assert exits non-zero.
"""

import importlib
import os
import sys
from types import SimpleNamespace

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
outfits = importlib.import_module("doll_outfits")
footwear = importlib.import_module("footwear")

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

# A skirt lengthened from the short helper must bend at the actual knee.
# Transferring the thigh influences to the shins well below the knee also
# stops a seated ankle-length skirt from extending horizontally through the calves.
heights = np.array([1.0, 0.75, 0.5, 0.25])
weights = np.tile([0.4, 0.45, 0.15, 0.0, 0.0], (4, 1))
hinged = outfits.skirt_hinge_weights(heights, weights, hip=1.0, knee=0.5)
assert np.allclose(hinged[0], weights[0]), "the skirt's waist lost its original weights"
assert np.allclose(hinged[1], [0, 0.75, 0.25, 0, 0]), "the lower thigh still hangs from the hips"
assert np.allclose(hinged[2], [0, 0.375, 0.125, 0.375, 0.125]), "the cloth does not ease across the knee"
assert np.allclose(hinged[3], [0, 0, 0, 0.75, 0.25]), "the ankle cloth still follows the thighs"
assert np.allclose(hinged.sum(axis=1), weights.sum(axis=1)), "skirt hinge changed total weights"
assert (hinged >= 0).all(), "skirt hinge produced negative weights"
hung = outfits.skirt_hinge_weights(heights, weights, hip=1.0, knee=0.5, hang=0.6)
assert np.isclose(hung[1, 0], 0.24), "short loose skirt lost its hip hang above the knee"
assert np.allclose(hung[3], hinged[3]), "hip hang held the ankle panel up"


def ball(name, radius, keys=True):
    """A sphere standing in for the body or a garment, centered at 1.2 m."""
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=(0, 0, 1.2))
    ob = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True)
    ob.name = name
    if keys:
        ob.shape_key_add(name="Basis")
        ob.shape_key_add(name="plus", from_mix=False)
    return ob


def off_skin(ob, key=None):
    """How far each of the cloth's vertices sits off the 0.15 m body ball."""
    data = ob.data.shape_keys.key_blocks[key].data if key else ob.data.vertices
    co = np.array([d.co[:] for d in data])
    return np.linalg.norm(co - (0, 0, 1.2), axis=1) - 0.15


bpy.ops.wm.read_factory_settings(use_empty=True)
body = ball("Body", 0.15, keys=False)
# A stretched helper face can bridge a bent joint even when its corners clear.
# Subdivide the panel and transfer nearby skin weights at its final length.
long_skirt = ball("Bottom_long_helper", 0.165)
long_bones = [f"mixamorig:{name}" for name in ("Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg")]
for name in long_bones:
    long_skirt.vertex_groups.new(name=name)
long_skirt.vertex_groups[0].add(list(range(len(long_skirt.data.vertices))), 1.0, "REPLACE")
long_ctx = SimpleNamespace(
    PB=np.array([v.co[:] for v in body.data.vertices]),
    FACES={"body": [list(p.vertices) for p in body.data.polygons]},
    BONES=long_bones,
    W=np.tile([0, 0, 0, 0, 1], (len(body.data.vertices), 1)),
)
long_count = len(long_skirt.data.vertices)
outfits.fit_lengthened_skirt(long_ctx, long_skirt, hip=1.5, knee=1.2)
assert len(long_skirt.data.vertices) > long_count, "stretched skirt kept its coarse original panels"
assert all(sum(g.weight for g in v.groups if g.group == 4) > 0.9 for v in long_skirt.data.vertices), "nearby cloth did not follow the skin at its final height"
top = ball("Top_roomy", 0.18)  # 3 cm off the skin: past UNDER
coat = ball("Outer_tight", 0.16)  # 1 cm off: inside OVER
outfits.layer(body, [top, coat], hip=0.0, waist=0.0)  # all of it above the waist
pressed = off_skin(top, "under_outer")
assert pressed.max() < outfits.UNDER + 0.002, f"under_outer leaves the top {pressed.max():.3f} m out"
assert np.allclose(off_skin(top), 0.03, atol=0.002), "the top's own shape moved"
stood = off_skin(coat)
assert stood.min() > outfits.OVER - 0.002, f"the coat sits {stood.min():.3f} m off the skin, inside the pressed top"
assert pressed.max() < stood.min(), "a pressed top still reaches the coat"
# below the waist a top keeps its own shape (its hem lies over the
# trousers), and the coat stands further out to clear it
low_top = ball("Top_low", 0.18)
low_coat = ball("Outer_low", 0.16)
outfits.layer(body, [low_top, low_coat], hip=0.0, waist=2.0)  # all of it below
assert np.allclose(off_skin(low_top, "under_outer"), 0.03, atol=0.002), "a hem below the waist was pressed into the trousers"
assert off_skin(low_coat).min() > outfits.OVER_HIPS - 0.002, "a coat's skirts sit inside a hem"

# a top's hem below the waist stands HEM_OVER outside the trousers under it
# (hem_over, #651): in the basis against the trousers as built, and in a body
# shape key against the trousers in that shape (a fuller body moves the two
# by different amounts); cloth already outside stays, and nothing is pulled in
body_keyed = ball("Body_keyed", 0.15)
hem_top = ball("Top_hem", 0.16)  # 1 cm off the skin: inside the jeans
jeans = ball("Bottom_jeans", 0.17)  # 2 cm off...
plus = jeans.data.shape_keys.key_blocks["plus"]  # ...and 12% wider round in plus (the top's plus is its own shape)
plus.data.foreach_set("co", (np.array([d.co[:] for d in plus.data]) * [1.12, 1.12, 1]).ravel())
loose_top = ball("Top_loose", 0.2)  # 5 cm off: already outside the jeans
hem_before = np.array([v.co[:] for v in hem_top.data.vertices])
outfits.layer(body_keyed, [hem_top, loose_top, jeans], hip=0.0, waist=2.0)  # all of it below the waist
hem_after = np.array([v.co[:] for v in hem_top.data.vertices])


def round_the_jeans(key, swell):
    """Each hem vertex's level distance from the axis, less the widest jeans
    ring within a centimeter of its height (`swell` times the built one):
    the outline hull_fit sees. On the ball's belly, where a slice's outline
    is a full ring."""
    data = hem_top.data.shape_keys.key_blocks[key].data if key else hem_top.data.vertices
    co = np.array([d.co[:] for d in data])
    jeans_co = np.array([v.co[:] for v in jeans.data.vertices])
    ring = np.array([np.linalg.norm(jeans_co[np.abs(jeans_co[:, 2] - z) <= 0.01, :2], axis=1).max() for z in co[:, 2]])
    belly = np.abs(co[:, 2] - 1.2) < 0.1
    return (np.linalg.norm(co[:, :2], axis=1) - swell * ring)[belly]


assert (hem_after[:, 2] == hem_before[:, 2]).all() and (np.linalg.norm(hem_after[:, :2], axis=1) >= np.linalg.norm(hem_before[:, :2], axis=1) - 1e-6).all(), "a hem moved up, down or in"
assert round_the_jeans(None, 1).min() > outfits.HEM_OVER - 0.001, f"the hem sits {round_the_jeans(None, 1).min():.3f} m off the jeans, inside them"
# below the crotch (CROTCH under the hip joint) nothing moves: the legs part there
low_hem = ball("Top_low_hem", 0.16)
low_jeans = ball("Bottom_low", 0.17)
outfits.layer(ball("Body_low", 0.15), [low_hem, low_jeans], hip=1.4 + outfits.CROTCH, waist=2.0)  # the crotch at 1.4: the whole ball is below it
assert np.allclose(off_skin(low_hem), 0.01, atol=0.002), "a hem below the crotch was pushed"
assert round_the_jeans("plus", 1.12).min() > outfits.HEM_OVER - 0.001, f"in plus the hem sits {round_the_jeans('plus', 1.12).min():.3f} m off the swollen jeans"
assert np.allclose(off_skin(loose_top), 0.05, atol=0.002), "a hem already outside the jeans moved"
assert np.allclose(off_skin(hem_top, "under_outer"), off_skin(hem_top), atol=0.002), "under a coat the pushed hem moved again"

# a bottom that stands more than HEM_CAP outside the body between the hips
# and the waist is a skirt by shape and no hem is pushed over it (the kiki
# skirt flares 14 cm at the waist); and a hem with slack in the basis keeps
# that slack in every body shape, since the client adds the keys: pushed
# only to HEM_OVER each, two keys together would sit inside the jeans again
body_wide = ball("Body_wide", 0.15)
slack_top = ball("Top_slack", 0.19)  # 2 cm outside the jeans in the basis
slack_top.shape_key_add(name="hips", from_mix=False)
skirt = ball("Bottom_skirt", 0.3)  # 15 cm past the body: a skirt, whatever its name
near_jeans = ball("Bottom_near", 0.17)
near_jeans.shape_key_add(name="hips", from_mix=False)
for name in ("plus", "hips"):  # the jeans swell 12% round in each key
    kb = near_jeans.data.shape_keys.key_blocks[name]
    kb.data.foreach_set("co", (np.array([d.co[:] for d in kb.data]) * [1.12, 1.12, 1]).ravel())
outfits.layer(body_wide, [slack_top, skirt, near_jeans], hip=1.0, waist=2.0)  # all of it below the waist, above the hips
assert np.allclose(off_skin(slack_top), 0.04, atol=0.003), f"the hem was pushed out over the skirt: {off_skin(slack_top).max():.3f} m off the skin"


def hem_round(ob, key):
    data = ob.data.shape_keys.key_blocks[key].data if key else ob.data.vertices
    return np.array([d.co[:] for d in data])


top_plus, top_hips, top_base = (hem_round(slack_top, k) for k in ("plus", "hips", None))
jeans_plus, jeans_hips, jeans_base = (hem_round(near_jeans, k) for k in ("plus", "hips", None))
top_both = top_base + (top_plus - top_base) + (top_hips - top_base)  # the client's mix of both keys
jeans_both = jeans_base + (jeans_plus - jeans_base) + (jeans_hips - jeans_base)
belly = np.abs(top_both[:, 2] - 1.2) < 0.1  # where both balls have a ring within a centimeter
ring = np.array([np.linalg.norm(jeans_both[np.abs(jeans_both[:, 2] - z) <= 0.01, :2], axis=1).max() for z in top_both[belly, 2]])
gap = np.linalg.norm(top_both[belly, :2], axis=1) - ring
assert gap.min() > outfits.HEM_OVER - 0.001, f"with plus and hips together the hem sits {gap.min():.3f} m off the swollen jeans"


def tube(name, radius, z0, z1, segments=64, cuts=0):
    """An open tube (no caps) standing in for a waistband or a coarse hem,
    with a Basis and a plus key; `cuts` subdivides it so it has vertex rows
    between its ends, as real cloth does (the slices need points there)."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=segments, radius=radius, depth=z1 - z0, location=(0, 0, (z0 + z1) / 2), end_fill_type="NOTHING")
    ob = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True)
    ob.name = name
    if cuts:
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.subdivide(number_cuts=cuts)
        bpy.ops.object.mode_set(mode="OBJECT")
    ob.shape_key_add(name="Basis")
    ob.shape_key_add(name="plus", from_mix=False)
    return ob


def level(ob, key=None):
    """Each vertex's level distance from the axis, with its height."""
    data = ob.data.shape_keys.key_blocks[key].data if key else ob.data.vertices
    co = np.array([d.co[:] for d in data])
    return np.linalg.norm(co[:, :2], axis=1), co[:, 2]


# the waistband's rim: a top vertex just above the jeans' top edge, whose
# level ray skims over the cloth, takes the cloth below it (the second ray)
# and stands HEM_OVER outside the waistband, not inside its lip
rim_jeans = tube("Bottom_rim", 0.17, 1.0, 1.2)
rim_top = tube("Top_rim", 0.16, 1.0, 1.205)  # 5 mm taller than the waistband, 1 cm inside it
# a tube body: against a ball, a tube of jeans reads as a skirt at the ball's narrow slices
outfits.layer(tube("Body_rim", 0.15, 0.9, 1.3, cuts=10), [rim_top, rim_jeans], hip=0.0, waist=2.0)
r, z = level(rim_top)
assert r[z > 1.2].min() > 0.17 + outfits.HEM_OVER - 0.001, f"the row above the rim sits {r[z > 1.2].min():.3f} m out, inside the waistband's lip"

# a coarse hem over a round seat: an 8-sided tube whose corners are outside
# the jeans but whose flat faces cut inside them (the face-center pass);
# after the push its faces' middles clear the jeans too
coarse = tube("Top_coarse", 0.18, 1.0, 1.2, segments=8)  # corners 1 cm out, faces' middles 0.166 m in
round_jeans = tube("Bottom_round", 0.17, 1.0, 1.2, cuts=10)
outfits.layer(tube("Body_round", 0.15, 0.9, 1.3, cuts=10), [coarse, round_jeans], hip=0.0, waist=2.0)
r, _z = level(coarse)
assert r.min() * np.cos(np.pi / 8) > 0.17 + outfits.HEM_OVER - 0.002, f"a flat face's middle sits {r.min() * np.cos(np.pi / 8):.3f} m out, inside the round jeans"

# cloth whose line meets no trousers in the basis (above a low waistband)
# carries no slack into a shape where it does: in plus, where the jeans
# reach it, it stands HEM_OVER outside them, not a hand's width
low_jeans = tube("Bottom_lowband", 0.17, 0.9, 1.1, cuts=10)  # the basis waistband ends at 1.1...
plus_band = low_jeans.data.shape_keys.key_blocks["plus"]
plus_band.data.foreach_set("co", (np.array([d.co[:] for d in plus_band.data]) + [0, 0, 0.1]).ravel())  # ...and reaches 1.2 in plus
high_top = tube("Top_high", 0.16, 1.0, 1.2, cuts=10)
outfits.layer(tube("Body_band", 0.15, 0.8, 1.3, cuts=10), [high_top, low_jeans], hip=0.0, waist=2.0)
r, z = level(high_top, "plus")
above = (z > 1.12) & (z < 1.19)
assert r[above].min() > 0.17 + outfits.HEM_OVER - 0.001, f"in plus the hem sits {r[above].min():.3f} m out, inside the raised waistband"
assert r[above].max() < 0.17 + outfits.HEM_OVER + 0.01, f"in plus the hem sits {r[above].max():.3f} m out: slack it never had in the basis"

# a skirt cut from the helper never runs inside the skin (clear_skin): cloth
# inside the body or nearer than its push comes out to the push, cloth
# already further out stays
skin_ctx = SimpleNamespace(
    PB=np.array([v.co[:] for v in body.data.vertices]),
    FACES={"body": [list(p.vertices) for p in body.data.polygons]},
)
cloth = np.array([[0.0, -0.14, 1.2], [0.0, -0.152, 1.2], [0.0, -0.2, 1.2]])
cleared = outfits.clear_skin(skin_ctx, cloth, np.full(3, 0.005))
lift = np.linalg.norm(cleared - (0, 0, 1.2), axis=1) - 0.15
assert lift[:2].min() > 0.004, f"skirt cloth left {lift[:2].min():.4f} m off the skin"
assert np.allclose(cleared[2], cloth[2]), "loose cloth was moved"

# Sparse fitted swim cloth needs more samples along each face to clear
# the body between its original vertices, including the plus shape.
close_swim = ball("Swim_test", 0.145)
swim_body = ball("Swim_body", 0.15)
plus = swim_body.data.shape_keys.key_blocks["plus"]
for v in plus.data:
    v.co = (v.co - Vector((0, 0, 1.2))) * 1.1 + Vector((0, 0, 1.2))
plus.value = 0
count = len(close_swim.data.vertices)
outfits.fit_snug_skin(swim_body, close_swim, 0.012)
assert len(close_swim.data.vertices) > count, "swim proxy kept its sparse faces"
assert off_skin(close_swim).min() >= 0.010, "swim basis stayed inside body"
assert off_skin(close_swim, "plus").min() >= 0.025, "swim plus shape stayed inside fuller body"

# a waistband bridges a hollow (hull_fit): cloth sunk into the gap between
# two legs comes out to the hull, cloth standing off it comes in, and a
# vertex the ramp leaves out stays
cleft = np.array([[0.0, 0.01, 0.5], [0.0, -0.2, 0.5], [0.0, 0.3, 0.5]])
fitted = outfits.hull_fit(cleft, np.array([1.0, 1.0, 0.0]), np.vstack([np.column_stack([x + 0.07 * np.cos(np.linspace(0, 2 * np.pi, 48)), 0.07 * np.sin(np.linspace(0, 2 * np.pi, 48)), np.full(48, 0.5)]) for x in (-0.1, 0.1)]), 0.008)
assert np.allclose(np.abs(fitted[:2, 1]), 0.078, atol=0.002), f"the band sits {fitted[:2, 1]} off the legs' midline, not on their hull"
assert np.allclose(fitted[2], cleft[2]), "cloth outside the band moved"

# only_in takes cloth past the outline in and leaves cloth inside it alone
wide = np.array([[0.0, -0.2, 0.5], [0.0, -0.05, 0.5]])
taken = outfits.hull_fit(wide, np.ones(2), np.vstack([np.column_stack([x + 0.07 * np.cos(np.linspace(0, 2 * np.pi, 48)), 0.07 * np.sin(np.linspace(0, 2 * np.pi, 48)), np.full(48, 0.5)]) for x in (-0.1, 0.1)]), 0.04, only_in=True)
assert np.isclose(taken[0, 1], -0.11, atol=0.002) and np.allclose(taken[1], wide[1]), f"only_in moved {taken}"

# below the waist outerwear hangs over the outline of the body's cross-section
# (drape): between two legs it bridges the gap, standing OVER_HIPS off their
# hull, not wrapped into the crotch; a wider garment under it pushes it out
# to DRAPE_GAP past that one, but never past DRAPE_CAP; sleeves stay put
square = np.array([[0.5, 0.5], [-0.5, 0.5], [-0.5, -0.5], [0.5, -0.5]])
assert np.allclose(outfits.radius_along(square, np.zeros(2), np.array([[1.0, 0.0], [0.0, -1.0]])), 0.5)
angles = np.linspace(0, 2 * np.pi, 48, endpoint=False)
ring = np.column_stack([np.cos(angles), np.sin(angles)])
legs = np.vstack([np.column_stack([x + 0.07 * ring[:, 0], 0.07 * ring[:, 1], np.full(48, 0.5)]) for x in (-0.1, 0.1)])
# the coat's back, between the legs, at the crotch: 1 cm off the midline
tail = np.array([[0.0, 0.01, 0.5], [0.0, -0.01, 0.5], [0.3, 0.0, 0.5]])
hung = outfits.drape(tail, np.array([1.0, 1.0, 0.0]), legs, np.zeros((0, 3)))
assert np.isclose(abs(hung[0, 1]), 0.07 + outfits.OVER_HIPS, atol=0.002), f"the coat's back sits {hung[0, 1]:.3f} m behind the legs' midline"
assert np.isclose(abs(hung[1, 1]), 0.07 + outfits.OVER_HIPS, atol=0.002), "the coat's front was not hung over both legs"
assert np.allclose(hung[2], tail[2]), "a sleeve was draped"
wide = np.column_stack([0.3 * ring, np.full(48, 0.5)])  # wide trousers: 13 cm past the legs' hull at the front
hung = outfits.drape(tail[:2], np.ones(2), legs, wide)
assert np.allclose(np.abs(hung[:, 1]), 0.07 + outfits.DRAPE_CAP, atol=0.002), "a coat ballooned past DRAPE_CAP over wide trousers"
snug = np.column_stack([0.17 * ring * (1, 0.11 / 0.17), np.full(48, 0.5)])  # trousers 4 cm past the legs at the front
hung = outfits.drape(tail[:2], np.ones(2), legs, snug)
assert np.allclose(np.abs(hung[:, 1]), 0.11 + outfits.DRAPE_GAP, atol=0.003), f"the coat sits {np.abs(hung[:, 1]).min():.3f} m out, not DRAPE_GAP past the trousers"

# a downloaded bottom's waistband is pressed in under any top, in every
# body shape (the plus doll's waistband against the plus body), and the
# trouser legs below the hips keep their shape
shaped = ball("Body_shaped", 0.15)
plus = shaped.data.shape_keys.key_blocks["plus"]
plus.data.foreach_set("co", (np.array([v.co[:] for v in shaped.data.vertices]) - (0, 0, 1.2)).ravel() * (0.17 / 0.15) + np.tile((0, 0, 1.2), len(shaped.data.vertices)))
belt = ball("Bottom_belt", 0.18)
belt_plus = belt.data.shape_keys.key_blocks["plus"]
belt_plus.data.foreach_set("co", (np.array([v.co[:] for v in belt.data.vertices]) - (0, 0, 1.2)).ravel() * (0.21 / 0.18) + np.tile((0, 0, 1.2), len(belt.data.vertices)))
legs = ball("Bottom_legs", 0.18)
outfits.layer(shaped, [belt], hip=0.0, waist=0.0, belts={"Bottom_belt": "trousers"})  # all of it above the waist
assert off_skin(belt).max() < outfits.BELT + 0.002, f"the waistband sits {off_skin(belt).max():.3f} m out, past any top"
held = np.linalg.norm(np.array([d.co[:] for d in belt_plus.data]) - (0, 0, 1.2), axis=1) - 0.17
assert held.max() < outfits.BELT + 0.002, f"on the plus body the waistband sits {held.max():.3f} m out"
# The coarse cargo mesh's waistband cannot safely be pressed inside the skin:
# intervening faces cross it when the hips flex. Preserve a small positive gap.
cargo = ball("Bottom_cargo-pants", 0.18)
outfits.layer(shaped, [cargo], hip=0.0, waist=0.0, belts={"Bottom_cargo-pants": "trousers"})
assert off_skin(cargo).min() > 0.010, "cargo waistband pressed through skin"
outfits.layer(shaped, [legs], hip=2.0, waist=2.1, belts={"Bottom_legs": "trousers"})  # all of it below the hips
assert np.allclose(off_skin(legs), 0.03, atol=0.002), "trouser legs below the hips were pressed"
# a skirt is pressed at its waistband only: below the waist its ruffles keep
# their shape where trousers would be pressed to the hips
frill = ball("Bottom_frill", 0.18)
outfits.layer(shaped, [frill], hip=0.0, waist=2.0, belts={"Bottom_frill": "skirt"})  # below the waist, above the hips
assert np.allclose(off_skin(frill), 0.03, atol=0.002), "a skirt was pressed below its waistband"

# under outerwear a dress's skirt (or a skirt) is pressed in to HIP_PRESS
# around the hips only, where every jacket's hem lies; further down it keeps
# its flare for a coat to hang over
flare = ball("Dress_flare", 0.20)  # 5 cm off the skin
outfits.layer(body, [flare], hip=1.25, waist=1.3)
co = np.array([d.co[:] for d in flare.data.shape_keys.key_blocks["under_outer"].data])
pressed = off_skin(flare, "under_outer")
hips_band = (co[:, 2] > 1.16) & (co[:, 2] < 1.3)
assert pressed[hips_band].max() < outfits.HIP_PRESS + 0.002, f"a skirt sits {pressed[hips_band].max():.3f} m out around the hips under a coat"
assert np.allclose(pressed[co[:, 2] < 1.04], 0.05, atol=0.002), "a skirt was pressed far below the hips"

# cloth that stays over a shoe is moved out to stand OVER_SHOE off the shoe's
# outer surface (over_shoe): a leg 2 mm outside a boot needs the rest (4 mm,
# well past the spheres' faceting), a leg already 2 cm out needs nothing

boot = ball("Shoes_boot", 0.10, keys=False)
boot_bvh = BVHTree.FromObject(boot, bpy.context.evaluated_depsgraph_get())
for radius, need in ((0.102, outfits.OVER_SHOE - 0.002), (0.12, 0.0)):
    leg = ball("Bottom_leg", radius, keys=False)
    co = np.array([v.co[:] for v in leg.data.vertices])
    radial = co - (0, 0, 1.2)
    radii = np.linalg.norm(radial, axis=1)
    deficit = outfits.over_shoe(co, np.tile((0, 0, 1.2), (len(co), 1)), radial / radii[:, None], radii, boot_bvh, 10.0)
    assert np.allclose(deficit, need, atol=0.001), f"a leg {radius - 0.1:.3f} m outside the boot moves {deficit.min():.4f}..{deficit.max():.4f} m"
    if need:
        assert (deficit > need / 2).all(), "cloth too near the boot was left where it was"
    bpy.data.objects.remove(leg)

# the other leg's boot, across the midline, never pushes this leg's cloth
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.08, location=(-0.1, 0, 1.2))  # the inward cast starts inside it
other = bpy.context.active_object
bpy.ops.object.transform_apply(location=True)
other_bvh = BVHTree.FromObject(other, bpy.context.evaluated_depsgraph_get())
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.12, location=(0.2, 0, 1.2))
leg = bpy.context.active_object
bpy.ops.object.transform_apply(location=True)
co = np.array([v.co[:] for v in leg.data.vertices])
radial = co - (0.2, 0, 1.2)
radii = np.linalg.norm(radial, axis=1)
deficit = outfits.over_shoe(co, np.tile((0.2, 0, 1.2), (len(co), 1)), radial / radii[:, None], radii, other_bvh, 10.0)
assert deficit.max() == 0.0, f"the other leg's boot pushed this leg {deficit.max():.3f} m"
bpy.data.objects.remove(other)
bpy.data.objects.remove(leg)
# a garment tucks into a shoe only if most of it tucks in whole (tucks_in)
assert outfits.tucks_in(np.array([-0.01, 0.0, 0.005, 0.01]))
assert not outfits.tucks_in(np.array([0.005, 0.01, 0.012, 0.03, 0.05])), "a half-tucked leg crosses the boot"
assert not outfits.tucks_in(np.array([0.03, 0.04, 0.05])), "a wide leg was tucked"

# Straight jeans tucked into the knee boot must clear its shaft even when
# a few vertices would otherwise fade out and the plus morph widens the denim.
def tube(name, radius, height_range, plus):
    """A leg-shaped cylinder centered on x = 0.2 (the left leg) over the given
    heights, with a "plus" key that widens it by the fraction `plus`: stands
    in for a boot shaft or trouser leg."""
    bpy.ops.mesh.primitive_cylinder_add(
        radius=radius, depth=height_range[1] - height_range[0],
        location=(0.2, 0, sum(height_range) / 2),
    )
    ob = bpy.context.active_object
    bpy.ops.object.transform_apply(location=True)
    ob.name = name
    ob.shape_key_add(name="Basis")
    key = ob.shape_key_add(name="plus")
    for v in key.data:
        v.co.x += (v.co.x - 0.2) * plus
        v.co.y *= 1 + plus
    return ob


rig_bones = {
    f"mixamorig:{side}{bone}": SimpleNamespace(head_local=(x, 0, z))
    for side, x in (("Left", 0.2), ("Right", -0.2))
    for bone, z in (("Leg", 0.50), ("Foot", 0.07))
}
ctx = SimpleNamespace(rig=SimpleNamespace(data=SimpleNamespace(bones=rig_bones)))
for shoe in ("boots", "knee-high-boots"):
    boot = tube(f"Shoes_{shoe}", 0.07, (0.03, 0.35), 0.0)
    jeans = tube("Bottom_straight-jeans", 0.065, (0.14, 0.48), 0.30)
    for v in jeans.data.vertices:
        # A single wide flap at the shin should tuck along with the rest of the leg.
        if v.co.z < 0.35 and v.co.x > 0.264 and abs(v.co.y) < 0.001:
            v.co.x += 0.05
            for key in jeans.data.shape_keys.key_blocks:
                key.data[v.index].co.x += 0.05
    boot_bvh = BVHTree.FromObject(boot, bpy.context.evaluated_depsgraph_get())
    outfits.into_shoes(ctx, jeans, [(shoe, 0.35, boot_bvh, None, outfits.shaped_bvhs(boot))])
    jeans.data.shape_keys.key_blocks[f"in_{shoe}"].value = 1
    jeans.data.shape_keys.key_blocks["plus"].value = 1
    bpy.context.view_layer.update()
    denim = jeans.evaluated_get(bpy.context.evaluated_depsgraph_get())
    shaft_radius = max(
        np.hypot(v.co.x - 0.2, v.co.y) for v in denim.data.vertices if v.co.z < 0.35
    )
    assert shaft_radius < 0.069, f"tucked denim reaches {shaft_radius:.3f} m from the axis of a 0.070 m boot"
    for vertex, plus_vertex in zip(denim.data.vertices, jeans.data.shape_keys.key_blocks["plus"].data, strict=True):
        if vertex.co.z > 0.43:
            assert (vertex.co - plus_vertex.co).length < 1e-6, "the knee-boot tuck moved the thigh"
    bpy.data.objects.remove(jeans, do_unlink=True)
    bpy.data.objects.remove(boot, do_unlink=True)

# Any leg that tucks into a shoe goes in whole: cloth 2 to 4 cm out from
# the shoe's wall (where a fade once left it lying on the sock, showing
# through in patches) ends INSIDE behind the wall like the rest
sock = tube("Shoes_sneakers", 0.07, (0.03, 0.22), 0.0)
jeans = tube("Bottom_mom-jeans", 0.075, (0.10, 0.48), 0.0)
for v in jeans.data.vertices:
    if v.co.z < 0.22 and v.co.x > 0.27 and abs(v.co.y) < 0.001:
        v.co.x = 0.2 + 0.07 + 0.027
        for key in jeans.data.shape_keys.key_blocks:
            key.data[v.index].co.x = v.co.x
sock_bvh = BVHTree.FromObject(sock, bpy.context.evaluated_depsgraph_get())
outfits.into_shoes(ctx, jeans, [("sneakers", 0.22, sock_bvh, None, {})])
jeans.data.shape_keys.key_blocks["in_sneakers"].value = 1
jeans.data.shape_keys.key_blocks["plus"].value = 0
bpy.context.view_layer.update()
denim = jeans.evaluated_get(bpy.context.evaluated_depsgraph_get())
inside = [np.hypot(v.co.x - 0.2, v.co.y) for v in denim.data.vertices if v.co.z < 0.21]
assert max(inside) < 0.07 - outfits.INSIDE / 2, f"tucked cloth lies {max(inside) - 0.07:+.4f} m from the sock's wall"
bpy.data.objects.remove(jeans, do_unlink=True)
bpy.data.objects.remove(sock, do_unlink=True)

blouse = ball("Top_blouse", 0.16)
blouse.data.uv_layers.new(name="UVMap")
blouse.vertex_groups.new(name="spine").add(list(range(len(blouse.data.vertices))), 1.0, "REPLACE")
blouse.data.materials.append(bpy.data.materials.new("cloth"))
before = len(blouse.data.vertices)
crown = max(v.co.z for v in blouse.data.vertices)
outfits.butterfly_sleeves(blouse, np.array([0.12, 0.0, 1.3]))
wings = np.array([v.co[:] for v in blouse.data.vertices])[before:]
assert len(wings), "no butterfly sleeves were added"
assert wings[:, 2].max() > crown + 0.04, "the butterfly sleeves don't stand above the shoulders"
half = len(wings) // 2
assert np.allclose(wings[:half] * (-1, 1, 1), wings[half:], atol=1e-6), "the two sleeves don't mirror"
assert all(g.name == "spine" for g in blouse.vertex_groups), "the sleeves brought in bone groups of their own"
# cylindrical UVs: v is the height, u the arc length at UV_RADIUS, and no
# polygon spans the back seam (a smeared fabric strip) because its negative
# u's are carried one turn up
cyl = ball("Top_cyl", 0.16)
while cyl.data.uv_layers:
    cyl.data.uv_layers.remove(cyl.data.uv_layers[0])
outfits.cylinder_uv(cyl)
uvs = cyl.data.uv_layers["UVMap"].data
turn = 2 * np.pi * outfits.UV_RADIUS
for poly in cyl.data.polygons:
    if any(np.hypot(cyl.data.vertices[v].co.x, cyl.data.vertices[v].co.y) < 1e-3 for v in poly.vertices):
        continue  # a pole on the axis has no angle; no garment has one
    us = [uvs[i].uv[0] for i in poly.loop_indices]
    assert max(us) - min(us) <= turn / 2, f"a polygon spans the seam: {us}"
for loop in cyl.data.loops:
    assert np.isclose(uvs[loop.index].uv[1], cyl.data.vertices[loop.vertex_index].co.z, atol=1e-5), "v is not the height"
bpy.data.objects.remove(cyl, do_unlink=True)

# a heeled boot's toe box sits below the flat foot's toe joint: tuck_foot
# pulls the toes in toward the box's middle, not up to the joint (which
# left them out through the knee-high boots' instep, #769)
foot_bones = {
    f"mixamorig:{side}{bone}": SimpleNamespace(head_local=(x, y, z))
    for side, x in (("Left", 0.1), ("Right", -0.1))
    for bone, y, z in (("Leg", 0.0, 0.5), ("Foot", 0.0, 0.07), ("ToeBase", -0.14, 0.02))
}
foot_ctx = SimpleNamespace(rig=SimpleNamespace(data=SimpleNamespace(bones=foot_bones)))
toes = np.array([[0.1, -0.14, 0.035], [-0.1, -0.14, 0.035]])  # skin on top of each toe joint
low_box = np.array([[sx * 0.1 + dx, -0.14 + dy, z] for sx in (1, -1) for dx in (-0.01, 0.01) for dy in (-0.01, 0.01) for z in (-0.055, -0.015)])
moved = toes + footwear.tuck_foot(foot_ctx, toes, low_box)
for p, side in zip(moved, (1, -1)):
    # onto the axis from the ankle to a third of the way up the box, inside the boot
    ankle, box = np.array([side * 0.1, 0.0, 0.07]), np.array([side * 0.1, -0.14, -0.055 + 0.04 / 3])
    axis = box - ankle
    off = np.linalg.norm(p - (ankle + (p - ankle) @ axis / (axis @ axis) * axis))
    assert off < 0.002, f"toe skin left {off * 1000:.1f} mm off the axis into a low toe box"
# a flat shoe's box around the joint, or one under 1 cm low (sneakers, the
# platform boots), or a column of under 3 vertices, leaves the pull as it was
for box, why in ((low_box + (0, 0, 0.06), "a flat shoe"), (low_box + (0, 0, 0.046), "a toe box 9 mm low"),
                 (low_box[::4], "a sparse column")):
    assert np.allclose(footwear.tuck_foot(foot_ctx, toes, box), footwear.tuck_foot(foot_ctx, toes)), f"{why} moved the toe axis"
# the stronger pull fades in under the ankle: skin just above and just
# below the ankle's height, well forward of it, moves about the same
pair = np.array([[0.1, -0.08, 0.07005], [0.1, -0.08, 0.06995]])
step = footwear.tuck_foot(foot_ctx, pair, low_box)
assert np.linalg.norm(step[0] - step[1]) < 0.002, f"the pull jumps {np.linalg.norm(step[0] - step[1]) * 1000:.1f} mm at the ankle's height"

# cover_skin encodes covered interior skin as a fixed +0.01 X offset while
# keeping bare hems/borders at zero, excluding opposing arm normals under
# torso garments, emitting a neutral key for sheer garments, and delegating
# from tuck() when garment["cover"] is truthy.
def quad_grid(name, xs, zs, y=0.0, flip=False, keys=True):
    """A vertical grid of quads in the xz plane at depth `y`, standing in for
    skin or a garment panel; `flip` reverses the winding (an opposing
    normal) and `keys` adds a Basis shape key."""
    verts = [(x, y, z) for z in zs for x in xs]
    nx = len(xs)
    faces = []
    for r in range(len(zs) - 1):
        for c in range(nx - 1):
            a = r * nx + c
            q = (a, a + 1, a + nx + 1, a + nx)
            faces.append(q[::-1] if flip else q)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    if keys:
        ob.shape_key_add(name="Basis")
    return ob


def key_delta(ob, key_name):
    """Per-vertex offset of shape key `key_name` from the Basis."""
    keys = ob.data.shape_keys.key_blocks
    basis = np.array([v.co[:] for v in keys["Basis"].data])
    target = np.array([v.co[:] for v in keys[key_name].data])
    return target - basis


cover_body = quad_grid("CoverBody", (-0.02, 0.0, 0.02, 0.30), (1.004, 1.10, 1.196, 1.25))
body_co = np.array([v.co[:] for v in cover_body.data.vertices])
cover_top = quad_grid("Top_tank", (-0.10, 0.10), (1.00, 1.20), y=-0.02, keys=False)
flipped_top = quad_grid("Top_bodice", (-0.10, 0.10), (1.00, 1.20), y=-0.02, flip=True, keys=False)
flipped_bottom = quad_grid("Bottom_shorts", (-0.10, 0.10), (1.00, 1.20), y=-0.02, flip=True, keys=False)

# 1 & 2: interior skin gets +0.01 X; near-hem (4 mm < 8 mm/sqrt(2)), outside-hem,
# and out-of-bbox skin stay at zero; Y and Z never move.
outfits.cover_skin(cover_body, cover_top, "tank")
tank_key = cover_body.data.shape_keys.key_blocks["cover_tank"]
assert tank_key.value == 0, f"cover_tank key value should default to 0, got {tank_key.value}"
expected_mask = (np.abs(body_co[:, 0]) < 0.05) & np.isclose(body_co[:, 2], 1.10)
expected_delta = np.zeros_like(body_co)
expected_delta[expected_mask, 0] = 0.01
delta = key_delta(cover_body, "cover_tank")
assert np.allclose(delta, expected_delta, atol=1e-6), f"unexpected cover_tank delta: {delta}"
assert np.allclose(delta[:, 1:], 0.0, atol=1e-6), "cover_skin moved Y or Z coordinates"

# The open robe's front slit exposes skin from oblique views even when normal
# rays meet the panel. The central front corridor must remain visible.
outfits.cover_skin(cover_body, cover_top, "bathrobe")
assert np.allclose(key_delta(cover_body, "cover_bathrobe"), 0.0), "open robe hid skin in its front opening"

# 3: arm vertices (weight > 0.5) whose normal opposes a torso garment stay bare,
# while non-arm torso vertices, aligned arm normals, and non-torso garments hide.
arm_group = cover_body.vertex_groups.new(name="mixamorig:LeftArm")
arm_idx = [i for i, p in enumerate(body_co) if np.isclose(p[0], 0.02)]
mid_idx = [i for i, p in enumerate(body_co) if np.isclose(p[0], 0.0)]
arm_group.add(arm_idx, 1.0, "REPLACE")
arm_group.add(mid_idx, 0.4, "REPLACE")

outfits.cover_skin(cover_body, flipped_top, "bodice")
bodice_delta = key_delta(cover_body, "cover_bodice")
bodice_expected = expected_delta.copy()
bodice_expected[arm_idx, 0] = 0.0
assert np.allclose(bodice_delta, bodice_expected, atol=1e-6), f"arm normal leaked into bodice cover: {bodice_delta}"

outfits.cover_skin(cover_body, cover_top, "sleeve")
assert np.allclose(key_delta(cover_body, "cover_sleeve"), expected_delta, atol=1e-6), "aligned arm skin under sleeve was left bare"

outfits.cover_skin(cover_body, flipped_bottom, "shorts")
assert np.allclose(key_delta(cover_body, "cover_shorts"), expected_delta, atol=1e-6), "non-torso garment applied arm-normal exclusion"

# 4: sheer garments produce a neutral (zero) cover key.
cover_top["sheer"] = True
outfits.cover_skin(cover_body, cover_top, "mesh-top")
sheer_key = cover_body.data.shape_keys.key_blocks["cover_mesh-top"]
assert sheer_key.value == 0, "sheer cover key should default to 0"
assert np.allclose(key_delta(cover_body, "cover_mesh-top"), 0.0, atol=1e-6), "sheer garment hid skin"
del cover_top["sheer"]

# 5: tuck() delegates to cover_skin() (including pose) when garment["cover"] is truthy.
cover_top["cover"] = True
outfits.tuck(None, cover_body, cover_top, "delegated")
assert "cover_delegated" in cover_body.data.shape_keys.key_blocks, "tuck() did not create cover_ key"
assert "tuck_delegated" not in cover_body.data.shape_keys.key_blocks, "tuck() fell through to sink path"
assert cover_body.data.shape_keys.key_blocks["cover_delegated"].value == 0
assert np.allclose(key_delta(cover_body, "cover_delegated"), expected_delta, atol=1e-6), "delegated cover key mismatch"

pose = np.zeros_like(body_co)
pose[np.isclose(body_co[:, 2], 1.25), 2] = -0.15
outfits.tuck(None, cover_body, cover_top, "posed", pose=pose)
posed_mask = (np.abs(body_co[:, 0]) < 0.05) & (np.isclose(body_co[:, 2], 1.10) | np.isclose(body_co[:, 2], 1.25))
posed_expected = np.zeros_like(body_co)
posed_expected[posed_mask, 0] = 0.01
assert np.allclose(key_delta(cover_body, "cover_posed"), posed_expected, atol=1e-6), "tuck() did not forward pose to cover_skin"

# 6: a garment without the "cover" flag gets the same mask, and no tuck_ key
# that would move the skin (#1182: clothes fit the body)
del cover_top["cover"]
outfits.tuck(None, cover_body, cover_top, "plain")
keys = cover_body.data.shape_keys.key_blocks
assert "tuck_plain" not in keys, "tuck() still writes a sink key"
assert np.allclose(key_delta(cover_body, "cover_plain"), expected_delta, atol=1e-6), "an unflagged garment's mask differs"

for obj in (cover_body, cover_top, flipped_top, flipped_bottom):
    bpy.data.objects.remove(obj, do_unlink=True)

# 7: a closed boot whose upper sits 1.5 cm under the flat foot's toes, with
# its toe box low (a heeled boot's, #769): the toe skin pokes out of it, so
# its own normal rays start outside the boot and miss it, but rays from the
# foot's axis (tuck_foot) out through it meet the boot: masked. Skin above
# the ankle stays, and an open shoe never takes the foot test.
def patch(name, xs, ys, z):
    """A flat, upward-facing grid of skin at height z."""
    verts = [(x, y, z) for y in ys for x in xs]
    n = len(xs)
    faces = [(r * n + c, r * n + c + 1, (r + 1) * n + c + 1, (r + 1) * n + c) for r in range(len(ys) - 1) for c in range(n - 1)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.shape_key_add(name="Basis")
    return ob


def toe_box(name):
    """A closed box around the whole foot, its top 1.5 cm under the toes' skin,
    with a column of vertices around the toe joint well under it (tuck_foot
    lowers its axis into the box)."""
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
    bmesh.ops.scale(bm, vec=(0.06, 0.20, 0.075), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0.1, -0.07, -0.0175), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    return ob


toe_skin = patch("FootSkin", (0.08, 0.10, 0.12), (-0.16, -0.14, -0.12), 0.035)
shin_skin = patch("ShinSkin", (0.08, 0.10, 0.12), (-0.02, 0.0, 0.02), 0.09)
bpy.context.view_layer.objects.active = toe_skin
toe_skin.select_set(True)
shin_skin.select_set(True)
bpy.ops.object.join()
foot_skin = toe_skin
foot_co = np.array([v.co[:] for v in foot_skin.data.vertices])
for shoe_name in ("Shoes_test-boots", "Shoes_flip-flops"):
    box = toe_box(shoe_name)
    outfits.cover_skin(foot_skin, box, shoe_name.split("_", 1)[1], ctx=foot_ctx)
    marked = key_delta(foot_skin, f"cover_{shoe_name.split('_', 1)[1]}")[:, 0] > 0.005
    toes_in = foot_co[:, 2] < 0.05
    if shoe_name == "Shoes_flip-flops":
        assert not marked.any(), "an open shoe hid skin no cloth covers"
    else:
        assert marked[toes_in].all(), f"toes poking out of a low toe box stay shown: {marked[toes_in]}"
        assert not marked[~toes_in].any(), "skin above the ankle was hidden"
    bpy.data.objects.remove(box, do_unlink=True)
bpy.data.objects.remove(foot_skin, do_unlink=True)

# 8: the ankle can stand out of a narrow boot shaft too (a heeled boot): skin
# 2 cm outside the shaft's side, above the ankle, is masked by horizontal
# rays from the leg's axis (leg_rays); an open shoe's never is, and neither
# is skin above the boot's top.
ankle_skin = bpy.data.objects.new("AnkleSkin", bpy.data.meshes.new("AnkleSkin"))
bpy.context.collection.objects.link(ankle_skin)
side_ys, side_zs = (-0.03, 0.0, 0.03), (0.10, 0.13, 0.16, 0.26, 0.29)
ankle_skin.data.from_pydata(
    [(0.15, y, z) for z in side_zs for y in side_ys], [],
    [(r * 3 + c, r * 3 + c + 1, (r + 1) * 3 + c + 1, (r + 1) * 3 + c) for r in range(len(side_zs) - 1) for c in range(2)],
)
ankle_skin.data.update()
ankle_skin.shape_key_add(name="Basis")
ankle_co = np.array([v.co[:] for v in ankle_skin.data.vertices])
for shoe_name in ("Shoes_tall-boots", "Shoes_gladiator-sandals"):
    me = bpy.data.meshes.new(shoe_name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=9, use_grid_fill=True)
    bmesh.ops.scale(bm, vec=(0.06, 0.20, 0.255), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(0.1, -0.07, 0.0725), verts=bm.verts)  # z -0.055 to 0.20
    bm.to_mesh(me)
    bm.free()
    shaft = bpy.data.objects.new(shoe_name, me)
    bpy.context.collection.objects.link(shaft)
    short = shoe_name.split("_", 1)[1]
    outfits.cover_skin(ankle_skin, shaft, short, ctx=foot_ctx)
    marked = key_delta(ankle_skin, f"cover_{short}")[:, 0] > 0.005
    in_shaft = ankle_co[:, 2] < 0.17
    if short == "gladiator-sandals":
        assert not marked.any(), "an open shoe hid the ankle"
    else:
        assert marked[in_shaft].all(), f"ankle skin out of the boot shaft stays shown: {marked}"
        assert not marked[~in_shaft].any(), "skin above the boot's top was hidden"
    bpy.data.objects.remove(shaft, do_unlink=True)
bpy.data.objects.remove(ankle_skin, do_unlink=True)

# Thigh-high clearance: leg_rays follows UpLeg -> Leg horizontally above the
# knee instead of clamping ray origins at the knee joint.
thigh_bones = {
    "mixamorig:LeftUpLeg": SimpleNamespace(head_local=(0.12, 0.0, 0.90)),
    "mixamorig:LeftLeg": SimpleNamespace(head_local=(0.18, 0.0, 0.50)),
    "mixamorig:LeftFoot": SimpleNamespace(head_local=(0.18, 0.0, 0.07)),
    "mixamorig:RightUpLeg": SimpleNamespace(head_local=(-0.12, 0.0, 0.90)),
    "mixamorig:RightLeg": SimpleNamespace(head_local=(-0.18, 0.0, 0.50)),
    "mixamorig:RightFoot": SimpleNamespace(head_local=(-0.18, 0.0, 0.07)),
}
pts = np.array([[0.25, -0.10, 0.70], [0.25, 0.0, 0.02]])
origs, rads, unit_rays = outfits.leg_rays(thigh_bones, pts)
assert np.allclose(origs[0], [0.15, 0.0, 0.70], atol=1e-6), f"thigh ray not interpolated horizontally: {origs[0]}"
assert np.allclose(origs[1], [0.18, 0.0, 0.02], atol=1e-6), f"foot ray not clamped to ankle XY: {origs[1]}"
assert np.allclose(unit_rays[:, 2], 0.0, atol=1e-6), f"leg_rays are not horizontal: {unit_rays}"

# clear_boot_points pushes sparse garment faces out past a localized boot peak
# that misses every garment vertex (including with oblique vertex rays), and
# validates the resulting face surface directly.
skirt = quad_grid("Bottom_mini", (0.05, 0.30), (0.60, 0.90), y=-0.05, keys=False)
skirt_co = np.array([v.co[:] for v in skirt.data.vertices])
skirt_faces = [tuple(p.vertices) for p in skirt.data.polygons]
_, _, skirt_rays = outfits.leg_rays(thigh_bones, skirt_co)
boot_peak = np.array([[0.18, -0.07, 0.75], [0.18, -0.20, 0.50]])  # peak pokes 2 cm out; lower point is below hem
pushed = outfits.clear_boot_points(skirt_co, skirt_rays, np.zeros(len(skirt_co)), skirt_faces, boot_peak, thigh_bones)
new_skirt = skirt_co + skirt_rays * pushed[:, None]
skirt_bvh = BVHTree.FromPolygons([tuple(p) for p in new_skirt], skirt_faces)
peak_orig, peak_rad, peak_ray = outfits.leg_rays(thigh_bones, boot_peak[:1])
peak_hit = skirt_bvh.ray_cast(tuple(peak_orig[0]), tuple(peak_ray[0]), peak_rad[0] + 0.05)
assert peak_hit[0] is not None and peak_hit[3] >= peak_rad[0] + outfits.OVER_SHOE - 0.001, (
    f"final face did not clear boot peak: dist={peak_hit[3]} need={peak_rad[0] + outfits.OVER_SHOE}"
)
# Oblique vertex rays still achieve the requested final-surface clearance.
oblique_rays = np.tile(np.array([0.75, -np.sqrt(1 - 0.75**2), 0.0]), (len(skirt_co), 1))
oblique_push = outfits.clear_boot_points(
    skirt_co, oblique_rays, np.zeros(len(skirt_co)), skirt_faces, boot_peak[:1], thigh_bones
)
oblique_skirt = skirt_co + oblique_rays * oblique_push[:, None]
oblique_bvh = BVHTree.FromPolygons([tuple(p) for p in oblique_skirt], skirt_faces)
oblique_hit = oblique_bvh.ray_cast(tuple(peak_orig[0]), tuple(peak_ray[0]), peak_rad[0] + 0.05)
assert oblique_hit[0] is not None and oblique_hit[3] >= peak_rad[0] + outfits.OVER_SHOE - 0.001, (
    f"oblique vertex rays fell short of requested clearance: dist={oblique_hit[3]} need={peak_rad[0] + outfits.OVER_SHOE}"
)
# Boot faces spanning from below z_min to above z_max are sampled even when
# none of their vertices fall inside the garment's vertical range.
span_boot_co = np.array([[0.16, -0.08, 0.40], [0.20, -0.08, 0.40], [0.18, -0.08, 1.05]])
span_boot_faces = [(0, 1, 2)]
span_push = outfits.clear_boot_points(
    skirt_co, skirt_rays, np.zeros(len(skirt_co)), skirt_faces, span_boot_co, thigh_bones, boot_faces=span_boot_faces
)
span_skirt = skirt_co + skirt_rays * span_push[:, None]
span_bvh = BVHTree.FromPolygons([tuple(p) for p in span_skirt], skirt_faces)
span_probe = np.array([[0.18, -0.08, 0.75]])
sp_orig, sp_rad, sp_ray = outfits.leg_rays(thigh_bones, span_probe)
sp_hit = span_bvh.ray_cast(tuple(sp_orig[0]), tuple(sp_ray[0]), sp_rad[0] + 0.05)
assert sp_hit[0] is not None and sp_hit[3] >= sp_rad[0] + outfits.OVER_SHOE - 0.001, (
    f"spanning boot face was not cleared: dist={sp_hit[3]} need={sp_rad[0] + outfits.OVER_SHOE}"
)
bpy.data.objects.remove(skirt, do_unlink=True)

# Flared boots tuck non-skirt trousers in (even wide ones), while skirts stay over.
flare_bones = {
    "mixamorig:LeftUpLeg": SimpleNamespace(head_local=(0.20, 0.0, 0.90)),
    "mixamorig:LeftLeg": SimpleNamespace(head_local=(0.20, 0.0, 0.50)),
    "mixamorig:LeftFoot": SimpleNamespace(head_local=(0.20, 0.0, 0.07)),
    "mixamorig:RightUpLeg": SimpleNamespace(head_local=(-0.20, 0.0, 0.90)),
    "mixamorig:RightLeg": SimpleNamespace(head_local=(-0.20, 0.0, 0.50)),
    "mixamorig:RightFoot": SimpleNamespace(head_local=(-0.20, 0.0, 0.07)),
}
thigh_ctx = SimpleNamespace(rig=SimpleNamespace(data=SimpleNamespace(bones=flare_bones)))
flare_boot = tube("Shoes_hero-boots-5", 0.09, (0.03, 0.58), 0.0)
wide_pants = tube("Bottom_cargo-pants", 0.12, (0.06, 0.80), 0.0)
flared_skirt = tube("Bottom_black-mini", 0.12, (0.45, 0.80), 0.0)
# Put boot peak slightly outside skirt radius so the skirt must push out.
flare_bvh = BVHTree.FromObject(flare_boot, bpy.context.evaluated_depsgraph_get())
boot_pts = {"hero-boots-5": {"Basis": np.array([[0.20, -0.14, 0.52]])}}
outfits.into_shoes(thigh_ctx, wide_pants, [("hero-boots-5", 0.58, flare_bvh, None, {})], boot_points=boot_pts, is_skirt=False)
outfits.into_shoes(thigh_ctx, flared_skirt, [("hero-boots-5", 0.58, flare_bvh, None, {})], boot_points=boot_pts, is_skirt=True)
pants_in = np.array([d.co[:] for d in wide_pants.data.shape_keys.key_blocks["in_hero-boots-5"].data])
pants_r = np.hypot(pants_in[pants_in[:, 2] < 0.50, 0] - 0.20, pants_in[pants_in[:, 2] < 0.50, 1])
assert pants_r.max() < 0.09, f"trousers did not tuck into flared boot: r={pants_r.max():.3f}"
skirt_in = np.array([d.co[:] for d in flared_skirt.data.shape_keys.key_blocks["in_hero-boots-5"].data])
skirt_delta = np.linalg.norm(skirt_in - np.array([v.co[:] for v in flared_skirt.data.vertices]), axis=1)
assert skirt_delta.max() > 0.01 and (np.hypot(skirt_in[:, 0] - 0.2, skirt_in[:, 1]) >= 0.119).all(), "skirt tucked instead of clearing flared boot"
bpy.data.objects.remove(flare_boot, do_unlink=True)
bpy.data.objects.remove(wide_pants, do_unlink=True)
bpy.data.objects.remove(flared_skirt, do_unlink=True)

# Sparse trousers with vertices only at the ankle and above the cuff still tuck
# their spanning edge inside the boot shaft via tuck_shaft's edge pass.
sparse_boot = tube("Shoes_hero-boots-4", 0.06, (0.03, 0.35), 0.0)
sparse_pants = bpy.data.objects.new("Bottom_sparse", bpy.data.meshes.new("Bottom_sparse"))
bpy.context.collection.objects.link(sparse_pants)
sparse_pants.data.from_pydata([(0.2 + 0.10, 0.0, 0.08), (0.2 + 0.10, 0.0, 0.37)], [(0, 1)], [])
sparse_pants.shape_key_add(name="Basis")
sparse_bvh = BVHTree.FromObject(sparse_boot, bpy.context.evaluated_depsgraph_get())
sparse_co = np.array([v.co[:] for v in sparse_pants.data.vertices])
sparse_orig, _, _ = outfits.leg_rays(rig_bones, sparse_co)
sparse_move = outfits.tuck_shaft(sparse_co, sparse_co, sparse_orig, 0.35, sparse_bvh, {}, {}, edges=np.array([[0, 1]]))
sparse_end = sparse_co + sparse_move
mid = (sparse_end[0] + sparse_end[1]) / 2
assert np.hypot(mid[0] - 0.2, mid[1]) < 0.059, f"sparse trouser edge still pokes outside boot shaft: r={np.hypot(mid[0] - 0.2, mid[1]):.3f}"
bpy.data.objects.remove(sparse_boot, do_unlink=True)
bpy.data.objects.remove(sparse_pants, do_unlink=True)

# Sparse trousers with an edge spanning past top + taper still tuck the
# crossing segment inside the shaft without moving the high upper vertex.
tall_boot = tube("Shoes_hero-boots-4", 0.06, (0.03, 0.35), 0.0)
tall_pants = bpy.data.objects.new("Bottom_tall_sparse", bpy.data.meshes.new("Bottom_tall_sparse"))
bpy.context.collection.objects.link(tall_pants)
tall_pants.data.from_pydata([(0.2 + 0.10, 0.0, 0.08), (0.2 + 0.10, 0.0, 0.55)], [(0, 1)], [])
tall_pants.shape_key_add(name="Basis")
tall_bvh = BVHTree.FromObject(tall_boot, bpy.context.evaluated_depsgraph_get())
tall_co = np.array([v.co[:] for v in tall_pants.data.vertices])
tall_orig, _, _ = outfits.leg_rays(rig_bones, tall_co)
tall_move = outfits.tuck_shaft(tall_co, tall_co, tall_orig, 0.35, tall_bvh, {}, {}, edges=np.array([[0, 1]]))
tall_end = tall_co + tall_move
assert np.allclose(tall_end[1], tall_co[1], atol=1e-6), f"high upper vertex moved: {tall_end[1]}"
# At z = 0.25 (inside shaft), interpolated segment must sit inside the 0.06 m boot.
u_check = (0.25 - 0.08) / (0.55 - 0.08)
seg_pt = tall_end[0] * (1 - u_check) + tall_end[1] * u_check
assert np.hypot(seg_pt[0] - 0.2, seg_pt[1]) < 0.059, (
    f"spanning trouser edge intersects boot shaft at z=0.25: r={np.hypot(seg_pt[0] - 0.2, seg_pt[1]):.3f}"
)
bpy.data.objects.remove(tall_boot, do_unlink=True)
bpy.data.objects.remove(tall_pants, do_unlink=True)

# Midline bridges passing through a zero-x vertex are detected just like
# opposite-sign edges, while separate legs touching zero-x are not.
center_co = np.array([[-0.05, -0.05, 0.20], [0.0, -0.05, 0.20], [0.05, -0.05, 0.20]])
assert outfits.legs_bridged(center_co, np.array([[0, 1], [1, 2]]), 0.43)
multi_co = np.array([[-0.05, -0.05, 0.20], [0.0, -0.05, 0.20], [0.0, 0.0, 0.20], [0.05, -0.05, 0.20]])
assert outfits.legs_bridged(multi_co, np.array([[0, 1], [1, 2], [2, 3]]), 0.43)
unbridged_co = np.array([[-0.05, -0.05, 0.20], [0.0, -0.05, 0.20], [0.05, -0.05, 0.20]])
assert not outfits.legs_bridged(unbridged_co, np.array([[0, 1]]), 0.43)

# Center-vertex culotte (5 cm outside boot wall so tucks_in is False) is not
# force-tucked into FLARED_BOOTS.
center_boot = tube("Shoes_hero-boots-5", 0.09, (0.03, 0.58), 0.0)
center_bvh = BVHTree.FromObject(center_boot, bpy.context.evaluated_depsgraph_get())
center_culotte = bpy.data.objects.new("Bottom_center_culotte", bpy.data.meshes.new("Bottom_center_culotte"))
bpy.context.collection.objects.link(center_culotte)
center_culotte.data.from_pydata(
    [(-0.20, -0.14, 0.20), (0.0, -0.14, 0.20), (0.20, -0.14, 0.20), (0.20, -0.14, 0.70)],
    [(0, 1), (1, 2), (2, 3)],
    [],
)
center_culotte.shape_key_add(name="Basis")
outfits.into_shoes(thigh_ctx, center_culotte, [("hero-boots-5", 0.58, center_bvh, None, {})], is_skirt=False)
center_in = np.array([d.co[:] for d in center_culotte.data.shape_keys.key_blocks["in_hero-boots-5"].data])
assert center_in[2, 1] <= -0.139, f"center-vertex culotte was force-tucked: {center_in[2]}"
bpy.data.objects.remove(center_boot, do_unlink=True)
bpy.data.objects.remove(center_culotte, do_unlink=True)

# Midline-bridged wide pants never force-tuck into flared boots, and trouser
# over-shoe pushes stop short of the midline so legs never overlap.
culotte_boot = tube("Shoes_hero-boots-5", 0.09, (0.03, 0.58), 0.0)
culotte_bvh = BVHTree.FromObject(culotte_boot, bpy.context.evaluated_depsgraph_get())
culotte = bpy.data.objects.new("Bottom_wide-leg-pants", bpy.data.meshes.new("Bottom_wide-leg-pants"))
bpy.context.collection.objects.link(culotte)
culotte.data.from_pydata(
    [(0.02, -0.05, 0.20), (-0.02, -0.05, 0.20), (0.30, -0.05, 0.20), (0.30, -0.05, 0.70)],
    [(0, 1), (0, 2), (2, 3)],
    [],
)
culotte.shape_key_add(name="Basis")
culotte_pts = {"hero-boots-5": {"Basis": np.array([[0.05, -0.08, 0.20]])}}
outfits.into_shoes(
    thigh_ctx, culotte, [("hero-boots-5", 0.58, culotte_bvh, None, {})], boot_points=culotte_pts, is_skirt=False
)
culotte_in = np.array([d.co[:] for d in culotte.data.shape_keys.key_blocks["in_hero-boots-5"].data])
assert culotte_in[0, 0] >= 0.0019, f"trouser inner edge crossed midline: x={culotte_in[0, 0]:.4f}"
bpy.data.objects.remove(culotte_boot, do_unlink=True)
bpy.data.objects.remove(culotte, do_unlink=True)

print("test_outfits: ok")
