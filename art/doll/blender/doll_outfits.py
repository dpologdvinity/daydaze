"""Garments, swimsuits and shoes, each one object the client shows or hides.

Names: <Slot>_<id> for garments (Top_, Bottom_, Dress_, Outer_, Legwear_;
GARMENTS in src/game/avatar/wardrobe.ts), Swim_<id> (SWIMSUITS in
src/game/avatar/look.ts) and Shoes_<id>. Garments come from MakeHuman CC0 proxies,
the downloaded community garments (garments.py), or are cut from
the base mesh's tights and skirt helpers, so all of them follow the body
sliders. Each garment also adds a "cover_<name>" shape key to the body that
encodes the skin covered by the fitted cloth. The client uses these as masks
without moving the skin. Every top fits under every jacket (layer).

A headless-Blender module imported by build_doll.py (`build` is the entry
point); the self-check is test_outfits.py. Most constants below are meters on
the doll's own scale (a 1.66 m woman); each says what it tunes and why.
"""

import math
import os
import re

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

import footwear
import garments
import proxies

UV_RADIUS = 0.16  # meters: the torso radius at which cylinder_uv measures u, so a fabric tiles as large across as up
SNUG = 0.03  # meters within which proxy cloth takes the skin's bone weights
LEGWEAR = -0.002  # meters legwear sits off the skin: inside it, under every other layer
SKIRT_SNUG = 0.06  # meters: a skirt this near the skin takes the skin's bone weights (see shell)
SKIRTS = ("Bottom_satin-mini", "Bottom_pleated-mini", "Dress_sequin-gown", "Bottom_maxi-skirt", "Dress_sundress")  # the garments with a helper skirt: ease_skirt (outerwear gets it in layer)
SKIRT_HANG = 0.4  # share of a loose hem's thigh weight handed to the hips, so it hangs below a raised thigh instead of riding up with it (see ease_skirt)
SKIRT_SWING = 0.2  # meters either side of the midline over which a loose skirt hands its leg weights from one thigh to the other (see swing_weights)
SKIRT_REACH = 0.3  # meters a raised thigh carries the cloth that follows it (see ease_skirt)
SKIRT_CLEAR = 0.005  # meters of cloth kept off the skin under any such weight drift
SKIRT_BLEND = 8  # passes spreading a loose hem weights over the neighboring cloth (see blend_loose)
BAND = 0.05  # meters: the depth of a skirt's waistband, which hugs the skin (waistband)...
RISE = 0.04  # ...and rises this much more at the back, over the top of the seat
WAISTBAND = 0.008  # meters off the skin a skirt's waistband hugs it: clear of tights (LEGWEAR) as the two shift in a stride
RIM = 0.001  # meters off the skin a dress's skirt is pressed to under its bodice
INTO = 0.02  # meters: a garment whose cloth sits (in the median) this far outside a shoe or less tucks into it, whole
OVER_SHOE = 0.006  # meters: cloth that stays over a shoe (wide legs, gowns) stands at least this far outside its outer surface...
# Body shape keys a shoe must clear in (the figures that widen the legs).
SHOE_SHAPES = ("plus", "curvy", "athletic")
# Boots the straight jeans tuck into at every figure (see into_shoes).
STRAIGHT_JEAN_BOOTS = ("boots", "knee-high-boots")
# Broad flared knee/calf boots: non-skirt trousers tuck into the cuff instead
# of ballooning over it (and sparse trouser meshes keep their edges inside).
FLARED_BOOTS = ("hero-boots-5", "hero-boots-4", "heroine-boots-2", "pirate-boots")
TUCK_SHARE = 0.8  # a garment tucks into a shoe only if this share of its cloth below the shoe's top is within INTO: a half-tucked leg crosses the shaft (tucks_in)
INSIDE = 0.015  # meters behind the shoe's surface tucked cloth goes: deep enough to stay in under any figure and pose


def heights(ctx):
    """Landmark heights (Blender z, meters) the garment cuts are placed by:
    knee, ankle, hip joint, shoulder joint and the base of the head."""
    J = ctx.JB
    return {
        "knee": J["lShin"][2],
        "ankle": J["lFoot"][2],
        "hip": J["lLeg"][2],
        "shoulder": J["lArm"][2],
        "neck": J["head"][2],
    }


def flare(ctx, ob):
    """Bell-bottoms: below the knee, push leg cloth away from the leg's own
    axis, more toward the hem."""
    h = heights(ctx)
    for v in ob.data.vertices:
        z = v.co.z
        if z > h["knee"] or abs(v.co.x) < 0.01:
            continue
        side = "lShin" if v.co.x > 0 else "rShin"
        axis_x = ctx.JB[side][0] * 0.85
        t = (h["knee"] - z) / (h["knee"] - h["ankle"] + 1e-6)
        grow = 1 + 0.9 * min(t, 1.15) ** 1.6
        v.co.x = axis_x + (v.co.x - axis_x) * grow
        v.co.y = v.co.y * grow
    sync_keys(ob, np.array([v.co[:] for v in ob.data.vertices]))


def swing_legs(x, left, right, half=SKIRT_SWING):
    """The thigh weights (`left`, `right`, per vertex, at positions `x` across
    the skirt) of a skirt whose hem swings smoothly from one thigh to the other.

    The helper skirt gives each side wholly to its own thigh, switching over
    about 10 cm at the midline. With one leg raised high the hem on that side
    lifts with the thigh and the other side stays, so the hem makes a pointed
    wedge and a step where the two meet. Here the share of the leg weight on
    the left thigh (at +x) eases from 0 to 1 over `half` meters either side of
    the midline, so the hem lifts in a curve. The legs' sum is unchanged."""
    legs = left + right
    u = np.clip(x / (2 * half) + 0.5, 0, 1)
    new_left = legs * u * u * (3 - 2 * u)
    return new_left, legs - new_left


def snug_share(dists, ends):
    """The share of each skirt vertex still on the skin's weights, given its
    distance to the skin (`dists`, None for no skin in reach) and the mesh's
    edges (`ends`, an N x 2 array of vertex indices): 1 within a third of
    SKIRT_SNUG, none at it. Averaged over the neighboring vertices a few
    times, since the nearest skin point jumps from one thigh to the other at
    the midline, which would leave a nick in the hem there; but a vertex that
    was fully snug stays fully snug, so skin-near cloth keeps the skin's
    weights beside a loose hem."""
    first = np.array([0.0 if d is None else np.clip((SKIRT_SNUG - d) / (SKIRT_SNUG * 2 / 3), 0, 1) for d in dists])
    share = first
    degree = np.bincount(ends.ravel(), minlength=len(share)) + 1
    for _ in range(4):
        total = share.copy()
        np.add.at(total, ends[:, 0], share[ends[:, 1]])
        np.add.at(total, ends[:, 1], share[ends[:, 0]])
        share = total / degree
    return np.where(first >= 1, 1.0, share)


def blend_loose(fractions, pinned, ends, passes):
    """`fractions` (one row per vertex) averaged with the neighboring
    vertices' `passes` times over the mesh's edges (`ends`, an N x 2 array of
    vertex indices), leaving the `pinned` vertices as they are. Each row stays
    a set of shares of one whole, since an average of such rows is one too."""
    degree = np.bincount(ends.ravel(), minlength=len(fractions)) + 1
    for _ in range(passes):
        total = fractions.copy()
        np.add.at(total, ends[:, 0], fractions[ends[:, 1]])
        np.add.at(total, ends[:, 1], fractions[ends[:, 0]])
        fractions = np.where(pinned[:, None], fractions, total / degree[:, None])
    return fractions


def limit_drift(weights, base, room):
    """`weights` (one row per vertex) pulled back toward `base` until the rows'
    changes, summed over the columns, are within `room` (per vertex): a shift
    from one thigh to the other moves both columns, so a limit on each alone
    would let the cloth move twice as far. Every column's change shrinks by
    the same factor, so the shift keeps its direction."""
    delta = weights - base
    over = np.abs(delta).sum(axis=1)
    scale = np.where(over > room, room / np.maximum(over, 1e-12), 1.0)
    return base + delta * scale[:, None]


def ease_skirt(ob, skin, hip):
    """Applies swing_legs to a finished skirt (the hem's shape is final, so
    its distance from `skin`, a BVH of the body, tells what is loose). Cloth
    within SKIRT_SNUG of the skin keeps the skin's weights, as shell set them,
    so a thigh never pokes through; the loose hem takes the swung ones, and
    below the hip joint `hip` (over 5 to 15 cm of depth) gives SKIRT_HANG of
    its thigh weight to the hips, so a raised thigh does not drag the whole
    hem up with it."""
    left, right = (ob.vertex_groups[f"mixamorig:{s}UpLeg"] for s in ("Left", "Right"))
    hips = ob.vertex_groups["mixamorig:Hips"]

    def weight(group, v):
        return next((g.weight for g in v.groups if g.group == group.index), 0.0)

    near = [skin.find_nearest(v.co)[3] for v in ob.data.vertices]
    ends = np.array([e.vertices for e in ob.data.edges])
    share = snug_share(near, ends)
    count = len(ob.data.vertices)
    base = np.zeros((count, 3))  # each vertex's left, right and hip weights before
    final = np.zeros((count, 3))  # ...and after the swing and the hang
    for v in ob.data.vertices:
        wl, wr = weight(left, v), weight(right, v)
        base[v.index] = wl, wr, weight(hips, v)
        if wl + wr < 1e-4:
            final[v.index] = base[v.index]
            continue
        t = float(share[v.index])
        sl, sr = swing_legs(v.co.x, wl, wr)
        # the share of the thigh weight that stays on the thighs
        keep = 1 - SKIRT_HANG * float(np.clip((hip - v.co.z - 0.05) / 0.1, 0, 1)) * (1 - t)
        final[v.index] = keep * (t * wl + (1 - t) * sl), keep * (t * wr + (1 - t) * sr), base[v.index, 2] + (1 - keep) * (wl + wr)
    # the loose hem hands over from the skin's weights to the swung ones in
    # a few centimeters, which stretches the cloth into a notch with a thin
    # strip hanging beside it: spread the hand-over along the cloth's rows
    # (down its height the hip's share is meant to grow, and the thigh is
    # near the upper cloth: blending those rows would let it poke through)
    total = base.sum(axis=1)
    loose = (share < 1) & (base[:, :2].sum(axis=1) >= 1e-4)
    rest = np.array([v.co[:] for v in ob.data.vertices])
    step = rest[ends[:, 0]] - rest[ends[:, 1]]
    along = ends[np.abs(step[:, 2]) < 0.5 * np.hypot(step[:, 0], step[:, 1])]
    mixed = blend_loose(final / np.maximum(total, 1e-6)[:, None], ~loose, along, SKIRT_BLEND) * total[:, None]
    # cloth near the skin may drift from the skin's weights only so far that a
    # thigh turned SKIRT_REACH meters about the hip still stays under it
    room = np.array([1.0 if d is None else max(d - SKIRT_CLEAR, 0) / SKIRT_REACH for d in near])
    legs = limit_drift(mixed[:, :2], base[:, :2], room)
    mixed = np.column_stack([legs, np.maximum(total - legs.sum(axis=1), 0)])
    for v in ob.data.vertices:
        l, r, h = mixed[v.index]
        left.add([v.index], l, "REPLACE")
        right.add([v.index], r, "REPLACE")
        hips.add([v.index], h, "REPLACE")


def skirt_hinge_weights(z, weights, hip, knee, hang=0.0):
    """Retarget a lengthened helper skirt to the actual leg joints. Its
    original short mesh has hip and thigh weights even at ankle height.
    Below the seat, pass the hip influence to the two thighs proportionally;
    around the knee, ease each thigh's influence to its own shin. Keep the
    waist and the total influence unchanged. Columns are hips, left/right
    thigh and left/right shin, in that order."""
    fitted = weights.copy()
    legs = fitted[:, 1:3]
    total = legs.sum(axis=1, keepdims=True)
    shares = np.divide(legs, total, out=np.full_like(legs, 0.5), where=total > 1e-6)
    below_seat = np.clip((hip - z - 0.05) / 0.15, 0, 1)
    below_seat = below_seat * below_seat * (3 - 2 * below_seat)
    hinge = np.clip((knee + 0.075 - z) / 0.15, 0, 1)
    hinge = hinge * hinge * (3 - 2 * hinge)
    # A short, loose hem retains some of the original hip hang above
    # the knee so a seated thigh does not lift the entire skirt edge.
    hang_fade = np.clip(1 - hinge / 0.15, 0, 1)
    hip_transfer = fitted[:, 0] * below_seat * (1 - hang * hang_fade)
    fitted[:, 0] -= hip_transfer
    legs += shares * hip_transfer[:, None]
    shin_transfer = legs * hinge[:, None]
    legs -= shin_transfer
    fitted[:, 3:5] += shin_transfer
    return fitted


def fit_lengthened_skirt(ctx, ob, hip, knee):
    """Subdivide the stretched helper panels before retargeting their weights.
    The loose cloth follows the eased knee hinge; vertices close to the body
    follow the skin at their final height, including the bent thigh and calf.
    """
    subdivide_fitted(ob)
    groups = [ob.vertex_groups[name] for name in ctx.BONES]
    indexes = {group.index: i for i, group in enumerate(groups)}
    legs = [ctx.BONES.index(f"mixamorig:{name}") for name in (
        "Hips", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg",
    )]
    coords = np.array([v.co[:] for v in ob.data.vertices])
    weights = np.zeros((len(coords), len(groups)))
    for v in ob.data.vertices:
        for g in v.groups:
            if g.group in indexes:
                weights[v.index, indexes[g.group]] = g.weight
    below = coords[:, 2] < hip - 0.05
    fitted = weights.copy()
    hang = 0.6 if ob.name == "Dress_sundress" else 0.0
    fitted[:, legs] = skirt_hinge_weights(coords[:, 2], weights[:, legs], hip, knee, hang)
    # The short helper was fitted before stretching. The longer cloth needs
    # both clearance and local skin weights where it meets the actual legs.
    coords[below] = clear_skin(ctx, coords[below], 0.012)
    fitted[below] = proxies.snug_weights(ctx, coords[below], fitted[below], 0.09)
    # A change of the closest leg across a short edge can stretch a face
    # into a pointed strip when the legs cross. Blend the final weights on
    # the subdivided mesh, pinning the original waist and bodice.
    ends = np.array([e.vertices for e in ob.data.edges])
    fitted = blend_loose(fitted, ~below, ends, 3)
    fitted /= np.maximum(fitted.sum(axis=1, keepdims=True), 1e-9)
    for v in ob.data.vertices:
        if not below[v.index]:
            continue
        for group_index in [g.group for g in v.groups]:
            if group_index in indexes and fitted[v.index, indexes[group_index]] <= 0.002:
                ob.vertex_groups[group_index].remove([v.index])
        for i in np.flatnonzero(fitted[v.index] > 0.002):
            groups[i].add([v.index], float(fitted[v.index, i]), "REPLACE")
    ob.data.vertices.foreach_set("co", coords.ravel())
    sync_keys(ob, coords)


def shell(ctx, name, groups, bands, push, mat, arms=0.3, rim=None, rise=0.0):
    """Cuts base-mesh helper shells (tights, skirt) to horizontal bands
    [(z_lo, z_hi), ...] (cut on the band lines when there is just one
    straight band, else cut edges are clamped flat onto them) so hems are
    straight, and pushes the cloth out along its normals by `push`
    meters (a number, or a function of height for cloth that fits snugly in
    one place and loosely in another). The part of the shell on the arms
    (bone weight above `arms`) is cut away along the weight's own contour
    (clip_arms), so an arm hole is a smooth curve, not a row of teeth.
    A band's lower edge may be a function of (x, y) instead of a height, for
    a curved hem such as a bikini's leg line. A skirt cut from the skirt
    helper never runs inside the skin (clear_skin), and with a `rim` its
    waistband hugs the skin that far off it, rising `rise` at the back
    (waistband)."""

    def edge(lo, p):
        return lo(p[0], p[1]) if callable(lo) else lo

    def overlaps(f, lo, hi):
        pts = ctx.PB[f]
        return pts[:, 2].min() < hi and any(p[2] > edge(lo, p) for p in pts)

    faces = [f for g in groups for f in ctx.FACES[g] if any(overlaps(f, lo, hi) for lo, hi in bands)]
    rest, weights, polys = clip_arms(ctx, faces, arms)
    if len(bands) == 1 and not callable(bands[0][0]):
        # one straight band: cut the cloth on its lines, so a hem is flat
        # and a sleeve end a clean ring
        lo, hi = bands[0]
        rest, weights, polys = clip(rest, weights, polys, -rest[:, 2], -lo)
        rest, weights, polys = clip(rest, weights, polys, rest[:, 2], hi)
    co = rest.copy()
    for i, p in enumerate(co):
        # snap each vertex into the nearest band
        z = p[2]
        lo, hi = min(bands, key=lambda b: max(edge(b[0], p) - z, z - b[1], 0))
        co[i, 2] = min(max(z, edge(lo, p)), hi)
    # a vertex moved onto a hem may float off a curved body (a hip): put it
    # back on the shell's surface
    moved = np.abs(co[:, 2] - rest[:, 2]) > 1e-6
    if moved.any():
        tris = [[poly[0], poly[k], poly[k + 1]] for poly in polys for k in range(1, len(poly) - 1)]
        bvh = BVHTree.FromPolygons([tuple(p) for p in rest], tris)
        for i in np.nonzero(moved)[0]:
            hit = bvh.find_nearest(Vector(co[i]))[0]
            if hit is not None:
                co[i] = (hit.x, hit.y, co[i, 2])
    ob = ctx.new_object(name, co, polys)
    ob.data.materials.append(mat)
    me = ob.data
    me.update()
    normals = np.array([v.normal[:] for v in me.vertices])
    out = push(co[:, 2]) if callable(push) else np.full(len(co), push)
    co = co + normals * out[:, None]
    if "helper-skirt" in groups:
        co = clear_skin(ctx, co, out)
        if rim is not None:
            co = waistband(ctx, co, rim, rise)
        # the helper skirt's own weights move it a little more with the thigh
        # than the skin and the tights under it: in a raised leg or a hip
        # swing the legs poke through the skirt in patches. Near the skin it
        # follows the skin (nearest to where the cloth ends up, so a
        # waistband pressed onto the belly moves with the belly); the loose
        # hem keeps its own swing (see ease_skirt).
        weights = proxies.snug_weights(ctx, co, weights, SKIRT_SNUG)
    me.vertices.foreach_set("co", co.ravel())
    for p in me.polygons:
        p.use_smooth = True
    # the helper shells follow some targets less than the skin does (bust),
    # so each key moves the cloth like the nearest skin vertex, a touch more
    skin = np.array(sorted({i for f in ctx.FACES["body"] for i in f}))
    tree = KDTree(len(skin))
    for i, p in enumerate(ctx.PB[skin]):
        tree.insert(p, i)
    tree.balance()
    near = skin[[tree.find(p)[1] for p in rest]]
    proxies.attach(
        ctx, ob, weights, {k: d[near] * (1.3 if k == "plus" else 1.05) for k, d in ctx.KEYS.items()}
    )
    return ob


def skin_bvh(ctx):
    """A BVH of the shaped body's skin, as built (ctx.PB)."""
    return BVHTree.FromPolygons([tuple(p) for p in ctx.PB], [tuple(f) for f in ctx.FACES["body"]])


def waistband(ctx, co, rim, rise):
    """A skirt's top BAND meters (`co`, cut from the skirt helper) wrapped
    `rim` meters outside the outline (convex hull) of the body's level
    cross-section, easing to its own shape below, and rising `rise` meters
    at the back. The helper ends level at the hip line, below the top of the
    seat: a skirt left there showed the cleft above its waistband at the
    back, and a dress's skirt stood out from its bodice in a ridge where the
    two overlap (its rim is pressed in under the bodice). Hugging the skin
    itself instead dipped the band into the cleft: a band bridges it."""
    top = co[:, 2].max()
    t = np.clip((co[:, 2] - (top - BAND)) / BAND, 0, 1)
    t = t * t * (3 - 2 * t)
    flat = co[:, :2] - co[:, :2].mean(axis=0)
    # 1 at the middle of the back (+y; the doll faces -y), 0 from the sides on
    back = np.clip(flat[:, 1] / np.maximum(np.linalg.norm(flat, axis=1), 1e-9), 0, 1)
    co = co.copy()
    co[:, 2] += rise * t * back**2
    skin = np.array(sorted({i for f in ctx.FACES["body"] for i in f}))
    arms = sum(ctx.weight(g) for g in ARMS)[skin]
    return hull_fit(co, t, ctx.PB[skin][arms < 0.05], rim)


def clear_skin(ctx, co, least):
    """`co` moved out along the skin's normal wherever it sits less than
    `least` (meters, per vertex) off the body's skin. The skirt helper hangs
    straight down from the hips, inside a full seat or belly: a skirt cut
    from it ran inside the skin at its waistband, so the skin bulged out over
    the rim at the back (the cleft showing above it) and a dress's skirt
    dipped into the belly below its bodice, opening a hole at the seam."""
    normals, offsets = skin_offsets(skin_bvh(ctx), co)
    return co + normals * np.maximum(least - offsets, 0)[:, None]


def subdivide_fitted(ob):
    """Add samples between the fitted vertices, preserving UVs, bone weights
    and body shape keys so the denser cloth can follow the skin."""
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.subdivide(number_cuts=1, smoothness=0)
    bpy.ops.object.mode_set(mode="OBJECT")


def fit_snug_skin(body, ob, gap):
    """Fitted cloth must stay outside the body even where the old
    community proxies have sparse faces spanning a curved bust or crotch.
    Add one edge loop to sparse meshes, keeping their UVs and skin weights,
    then fit the basis and each matching body shape to its skin surface."""
    if len(ob.data.polygons) < 1500:
        subdivide_fitted(ob)
    body_keys = body.data.shape_keys.key_blocks
    cloth_keys = ob.data.shape_keys.key_blocks
    faces = [tuple(p.vertices) for p in body.data.polygons]
    count = len(ob.data.vertices)

    def cleared(cloth, skin):
        tree = BVHTree.FromPolygons([tuple(v) for v in skin], faces)
        normals, offsets = skin_offsets(tree, cloth)
        return cloth + normals * np.maximum(gap - offsets, 0)[:, None]

    coords = cleared(read_key(cloth_keys[0], count), read_key(body_keys[0], len(body.data.vertices)))
    sync_keys(ob, coords)
    ob.data.vertices.foreach_set("co", coords.ravel())
    for name in BODY_SHAPES:
        if name in cloth_keys and name in body_keys:
            shape = cleared(read_key(cloth_keys[name], count), read_key(body_keys[name], len(body.data.vertices)))
            cloth_keys[name].data.foreach_set("co", shape.ravel())


def roomy(low, high, loose, snug):
    """A `push` for shell: `loose` meters up to height `low`, `snug` from
    `high` up, easing between."""
    return lambda z: snug + (loose - snug) * np.clip((high - z) / (high - low), 0, 1)


def taper(ob, top, bottom, squeeze):
    """Takes a skirt in toward its hem: radial scale 1 at `top`, 1 -
    `squeeze` at `bottom`, about the skirt's own vertical axis."""
    co = np.array([v.co[:] for v in ob.data.vertices])
    cy = co[:, 1].mean()
    t = np.clip((top - co[:, 2]) / (top - bottom), 0, 1)
    k = 1 - squeeze * t
    co[:, 0] *= k
    co[:, 1] = cy + (co[:, 1] - cy) * k
    ob.data.vertices.foreach_set("co", co.ravel())
    sync_keys(ob, co)


def inflate(ob, body, amount):
    """Moves every vertex of `ob` `amount` meters further out from the skin
    (along the body's own normal at the nearest point), for cloth that fits
    closer to the skin than the layers under it are thick: the MakeHuman
    puffer jacket hugs the chest and ends on the hip, and a corset, cargos
    or a skirt worn under it (skin-tight shells a few millimeters proud of
    the skin, wider still on a heavier figure) poke through its hem and chest
    in teeth and patches."""
    skin = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    co = np.array([v.co[:] for v in ob.data.vertices])
    for i, p in enumerate(co):
        hit, normal, _f, _d = skin.find_nearest(Vector(p))
        if hit is not None:
            co[i] = p + np.array(normal) * amount
    ob.data.vertices.foreach_set("co", co.ravel())
    sync_keys(ob, co)


def stretch(ob, top, hem, to):
    """Lengthens a skirt: below `top`, heights scale so the hem at `hem`
    falls to `to` instead (a midi or maxi from the short skirt helper)."""
    co = np.array([v.co[:] for v in ob.data.vertices])
    below = co[:, 2] < top
    k = (top - to) / (top - hem)
    co[below, 2] = top - (top - co[below, 2]) * k
    ob.data.vertices.foreach_set("co", co.ravel())
    sync_keys(ob, co)


def sync_keys(ob, basis):
    """After moving a mesh's basis, moves every shape key by the same."""
    keys = ob.data.shape_keys.key_blocks
    old = np.empty(len(basis) * 3)
    keys["Basis"].data.foreach_get("co", old)
    old = old.reshape(-1, 3)
    for k in keys:
        c = np.empty(len(basis) * 3)
        k.data.foreach_get("co", c)
        k.data.foreach_set("co", (c.reshape(-1, 3) - old + basis).ravel())


# GROUPS entries (build_doll.py) whose bones carry the arms: their weight
# marks sleeve cloth, which skirts and hip drapes must leave alone.
ARMS = ("lArm", "rArm", "lFore", "rFore")


def clip(pos, wts, polys, val, limit):
    """Polygons without the part where `val` (one number per vertex) is over
    `limit`: each polygon is cut where val crosses the limit, new vertices
    going on the cut edges at the crossing (their position and bone weights
    mixed from the two ends). `pos` and `wts` are the vertices' rest
    positions and bone weights. Returns them for just the vertices the
    kept polygons use, and the polygons over them. A smooth field gives a
    smooth cut; dropping whole faces instead leaves a sawtooth edge as
    coarse as the mesh."""
    pos, wts, val = list(pos), list(wts), list(val)
    made = {}  # a cut edge (low, high vertex) -> the vertex made on it

    def crossing(a, b):
        a, b = min(a, b), max(a, b)
        if (a, b) not in made:
            t = (limit - val[a]) / (val[b] - val[a])
            pos.append(pos[a] * (1 - t) + pos[b] * t)
            wts.append(wts[a] * (1 - t) + wts[b] * t)
            val.append(limit)
            made[(a, b)] = len(pos) - 1
        return made[(a, b)]

    kept = []
    for ring in polys:
        poly = []
        for a, b in zip(ring, ring[1:] + ring[:1]):
            inside_a, inside_b = val[a] <= limit, val[b] <= limit
            if inside_a:
                poly.append(a)
            if inside_a != inside_b:
                poly.append(crossing(a, b))
        if len(poly) >= 3:
            kept.append(poly)
    keep = sorted({i for poly in kept for i in poly})
    back = {o: n for n, o in enumerate(keep)}
    return (
        np.array([pos[i] for i in keep]),
        np.array([wts[i] for i in keep]),
        [[back[i] for i in poly] for poly in kept],
    )


def gather(ctx, faces):
    """The vertices (rest positions, bone weights) and polygons of base-mesh
    `faces`, renumbered from 0."""
    used = sorted({i for f in faces for i in f})
    index = {o: n for n, o in enumerate(used)}
    return ctx.PB[used], ctx.W[used], [[index[i] for i in f] for f in faces], used


def clip_arms(ctx, faces, limit):
    """`faces` without the part on the arms: cut where a vertex's weight on
    the arm bones crosses `limit` (see clip; the weights are smooth across
    the shoulder, so an arm hole is a smooth curve). A limit of 1 or more
    cuts nothing."""
    arm = sum(ctx.weight(g) for g in ARMS)
    pos, wts, polys, used = gather(ctx, faces)
    return clip(pos, wts, polys, arm[used], limit)


def cover_skin(body, garment, name, pose=None, ctx=None):
    """Encode the skin safely behind this garment, leaving hems and openings bare.

    Sample the cloth along the skin normal and around the vertex in its tangent
    plane. All five rays must hit before the vertex enters the cover set.
    The fixed displacement is only a serialization channel for the client mask.
    In a closed shoe (with `ctx`, for the rig's leg and foot bones) the foot
    and the leg in its shaft also cast rays out from their own axes (see the
    foot and shaft passes below).
    """
    coords = np.array([v.co[:] for v in body.data.vertices])
    if garment.get("sheer"):
        # The original texture's holes reveal the skin. Keep the neutral
        # coverage key so it is compatible with every body and distance level.
        key = body.shape_key_add(name=f"cover_{name}", from_mix=False)
        key.data.foreach_set("co", coords.ravel())
        key.value = 0
        return
    tree = basis_bvh(garment)
    match = coords if pose is None else coords + pose
    garment_coords = np.array([v.co[:] for v in garment.data.vertices])
    # A skin vertex farther than the maximum ray reach plus the tangent
    # samples cannot be covered. Limit the ray test to that bounding box.
    within = np.all((match >= garment_coords.min(0) - 0.12) & (match <= garment_coords.max(0) + 0.12), axis=1)
    mask = np.zeros(len(coords), bool)
    # Only the torso clothes may incorrectly hit the inner arm across the
    # armpit. The normal test must not remove the cover of folds elsewhere.
    torso = garment.name.startswith(("Top", "Dress", "Outer"))
    arms = arm_weight(body) > 0.5 if torso else np.zeros(len(coords), bool)
    for i in np.flatnonzero(within):
        vertex = body.data.vertices[int(i)]
        normal = vertex.normal.normalized()
        tangent = normal.orthogonal().normalized() * 0.008
        bitangent = normal.cross(tangent)
        origin = vertex.co - normal * 0.012
        if pose is not None:
            origin += Vector(pose[i])
        offsets = (Vector((0, 0, 0)), tangent, -tangent, bitangent, -bitangent)
        # An arm alongside a strapless bodice can hit the garment across
        # the armpit. Its inner skin normal points the opposite way from
        # the garment's outer surface, so that exposed skin stays visible.
        hits = [tree.ray_cast(origin + offset, normal, 0.10) for offset in offsets]
        mask[i] = all(hit[0] is not None for hit in hits) and (not arms[i] or hits[0][1].dot(normal) > 0.1)
    if ctx is not None and garment.name.startswith("Shoes") and footwear.closed(name):
        # A foot can poke out of its shoe: a heeled boot's toe box sits well
        # under the flat foot's toes (#769). There the normal rays above
        # start outside the shoe and miss it. Rays from the foot's own axis
        # (footwear.tuck_foot's pull, lowered into a low toe box) out through
        # each foot vertex meet the shoe wherever the skin is in it or
        # pokes through it, and miss over an open instep or collar.
        foot = footwear.tuck_foot(ctx, match, garment_coords)
        depth = np.linalg.norm(foot, axis=1)
        for i in np.flatnonzero(~mask & (depth > 1e-4)):
            out = Vector(-foot[i] / depth[i])
            tangent = out.orthogonal().normalized() * 0.008
            bitangent = out.cross(tangent)
            origin = Vector(match[i] + foot[i])
            offsets = (Vector((0, 0, 0)), tangent, -tangent, bitangent, -bitangent)
            mask[i] = all(tree.ray_cast(origin + o, out, depth[i] + 0.10)[0] is not None for o in offsets)
        # The ankle bone stands out of a narrow heeled shaft the same way:
        # horizontal rays from the leg's axis (leg_rays) out through each leg
        # vertex below the shoe's top. Arms are left out (a hand beside a
        # thigh-high boot is not in it).
        legs = np.flatnonzero(~mask & (match[:, 2] <= garment_coords[:, 2].max()) & (arm_weight(body) <= 0.5))
        if len(legs):
            axis, radii, rays = leg_rays(ctx.rig.data.bones, match[legs])
            for k, i in enumerate(legs):
                out = Vector(rays[k])
                tangent = out.orthogonal().normalized() * 0.008
                bitangent = out.cross(tangent)
                offsets = (Vector((0, 0, 0)), tangent, -tangent, bitangent, -bitangent)
                origin = Vector(axis[k])
                mask[i] = all(tree.ray_cast(origin + o, out, radii[k] + 0.10)[0] is not None for o in offsets)
    if name == "pirate-boots":
        # The closed toe box encloses the entire foot. The five-ray test can
        # miss a small toe where the outsole curves sharply; use the fitted
        # box's footprint below the ankle as the additional cover boundary.
        for side in (-1, 1):
            foot = garment_coords[(side * garment_coords[:, 0] > 0) & (garment_coords[:, 2] < 0.065)]
            inside = np.all((match[:, :2] >= foot[:, :2].min(0)) & (match[:, :2] <= foot[:, :2].max(0)), axis=1)
            mask |= inside & (match[:, 2] < 0.065)
    if name == "bathrobe":
        # Its open front can reveal skin from an oblique view even where a
        # normal ray hits one of the loose panels. Leave the center-front
        # corridor bare, including the slit below the belt during leg motion.
        mask &= ~((np.abs(match[:, 0]) < 0.075) & (match[:, 1] <= 0))
    coords[mask, 0] += 0.01
    key = body.shape_key_add(name=f"cover_{name}", from_mix=False)
    key.data.foreach_set("co", coords.ravel())
    key.value = 0


def tuck(ctx, body, garment, name, pose=None):
    """The body's cover_<name> shape key: a mask of the skin the garment
    covers (cover_skin), which the client hides (tucks.ts). The body never
    moves to fit a garment (AGENTS.md: clothes fit the body). The key used
    to sink that skin and draw covered legs in to their bones, which
    reshaped the doll and opened holes past hems (#1182). `pose` is the
    garment's foot pose (heels), as a per-vertex offset of the body."""
    cover_skin(body, garment, name, pose, ctx)


def split(ctx, ob, bottom, cut=None):
    """Splits a MakeHuman suit into its top (`ob`, kept) and its bottom, a
    new object named `bottom` (None drops it). A loose part reaching above
    mid-torso is the top's; a suit welded into one piece is cut at height
    `cut` instead, so a tucked-in shirt ends at the belt."""
    h = heights(ctx)
    me = ob.data
    z = np.array([v.co.z for v in me.vertices])
    if cut is None:
        parent = np.arange(len(z))

        def find(a):
            while parent[a] != a:
                parent[a] = parent[parent[a]]
                a = parent[a]
            return a

        for e in me.edges:
            ra, rb = find(e.vertices[0]), find(e.vertices[1])
            if ra != rb:
                parent[ra] = rb
        roots = np.array([find(i) for i in range(len(z))])
        mid = (h["hip"] + h["shoulder"]) / 2
        upper = {r for r in set(roots.tolist()) if z[roots == r].max() > mid}
        lower = [p.index for p in me.polygons if roots[p.vertices[0]] not in upper]
    else:
        lower = [p.index for p in me.polygons if p.center.z < cut]
    piece = separate(ob, lower)
    if bottom is None:
        bpy.data.objects.remove(piece)
        return None
    piece.name = piece.data.name = bottom
    return piece


def separate(ob, faces):
    """Moves `faces` of `ob` into a new object (shape keys, weights, UVs and
    materials come along) and returns it."""
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    # edit mode rebuilds face selection from the vertices': select those
    me = ob.data
    keep = np.zeros(len(me.polygons), bool)
    keep[list(faces)] = True
    me.polygons.foreach_set("select", keep)
    picked = np.zeros(len(me.vertices), bool)
    for i in faces:
        picked[list(me.polygons[i].vertices)] = True
    me.vertices.foreach_set("select", picked)
    me.edges.foreach_set("select", np.array([picked[a] and picked[b] for a, b in (e.vertices for e in me.edges)], bool))
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.separate(type="SELECTED")
    bpy.ops.object.mode_set(mode="OBJECT")
    (piece,) = [o for o in bpy.context.selected_objects if o is not ob]
    return piece


def islands_kept(ob, keep):
    """Drops all but the `keep` largest loose parts of `ob` (by vertex
    count): a jacket's own shell without the shirt glimpsed inside it."""
    me = ob.data
    parent = np.arange(len(me.vertices))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for e in me.edges:
        ra, rb = find(e.vertices[0]), find(e.vertices[1])
        if ra != rb:
            parent[ra] = rb
    roots = np.array([find(i) for i in range(len(me.vertices))])
    sizes = {r: int((roots == r).sum()) for r in set(roots.tolist())}
    big = set(sorted(sizes, key=sizes.get, reverse=True)[:keep])
    drop = [p.index for p in me.polygons if roots[p.vertices[0]] not in big]
    if drop:
        bpy.data.objects.remove(separate(ob, drop))


def cylinder_uv(ob, radius=UV_RADIUS):
    """Gives a garment built here (no proxy UVs) a cylindrical UV map round
    the body's vertical axis: u is the arc length in meters at `radius` from
    the front, v the height in meters, so a fabric (src/game/avatar/fabrics.ts)
    tiles at one size on every garment. A triangle across the back seam
    (angle -pi/pi) takes its negative u's one turn up, instead of smearing
    the fabric over the whole garment. Per-loop UVs, so the exporter splits
    the vertices along the seam."""
    me = ob.data
    co = np.array([v.co[:] for v in me.vertices])
    u = np.arctan2(co[:, 0], -co[:, 1]) * radius  # front is -y
    turn = 2 * math.pi * radius
    loops = np.zeros((len(me.loops), 2))
    for poly in me.polygons:
        ids = np.arange(poly.loop_start, poly.loop_start + poly.loop_total)
        verts = np.array([me.loops[i].vertex_index for i in ids])
        us = u[verts]
        if us.max() - us.min() > turn / 2:
            us = np.where(us < 0, us + turn, us)
        loops[ids, 0] = us
        loops[ids, 1] = co[verts, 2]
    me.uv_layers.new(name="UVMap").data.foreach_set("uv", loops.ravel())


def build(ctx, body, body_src, male):
    """Every garment as its own object, named <Slot>_<id> (GARMENTS in
    src/game/avatar/wardrobe.ts), then swimsuits and shoes. Each old outfit is split
    into its pieces (OUTFIT_WEAR there), so any top goes with any bottom."""
    h = heights(ctx)
    out = []
    cloth = bpy.data.materials.new("cloth")
    satin = bpy.data.materials.new("satin")
    fur = bpy.data.materials.new("fur")

    # sport crop top and flares, from the CC0 sports suit
    img = proxies.detail_texture(
        "clothes/female_sportsuit01/female_sportsuit01_diffuse.png", 1024
    )
    crop_top = proxies.build(
        ctx,
        "Top_sport-crop",
        "clothes/female_sportsuit01/female_sportsuit01.mhclo",
        proxies.textured("outfit_flares", img),
        snug=SNUG,
    )
    flares = split(ctx, crop_top, "Bottom_flares")
    flare(ctx, flares)
    out += [crop_top, flares]

    # everyday wear from the CC0 MakeHuman suits, each split into its top and
    # bottom: tee and skinny jeans, tee and denim shorts, a blouse and pencil
    # skirt. The tees' printed logo is painted out.
    logo = ((0.79, 0.27, 0.105),)
    waist = h["hip"] + 0.1
    for kind, top, bottom, suit, blank in (
        ("Top", "tee", "skinny-jeans", "female_casualsuit01", logo),
        ("Top", "scoop-tee", "denim-shorts", "female_casualsuit02", logo),
        ("Top", "blouse", "pencil-skirt", "female_elegantsuit01", ()),
        # menswear (worn by anyone): a denim shirt, a striped shirt, a puffer
        # jacket and a crew tee, all of whose suits wear the same jeans (kept
        # once, from the crew tee's); a suit; bib-up overalls and their
        # white under-shirt, kept whole
        ("Top", "denim-shirt", None, "male_casualsuit01", ()),
        ("Top", "striped-shirt", None, "male_casualsuit03", ()),
        ("Outer", "puffer", None, "male_casualsuit05", ()),
        ("Top", "white-tee", "straight-jeans", "male_casualsuit06", ((0.245, 0.14, 0.05), (0.535, 0.16, 0.11), (0.74, 0.17, 0.02))),
        ("Top", "suit-jacket", "suit-trousers", "male_elegantsuit01", ()),
        ("Dress", "overalls", "", "male_worksuit01", ()),
    ):
        img = proxies.detail_texture(f"clothes/{suit}/{suit}_diffuse.png", 1024, blank=blank)
        ob = proxies.build(
            ctx, f"{kind}_{top}", f"clothes/{suit}/{suit}.mhclo", proxies.textured(f"outfit_{top}", img), snug=SNUG
        )
        out.append(ob)
        if bottom == "":
            continue
        # the denim shirt is welded to its jeans: cut at the belt
        rest = split(ctx, ob, bottom and f"Bottom_{bottom}", cut=waist - 0.02 if top == "denim-shirt" else None)
        if rest:
            out.append(rest)
        if top == "puffer":
            # the open jacket alone: the shirt glimpsed inside it would fight
            # whatever top is worn under
            islands_kept(ob, 1)
            inflate(ob, body, 0.025)

    # satin bandeau and mini: a strapless satin bodice on the tights helper, a
    # fitted skirt from the skirt helper ending mid-thigh
    bust = h["shoulder"] - 0.1
    hem = h["hip"] - 0.2
    out.append(shell(ctx, "Top_bandeau", ["helper-tights"], [(waist - 0.04, bust)], 0.002, satin))
    sk = shell(ctx, "Bottom_satin-mini", ["helper-skirt"], [(hem, waist)], 0.003, satin, rim=WAISTBAND, rise=RISE)
    taper(sk, waist, hem, 0.05)
    out.append(sk)

    # faux fur: a cropped jacket with sleeves to the wrist
    out.append(
        shell(ctx, "Outer_fur-jacket", ["helper-tights"], [(waist + 0.02, h["neck"] - 0.04)], 0.022, fur, arms=1.1)
    )

    # boutique and closet garments, each its own cut; all from the tights and
    # skirt helpers
    velour = bpy.data.materials.new("velour")
    sequin = bpy.data.materials.new("sequin")
    ankle = h["ankle"] + 0.02
    knee = h["knee"]
    midthigh = (h["hip"] + knee) / 2

    # Y2K velour tracksuit: a zip hoodie to the wrists, flared track pants
    out.append(
        shell(ctx, "Top_velour-hoodie", ["helper-tights"], [(waist - 0.03, h["neck"] - 0.035)], 0.012, velour, arms=1.1)
    )
    pants = shell(ctx, "Bottom_track-pants", ["helper-tights"], [(ankle, waist - 0.01)], 0.006, velour)
    flare(ctx, pants)
    out.append(pants)

    # baby tee and pleated mini: a fitted cropped tee with cap sleeves; a
    # short skirt that kicks out at the hem
    out.append(
        shell(ctx, "Top_baby-tee", ["helper-tights"], [(waist + 0.07, h["neck"] - 0.05)], 0.004, cloth, arms=0.55)
    )
    sk3 = shell(ctx, "Bottom_pleated-mini", ["helper-skirt"], [(hem + 0.05, waist)], 0.004, cloth, rim=WAISTBAND, rise=RISE)
    taper(sk3, waist, hem + 0.05, -0.18)
    out.append(sk3)

    # sequin slip gown: a strapless bodice and a skirt stretched to the ankle
    bod = shell(ctx, "Dress_sequin-gown", ["helper-tights"], [(waist - 0.04, bust)], 0.002, sequin)
    gown = shell(ctx, "slip_gown", ["helper-skirt"], [(hem, waist)], 0.004, sequin, rim=RIM)
    stretch(gown, waist, hem, ankle + 0.03)
    taper(gown, waist, ankle + 0.03, -0.25)
    out.append(join(bod, gown))

    # glam faux-fur wrap: a long, plush coat to mid-thigh
    wrap = shell(ctx, "Outer_fur-wrap", ["helper-tights"], [(waist - 0.02, h["neck"] - 0.03)], 0.03, fur, arms=1.1)
    tail = shell(ctx, "wrap_tail", ["helper-skirt"], [(hem - 0.04, waist + 0.02)], 0.032, fur)
    taper(tail, waist, hem - 0.04, -0.12)
    out.append(join(wrap, tail))

    # corset and maxi skirt: a laced bodice cinched at the waist; a full skirt
    # to the floor
    out.append(shell(ctx, "Top_corset", ["helper-tights"], [(waist - 0.06, bust + 0.01)], 0.003, satin))
    maxi = shell(ctx, "Bottom_maxi-skirt", ["helper-skirt"], [(hem, waist - 0.04)], 0.006, cloth, rim=WAISTBAND, rise=RISE)
    stretch(maxi, waist - 0.04, hem, ankle)
    taper(maxi, waist - 0.04, ankle, -0.55)
    out.append(maxi)

    # cargo pants and a tube top: wide, roomy legs to the ankle and a cropped
    # vest top
    out.append(shell(ctx, "Top_tube-top", ["helper-tights"], [(waist + 0.09, bust + 0.03)], 0.003, cloth, arms=0.15))
    # fitted at the hip, where a jacket hem sits close to the skin and wider
    # cloth would poke through it, roomy from the thigh down
    out.append(shell(ctx, "Bottom_cargos", ["helper-tights"], [(ankle, waist - 0.01)], roomy(h["hip"] - 0.2, h["hip"] - 0.02, 0.022, 0.01), cloth))

    # sundress: a fitted bodice and a skirt flaring to the knee
    # the bodice reaches well over the skirt's waistband, pressed in under
    # it, so the two never part in a stride
    sun = shell(ctx, "Dress_sundress", ["helper-tights"], [(waist - 0.06, bust + 0.01)], 0.003, cloth)
    swing = shell(ctx, "sundress_skirt", ["helper-skirt"], [(hem, waist - 0.02)], 0.005, cloth, rim=RIM)
    stretch(swing, waist - 0.02, hem, knee - 0.02)
    taper(swing, waist - 0.02, knee - 0.02, -0.4)
    out.append(join(sun, swing))

    # cropped hoodie and bike shorts
    out.append(
        shell(ctx, "Top_cropped-hoodie", ["helper-tights"], [(waist + 0.08, h["neck"] - 0.035)], 0.012, cloth, arms=1.1)
    )
    out.append(shell(ctx, "Bottom_bike-shorts", ["helper-tights"], [(midthigh, waist - 0.01)], 0.003, satin))

    # downloaded garments (garments.py, src/garments.json): a suit
    # keeps only its jacket, a jacket only its own shell (not the shirt and
    # tie modeled inside it), and a hood modeled up (it would swallow the
    # hair) is cut off at the collar
    skirts = set(SKIRTS)  # ...and the downloaded skirts and dresses
    belts = {}  # the downloaded bottoms, which layer presses in under any top
    for ob, entry in garments.build(ctx, skin_bvh(ctx)):
        if entry.get("cover"):
            ob["cover"] = True
        if entry.get("skirt"):
            skirts.add(ob.name)
        if entry["slot"] == "Bottom" and not entry.get("swim"):
            belts[ob.name] = "skirt" if entry.get("skirt") else "trousers"
        if entry.get("split"):
            split(ctx, ob, None)
        if entry.get("islands"):
            islands_kept(ob, entry["islands"])
        if entry.get("drop_clogs"):
            # The bathrobe proxy also models a pair of clogs. Shoes remain
            # a separate wardrobe slot; its robe hem ends above the clogs.
            drop = [p.index for p in ob.data.polygons if p.center.z < h["ankle"] + 0.08]
            if drop:
                bpy.data.objects.remove(separate(ob, drop))
        if entry.get("hood") == "cut":
            separate_above(ob, h["neck"] - 0.01)
        if entry.get("sleeves") == "butterfly":
            butterfly_sleeves(ob, ctx.JB["lArm"])
        if entry.get("swim") or ob.name == "Bottom_cargo-pants":
            fit_snug_skin(body, ob, 0.012)
        out.append(ob)

    # legwear, under everything: opaque tights from the waist over the feet,
    # and knee socks; knee socks stop at the ankle, inside every pair of shoes.
    # They sit a hair inside the bare leg's surface (the skin under them is
    # drawn in by their tuck), so every skirt and short over them clears
    # them by a few millimeters and none shows through in specks
    out.append(shell(ctx, "Legwear_tights", ["helper-tights"], [(-1.0, waist - 0.02)], LEGWEAR, cloth, arms=0.2))
    out.append(shell(ctx, "Legwear_knee-socks", ["helper-tights"], [(h["ankle"], knee - 0.04)], LEGWEAR, cloth, arms=0.2))

    # swimsuits. The bikini's leg line dips to the crotch and rises over the
    # hips to a thin side, lower at the back for fuller cover (front is -y)
    def leg_line(x, y):
        rise = 1.25 if y < 0 else 0.8
        # never above the waistband: a 1.5 cm strap stays over each hip
        return min(h["hip"] - 0.105 + abs(x) * rise, h["hip"] + 0.005)

    out.append(
        shell(ctx, "Swim_one-piece", ["helper-tights"], [(h["hip"] - 0.08, bust + 0.015)], 0.0015, cloth, arms=0.2)
    )
    out.append(
        shell(
            ctx,
            "Swim_bikini",
            ["helper-tights"],
            [(bust - 0.1, bust + 0.01), (leg_line, h["hip"] + 0.02)],
            0.0015,
            cloth,
            arms=0.2,
        )
    )

    # a high-waisted bikini: the same top, the briefs up to the waist
    out.append(
        shell(
            ctx,
            "Swim_high-waist",
            ["helper-tights"],
            [(bust - 0.1, bust + 0.01), (leg_line, waist + 0.02)],
            0.0015,
            cloth,
            arms=0.2,
        )
    )
    # a tankini: a long top to just above the briefs
    out.append(
        shell(
            ctx,
            "Swim_tankini",
            ["helper-tights"],
            [(h["hip"] + 0.1, bust + 0.015), (leg_line, h["hip"] + 0.02)],
            0.002,
            cloth,
            arms=0.2,
        )
    )
    # a racer one-piece, cut high to the collarbone
    out.append(
        shell(ctx, "Swim_racer", ["helper-tights"], [(h["hip"] - 0.08, h["neck"] - 0.07)], 0.0015, cloth, arms=0.2)
    )

    # shoes: CC0 sneakers keep their own colors
    shoe_img = proxies.detail_texture(
        "clothes/shoes06/shoes06_diffuse.png", 512, keep_colour=True
    )
    sneakers = proxies.build(
        ctx,
        "Shoes_sneakers",
        "clothes/shoes06/shoes06.mhclo",
        proxies.textured("shoes_sneakers", shoe_img),
    )
    add_no_socks(sneakers)
    out.append(sneakers)
    gloss = bpy.data.materials.new("shoe_gloss")
    out.append(platforms(ctx, "Shoes_platforms", h["ankle"] + 0.02, gloss))
    out.append(platforms(ctx, "Shoes_boots", h["knee"] - 0.06, gloss))
    poses = {}
    skin = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    for ob in out:
        if ob.name in skirts:
            # The client attaches the two-link secondary-motion panels to
            # the fitted skirt, including future exports from this catalog.
            ob["clothSpring"] = "skirt"
            ease_skirt(ob, skin, h["hip"])
            if ob.name in ("Dress_sundress", "Dress_sequin-gown", "Bottom_maxi-skirt"):
                fit_lengthened_skirt(ctx, ob, h["hip"], h["knee"])
        elif ob.name in {"Outer_fur-wrap", "Outer_fur-jacket"}:
            ob["clothSpring"] = "fur"
    for ob in out:
        if not ob.data.uv_layers:
            cylinder_uv(ob)
    for ob, pose in footwear.build(ctx, male, skin):
        if ob.name == "Shoes_pirate-boots":
            coords = clear_skin(ctx, np.array([v.co[:] for v in ob.data.vertices]), 0.006)
            # The original boot's narrow toe box pinches the outer toes on
            # both doll builds. Widen the foot without changing the cuff.
            for side, selected in (("Left", coords[:, 0] > 0), ("Right", coords[:, 0] <= 0)):
                ankle = np.array(ctx.rig.data.bones[f"mixamorig:{side}Foot"].head_local)
                ramp = np.clip((ankle[2] + 0.02 - coords[selected, 2]) / 0.06, 0, 1)
                coords[selected, 0] = ankle[0] + (coords[selected, 0] - ankle[0]) * (1 + 0.15 * ramp)
                coords[selected, 1] -= 0.004 * ramp * (coords[selected, 1] < ankle[1])
            ob.data.vertices.foreach_set("co", coords.ravel())
            sync_keys(ob, coords)
        out.append(ob)
        if pose is not None:
            poses[ob.name] = pose
    # OUTFIT_PARTS='regex' (a dev shortcut) builds just the shoes and the
    # garments whose names match: the body then holds only their tucks, so
    # it is for looking at, never for shipping
    only = os.environ.get("OUTFIT_PARTS")
    if only:
        for ob in [ob for ob in out if not ob.name.startswith("Shoes") and not re.search(only, ob.name)]:
            bpy.data.objects.remove(ob)
            out.remove(ob)
    # The shoe colliders stay in their rest position while the garment keys
    # are authored. Reuse each collider across all trousers, dresses and socks.
    # Each collider is the shoe's own basis, with its socks: a collider
    # taken from the evaluated sneakers came without them, so no trouser leg
    # ever tucked into or cleared the socks, which showed through the
    # jeans in patches up the shin.
    depsgraph = bpy.context.evaluated_depsgraph_get()
    shoes = [
        (shoe.name.split("_", 1)[1], max(v.co.z for v in shoe.data.vertices),
         basis_bvh(shoe),
         footwear.garment_pose(ctx, poses[shoe.name]) if shoe.name in poses else None,
         shaped_bvhs(shoe))
        for shoe in out if shoe.name.startswith("Shoes")
    ]
    # Use the sneaker shell without its built-in socks when fitting legwear.
    socks = sneakers.data.shape_keys.key_blocks["no_socks"]
    socks.value = 1.0
    bpy.context.view_layer.update()
    sneaker_shell = sneakers.evaluated_get(depsgraph)
    without_socks = (
        "sneakers", max(v.co.z for v in sneaker_shell.data.vertices),
        BVHTree.FromObject(sneakers, depsgraph), None, {},
    )
    socks.value = 0.0
    bpy.context.view_layer.update()
    print(f"Fitting shoe layers for {len(out)} parts", flush=True)
    boot_points = {}
    boot_faces = {}
    for shoe in out:
        if not shoe.name.startswith("Shoes"):
            continue
        shoe_id = shoe.name.split("_", 1)[1]
        keys = shoe.data.shape_keys.key_blocks if shoe.data.shape_keys else {}
        count = len(shoe.data.vertices)
        pts = {"Basis": read_key(keys[0], count) if keys else np.array([v.co[:] for v in shoe.data.vertices])}
        for shape in SHOE_SHAPES:
            if shape in keys:
                pts[shape] = read_key(keys[shape], count)
        boot_points[shoe_id] = pts
        boot_faces[shoe_id] = [tuple(p.vertices) for p in shoe.data.polygons]
    for ob in out:
        if ob.name.startswith("Legwear"):
            into_shoes(
                ctx,
                ob,
                [without_socks if shoe[0] == "sneakers" else shoe for shoe in shoes],
                boot_points=boot_points,
                is_skirt=False,
                boot_faces=boot_faces,
            )
        elif ob.name.startswith(("Bottom", "Dress")):
            into_shoes(
                ctx,
                ob,
                shoes,
                boot_points=boot_points,
                is_skirt=ob.name.startswith("Dress") or ob.name in skirts or ob.name == "Bottom_pencil-skirt",
                boot_faces=boot_faces,
            )
    # Clear the imported bottoms before pressing their waistbands beneath tops.
    # Doing this afterwards raises the fitted waistband back through the shirt.
    for ob in out:
        if ob.get("cover") and ob.name.startswith("Bottom"):
            # The original cargo proxy has a sparse crotch seam. Keep extra
            # ease below its waistband, where the thighs flex in a stride.
            gap = 0.012 if ob.name == "Bottom_cargo-pants" else 0.004
            coords = clear_skin(ctx, np.array([v.co[:] for v in ob.data.vertices]), gap)
            ob.data.vertices.foreach_set("co", coords.ravel())
            sync_keys(ob, coords)
    print("Fitting garment layers", flush=True)
    layer(body, out, h["hip"], waist, belts, skirts, h["knee"])
    print("Authoring body coverage and garment clearance", flush=True)
    for ob in out:
        if ob.get("cover") and not ob.name.startswith(("Shoes", "Bottom")):
            clearance = 0.008 if ob.name == "Top_elvs-crude-t-shirt-male" or ob.get("sheer") else 0.004
            if ob.name == "Legwear_joepal-crude-high-socks":
                clearance = 0.012
            coords = clear_skin(ctx, np.array([v.co[:] for v in ob.data.vertices]), clearance)
            ob.data.vertices.foreach_set("co", coords.ravel())
            sync_keys(ob, coords)
        # a repainted garment wears its source's tuck (garments.py "fit")
        if ob.name.startswith(("Hat", "Bag", "Belt", "Scarf")) or ob.name == "Legwear_sheer-tights" or "fit" in ob:
            continue
        pose = poses.get(ob.name)
        tuck(ctx, body, ob, ob.name.split("_", 1)[1],
             None if pose is None else pose[body_src])
    return out, poses


UNDER = 0.008  # meters: under outerwear, a top (or a dress's bodice) is pressed this close to the skin at most...
OVER = 0.026  # ...and outerwear stays at least this far off it, so any jacket clears any top
# (a 1 cm gap was not enough: on full figures and in poses the two cloths
# shift by a centimeter against each other and the top showed in patches)
# Around the trousers' waistband and below, a top's hem lies over the
# trousers: pressed in at all, it sank into the jeans and showed through
# them in patches (CI shots of #633). There a top keeps its own shape, from
# HEM_FREE above the waist down (easing in over HEM_EASE above that), and
# outerwear stands OVER_HIPS off the skin to clear the hems.
HEM_FREE = 0.02
# Nothing in a top's own fit keeps that hem outside the trousers: each follows
# its MakeHuman fit, and the plus and hips keys move the two by different
# amounts, so jeans showed through tee and blouse hems in notches (#651).
# From HEM_FREE above the waist down, a top's hem stands HEM_OVER outside
# the outermost trouser surface on its own level line out from the body's
# axis (every pair of trousers built with it: the roomiest wins there), in
# the basis and in each body shape (hem_over). Not a convex outline: that
# bridged the two legs and the seat cleft, and pushed a lacing tail hanging
# between the legs 20 cm out to the hull's edge.
HEM_OVER = 0.006
# A bottom standing more than this far outside the body's own outline between
# the hips and the waist is a skirt by shape, whatever it is registered as (the
# kiki skirt flares 14 cm at the waist; every trouser is within 1.5 cm), and no
# hem is pushed over it: a tee's hem would balloon (fitted). The check spans
# the whole zone hem_over moves, up to HEM_EASE above the hem's own band:
# a bottom wide only above the waist still threw hems 11 cm out there.
HEM_CAP = 0.03
CROTCH = 0.06  # meters below the hip joint the legs part: hem_over stops there
# meters: a downloaded bottom's trouser hips (from BELT_HIPS below the hip
# joint up) or skirt waistband (from BELT_SKIRT below the waist up), easing in
# over BELT_EASE, lie at most BELT off the skin in every body shape, so any
# top's hem covers them: the community trousers ride higher and looser at the
# waist than doll_outfits' own, and a top's hem hangs to the hips. A fitted
# tee sits up to ~4 mm inside the skin there, so BELT is deeper still; the
# skin under both is hidden by their cover masks (cover_skin), never moved
# out of the way. Below, trouser legs and skirts keep their own shape
# (a pressed ruffle crumples)
BELT = -0.006
# This coarse cargo proxy needs space at the belt even when worn with a top.
CARGO_CLEAR = 0.012
BELT_HIPS = 0.02
BELT_SKIRT = 0.04
BELT_EASE = 0.03
# the body's shape keys a waistband follows (build_doll's KEYS; the face keys
# don't reach the waist)
BODY_SHAPES = ("curvy", "slim", "athletic", "plus", "bust", "hips", "waist")
HEM_EASE = 0.04
OVER_HIPS = 0.045
# Below the waist, outerwear hangs from the hips instead of wrapping each
# buttock and thigh: it stands OVER_HIPS off the outline (the convex hull) of
# the body's level cross-section, legs together and arms left out, so a
# coat's back bridges the cleft and its skirts hang over both legs (drape).
# It also stands DRAPE_GAP outside the outline of every pair of trousers,
# legwear and top under it, but never more than DRAPE_CAP past the body's
# own outline. Skirts and dresses flare far wider (a ballgown 35 cm past the
# thighs): sized for them, every coat ballooned at the hips. Instead they
# are pressed in to HIP_PRESS off the skin around the hips, where every
# jacket's hem lies, under any outerwear (their under_outer key).
DRAPE_GAP = 0.012
DRAPE_CAP = 0.06
HIP_PRESS = OVER_HIPS - DRAPE_GAP
# Wide trouser legs (wide-leg, bootcut) flare up to 13 cm past the legs: a
# coat capped at DRAPE_CAP showed them through its front in patches. Under
# outerwear (their under_outer key) they are taken in to TROUSER_CAP past
# the legs' outline from the hips to just below the knee, flaring out again
# below it, under the hem of any coat that ends there.
TROUSER_CAP = DRAPE_CAP - DRAPE_GAP
TROUSER_FADE = 0.15  # meters below the knee over which the taking-in fades out
DRAPE_SLICE = 0.01  # meters: the height of each cross-section
ARM_BONES = ("Arm", "Hand")  # vertex groups whose cloth is a sleeve, not a skirt


def skin_offsets(skin, co):
    """For each point: the skin's normal at the nearest skin point, and how
    far out along it the point sits (negative: inside the body)."""
    normals = np.zeros_like(co)
    offsets = np.zeros(len(co))
    for i, p in enumerate(co):
        hit, normal, _f, _d = skin.find_nearest(Vector(p))
        if hit is not None:
            normals[i] = normal
            offsets[i] = float(np.dot(p - np.array(hit), normal))
    return normals, offsets


def arm_weight(ob):
    """Each vertex's summed weight on the arm and hand bones (ARM_BONES)."""
    arms = {g.index for g in ob.vertex_groups if any(b in g.name for b in ARM_BONES)}
    return np.array([sum(g.weight for g in v.groups if g.group in arms) for v in ob.data.vertices])


def radius_along(hull, center, dirs):
    """How far from `center` (inside the convex polygon `hull`) the
    polygon's edge lies along each unit 2D direction in `dirs`."""
    a = hull
    e = np.roll(hull, -1, axis=0) - a
    w = a - center

    def cross(u, v):
        return u[..., 0] * v[..., 1] - u[..., 1] * v[..., 0]

    den = cross(dirs[:, None, :], e[None])
    with np.errstate(divide="ignore", invalid="ignore"):
        t = cross(w[None], e[None]) / den
        s = cross(w[None], dirs[:, None, :]) / den
    hit = (np.abs(den) > 1e-12) & (s >= -1e-9) & (s <= 1 + 1e-9) & (t >= 0)
    t = np.where(hit, t, np.inf).min(axis=1)
    return np.where(np.isfinite(t), t, 0.0)


def slice_reach(co, where, pts):
    """For the vertices `where` (a mask): `r`, each one's level distance from
    the center of the `pts` cross-section at its height (DRAPE_SLICE thick),
    and `reach`, how far the convex outline of that cross-section extends in
    its direction; NaN where a slice has fewer than 3 points. Also the unit
    directions and centers, so a caller can move the vertices level."""
    r = np.full(len(co), np.nan)
    reach = r.copy()
    dirs = np.zeros((len(co), 2))
    center = np.zeros((len(co), 2))
    for z in np.unique(np.round(co[where, 2] / DRAPE_SLICE)):
        at = where & (np.abs(co[:, 2] - z * DRAPE_SLICE) <= DRAPE_SLICE / 2)
        near = pts[np.abs(pts[:, 2] - z * DRAPE_SLICE) <= DRAPE_SLICE * 1.5, :2]
        if len(near) < 3:
            continue
        hull = hull2d(near)
        c = hull.mean(axis=0)
        flat = co[at, :2] - c
        rr = np.linalg.norm(flat, axis=1)
        d = flat / np.maximum(rr, 1e-9)[:, None]
        r[at] = rr
        reach[at] = radius_along(hull, c, d)
        dirs[at] = d
        center[at] = c
    return r, reach, dirs, center


def hull_fit(co, ramp, pts, gap, only_in=False):
    """`co` moved level from the axis of `pts` (skin points), by `ramp` of
    the way, to stand `gap` outside the convex outline of the points'
    cross-section at each vertex's height: in or out, so cloth bridges a
    hollow (the cleft, the small of the back) instead of following it.
    `only_in` moves only cloth further out than that, in to it."""
    co = co.copy()
    r, reach, dirs, center = slice_reach(co, ramp > 0, pts)
    ok = ~np.isnan(reach)
    want = reach + gap
    if only_in:
        want = np.minimum(want, r)
    co[ok, :2] = center[ok] + dirs[ok] * (r[ok] + (want[ok] - r[ok]) * ramp[ok])[:, None]
    return co


def drape(co, ramp, body_pts, under_pts):
    """`co` (outerwear vertices, sleeves left out by a `ramp` of 0) moved
    out level from the body's axis, by `ramp` of the way, to stand OVER_HIPS
    off the convex outline of the body's cross-section at its height
    (`body_pts`: skin points, arms left out) and DRAPE_GAP off that of the
    garments under it (`under_pts`), at most DRAPE_CAP past the body's own."""
    co = co.copy()
    for z in np.unique(np.round(co[ramp > 0, 2] / DRAPE_SLICE)):
        level = z * DRAPE_SLICE
        at = (ramp > 0) & (np.abs(co[:, 2] - level) <= DRAPE_SLICE / 2)
        near = body_pts[np.abs(body_pts[:, 2] - level) <= DRAPE_SLICE * 1.5, :2]
        if len(near) < 3:
            continue
        hull = hull2d(near)
        center = hull.mean(axis=0)
        flat = co[at, :2] - center
        r = np.linalg.norm(flat, axis=1)
        dirs = flat / np.maximum(r, 1e-9)[:, None]
        reach = radius_along(hull, center, dirs)
        need = np.full(len(r), OVER_HIPS)
        cover = under_pts[np.abs(under_pts[:, 2] - level) <= DRAPE_SLICE * 1.5, :2]
        if len(cover) >= 3:
            under = radius_along(hull2d(np.vstack([cover, near])), center, dirs)
            need = np.maximum(need, np.minimum(under - reach + DRAPE_GAP, DRAPE_CAP))
        grow = np.maximum(reach + need - r, 0) * ramp[at]
        co[at, :2] = center + dirs * (r + grow)[:, None]
    return co


def press_belt(ob, body, low, clearance=BELT):
    """Presses a bottom from height `low` up (see BELT) in toward the skin: in the
    basis against the body as built, and in each of BODY_SHAPES against the
    body in that shape, since a fuller body moves the skin and the cloth by
    different amounts. Every other key keeps its offset from the basis."""
    keys = ob.data.shape_keys.key_blocks
    count = len(ob.data.vertices)
    polys = [tuple(p.vertices) for p in body.data.polygons]
    body_keys = body.data.shape_keys.key_blocks if body.data.shape_keys else {}

    def pressed(co, skin_co):
        skin = BVHTree.FromPolygons([tuple(v) for v in skin_co], polys)
        normals, offsets = skin_offsets(skin, co)
        # 1 from `low` up, by the basis's heights
        band = np.clip((basis[:, 2] - (low - BELT_EASE)) / BELT_EASE, 0, 1)
        return co - normals * (np.maximum(offsets - clearance, 0) * band)[:, None]

    body_basis = np.array([v.co[:] for v in body.data.vertices])
    basis = read_key(keys["Basis"], count)
    new_basis = pressed(basis, body_basis)
    for k in keys:
        if k.name == "Basis":
            continue
        co = read_key(k, count)
        if k.name in BODY_SHAPES and k.name in body_keys:
            new = pressed(co, read_key(body_keys[k.name], len(body_basis)))
        else:
            new = co - basis + new_basis
        k.data.foreach_set("co", new.ravel())
    keys["Basis"].data.foreach_set("co", new_basis.ravel())
    ob.data.vertices.foreach_set("co", new_basis.ravel())


def read_key(block, count):
    """A shape key's vertex positions as an N x 3 array."""
    c = np.empty(count * 3)
    block.data.foreach_get("co", c)
    return c.reshape(-1, 3)


def trouser_union(trousers):
    """The `trousers` as one surface per body shape, built when first asked
    for: `get(shape)` returns (points, BVH) of every trouser's mesh in that
    shape (its basis when it lacks the key), shared by every top's hem_over."""
    cache = {}

    def get(shape):
        if shape not in cache:
            verts, faces = [], []
            for t in trousers:
                keys = t.data.shape_keys.key_blocks if t.data.shape_keys else None
                co = read_key(keys[shape] if keys and shape in keys else keys["Basis"], len(t.data.vertices)) if keys else np.array([v.co[:] for v in t.data.vertices])
                base = len(verts)
                verts.extend(map(tuple, co))
                faces.extend(tuple(base + i for i in p.vertices) for p in t.data.polygons)
            cache[shape] = (np.array(verts), BVHTree.FromPolygons(verts, faces))
        return cache[shape]

    return get


def over_cloth(co, ramp, union, gap, faces=()):
    """`co` moved level out from the trousers' axis, by `ramp` of the way,
    to stand `gap` (one per vertex) outside the outermost trouser surface
    on that line: a horizontal ray from well outside, back in toward the
    axis at the vertex's height, meets the roomiest cloth there first; a
    vertex level with the waistband's top rim, whose ray skims over it,
    takes the cloth just below. Then the `faces` wholly in the zone: a flat
    face over a convex bulge (the seat) dips inside between corners that
    are outside, so a face whose center lacks the gap pushes its corners
    by the deficit. Cloth already further out stays. Returns the new
    coordinates and each vertex's clearance before the move (inf where
    the line meets no cloth)."""
    pts, tree = union
    co = co.copy()
    zone = ramp > 0

    def clearance_of(points, where):
        r, _reach, dirs, center = slice_reach(points, where, pts)
        out = np.full(len(points), np.inf)
        for i in np.flatnonzero(where & ~np.isnan(r)):
            d = Vector((dirs[i, 0], dirs[i, 1], 0.0))
            c = Vector((center[i, 0], center[i, 1], points[i, 2]))
            for dz in (0.0, -0.015):
                hit = tree.ray_cast(c + d + Vector((0.0, 0.0, dz)), -d, 1.0)
                if hit[0] is not None:
                    out[i] = r[i] - (hit[0].xy - c.xy).length
                    break
        return out, dirs

    clearance, dirs = clearance_of(co, zone)
    co[:, :2] += dirs * (np.maximum(gap - clearance, 0) * ramp)[:, None]
    inzone = [f for f in faces if all(zone[v] for v in f)]
    for _ in range(2):
        if not inzone:
            break
        centers = np.array([co[list(f)].mean(0) for f in inzone])
        mid, _d = clearance_of(centers, np.ones(len(centers), bool))
        need = np.maximum(np.array([gap[list(f)].mean() for f in inzone]) - mid, 0)
        if need.max() < 1e-4:
            break
        push = np.zeros(len(co))
        for f, n in zip(inzone, need):
            for v in f:
                push[v] = max(push[v], n)
        co[:, :2] += dirs * (push * ramp)[:, None]
    return co, clearance


def hem_over(ob, union, waist, low):
    """A top's hem below the waistband (from HEM_FREE above `waist` down,
    easing in over HEM_EASE above that, to `low`; sleeves left out) stands
    HEM_OVER outside the trousers (`union`, from trouser_union) at its
    height: in the basis against them as built, and in each of BODY_SHAPES
    against them in that shape, since a fuller body moves the top and the
    jeans by different amounts (#651). Every other key keeps its offset
    from the basis. shortcut: `low` is just above the crotch; below it the
    legs part and a level ray from the body's axis crosses a leg, which
    threw a corset's garter rings out flat around the thighs. Cloth there
    (garter straps, a long tail) keeps its own fit; give it per-leg axes
    (leg_rays) when a long shirt tail shows the jeans."""
    keys = ob.data.shape_keys.key_blocks if ob.data.shape_keys else None
    count = len(ob.data.vertices)
    basis = read_key(keys["Basis"], count) if keys else np.array([v.co[:] for v in ob.data.vertices])
    ramp = np.clip((waist + HEM_FREE + HEM_EASE - basis[:, 2]) / HEM_EASE, 0, 1) * (arm_weight(ob) < 0.05) * (basis[:, 2] > low)
    if not ramp.any():
        return
    faces = [tuple(p.vertices) for p in ob.data.polygons]
    new_basis, clearance = over_cloth(basis, ramp, union("Basis"), np.full(count, HEM_OVER), faces)
    # the clearance the hem had in the basis (HEM_OVER where it had less, or
    # its line met no cloth), which every body shape keeps: the client adds
    # the keys, and a key pushed only to HEM_OVER would spend the basis's
    # slack, so plus and hips together sat inside the jeans again. Measured
    # before the basis moved, so a corner the face pass lifted over the
    # seat's bulge does not carry that lift twice into the shapes.
    keep = np.where(np.isfinite(clearance), np.maximum(clearance, HEM_OVER), HEM_OVER)
    for k in keys or ():
        if k.name == "Basis":
            continue
        co = read_key(k, count)
        new = over_cloth(co, ramp, union(k.name), keep, faces)[0] if k.name in BODY_SHAPES else co - basis + new_basis
        k.data.foreach_set("co", new.ravel())
    if keys:
        keys["Basis"].data.foreach_set("co", new_basis.ravel())
    ob.data.vertices.foreach_set("co", new_basis.ravel())
    moved = np.linalg.norm(new_basis - basis, axis=1).max()
    if moved > 1e-4:
        print(f"  {ob.name}: hem pushed up to {moved * 100:.1f} cm over the trousers", flush=True)


def fitted(ob, body_pts, low, high):
    """Whether a bottom stays within HEM_CAP of the body's own outline
    between heights `low` and `high` (its basis): trousers do, a skirt
    flares past it (see HEM_CAP)."""
    co = read_key(ob.data.shape_keys.key_blocks["Basis"], len(ob.data.vertices)) if ob.data.shape_keys else np.array([v.co[:] for v in ob.data.vertices])
    r, reach, _dirs, _center = slice_reach(co, (co[:, 2] > low) & (co[:, 2] < high), body_pts)
    # a slice where the body's outline is narrower than a thigh is not a hip
    # or a waist (a band's edge catching only the crotch; a test sphere's
    # cap), and says nothing about the bottom's cut
    ok = ~np.isnan(reach) & (reach > 0.08)
    return not ok.any() or float((r[ok] - reach[ok]).max()) <= HEM_CAP


def layer(body, out, hip, waist, belts=None, skirts=(), knee=None):
    """Makes every jacket fit over every top. Tops differ a lot in how far
    they stand off the body (a ruffled peasant blouse, a hoodie's hood), and
    sizing each jacket for the bulkiest would balloon them all. Instead:

    - each top's hem below the waistband first stands HEM_OVER outside
      the outermost trouser surface on its line (hem_over), in the basis
      and each body shape;
    - each top, and each dress above the hip, gets an "under_outer" shape key
      pressing anything further than UNDER from the skin in to UNDER (not
      around and below the waistband, where the hem lies over the
      trousers); the client turns it on while outerwear is worn
      (HumanDoll's shapeKeys);
    - each piece of outerwear is moved out to at least OVER off the skin
      (OVER_HIPS around and below the waistband, over the free hems), and
      below the waist hangs from the hips over the outline of the body and
      of every garment under it (drape), its tails swinging between the
      thighs like a skirt's (ease_skirt).

    Bottoms keep their shape, but for the downloaded ones (`belts`: object
    name to "skirt" or "trousers") pressed in under any top (press_belt):
    the coats that reach over them are cut roomy (doll_outfits' own) or
    stand off the hips well past OVER (the downloads). The `skirts` (and
    every dress) get an under_outer key pressing them in to HIP_PRESS around
    the hips, from the waist to 10 cm below the hip joint (`hip`); other
    bottoms one taking wide legs in to TROUSER_CAP down to the `knee`."""
    skin = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    outer = []
    # the downloaded bottoms are pressed in first: a hem stands over them as worn
    for ob in out:
        if ob.name in (belts or {}):
            clearance = CARGO_CLEAR if ob.name == "Bottom_cargo-pants" else BELT
            press_belt(ob, body, waist - BELT_SKIRT if belts[ob.name] == "skirt" else hip - BELT_HIPS, clearance)
    # what outerwear covers below the waist, and what a hem stands over: the
    # skin (arms left out), and the bottoms shaped like trousers (fitted);
    # a skirt that hugs the hips (a pencil skirt) counts, since a blouse
    # hangs over it the same way, and a flared one drops out by its shape
    body_co = np.array([v.co[:] for v in body.data.vertices])
    body_pts = body_co[arm_weight(body) < 0.05]
    trousers = [ob for ob in out if ob.name.startswith("Bottom") and fitted(ob, body_pts, hip - 0.1, waist + HEM_FREE + HEM_EASE)]
    union = trouser_union(trousers)
    for ob in out:
        kind = ob.name.split("_", 1)[0]
        if kind == "Outer":
            outer.append(ob)
        if kind not in ("Top", "Dress") and ob.name not in skirts:
            continue
        if kind == "Top" and trousers:
            hem_over(ob, union, waist, hip - CROTCH)
        co = np.array([v.co[:] for v in ob.data.vertices])
        normals, offsets = skin_offsets(skin, co)
        # 0 well above the waistband, 1 from HEM_FREE above the waist down
        hips = np.clip((waist + HEM_FREE + HEM_EASE - co[:, 2]) / HEM_EASE, 0, 1)
        if kind == "Top":
            press = np.maximum(offsets - UNDER, 0) * (1 - hips)
        else:
            # a dress's bodice is pressed like a top; its skirt, and any
            # skirt, only around the hips (fading out 10 to 20 cm below the
            # hip joint): a coat flares over the rest, and a skirt pressed
            # to the legs would show below the hem
            bodice = np.clip((co[:, 2] - hip) / 0.08, 0, 1) * (1 - hips) * (kind == "Dress")
            band = np.clip((co[:, 2] - (hip - 0.2)) / 0.1, 0, 1) * hips
            press = np.maximum(offsets - UNDER, 0) * bodice + np.maximum(offsets - HIP_PRESS, 0) * band
        key = ob.shape_key_add(name="under_outer", from_mix=False)
        key.data.foreach_set("co", (co - normals * press[:, None]).ravel())
    # what outerwear covers below the waist, besides the skin: the trousers,
    # legwear and tops as worn under it (a top pressed in)
    knee = hip - 0.4 if knee is None else knee
    for ob in out:
        if not ob.name.startswith("Bottom") or ob.name in skirts:
            continue
        co = np.array([v.co[:] for v in ob.data.vertices])
        ramp = np.clip((co[:, 2] - (knee - TROUSER_FADE)) / TROUSER_FADE, 0, 1) * (co[:, 2] < hip)
        taken = hull_fit(co, ramp, body_pts, TROUSER_CAP, only_in=True)
        if ob.name == "Bottom_cargo-pants":
            # The jacket fit must not undo the cargo shell clearance.
            normals, offsets = skin_offsets(skin, taken)
            taken += normals * np.maximum(CARGO_CLEAR - offsets, 0)[:, None] * ramp[:, None]
        if np.abs(taken - co).max() > 1e-4:
            key = ob.shape_key_add(name="under_outer", from_mix=False)
            key.data.foreach_set("co", taken.ravel())
    under = []
    for ob in out:
        if ob.name.split("_", 1)[0] not in ("Top", "Bottom", "Legwear") or ob.name in skirts:
            continue
        keys = ob.data.shape_keys.key_blocks if ob.data.shape_keys else {}
        count = len(ob.data.vertices)
        co = read_key(keys["under_outer"], count) if "under_outer" in keys else np.array([v.co[:] for v in ob.data.vertices])
        under.append(co[arm_weight(ob) < 0.05])
    under_pts = np.vstack(under) if under else np.zeros((0, 3))
    for ob in outer:
        co = np.array([v.co[:] for v in ob.data.vertices])
        normals, offsets = skin_offsets(skin, co)
        hips = np.clip((waist + HEM_FREE + HEM_EASE - co[:, 2]) / HEM_EASE, 0, 1)
        over = OVER + (OVER_HIPS - OVER) * hips
        co = co + normals * np.maximum(over - offsets, 0)[:, None]
        # the sleeves hang by the hips too: they keep the skin-wise clearance
        sleeves = np.clip(arm_weight(ob) * 4, 0, 1)
        co = drape(co, hips * (1 - sleeves), body_pts, under_pts)
        ob.data.vertices.foreach_set("co", co.ravel())
        sync_keys(ob, co)
        # cloth hanging below the hips swings between the thighs like a
        # skirt's, instead of splitting over them like trouser legs
        if co[:, 2].min() < hip - 0.1:
            ease_skirt(ob, skin, hip)


WING_UV = 0.78  # the blouse's UVs shrink into u < WING_UV (the layout src/meshy/filipiniana.jpg was painted on)...
WING_PATCH = ((0.64, 0.76), (0.1, 0.9))  # ...and the wings wear this patch of it: plain pleated pina (u, v ranges)


def butterfly_sleeves(ob, shoulder, height=0.11, pleats=6):
    """Terno butterfly sleeves on a blouse (the Filipiniana): over each
    shoulder point (`shoulder`: the left upper arm's joint), a stiff,
    upright, pleated half-ellipse of cloth leaning a little outwards, as the
    Filipiniana's starched pina sleeves stand. The left wing is built on the
    blouse's own shoulder line and mirrored for the right, so both match.
    Each wing is two sheets (front and back: the client draws one side only)
    and moves with the cloth under it: every wing vertex takes the bone
    weights and shape key offsets of the blouse vertex nearest its foot. The
    blouse's UVs shrink into u < WING_UV, the layout Meshy repainted
    (src/meshy/filipiniana.jpg; it left the strip beyond dark), and the wings
    wear WING_PATCH of that texture, a plain stretch of pleated cloth."""
    me = ob.data
    keys = me.shape_keys.key_blocks
    co = np.array([v.co[:] for v in me.vertices])
    tree = KDTree(len(co))
    for i, p in enumerate(co):
        tree.insert(p, i)
    tree.balance()
    for loop in me.uv_layers["UVMap"].data:
        loop.uv = (loop.uv[0] * WING_UV, loop.uv[1])

    def seam(x):
        """The top of the blouse over the shoulder line at width x."""
        for reach in (0.012, 0.025, 0.05):
            near = co[(np.abs(co[:, 0] - x) < reach) & (np.abs(co[:, 1] - shoulder[1]) < 0.035)]
            if len(near):
                return np.array([x, shoulder[1], near[:, 2].max()])
        raise ValueError(f"{ob.name}: no cloth over the shoulder at x={x:.3f}")

    # the wing stands on the seam from beside the neck out over the upper
    # arm, rising straight up (leaning a little out) into a dome
    x0, x1 = shoulder[0] - 0.045, shoulder[0] + 0.085
    lean = np.radians(28)
    up = np.array([np.sin(lean), 0.0, np.cos(lean)])
    normal = np.array([0.0, -1.0, 0.0])  # the front
    rings, steps = 6, 25
    left, uvs, faces, feet = [], [], [], []
    for depth, flip in ((0.002, False), (-0.002, True)):
        start = len(left)
        for r in range(rings):
            v = r / (rings - 1)
            for k in range(steps):
                t = k / (steps - 1)
                foot = seam(x0 + (x1 - x0) * t)
                rise = height * np.sin(np.pi * t) ** 0.55
                # pleats fan out from the foot; the wing cups forward a little
                bend = 0.007 * v * np.sin(pleats * 2 * np.pi * t) - 0.015 * v * v * np.sin(np.pi * t)
                left.append(foot + v * rise * up + (bend + depth) * normal)
                (u0, u1), (v0, v1) = WING_PATCH
                uvs.append((u0 + (u1 - u0) * t, v0 + (v1 - v0) * v))
                feet.append(foot)
        for r in range(rings - 1):
            for k in range(steps - 1):
                a = start + r * steps + k
                quad = (a, a + 1, a + steps + 1, a + steps)
                faces.append(quad[::-1] if flip else quad)
    left = np.array(left)
    right = left * np.array([-1.0, 1.0, 1.0])
    n = len(left)
    verts = np.vstack([left, right])
    # mirroring turns the winding inside out: flip the right wing's faces back
    faces = faces + [tuple(i + n for i in f[::-1]) for f in faces]
    uvs = uvs + uvs
    feet = np.array(feet)
    feet = np.vstack([feet, feet * np.array([-1.0, 1.0, 1.0])])
    wings = bpy.data.objects.new(f"{ob.name}_wings", bpy.data.meshes.new(f"{ob.name}_wings"))
    bpy.context.scene.collection.objects.link(wings)
    wings.data.from_pydata([tuple(v) for v in verts], [], faces)
    wings.data.update()
    wings.matrix_world = ob.matrix_world
    wings.data.materials.append(me.materials[0])
    wuv = wings.data.uv_layers.new(name="UVMap").data
    for poly in wings.data.polygons:
        poly.use_smooth = True
        for li, vi in zip(poly.loop_indices, poly.vertices):
            wuv[li].uv = uvs[vi]
    # each wing vertex rides the blouse vertex nearest its foot on the seam
    src = [tree.find(f)[1] for f in feet]
    groups = {g.index: g.name for g in ob.vertex_groups}
    for name in groups.values():
        wings.vertex_groups.new(name=name)
    for wi, si in enumerate(src):
        for g in me.vertices[si].groups:
            wings.vertex_groups[groups[g.group]].add([wi], g.weight, "REPLACE")
    wings.shape_key_add(name="Basis")
    for kb in keys[1:]:
        delta = np.array([kb.data[i].co[:] for i in src]) - co[src]
        wk = wings.shape_key_add(name=kb.name, from_mix=False)
        wk.slider_min = kb.slider_min
        wk.data.foreach_set("co", (verts + delta).ravel())
    join(ob, wings)


def separate_above(ob, z):
    """Drops the faces of `ob` centered above height `z` (a hood modeled up)."""
    drop = [p.index for p in ob.data.polygons if p.center.z > z]
    if drop:
        bpy.data.objects.remove(separate(ob, drop))


# the prefixes of every worn part's object name: each gets a body tuck key
WORN = ("Top", "Bottom", "Dress", "Outer", "Legwear", "Swim", "Shoes", "Glove")


def add_no_socks(ob):
    """Adds a 'no_socks' shape key collapsing the sneakers' default crew socks
    down inside the shoe cavity (Z ~ 0.01), so legwear can hide them."""
    sock_verts = set()
    uv_layer = ob.data.uv_layers.active.data
    for poly in ob.data.polygons:
        for loop_idx in poly.loop_indices:
            uv = uv_layer[loop_idx].uv
            if uv.x >= 0.75 and uv.y <= 0.16:
                sock_verts.add(ob.data.loops[loop_idx].vertex_index)
    co = np.array([v.co[:] for v in ob.data.vertices])
    for i in sock_verts:
        foot_x = 0.13 if co[i, 0] > 0 else -0.13
        co[i, 0] = foot_x + (co[i, 0] - foot_x) * 0.5
        co[i, 1] = co[i, 1] * 0.5
        co[i, 2] = 0.01
    sk = ob.shape_key_add(name="no_socks", from_mix=False)
    sk.data.foreach_set("co", co.ravel())


def over_shoe(co, origins, rays, radii, bvh, top):
    """How far each cloth vertex (`co`, below the shoe's `top`) must move out
    along its ray from the leg's axis (`origins`, `rays`, `radii`) to stand
    OVER_SHOE outside the shoe's outer surface (`bvh`): the furthest of the
    shoe's surfaces along the ray (its shell, not the lining into_shoes tucks
    into), counting only this leg's shoe (on the axis's side of the
    midline: an inner leg's ray runs on into the other boot). 0 where the
    ray misses the shoe or the cloth already clears it."""
    deficit = np.zeros(len(co))
    for i in np.flatnonzero((co[:, 2] <= top) & (radii >= 1e-6)):
        ray = Vector(rays[i])
        start, travelled, outer = Vector(origins[i]), 0.0, None
        limit = radii[i] + 0.15
        while travelled < limit:
            hit, _n, _f, dist = bvh.ray_cast(start, ray, limit - travelled)
            if hit is None:
                break
            travelled += dist
            if hit.x * origins[i][0] >= 0:
                outer = travelled
            start = hit + ray * 1e-4
            travelled += 1e-4
        if outer is not None:
            deficit[i] = max(OVER_SHOE - (radii[i] - outer), 0.0)
    return deficit


def tucks_in(outside):
    """Whether cloth whose vertices sit `outside` (meters past a shoe's inner
    wall) tucks into the shoe: its median within INTO, and at least
    TUCK_SHARE of it close enough to go in whole (not faded)."""
    if len(outside) == 0 or np.median(outside) > INTO:
        return False
    return np.mean(outside <= INTO) >= TUCK_SHARE


def basis_bvh(ob):
    """A BVH of a mesh's basis shape, whatever its shape keys are set to."""
    keys = ob.data.shape_keys.key_blocks if ob.data.shape_keys else None
    co = read_key(keys[0], len(ob.data.vertices)) if keys else np.array([v.co[:] for v in ob.data.vertices])
    return BVHTree.FromPolygons([tuple(p) for p in co], [tuple(p.vertices) for p in ob.data.polygons])


def shaped_bvhs(ob):
    """BVHs of the shoe in the body shapes used to check its clearance."""
    shapes = SHOE_SHAPES
    if ob.name.removeprefix("Shoes_") in STRAIGHT_JEAN_BOOTS:
        shapes += ("slim", "hips")
    keys = ob.data.shape_keys.key_blocks if ob.data.shape_keys else {}
    # Shoe proxies have all geometry modifiers applied before this point.
    # A single key at weight 1 is its stored vertex array. Build its collider
    # directly, avoiding a full scene evaluation for every key of every shoe.
    faces = [tuple(poly.vertices) for poly in ob.data.polygons]
    return {
        name: BVHTree.FromPolygons([tuple(v) for v in read_key(keys[name], len(ob.data.vertices))], faces)
        for name in shapes if name in keys
    }


def leg_rays(bones, co):
    """Horizontal outward rays from each leg's anatomical axis to `co`.

    Above the knee the axis follows the thigh (UpLeg -> Leg); below it, the
    calf (Leg -> Foot), clamped at the hip and ankle ends so thigh-high boots
    and flared cuffs measure true horizontal clearance instead of diagonal rays
    clamped at the knee."""
    origins = np.empty_like(co)
    for side, selected in (("Left", co[:, 0] > 0), ("Right", co[:, 0] <= 0)):
        if not selected.any():
            continue
        knee = np.array(bones[f"mixamorig:{side}Leg"].head_local)
        ankle = np.array(bones[f"mixamorig:{side}Foot"].head_local)
        hip_name = f"mixamorig:{side}UpLeg"
        hip = np.array(bones[hip_name].head_local) if hip_name in bones else knee + (knee - ankle)
        pts = co[selected]
        orig = np.empty_like(pts)
        above = pts[:, 2] > knee[2]
        if above.any():
            t = np.clip((pts[above, 2] - knee[2]) / (hip[2] - knee[2]), 0, 1)
            orig[above] = knee + t[:, None] * (hip - knee)
        if (~above).any():
            t = np.clip((pts[~above, 2] - knee[2]) / (ankle[2] - knee[2]), 0, 1)
            orig[~above] = knee + t[:, None] * (ankle - knee)
        orig[:, 2] = pts[:, 2]
        origins[selected] = orig
    radial = co - origins
    radii = np.linalg.norm(radial, axis=1)
    rays = radial / np.maximum(radii[:, None], 1e-6)
    return origins, radii, rays


def clear_boot_points(
    co,
    rays,
    push,
    faces,
    boot_co,
    bones,
    gap=OVER_SHOE,
    passes=6,
    boot_faces=None,
    clamp_midline=False,
):
    """Push garment faces out until every boot vertex or spanning face inside
    the garment's vertical span sits at least `gap` meters inside the garment
    surface.

    Complements over_shoe by catching sharp thigh-high peaks, flared cuff
    rims, and sparse garments whose vertices skip over a boot bulge."""
    if not len(boot_co) or not faces:
        return push
    mid_limit = None
    if clamp_midline:
        crossing = (np.abs(co[:, 0]) > 0.0) & (co[:, 0] * rays[:, 0] < 0)
        if crossing.any():
            mid_limit = np.full(len(co), np.inf)
            mid_limit[crossing] = np.maximum(
                (np.abs(co[crossing, 0]) - 0.002) / np.abs(rays[crossing, 0]), 0.0
            )
    for _ in range(passes):
        cur = co + rays * push[:, None]
        z_min, z_max = float(cur[:, 2].min()), float(cur[:, 2].max())
        inside = (boot_co[:, 2] >= z_min) & (boot_co[:, 2] <= z_max)
        chunks = [boot_co[inside]] if inside.any() else []
        if boot_faces:
            # Sample boot faces whose vertical range crosses [z_min, z_max]
            # even when none of their vertices fall inside it.
            span_pts = []
            for face in boot_faces:
                fv = boot_co[list(face)]
                f_z = fv[:, 2]
                if f_z.max() < z_min or f_z.min() > z_max:
                    continue
                if np.any((f_z >= z_min) & (f_z <= z_max)):
                    continue
                for a, b in zip(fv, np.roll(fv, -1, axis=0), strict=True):
                    dz = float(b[2] - a[2])
                    if abs(dz) < 1e-9:
                        continue
                    for z_cut in (z_min, z_max):
                        t = (z_cut - float(a[2])) / dz
                        if 0.0 <= t <= 1.0:
                            span_pts.append(a + t * (b - a))
            if span_pts:
                chunks.append(np.array(span_pts))
        if not chunks:
            break
        pts = np.vstack(chunks)
        g_bvh = BVHTree.FromPolygons([tuple(p) for p in cur], faces)
        b_orig, b_rad, b_ray = leg_rays(bones, pts)
        extra = np.zeros(len(co))
        hits = 0
        for i in np.flatnonzero(b_rad >= 1e-6):
            hit, _n, face_idx, dist = g_bvh.ray_cast(
                Vector(b_orig[i]), Vector(b_ray[i]), b_rad[i] + gap
            )
            if hit is None or hit.x * b_orig[i, 0] < 0:
                continue
            need = b_rad[i] + gap - dist
            if need > 0.0005:
                hits += 1
                for vi in faces[face_idx]:
                    # Compensate for oblique vertex rays (within 60 deg) so
                    # the displaced face advances `need` along the boot ray
                    # without runaway amplification on near-tangent vertices.
                    cos = float(np.dot(rays[vi], b_ray[i]))
                    step = need / cos if cos >= 0.5 else need
                    if step > extra[vi]:
                        extra[vi] = step
        if not hits:
            break
        updated = push + extra
        if mid_limit is not None:
            updated = np.minimum(updated, mid_limit)
        if np.max(updated - push) <= 0.0005:
            break
        push = updated
    return push


def legs_bridged(co, edges, z_limit, eps=1e-4):
    """Return True if any connected cloth component below `z_limit` spans
    both sides of the midline (x < -eps and x > eps), whether via an edge
    crossing x = 0 or a path passing through one or more zero-x vertices."""
    if not len(edges):
        return False
    low = np.minimum(co[edges[:, 0], 2], co[edges[:, 1], 2]) < z_limit
    low_edges = edges[low]
    if not len(low_edges):
        return False
    parent = np.arange(len(co))

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for a, b in low_edges:
        ra, rb = find(int(a)), find(int(b))
        if ra != rb:
            parent[ra] = rb
    has_left = set()
    has_right = set()
    for vi in np.unique(low_edges):
        x = float(co[vi, 0])
        if x > eps:
            r = find(int(vi))
            if r in has_right:
                return True
            has_left.add(r)
        elif x < -eps:
            r = find(int(vi))
            if r in has_left:
                return True
            has_right.add(r)
    return False


def tuck_shaft(co, base, origins, top, bvh, shaped, keys, edges=None):
    """How far each vertex of a leg that tucks into a shoe moves: in along a
    level ray from the leg's axis to INSIDE behind the shoe's innermost wall
    (a sneaker's sock, a boot's lining), all of it below the shoe's top, and
    eased in over a taper above it so the cloth funnels into the opening.
    Every vertex goes in whole: a fade by distance (to spare a stray flap)
    left the cloth between in and out lying on the shoe's own surface, where
    the two showed through each other in patches."""
    taper = 0.06
    # Cast horizontally through the shaft so a ray near the cuff can't leave
    # through the opening. Just above the cuff, sample the same wall as below it.
    origins = origins.copy()
    origins[:, 2] = co[:, 2]
    radial = co - origins
    radii = np.linalg.norm(radial, axis=1)
    rays = radial / np.maximum(radii[:, None], 1e-6)
    selected = np.flatnonzero((co[:, 2] < top + taper) & (radii >= 1e-6))

    def inward(collider, delta):
        push = np.zeros(len(co))
        for i in selected:
            start = origins[i] + delta[i]
            start[2] = min(start[2], top - 0.012)
            hit, _n, _f, wall = collider.ray_cast(Vector(start), Vector(rays[i]), radii[i] + 0.10)
            if hit is not None and hit.x * origins[i, 0] > 0:
                push[i] = np.clip(radii[i] - wall + INSIDE, 0, 0.8 * radii[i])
        return push

    push = inward(bvh, np.zeros_like(co))
    # The browser adds the figure morph to the authored tuck. Translate each
    # ray by that morph and use its largest required correction in the shared key.
    for name, collider in shaped.items():
        if name in keys:
            delta = np.array([d.co[:] for d in keys[name].data]) - base
            push = np.maximum(push, inward(collider, delta))
    fade = np.clip((top + taper - co[:, 2]) / taper, 0, 1)
    fade = fade * fade * (3 - 2 * fade)
    tucked = push * fade
    if edges is not None and len(edges):
        # Sparse trousers can span 15-30 cm vertically between vertex rings,
        # letting an edge from above the cuff/taper down to the ankle slice
        # back out through a narrow boot shaft. Sample the sub-segment inside
        # the shaft and pull movable endpoints (below top + taper) inward.
        z_hi = top - 0.012
        for _ in range(4):
            cur = co - rays * tucked[:, None]
            extra = np.zeros(len(co))
            hits = 0
            for a, b in edges:
                za, zb = float(co[a, 2]), float(co[b, 2])
                if min(za, zb) >= z_hi:
                    continue
                if origins[a, 0] * origins[b, 0] <= 0:
                    continue
                # Clip the edge to the portion below z_hi so edges spanning
                # past top + taper are still checked inside the boot shaft.
                u0, u1 = 0.0, 1.0
                dz = zb - za
                if abs(dz) > 1e-9:
                    if za >= z_hi:
                        u0 = (z_hi - za) / dz
                    elif zb >= z_hi:
                        u1 = (z_hi - za) / dz
                if u1 <= u0:
                    continue
                a_moves = za < top + taper
                b_moves = zb < top + taper
                if not a_moves and not b_moves:
                    continue
                for frac in (0.25, 0.5, 0.75):
                    u = u0 + (u1 - u0) * frac
                    p = cur[a] * (1 - u) + cur[b] * u
                    if p[2] >= z_hi:
                        continue
                    o = origins[a] * (1 - u) + origins[b] * u
                    o[2] = p[2]
                    d = p - o
                    rp = float(np.linalg.norm(d))
                    if rp < 1e-6:
                        continue
                    hit, _n, _f, wall = bvh.ray_cast(Vector(o), Vector(d / rp), rp + 0.05)
                    if hit is None or hit.x * o[0] <= 0:
                        continue
                    need = rp - (wall - 0.004)
                    if need > 0.0005:
                        hits += 1
                        if a_moves and b_moves:
                            for vi in (a, b):
                                if need > extra[vi]:
                                    extra[vi] = need
                        elif a_moves:
                            step = need / max(1.0 - u, 0.25)
                            if step > extra[a]:
                                extra[a] = step
                        else:
                            step = need / max(u, 0.25)
                            if step > extra[b]:
                                extra[b] = step
            if not hits:
                break
            tucked = np.minimum(tucked + extra, 0.9 * radii)
    return -rays * tucked[:, None]


def into_shoes(ctx, garment, shoes, boot_points=None, is_skirt=False, boot_faces=None):
    """An "in_<shoe>" shape key per pair of shoes that tucks a garment's legs
    into them. A ray from the leg's axis out through each cloth vertex below
    the shoe's top finds the shoe's innermost surface that way (a sneaker's
    sock or lining, not its outer shell); cloth outside it moves in along
    the ray until it is INSIDE within that surface (the skin there is drawn
    in further by the garment's own tuck; the shoe's and the garment's
    weights and figure keys differ a little, so a shallow tuck shows through
    in a pose). Face normals can't tell in from
    out here: the sneakers' lining faces inward. A leg goes in whole or not
    at all (tucks_in, tuck_shaft): flares and gowns stay over the shoe, and
    move out instead, just far enough to stand OVER_SHOE off the shoe's
    outer surface in the basis and in every one of SHOE_SHAPES (over_shoe
    plus clear_boot_points), spread a little over the cloth so it bulges
    smoothly. Non-skirt trousers tuck into FLARED_BOOTS instead of ballooning
    around wide cuffs. The client sets the key of the shoes worn."""
    bones = ctx.rig.data.bones
    base = np.array([v.co[:] for v in garment.data.vertices])
    faces = [tuple(p.vertices) for p in garment.data.polygons]
    default_rays = leg_rays(bones, base)
    keys = garment.data.shape_keys.key_blocks if garment.data.shape_keys else {}
    ends = np.array([e.vertices for e in garment.data.edges]).reshape(-1, 2)
    degree = np.bincount(ends.ravel(), minlength=len(base)) + 1
    for shoe, top, bvh, pose, shaped in shoes:
        co = base if pose is None else pose(base)
        origins, radii, rays = default_rays if pose is None else leg_rays(bones, co)
        if co[:, 2].min() >= top:
            sk = garment.shape_key_add(name=f"in_{shoe}", from_mix=False)
            sk.data.foreach_set("co", co.ravel())
            continue
        # Never force-tuck garments whose legs connect across the midline
        # well below the boot top (skirts, culottes, wide-leg elephant pants),
        # while ignoring a low crotch seam just under a tall boot's peak.
        crosses_midline = legs_bridged(base, ends, top - 0.15)
        if (
            (shoe in STRAIGHT_JEAN_BOOTS and garment.name == "Bottom_straight-jeans")
            or (
                shoe in FLARED_BOOTS
                and garment.name.startswith("Bottom_")
                and not is_skirt
                and not crosses_midline
            )
        ):
            move = tuck_shaft(co, base, origins, top, bvh, shaped, keys, edges=ends)
            sk = garment.shape_key_add(name=f"in_{shoe}", from_mix=False)
            sk.data.foreach_set("co", (co + move).ravel())
            continue
        outsides = []  # how far each cloth vertex below the shoe's top sits outside its wall
        for i in np.flatnonzero((co[:, 2] <= top) & (radii >= 1e-6)):
            hit, _n, _f, wall = bvh.ray_cast(Vector(origins[i]), Vector(rays[i]), radii[i] + 0.1)
            if hit is not None:
                outsides.append(radii[i] - wall)
        # one call per garment and shoe, so a hem never half-tucks into a
        # ragged edge: wide legs (cargos, flares, gowns) stay over the shoe
        # whole, and fitted ones (jeans, tights) go into it whole
        if not is_skirt and tucks_in(np.array(outsides)):
            move = tuck_shaft(co, base, origins, top, bvh, shaped, keys, edges=ends)
        else:
            b_pts = (boot_points or {}).get(shoe, {})
            b_faces = (boot_faces or {}).get(shoe)
            push = over_shoe(co, origins, rays, radii, bvh, top)
            if "Basis" in b_pts:
                push = clear_boot_points(
                    co,
                    rays,
                    push,
                    faces,
                    b_pts["Basis"],
                    bones,
                    boot_faces=b_faces,
                    clamp_midline=not is_skirt,
                )
            for name, shape_bvh in shaped.items():
                if name in keys:
                    shape_co = np.array([d.co[:] for d in keys[name].data])
                    shape_co = shape_co if pose is None else pose(shape_co)
                    o, r, ray = leg_rays(bones, shape_co)
                    shape_push = over_shoe(shape_co, o, ray, r, shape_bvh, top)
                    if name in b_pts:
                        shape_push = clear_boot_points(
                            shape_co,
                            ray,
                            shape_push,
                            faces,
                            b_pts[name],
                            bones,
                            boot_faces=b_faces,
                            clamp_midline=not is_skirt,
                        )
                    push = np.maximum(push, shape_push)
            for _ in range(3):
                total = push.copy()
                np.add.at(total, ends[:, 0], push[ends[:, 1]])
                np.add.at(total, ends[:, 1], push[ends[:, 0]])
                push = np.maximum(push, total / degree)
            if not is_skirt:
                # Keep trouser inner thighs from crossing the midline into the
                # opposite leg when clearing thigh-high boots.
                crossing = (np.abs(co[:, 0]) > 0.0) & (co[:, 0] * rays[:, 0] < 0)
                if crossing.any():
                    limit = np.maximum((np.abs(co[crossing, 0]) - 0.002) / np.abs(rays[crossing, 0]), 0.0)
                    push[crossing] = np.minimum(push[crossing], limit)
            move = rays * push[:, None]
        if garment.name.startswith("Legwear") and footwear.closed(shoe):
            foot = footwear.tuck_foot(ctx, co)
            lower = np.linalg.norm(foot, axis=1) > 0
            move[lower] = foot[lower]
        sk = garment.shape_key_add(name=f"in_{shoe}", from_mix=False)
        sk.data.foreach_set("co", (co + move).ravel())


PLATFORM = 0.05  # sole height in meters; the client lifts the doll by this


def hull2d(pts):
    """Convex hull of 2D points, counter-clockwise (monotone chain)."""
    p = sorted(map(tuple, pts))
    cross = lambda o, a, b: (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    lower, upper = [], []
    for q in p:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], q) <= 0:
            lower.pop()
        lower.append(q)
    for q in reversed(p):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], q) <= 0:
            upper.pop()
        upper.append(q)
    return np.array(lower[:-1] + upper[:-1])


def chaikin(ring, rounds):
    """Rounds a closed polygon's corners by corner cutting."""
    for _ in range(rounds):
        nxt = np.roll(ring, -1, axis=0)
        ring = np.stack([ring * 0.75 + nxt * 0.25, ring * 0.25 + nxt * 0.75], 1).reshape(-1, 2)
    return ring


def platforms(ctx, name, top, mat):
    """Y2K platforms: an upper cut from the tights helper around the foot (up
    to `top`, so ankle pumps or knee boots) on a chunky sole block per foot.
    The sole hangs below the foot; the client lifts the doll to stand on it."""
    upper = shell(ctx, name, ["helper-tights"], [(-1.0, top)], 0.0035, mat, arms=0.2)
    co = np.array([v.co[:] for v in upper.data.vertices])
    sole_parts = []
    for side, bone in (("l", "lFoot"), ("r", "rFoot")):
        sel = co[(co[:, 0] > 0) == (side == "l")]
        sel = sel[sel[:, 2] < ctx.JB[bone][2] + 0.01]
        # the sole follows the foot's own outline (rounded toe, narrower
        # heel), a few millimeters proud of it, extruded straight down
        mid = sel[:, :2].mean(0)
        out = mid + (sel[:, :2] - mid) * 1.06
        ring = chaikin(hull2d(out), 3)
        bm = bmesh.new()
        top = [bm.verts.new((x, y, 0.012)) for x, y in ring]
        bot = [bm.verts.new((x, y, -PLATFORM)) for x, y in ring]
        n = len(ring)
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((bot[i], bot[j], top[j], top[i]))
        bm.faces.new(top)
        bm.faces.new(bot[::-1])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        me = bpy.data.meshes.new(f"{name}_{side}_sole")
        bm.to_mesh(me)
        bm.free()
        sole = bpy.data.objects.new(me.name, me)
        bpy.context.scene.collection.objects.link(sole)
        mod = sole.modifiers.new("bevel", "BEVEL")
        mod.width = 0.008
        mod.segments = 3
        mod.limit_method = "ANGLE"  # round the rims, not the hull's facets
        bpy.context.view_layer.objects.active = sole
        bpy.ops.object.select_all(action="DESELECT")
        sole.select_set(True)
        bpy.ops.object.modifier_apply(modifier="bevel")
        for poly in sole.data.polygons:
            poly.use_smooth = True
        sole.data.materials.append(mat)
        n = len(sole.data.vertices)
        w = np.zeros((n, len(ctx.BONES)))
        w[:, ctx.BONES.index(ctx.GROUPS[bone][0])] = 1
        proxies.attach(ctx, sole, w, {k: np.zeros((n, 3)) for k in ctx.KEYS})
        sole_parts.append(sole)
    for sole in sole_parts:
        upper = join(upper, sole)
    upper["lift"] = PLATFORM
    return upper


def join(a, b):
    """Joins object b into a (Blender's join operator) and returns a."""
    bpy.ops.object.select_all(action="DESELECT")
    a.select_set(True)
    b.select_set(True)
    bpy.context.view_layer.objects.active = a
    bpy.ops.object.join()
    return a
