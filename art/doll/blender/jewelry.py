"""Jewelry for the doll (JEWELRY in src/game/avatar/jewelry.ts), built on the body.

Every piece is made in place on the shaped, re-posed body: earrings at the
lobe, helix and conch found from MakeHuman's ear targets, chokers and chains
around the neck's own cross-section, bracelets and watches at the wrist
joint, rings on each finger's bones and anklets above the ankle joint. Each
vertex then takes the bone weights and shape-key deltas of the skin nearest
it (rigid parts, like a watch case or a pendant, all take those of one
point), so a piece follows every pose and body slider the way the skin
under it does.

Objects are named Jewelry_<piece>-<l|r> for one side's piece (earrings,
wrists, hands, ankles) and Jewelry_<piece> for the neck, and each becomes
jewelry-<name>[-m].glb. Their materials are named by role, and the client
swaps each for the chosen metal or stone: metal, stone, pearl, velvet, dial
and dark (straps, screens).

Most pieces are built here from rings, tubes, beads and beveled outlines:
the free libraries hold almost no game-ready jewelry (docs/assets.md lists
what was searched), and these shapes are what real jewelry is made of.

    JEWELRY_ONLY=1 blender --background --factory-startup --python-exit-code 1 \
        --python art/doll/blender/build_doll.py
    JEWELRY_PREVIEW=/tmp/jewelry  (also renders close-ups there)

A JEWELRY_ONLY build also saves the shaped body to .cache/jewelry-body[-m].npz;
after that, this script alone rebuilds and renders the pieces in seconds (no
export), for working on their shapes:

    blender --background --factory-startup --python art/doll/blender/jewelry.py -- /tmp/jewelry [m]
"""

import copy
import json
import math
import os
import sys
from types import SimpleNamespace
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import proxies  # noqa: E402
from jewelry_shapes import (  # noqa: E402
    ROLES, ROLE_COLORS, Frame, Mesh, cylinder, ellipse_outline, gem, heart_outline, moon_outline,
    along, band, box, open_tube, role_material, rounded_rect, slab, sphere, star_outline, torus, tube, unit,
)

# Shape keys that move a piece less than this (meters) at full strength are
# left off it, which keeps the GLBs small.
STILL = 2e-4
RAISED = 0.006  # meters below the lobe's outer face that still count as ear
# MakeHuman ear targets (lobe and scale, both sides) that locate each ear.
EARS = [f"ears/{s}-ear-{t}-incr.target" for s in "lr" for t in ("lobe", "scale")]

# ------------------------------------------------------------------ the body


class Body:
    """The shaped body's skin as Blender-space points with their weights and
    MakeHuman-space key deltas, and landmarks to build on."""

    def __init__(self, ctx):
        self.ctx = ctx
        self.standoff = 0.0
        skin = np.array(sorted({i for f in ctx.FACES["body"] for i in f}))
        self.idx = skin
        self.pts = ctx.PB[skin]
        self.tree = KDTree(len(skin))
        for i, p in enumerate(self.pts):
            self.tree.insert(p, i)
        self.tree.balance()
        remap = {old: new for new, old in enumerate(skin)}
        faces = [[remap[i] for i in f] for f in ctx.FACES["body"]]
        self.bvh = BVHTree.FromPolygons([tuple(p) for p in self.pts], faces)
        self.bone = {b: i for i, b in enumerate(ctx.BONES)}

    def over(self, standoff):
        """The same skin and landmarks, with a garment's extra clearance."""
        body = copy.copy(self)
        body.standoff = standoff
        return body

    def joint(self, name):
        """A MakeHuman joint helper's center (Blender space)."""
        return self.ctx.PB[sorted({i for f in self.ctx.FACES[name] for i in f})].mean(0)

    def end(self, bone, tail=False):
        """A Mixamo bone's head (or tail) on the shaped, re-posed body."""
        return self.ctx.to_blender(self.ctx.ENDS[bone][1 if tail else 0])[0]

    def near(self, p, n=3):
        """Inverse-distance mix of the n nearest skin vertices: (ids, mix)."""
        hits = self.tree.find_n(p, n)
        ids = np.array([self.idx[h[1]] for h in hits])
        inv = np.array([1 / max(h[2], 1e-4) for h in hits])
        return ids, inv / inv.sum()

    def section(self, center, axis, around=None):
        """The skin's radius round `axis` through `center`, as a function of
        angle (64 steps from the frame's x axis, `around` made square to the
        axis): rays from the center out to the first skin they meet, so a
        neighboring finger or the other leg never counts."""
        axis = unit(axis)
        ref = np.asarray([0, 0, 1.0] if around is None else around, dtype=float)
        x = ref - axis * np.dot(ref, axis)
        x = unit(x if np.linalg.norm(x) > 1e-6 else np.cross(axis, [1.0, 0, 0]))
        y = np.cross(axis, x)
        out = np.zeros(64)
        for k, a in enumerate(np.linspace(0, 2 * math.pi, 64, endpoint=False)):
            d = x * math.cos(a) + y * math.sin(a)
            hit = self.bvh.ray_cast(Vector(center), Vector(d), 0.3)
            out[k] = hit[3] if hit[0] is not None else np.nan
        good = ~np.isnan(out)
        steps = np.linspace(0, 2 * math.pi, 64, endpoint=False)
        out = np.interp(steps, steps[good], out[good], period=2 * math.pi)
        # smooth over neighbors, so one stray facet is no bump
        out = np.convolve(np.r_[out[-2:], out, out[:2]], np.ones(5) / 5, "valid")
        return Frame(center, x, y, axis), out + self.standoff

    def outside(self, p, clear):
        """Pushes p out of the skin to `clear` meters above it."""
        clear += self.standoff
        loc, normal, _i, d = self.bvh.find_nearest(Vector(p))
        if loc is None:
            return np.asarray(p)
        n = np.array(normal)
        inside = np.dot(np.asarray(p) - np.array(loc), n) < 0
        if inside or d < clear:
            return np.array(loc) + n * clear
        return np.asarray(p)


def ring_around(frame, radii, extra, count=48, droop=0.0):
    """Points of a loop round a section's axis, `extra` meters off the skin;
    `droop` sags it that far along the axis on the frame's +x side (an
    anklet hanging lower over the top of the foot)."""
    steps = np.linspace(0, 2 * math.pi, count, endpoint=False)
    r = np.interp(steps, np.linspace(0, 2 * math.pi, len(radii), endpoint=False), radii, period=2 * math.pi) + extra
    local = np.stack([r * np.cos(steps), r * np.sin(steps), droop * np.maximum(0, np.cos(steps)) ** 2], 1)
    return frame.place(local)


def radial(frame, pts):
    """Each point's direction out from the frame's axis."""
    rel = pts - frame.o
    axis = frame.m[:, 2]
    return np.array([unit(r - axis * np.dot(r, axis)) for r in rel])


# ------------------------------------------------------------------ binding


def bind(body, ob, mesh):
    """Bone weights and shape keys from the skin nearest each vertex; each
    pinned part takes those of the skin nearest its pin."""
    ctx = body.ctx
    verts = mesh.verts
    groups = np.concatenate(mesh.group)
    weights = np.zeros((len(verts), ctx.W.shape[1]))
    keys = {k: np.zeros((len(verts), 3)) for k in ctx.KEYS}
    cache = {}
    for vi, p in enumerate(verts):
        g = groups[vi]
        if g >= 0:
            if g not in cache:
                cache[g] = body.near(mesh.pins[g])
            ids, mix = cache[g]
        else:
            ids, mix = body.near(p)
        weights[vi] = mix @ ctx.W[ids]
        for k, d in ctx.KEYS.items():
            keys[k][vi] = mix @ d[ids]
    keys = {k: d for k, d in keys.items() if np.abs(d).max() * 0.1 > STILL}
    proxies.attach(ctx, ob, weights, keys)


# ------------------------------------------------------------------ anchors


class Anchors:
    """Where earrings sit, per side ("l" is the doll's left, +x): the lobe's
    piercing, the ear's rim (helix) by angle, and the conch's hollow."""

    def __init__(self, body):
        self.body = body
        ctx = body.ctx
        self.ear = {}
        for side in ("l", "r"):
            lobe_d = np.abs(ctx.target(f"ears/{side}-ear-lobe-incr.target")).sum(1)
            ear_d = np.abs(ctx.target(f"ears/{side}-ear-scale-incr.target")).sum(1)
            ear = np.intersect1d(np.where(ear_d > ear_d.max() * 0.3)[0], body.idx)
            lobe = np.intersect1d(np.where(lobe_d > lobe_d.max() * 0.3)[0], body.idx)
            pts, lobe_pts = ctx.PB[ear], ctx.PB[lobe]
            center = pts.mean(0)
            # the ear's own plane: its two widest directions
            _u, _s, vt = np.linalg.svd(pts - center)
            out = vt[2] if vt[2][0] * (1 if side == "l" else -1) > 0 else -vt[2]
            up = unit(np.array([0, 0, 1.0]) - out * out[2])
            fwd = unit(np.array([0, -1.0, 0]) - out * -out[1] - up * -up[1])
            # the piercing goes through the middle of the lobe, its center a
            # few millimeters up from the lobe's lowest edge
            bottom = lobe_pts[:, 2].min()
            hole = lobe_pts[lobe_pts[:, 2] < bottom + 0.012].mean(0)
            hole[2] = bottom + 0.0055
            self.ear[side] = {"out": out, "up": up, "fwd": fwd, "hole": hole}
            self.map_ear(side)

    def map_ear(self, side, step=0.0015):
        """The ear seen from the side: rays onto it from a grid in its plane.
        Cells within RAISED of the lobe's own height belong to the ear (the
        head behind sits lower); the patch joined to the lobe is the pinna.
        Its outline at each angle round its middle (0 forward, 90 up, 180
        back) is the rim; the deepest cell well inside is the conch."""
        a = self.ear[side]
        out, up, fwd, hole = a["out"], a["up"], a["fwd"], a["hole"]
        us = np.arange(-0.035, 0.035, step)
        vs = np.arange(-0.01, 0.095, step)
        depth = np.full((len(vs), len(us)), np.nan)
        hits = np.zeros((len(vs), len(us), 3))
        for i, v in enumerate(vs):
            for j, u in enumerate(us):
                start = hole + out * 0.05 + fwd * u + up * v
                hit = self.body.bvh.ray_cast(Vector(start), Vector(-out), 0.1)
                if hit[0] is not None:
                    hits[i, j] = hit[0]
                    depth[i, j] = np.dot(np.array(hit[0]) - hole, out)
        mask = np.nan_to_num(depth, nan=-1) > -RAISED
        # the patch joined to the lobe, a few cells up from the hole
        seed = (int(np.argmin(np.abs(vs - 0.004))), int(np.argmin(np.abs(us))))
        pinna = np.zeros_like(mask)
        todo = [seed]
        while todo:
            i, j = todo.pop()
            if 0 <= i < len(vs) and 0 <= j < len(us) and mask[i, j] and not pinna[i, j]:
                pinna[i, j] = True
                todo += [(i + 1, j), (i - 1, j), (i, j + 1), (i, j - 1)]
        cells = np.argwhere(pinna)
        uv = np.stack([us[cells[:, 1]], vs[cells[:, 0]]], 1)
        mid = uv.mean(0)
        rel = uv - mid
        ang = np.degrees(np.arctan2(rel[:, 1], rel[:, 0])) % 360
        reach = np.hypot(rel[:, 0], rel[:, 1])
        rim = {}
        for deg in range(0, 360, 10):
            close = np.abs((ang - deg + 180) % 360 - 180) < 6
            if close.any():
                k = np.where(close)[0][np.argmax(reach[close])]
                rim[deg] = (uv[k], hits[cells[k][0], cells[k][1]])
        # cells at least 3 deep inside the outline, near the middle
        inner = pinna.copy()
        for _ in range(3):
            inner = inner & np.roll(inner, 1, 0) & np.roll(inner, -1, 0) & np.roll(inner, 1, 1) & np.roll(inner, -1, 1)
        cand = [(i, j) for i, j in np.argwhere(inner) if np.hypot(us[j] - mid[0], vs[i] - mid[1]) < 0.012]
        ci, cj = min(cand, key=lambda c: depth[c]) if cand else (seed[0], seed[1])
        a.update(rim=rim, mid=mid, conch=hits[ci, cj], cells=len(cells))
        print(f"ear {side}: pinna {len(cells)} cells, middle {mid.round(4)}, conch depth {depth[ci, cj]:.4f}", flush=True)

    def rim(self, side, deg, inset=0.0025):
        """A point on the ear's outer face `inset` inside its rim at `deg`."""
        a = self.ear[side]
        keys = np.array(sorted(a["rim"]))
        k = keys[np.argmin(np.abs((keys - deg + 180) % 360 - 180))]
        uv, _hit = a["rim"][k]
        uv = uv - unit(uv - a["mid"]) * inset
        p = a["hole"] + a["fwd"] * uv[0] + a["up"] * uv[1]
        return self.surface(side, p)

    def radial(self, side, p):
        """In the ear's plane, from its middle out through `p`."""
        a = self.ear[side]
        center = a["hole"] + a["fwd"] * a["mid"][0] + a["up"] * a["mid"][1]
        d = p - center
        return unit(d - a["out"] * np.dot(d, a["out"]))

    def surface(self, side, p):
        """`p` moved onto the ear's outer face, along its normal."""
        out = self.ear[side]["out"]
        hit = self.body.bvh.ray_cast(Vector(p + out * 0.03), Vector(-out), 0.06)
        return np.array(hit[0]) if hit[0] is not None else p


# ------------------------------------------------------------------ pieces
# Sizes are meters. Each builder returns a Mesh; earrings pin to the skin at
# their piercing, pendants and watch faces at the skin under them, so they
# move as one; chains and bands bend with the skin round them.


def ear_frame(anchors, side, p):
    """A frame at p on the ear: z out of the ear, y up, x forward."""
    a = anchors.ear[side]
    return Frame.of(p, a["out"], a["up"])


def signed_clearance(body, p):
    """How far `p` is outside the skin (negative inside it)."""
    loc, normal, _i, _d = body.bvh.find_nearest(Vector(p))
    return np.dot(np.asarray(p) - np.array(loc), np.array(normal)) if loc is not None else 1.0


def hoop(anchors, side, R, r, at=None, face=None, minor=8):
    """A hoop through a piercing (the lobe's by default), hanging below it and
    turned off the jaw: its plane holds the up and out directions, turned
    toward the face until it clears the skin."""
    body = anchors.body
    a = anchors.ear[side]
    at = a["hole"] if at is None else at
    m = Mesh()
    v, f = torus(R, r, 40, minor)
    # turned toward the face (about up), then swung out at the bottom
    # (about forward), as little as clears the jaw and neck by 4 mm
    best = None
    for swing in np.radians([0, 8, 16, 24]):
        for turn in np.linspace(0, math.radians(75), 9):
            fr = ear_frame(anchors, side, at)
            local = np.stack([v[:, 2], v[:, 1] - R, v[:, 0]], 1)
            c, s = math.cos(turn), math.sin(turn)
            local = local @ np.array([[c, 0, -s], [0, 1, 0], [s, 0, c]]).T
            c, s = math.cos(swing), math.sin(swing)
            local = local @ np.array([[1, 0, 0], [0, c, s], [0, -s, c]]).T
            pts = fr.place(local)
            worst = min(signed_clearance(body, p) for p in pts[::3])
            if best is None or worst > best[0] + 1e-4:
                best = (worst, pts)
            if worst > 0.004 or R < 0.006:
                break
        if best[0] > 0.004 or R < 0.006:
            break
    m.add(best[1], f, "metal", pin=at)
    return m


def stud_at(fr, size, stone=True, shape=None, pin=None, lift=0.0):
    """A stud facing out of a frame: a set stone, a bead or a cut shape."""
    m = Mesh()
    pin = fr.o if pin is None else pin
    if shape is not None:
        v, f = slab(shape, size * 0.32)
        m.add(fr.place(v + [0, 0, size * 0.18 + lift]), f, "metal", pin=pin)
    elif stone:
        v, f = torus(size * 0.5, size * 0.1, 20, 6)
        m.add(fr.place(v + [0, 0, size * 0.16 + lift]), f, "metal", pin=pin)
        v, f = gem(size * 0.46)
        m.add(fr.place(v + [0, 0, size * 0.2 + lift]), f, "stone", flat=True, pin=pin)
    else:
        v, f = sphere(size * 0.5, 12, 6, 0.6)
        m.add(fr.place(v + [0, 0, size * 0.2 + lift]), f, "metal", pin=pin)
    return m


def stud(anchors, side, size, stone=True, shape=None):
    """A stud through the lobe's piercing (see stud_at)."""
    a = anchors.ear[side]
    return stud_at(ear_frame(anchors, side, a["hole"]), size, stone, shape)


def dangle(anchors, side, length, end):
    """A stud at the lobe, a fine link down and something at its end: `end`
    takes the frame at the link's foot and returns its Mesh."""
    a = anchors.ear[side]
    fr = ear_frame(anchors, side, a["hole"])
    m = stud(anchors, side, 0.0035, stone=False)
    foot = fr.place([[0, -length, 0.0016]])[0]
    v, f, uv = open_tube(fr.place([[0, -0.001, 0.0016], [0, -length, 0.0016]]), 0.00045, 5)
    m.add(v, f, "metal", uvs=uv, pin=a["hole"])
    tail = end(Frame(foot, fr.m[:, 0], fr.m[:, 1], fr.m[:, 2]))
    tail.pins = [a["hole"]] * len(tail.pins)
    return m.merge(tail)


def teardrop_stone(fr, size):
    """A pear-shaped stone in a metal rim, hanging below the frame's origin."""
    m = Mesh()
    v, f = gem(size * 0.5, 10)
    v = v * [1, 1.45, 1]
    m.add(fr.place(v - [0, size * 0.75, 0]), f, "stone", flat=True, pin=fr.o)
    v, f = torus(size * 0.52, size * 0.08, 20, 5, sy=1.45)
    m.add(fr.place(v - [0, size * 0.75, 0]), f, "metal", pin=fr.o)
    return m


def pearl_at(fr, r, role="pearl"):
    """A bead hanging just below the frame's origin."""
    m = Mesh()
    v, f = sphere(r, 14, 8)
    m.add(fr.place(v - [0, r, 0]), f, role, pin=fr.o)
    return m


def chandelier(fr):
    """Two tiers of fanned links with stones, from the lobe down."""
    m = Mesh()
    v, f = torus(0.008, 0.00045, 24, 5, arc=0.5)
    # the top arc opens downwards, under the lobe's link
    arc = np.stack([v[:, 0], -v[:, 1], v[:, 2]], 1) + [0, 0.002, 0]
    m.add(fr.place(arc), f, "metal", pin=fr.o)
    for i, x in enumerate(np.linspace(-0.0075, 0.0075, 5)):
        drop = [0.008, 0.013, 0.018, 0.013, 0.008][i]
        y0 = 0.002 - math.sqrt(max(0.0, 0.008**2 - x**2))
        v, f, uv = open_tube(fr.place([[x, y0, 0], [x, y0 - drop, 0]]), 0.0003, 4)
        m.add(v, f, "metal", uvs=uv, pin=fr.o)
        for at, size in ((0.45, 0.0016), (1.0, 0.0022 if i == 2 else 0.0018)):
            v, f = gem(size)
            m.add(fr.place(v + [x, y0 - drop * at, 0.0006]), f, "stone", flat=True, pin=fr.o)
    return m


def threader(anchors, side):
    """A threader earring: a fine chain through the piercing, a short strand
    in front, a shorter one behind and a bar at the foot of the front one."""
    a = anchors.ear[side]
    fr = ear_frame(anchors, side, a["hole"])
    m = Mesh()
    front = fr.place([[0, 0, 0.0015], [0.0006, -0.012, 0.0022], [0.0008, -0.03, 0.0025]])
    v, f, uv = open_tube(front, 0.00035, 4)
    m.add(v, f, "metal", uvs=uv, pin=a["hole"])
    back = fr.place([[0, 0, -0.002], [-0.0005, -0.008, -0.0035]])
    v, f, uv = open_tube(back, 0.00035, 4)
    m.add(v, f, "metal", uvs=uv, pin=a["hole"])
    v, f = cylinder(0.0006, 0.011, 8)
    m.add(fr.place(np.stack([v[:, 0], v[:, 2], v[:, 1]], 1) + [0.0008, -0.0355, 0.0025]), f, "metal", pin=a["hole"])
    return m


def climber(anchors, side):
    """Graduated stones from the lobe up the ear's back edge."""
    a = anchors.ear[side]
    m = Mesh()
    pts = [a["hole"]] + [anchors.rim(side, deg, 0.0035) for deg in (250, 235, 220, 205)]
    v, f, uv = open_tube([p + a["out"] * 0.0012 for p in pts], 0.0004, 5)
    m.add(v, f, "metal", uvs=uv, pin=a["hole"])
    for p, size in zip(pts, np.linspace(0.0042, 0.0022, 5), strict=True):
        m.merge(stud_at(ear_frame(anchors, side, p), size, pin=a["hole"]))
    return m


def rim_hoop(anchors, side, deg, R, r):
    """A small hoop through the rim, wrapping round its edge."""
    a = anchors.ear[side]
    p = anchors.rim(side, deg, 0.003)
    radial = anchors.radial(side, p)
    fr = Frame(p + radial * (R * 0.45), radial, a["out"], np.cross(radial, a["out"]))
    v, f = torus(R, r, 28, 6)
    m = Mesh()
    m.add(fr.place(v), f, "metal", pin=p)
    return m


def cuff(anchors, side, deg, width=0.0035):
    """A C-shaped cuff hugging the rim (no piercing)."""
    a = anchors.ear[side]
    p = anchors.rim(side, deg, 0.0)
    radial = anchors.radial(side, p)
    fr = Frame(p - radial * 0.001, radial, a["out"], np.cross(radial, a["out"]))
    v, f = torus(0.0032, 0.0007, 24, 6, arc=0.78, sy=1.2)
    m = Mesh()
    for dz in (-width / 2, width / 2) if width else (0,):
        m.add(fr.place(v + [0, 0, dz]), f, "metal", pin=p)
    return m


def conch_hoop(anchors, side):
    """A hoop through the conch, spanning from the conch's hollow to the rim."""
    a = anchors.ear[side]
    rim = anchors.rim(side, 200, 0.0)
    conch = a["conch"]
    span = np.linalg.norm(rim - conch)
    R = span / 2 + 0.0015
    radial = unit(rim - conch)
    fr = Frame((rim + conch) / 2, radial, a["out"], np.cross(radial, a["out"]))
    v, f = torus(R, 0.0008, 36, 6)
    m = Mesh()
    m.add(fr.place(v), f, "metal", pin=conch)
    return m


def industrial(anchors, side):
    """An industrial bar across the upper ear, with a ball at each end."""
    a = anchors.ear[side]
    front, back = anchors.rim(side, 70, 0.004), anchors.rim(side, 150, 0.004)
    lift = a["out"] * 0.0025
    m = Mesh()
    v, f, uv = open_tube([front + lift, back + lift], 0.0007, 6)
    m.add(v, f, "metal", uvs=uv, pin=(front + back) / 2)
    for p in (front, back):
        v, f = sphere(0.0018, 10, 6)
        m.add(v + p + lift * 1.3, f, "metal", pin=p)
    return m


def star_cluster(anchors, side):
    """Three star studs of different sizes on the upper rim, each with a gem."""
    m = Mesh()
    for deg, size in ((110, 0.0042), (130, 0.0032), (95, 0.0028)):
        p = anchors.rim(side, deg, 0.004)
        m.merge(stud_at(ear_frame(anchors, side, p), size, shape=star_outline(size)))
        v, f = gem(size * 0.22, 6)
        m.add(ear_frame(anchors, side, p).place(v + [0, 0, size * 0.36]), f, "stone", flat=True, pin=p)
    return m


def upper_stud(anchors, side, deg, size, shape=None):
    """A stud on the helix at `deg` round the ear (0 forward, 90 up, 180 back)."""
    p = anchors.rim(side, deg, 0.0035)
    return stud_at(ear_frame(anchors, side, p), size, shape=shape)


def helix_trio(anchors, side):
    """Three graduated studs up the helix."""
    m = Mesh()
    for deg, size in ((105, 0.0026), (125, 0.0023), (145, 0.002)):
        m.merge(upper_stud(anchors, side, deg, size))
    return m


# ------------------------------------------------------------------ the neck


def neck_section(body, lift):
    """The neck's cross-section `lift` of the way from its base to the head
    (frame x forward, z up the neck)."""
    base = body.end("mixamorig:Neck")
    head = body.end("mixamorig:Head")
    return body.section(base + (head - base) * lift, head - base, around=[0, -1.0, 0])


def neck_ring(body, lift, extra, count=64):
    """(frame, loop of `count` points) round the neck `extra` m off the skin."""
    frame, radii = neck_section(body, lift)
    return frame, ring_around(frame, radii, extra, count)


def chain(path, r, sides=6, role="metal"):
    """A plain tube of radius r along a path (a smooth chain, wire or band)."""
    m = Mesh()
    v, f, uv = tube(path, r, sides)
    m.add(v, f, role, uvs=uv)
    return m


def beads(path, r, roles=("stone",), gap=1.04, closed=True, pins=None):
    """Round beads touching along a path, cycling through `roles`."""
    m = Mesh()
    pts, _t = along(path, r * 2 * gap, closed)
    for i, p in enumerate(pts):
        v, f = sphere(r, 12, 7)
        m.add(v + p, f, roles[i % len(roles)], pin=pins)
    return m


def stones(path, normals_of, r, gap=1.15, cups=True, closed=True):
    """Faceted stones in metal cups along a path, tables facing out."""
    m = Mesh()
    pts, tang = along(path, r * 2 * gap, closed)
    for p, t in zip(pts, tang, strict=True):
        n = normals_of(p)
        fr = Frame.of(p, n, t)
        v, f = gem(r, 8)
        m.add(fr.place(v + [0, 0, r * 0.25]), f, "stone", flat=True)
        if cups:
            v, f = cylinder(r * 1.08, r * 0.7, 8)
            m.add(fr.place(v), f, "metal")
    return m


def curb(path, normals_of, length, width, wire, closed=True):
    """Curb (Cuban) links: flattened rings along a path, each turned a
    little against the last, lying flat on the skin."""
    m = Mesh()
    pts, tang = along(path, length * 0.82, closed)
    v, f = torus(1.0, wire, 10, 4, sx=length * 0.62, sy=width / 2)
    for i, (p, t) in enumerate(zip(pts, tang, strict=True)):
        n = normals_of(p)
        side = unit(np.cross(n, t))
        tilt = math.radians(28 if i % 2 else -28)
        up = unit(side * math.cos(tilt) + n * math.sin(tilt))
        m.add(Frame(p, t, up, np.cross(t, up)).place(v), f, "metal")
    return m


def out_of(frame):
    """Outward normals round a frame's axis."""
    return lambda p: radial(frame, np.array([p]))[0]


def choker_band(body, lift, height, thickness, role="velvet"):
    """A flat band round the neck; returns (mesh, frame, loop)."""
    frame, path = neck_ring(body, lift, thickness / 2 + 0.0006)
    ups = np.repeat(frame.m[:, 2][None], len(path), 0)
    m = Mesh()
    v, f = band(path, ups, height, thickness)
    m.add(v, f, role)
    return m, frame, path


def front_of(frame, path):
    """The loop's point straight ahead (the frame's +x)."""
    return path[np.argmax((path - frame.o) @ frame.m[:, 0])]


def neck_charm(frame, at, build, hang=0.0):
    """Something hung at the front of a choker, facing forward."""
    fr = Frame.of(at - frame.m[:, 2] * hang, frame.m[:, 0], frame.m[:, 2])
    part = build(fr)
    part.pins = [at] * len(part.pins)
    return part


def collar(body, piece):
    """The neck-hugging pieces (KINDS["collar"]); None for an unknown id."""
    if piece == "velvet-choker":
        m, frame, path = choker_band(body, 0.4, 0.013, 0.0012)
        at = front_of(frame, path) + frame.m[:, 0] * 0.0012
        return m.merge(neck_charm(frame, at, lambda fr: stud_at(fr, 0.0055), hang=0.004))
    if piece == "pearl-choker":
        frame, path = neck_ring(body, 0.3, 0.0031)
        return beads(path, 0.003, ("pearl",))
    if piece == "tennis-choker":
        frame, path = neck_ring(body, 0.3, 0.0016)
        return stones(path, out_of(frame), 0.0017)
    if piece == "chain-choker":
        frame, path = neck_ring(body, 0.32, 0.0018)
        return chain(path, 0.0009)
    if piece == "cuban":
        frame, path = neck_ring(body, 0.15, 0.0022, 96)
        return curb(path, out_of(frame), 0.0075, 0.0055, 0.0012)
    if piece == "herringbone":
        m, _frame, _path = choker_band(body, 0.12, 0.0045, 0.0009, "metal")
        return m
    if piece == "collar-torque":
        frame, radii = neck_section(body, 0.1)
        steps = np.linspace(math.radians(20), math.radians(340), 48)
        r = np.interp(steps, np.linspace(0, 2 * math.pi, len(radii), endpoint=False), radii, period=2 * math.pi) + 0.008
        path = frame.place(np.stack([r * np.cos(steps), r * np.sin(steps), np.zeros_like(steps)], 1))
        m = Mesh()
        v, f, uv = open_tube(path, 0.0022, 8)
        m.add(v, f, "metal", uvs=uv)
        for p in (path[0], path[-1]):
            v, f = sphere(0.0034, 12, 7)
            m.add(v + p, f, "metal", pin=p)
        return m
    if piece == "beaded-choker":
        frame, path = neck_ring(body, 0.3, 0.0026)
        return beads(path, 0.0025, ("stone", "metal"))
    return None


def smooth_loop(pts, rounds=2):
    """Relaxes a closed loop: each point moves toward its neighbors' mean."""
    for _ in range(rounds):
        pts = (np.roll(pts, 1, 0) + 2 * pts + np.roll(pts, -1, 0)) / 4
    return pts


def loop_length(pts):
    """Perimeter of a closed loop of points."""
    return np.linalg.norm(np.diff(np.vstack([pts, pts[:1]]), axis=0), axis=1).sum()


def drape(body, length, r, slack=0.006):
    """A chain `length` long round the base of the neck, falling over the
    collarbones and down the chest: a loop round the neck whose front drops,
    pushed out of the skin and smoothed until it rests on it, the same on
    both sides. Returns the loop and its front point, where a pendant hangs."""
    frame, radii = neck_section(body, 0.25)
    t = np.linspace(0, 2 * math.pi, 128, endpoint=False)  # 0 is the front
    rad = np.interp(t, np.linspace(0, 2 * math.pi, len(radii), endpoint=False), radii, period=2 * math.pi)

    def mirrored(ring):
        # the body is symmetric about x = 0: keep the half on her left (the
        # first half of the loop, from the front round to the back) and
        # mirror it, so the front point sits dead center
        half = ring[: len(t) // 2 + 1]
        other = half[1:-1][::-1] * [-1, 1, 1]
        return np.vstack([half, other])

    def hang(drop):
        ring = frame.place(np.stack([(rad + slack) * np.cos(t), (rad + slack) * np.sin(t), np.zeros_like(t)], 1))
        ring[:, 2] -= 0.015 + drop * np.maximum(0, np.cos(t)) ** 1.5
        if ring[len(t) // 4][0] < 0:
            ring = np.vstack([ring[:1], ring[1:][::-1]])
        for _ in range(8):
            ring = mirrored(smooth_loop(np.array([body.outside(p, r + 0.0012) for p in ring]), 1))
        return mirrored(np.array([body.outside(p, r + 0.0008) for p in ring]))

    lo, hi = 0.0, 0.45
    for _ in range(14):
        mid = (lo + hi) / 2
        if loop_length(hang(mid)) < length:
            lo = mid
        else:
            hi = mid
    pts = hang((lo + hi) / 2)
    return pts, pts[0]


def hang_clear(body, pts, normal, clear=0.0008):
    """How far along `normal` a rigid piece must move to sit outside the skin."""
    worst = 0.0
    for p in pts:
        loc, n, _i, _d = body.bvh.find_nearest(Vector(p))
        if loc is not None:
            worst = max(worst, clear + body.standoff - np.dot(p - np.array(loc), np.array(n)))
    return normal * worst


def pendant_frame(body, at, hang=0.0):
    """Hanging `hang` below `at`, facing out of the chest there."""
    _loc, normal, _i, _d = body.bvh.find_nearest(Vector(at))
    n = np.array(normal)
    n[2] = max(n[2], -0.2)
    return Frame.of(np.asarray(at) - [0, 0, hang], unit(n), np.array([0, 0, 1.0]))


def pendant(body, length, build, r=0.0006, hang=0.008, chain_mesh=None):
    """A chain `length` long with `build(frame)` hung at its lowest point,
    moved out of the skin wherever it would dip in."""
    path, low = drape(body, length, r)
    m = chain_mesh(path) if chain_mesh else chain(path, r)
    fr = pendant_frame(body, low, hang)
    part = build(fr)
    shift = hang_clear(body, part.verts, fr.m[:, 2])
    part.v = [v + shift for v in part.v]
    part.pins = [low] * len(part.pins)
    v, f = torus(0.0018, 0.00045, 12, 5)
    m.add(Frame(low - [0, 0, 0.0016], fr.m[:, 2], [0, 0, 1.0], fr.m[:, 0]).place(v) + shift, f, "metal", pin=low)
    return m.merge(part)


def plate(fr, outline, thickness, role="metal"):
    """A flat plate of the 2D outline, hanging below the frame's origin."""
    m = Mesh()
    v, f = slab(outline, thickness)
    m.add(fr.place(v - [0, np.max(outline[:, 1]), 0]), f, role, pin=fr.o)
    return m


def with_stone(fr, part, size, y):
    """Adds a stone to a pendant part at height `y` in its frame; returns part."""
    v, f = gem(size)
    part.add(fr.place(v + [0, y, 0.0012]), f, "stone", flat=True, pin=fr.o)
    return part


def necklace(body, piece):
    """The chains and pendants (KINDS["necklace"]); None for an unknown id."""
    if piece == "box-chain":
        return chain(drape(body, 0.46, 0.0008)[0], 0.0008, sides=4)
    if piece == "rope-chain":
        return rope(drape(body, 0.5, 0.0012)[0], 0.0006, 0.00055)
    if piece == "solitaire":
        return pendant(body, 0.45, lambda fr: stud_at(Frame(fr.o - fr.m[:, 1] * 0.003, *fr.m.T), 0.0065), hang=0.002)
    if piece == "heart":
        return pendant(body, 0.46, lambda fr: with_stone(fr, plate(fr, heart_outline(0.0175), 0.003), 0.0022, -0.0092))
    if piece == "locket":
        return pendant(body, 0.55, lambda fr: plate(fr, ellipse_outline(0.022, 0.027, 28), 0.006), r=0.0007)
    if piece == "name-plate":
        return pendant(body, 0.44, lambda fr: plate(fr, rounded_rect(0.036, 0.0105, 0.0035), 0.0015), hang=0.001)
    if piece == "pearl-strand":
        path, _low = drape(body, 0.62, 0.0035)
        return beads(path, 0.0034, ("pearl",))
    if piece == "layered":
        m = chain(drape(body, 0.42, 0.0006)[0], 0.0006)
        return m.merge(pendant(body, 0.52, lambda fr: plate(fr, ellipse_outline(0.0105, 0.0105, 20), 0.0014)))
    if piece == "star":
        return pendant(body, 0.46, lambda fr: with_stone(fr, plate(fr, star_outline(0.0185), 0.0024), 0.0017, -0.009))
    if piece == "moon":
        return pendant(body, 0.46, lambda fr: with_stone(fr, plate(fr, moon_outline(0.0185), 0.0024), 0.0016, -0.0045))
    if piece == "medallion":
        def coin(fr):
            m = plate(fr, ellipse_outline(0.026, 0.026, 32), 0.0024)
            v, f = torus(0.0124, 0.001, 32, 6)
            m.add(fr.place(v - [0, 0.013, -0.0012]), f, "metal", pin=fr.o)
            v, f = slab(star_outline(0.014, 8, 0.6), 0.0013)
            m.add(fr.place(v - [0, 0.013, -0.0013]), f, "metal", pin=fr.o)
            return m
        return pendant(body, 0.56, coin, r=0.0011)
    if piece == "bar":
        return pendant(body, 0.45, lambda fr: plate(fr, rounded_rect(0.034, 0.0042, 0.0014), 0.0018), hang=0.001)
    return None


def rope(path, offset, r, strands=3, turn=0.9):
    """Rope chain: strands wound round a closed path at about `turn` radians
    per point, rounded to whole turns so each strand meets its own start."""
    m = Mesh()
    n = len(path)
    step = 2 * math.pi * max(1, round(n * turn / (2 * math.pi))) / n
    # tangents across the seam too: the path is a loop
    tang = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    for k in range(strands):
        pts = []
        for i, (p, t) in enumerate(zip(path, tang, strict=True)):
            t = unit(t)
            a = unit(np.cross(t, [0, 0, 1.0]))
            b = np.cross(t, a)
            ang = 2 * math.pi * k / strands + i * step
            pts.append(p + (a * math.cos(ang) + b * math.sin(ang)) * offset)
        v, f, uv = tube(np.array(pts), r, 5)
        m.add(v, f, "metal", uvs=uv)
    return m


# ------------------------------------------------------------------ wrists


def wrist(body, side, back=0.012):
    """The wrist's section `back` meters up the forearm from the joint (frame
    x out of the back of the hand, z toward the fingers)."""
    S = "Left" if side == "l" else "Right"
    hand = body.end(f"mixamorig:{S}Hand")
    fore = body.end(f"mixamorig:{S}ForeArm")
    axis = hand - fore
    return body.section(hand - unit(axis) * back, axis, around=dorsal(body, side))


def dorsal(body, side):
    """Out of the back of the hand: away from the palm the thumb curls over."""
    S = "Left" if side == "l" else "Right"
    hand = body.end(f"mixamorig:{S}Hand")
    across = unit(body.end(f"mixamorig:{S}HandIndex1") - body.end(f"mixamorig:{S}HandPinky1"))
    palm = unit(np.cross(across, body.end(f"mixamorig:{S}HandMiddle1") - hand))
    if np.dot(palm, body.end(f"mixamorig:{S}HandThumb2") - hand) < 0:
        palm = -palm
    return -palm


def watch(body, side, case_r, case_h, strap_w, strap_role="dark", shape="round", bezel_stones=False, bezel_role=None):
    frame, radii = wrist(body, side, 0.018)
    strap_t = 0.0016
    path = ring_around(frame, radii, strap_t / 2 + 0.001, 56)
    ups = np.repeat(frame.m[:, 2][None], len(path), 0)
    m = Mesh()
    v, f = band(path, ups, strap_w, strap_t)
    m.add(v, f, strap_role)
    top = path[np.argmax((path - frame.o) @ frame.m[:, 0])]
    pin = top
    # the case: its face out of the back of the wrist, 3 o'clock (the
    # crown) toward the fingers
    fr = Frame(top + frame.m[:, 0] * (case_h / 2 + strap_t / 2), frame.m[:, 2], np.cross(frame.m[:, 0], frame.m[:, 2]), frame.m[:, 0])
    if shape == "round":
        v, f = cylinder(case_r, case_h, 28)
        m.add(fr.place(v), f, "metal", pin=pin)
        v, f = torus(case_r * 0.93, case_h * 0.18, 28, 5)
        m.add(fr.place(v + [0, 0, case_h / 2]), f, bezel_role or "metal", pin=pin)
        v, f = cylinder(case_r * 0.86, 0.0003, 28)
        m.add(fr.place(v + [0, 0, case_h / 2 + 0.0001]), f, "dial", pin=pin)
        for k in range(12):
            a = 2 * math.pi * k / 12
            v, f = box(0.0006 if k % 3 else 0.0009, case_r * (0.16 if k % 3 else 0.22), 0.0003)
            rot = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
            v = (v + [0, case_r * 0.68, 0]) @ rot.T
            m.add(fr.place(v + [0, 0, case_h / 2 + 0.0003]), f, "dark", pin=pin)
        for length, width, a in ((case_r * 0.5, 0.0008, 1.1), (case_r * 0.72, 0.0006, -2.3)):
            v, f = box(width, length, 0.0003)
            rot = np.array([[math.cos(a), -math.sin(a), 0], [math.sin(a), math.cos(a), 0], [0, 0, 1]])
            m.add(fr.place((v + [0, length / 2, 0]) @ rot.T + [0, 0, case_h / 2 + 0.0006]), f, "dark", pin=pin)
        v, f = cylinder(0.0012, 0.0024, 10)
        m.add(fr.place(np.stack([v[:, 2], v[:, 1], v[:, 0]], 1) + [case_r + 0.001, 0, 0]), f, "metal", pin=pin)
        if bezel_stones:
            for k in range(16):
                a = 2 * math.pi * k / 16
                v, f = gem(case_r * 0.09, 6)
                m.add(fr.place(v + [case_r * 0.93 * math.cos(a), case_r * 0.93 * math.sin(a), case_h / 2 + case_h * 0.15]), f, "stone", flat=True, pin=pin)
    else:
        w, h = (case_r * 1.7, case_r * 2.05) if shape == "square" else (case_r * 1.6, case_r * 1.9)
        v, f = slab(rounded_rect(w, h, case_r * (0.45 if shape == "square" else 0.25)), case_h, case_h * 0.3)
        m.add(fr.place(v), f, "metal", pin=pin)
        v, f = slab(rounded_rect(w * 0.84, h * 0.84, case_r * 0.35), 0.0004, 0.0001)
        m.add(fr.place(v + [0, 0, case_h / 2 + 0.0001]), f, "dark", pin=pin)
        if shape == "digital":
            v, f = box(w * 0.6, h * 0.28, 0.0002)
            m.add(fr.place(v + [0, 0, case_h / 2 + 0.0004]), f, "dial", pin=pin)
    return m


def bangle(body, side, back, r, extra):
    """A round bangle of wire radius r, `extra` m off the skin."""
    frame, radii = wrist(body, side, back)
    return chain(ring_around(frame, radii, extra + r, 48), r, 8)


def wrists(body, side, piece):
    """Watches and bracelets (KINDS["wrist"]); None for an unknown id."""
    if piece == "watch-classic":
        return watch(body, side, 0.0145, 0.0055, 0.016)
    if piece == "watch-dress":
        return watch(body, side, 0.0105, 0.0045, 0.009, strap_role="metal", bezel_stones=True)
    if piece == "watch-sport":
        return watch(body, side, 0.0185, 0.0075, 0.021, bezel_role="dark")
    if piece == "watch-digital":
        return watch(body, side, 0.0135, 0.007, 0.019, shape="digital")
    if piece == "smartwatch":
        return watch(body, side, 0.0145, 0.0065, 0.02, shape="square")
    if piece == "bangle":
        return bangle(body, side, 0.006, 0.0019, 0.007)
    if piece == "bangle-stack":
        m = Mesh()
        for back, r in ((0.002, 0.0013), (0.0065, 0.0019), (0.0115, 0.0013), (0.016, 0.0016)):
            m.merge(bangle(body, side, back, r, 0.008))
        return m
    if piece == "chain-bracelet":
        frame, radii = wrist(body, side, 0.004)
        return chain(ring_around(frame, radii, 0.003, 48, droop=0.003), 0.0008)
    if piece == "charm-bracelet":
        frame, radii = wrist(body, side, 0.004)
        path = ring_around(frame, radii, 0.003, 48, droop=0.003)
        m = chain(path, 0.0009)
        shapes = [heart_outline(0.008), star_outline(0.008), ellipse_outline(0.0065, 0.0065, 16), moon_outline(0.008)]
        outs = radial(frame, path)
        for k, i in enumerate(range(0, 48, 10)):
            p, n = path[i], outs[i]
            fr = Frame.of(p + n * 0.0012, n, frame.m[:, 2])
            if k == 4:
                m.merge(stud_at(fr, 0.005, pin=p))
            else:
                m.merge(plate(Frame(fr.o, *fr.m.T), shapes[k], 0.0016))
                m.pins[-1] = p
        return m
    if piece == "cuff":
        frame, radii = wrist(body, side, 0.01)
        steps = np.linspace(math.radians(-135), math.radians(135), 40)
        r = np.interp(steps % (2 * math.pi), np.linspace(0, 2 * math.pi, len(radii), endpoint=False), radii, period=2 * math.pi) + 0.0035
        path = frame.place(np.stack([r * np.cos(steps), r * np.sin(steps), np.zeros_like(steps)], 1))
        ups = np.repeat(frame.m[:, 2][None], len(path), 0)
        m = Mesh()
        v, f = band(path, ups, 0.022, 0.0019, closed=False)
        m.add(v, f, "metal")
        top = path[len(path) // 2]
        for dz in (-0.0055, 0.0, 0.0055):
            fr = Frame.of(top + frame.m[:, 0] * 0.001 + frame.m[:, 2] * dz, frame.m[:, 0], frame.m[:, 2])
            v, f = gem(0.0019 if dz else 0.0026)
            m.add(fr.place(v), f, "stone", flat=True, pin=top)
        return m
    if piece == "tennis-bracelet":
        frame, radii = wrist(body, side, 0.004)
        return stones(ring_around(frame, radii, 0.0035, 64, droop=0.002), out_of(frame), 0.0015)
    if piece == "beaded-bracelet":
        frame, radii = wrist(body, side, 0.006)
        return beads(ring_around(frame, radii, 0.0032, 64), 0.003, ("stone", "stone", "stone", "metal"))
    return None


# ------------------------------------------------------------------ hands


def finger_ring(body, side, name, seg=1, at=0.35, width=0.0018, thick=0.0011, role="metal"):
    """A band round one finger bone; returns it, its frame, its top (the back
    of the finger) and the loop it follows."""
    S = "Left" if side == "l" else "Right"
    bone = f"mixamorig:{S}Hand{name}{seg}"
    a, b = body.end(bone), body.end(bone, tail=True)
    frame, radii = body.section(a + (b - a) * at, b - a, around=dorsal(body, side))
    path = ring_around(frame, radii, thick / 2 + 0.0004, 28)
    ups = np.repeat(frame.m[:, 2][None], len(path), 0)
    m = Mesh()
    v, f = band(path, ups, width, thick)
    m.add(v, f, role)
    top = path[np.argmax((path - frame.o) @ frame.m[:, 0])]
    return m, frame, top, path


def set_stone(m, frame, top, size, halo=0, oval=1.0, prongs=True):
    """A stone on top of a ring, in prongs, with an optional halo."""
    fr = Frame(top + frame.m[:, 0] * (size * 0.55), frame.m[:, 2], np.cross(frame.m[:, 0], frame.m[:, 2]), frame.m[:, 0])
    v, f = gem(size / 2, 12)
    m.add(fr.place(v * [oval, 1, 1]), f, "stone", flat=True, pin=top)
    # the setting: a post from the band up under the stone and a gallery
    # ring round its waist, which the prongs rise from, so the stone stands
    # on the band instead of floating over it
    lift = size * 0.55
    v, f = cylinder(size * 0.2, lift, 10)
    m.add(fr.place(v + [0, 0, -lift / 2]), f, "metal", pin=top)
    v, f = torus(size * 0.42, size * 0.06, 16, 5, sx=oval)
    m.add(fr.place(v + [0, 0, -size * 0.3]), f, "metal", pin=top)
    if prongs:
        for k in range(4):
            a = math.pi / 4 + k * math.pi / 2
            v, f = cylinder(0.00035, size * 0.75, 6)
            m.add(fr.place(v + [size * 0.46 * oval * math.cos(a), size * 0.46 * math.sin(a), -size * 0.2]), f, "metal", pin=top)
    for k in range(halo):
        a = 2 * math.pi * k / halo
        v, f = gem(size * 0.11, 6)
        m.add(fr.place(v + [size * 0.68 * oval * math.cos(a), size * 0.68 * math.sin(a), -size * 0.12]), f, "stone", flat=True, pin=top)
    return m


def hands(body, side, piece):
    """Rings (KINDS["hand"]); None for an unknown id."""
    if piece == "band":
        return finger_ring(body, side, "Ring", width=0.0024)[0]
    if piece == "engagement":
        m, frame, top, _path = finger_ring(body, side, "Ring", width=0.0016, thick=0.0009)
        return set_stone(m, frame, top, 0.0055)
    if piece == "ring-stack":
        m = Mesh()
        for at in (0.25, 0.37, 0.49):
            m.merge(finger_ring(body, side, "Middle", at=at, width=0.0011, thick=0.0008)[0])
        return m
    if piece == "signet":
        m, frame, top, _path = finger_ring(body, side, "Pinky", width=0.0026, thick=0.0012)
        fr = Frame(top + frame.m[:, 0] * 0.0009, frame.m[:, 2], np.cross(frame.m[:, 0], frame.m[:, 2]), frame.m[:, 0])
        v, f = slab(ellipse_outline(0.0085, 0.0075, 24), 0.002)
        m.add(fr.place(v), f, "metal", pin=top)
        return m
    if piece == "cocktail":
        m, frame, top, _path = finger_ring(body, side, "Index", width=0.0022)
        return set_stone(m, frame, top, 0.0085, halo=12, oval=1.25)
    if piece == "midi":
        m = Mesh()
        for name in ("Index", "Middle"):
            m.merge(finger_ring(body, side, name, seg=2, at=0.45, width=0.001, thick=0.0007)[0])
        return m
    if piece == "every-finger":
        m = Mesh()
        for name in ("Index", "Middle", "Ring", "Pinky"):
            m.merge(finger_ring(body, side, name, width=0.0013, thick=0.0008)[0])
        return m
    if piece == "two-finger":
        m = finger_ring(body, side, "Index", width=0.002)[0]
        ring, frame, top, _path = finger_ring(body, side, "Ring", width=0.0015)
        return m.merge(set_stone(ring, frame, top, 0.0035))
    if piece == "thumb":
        return finger_ring(body, side, "Thumb", seg=2, at=0.45, width=0.0038, thick=0.0013)[0]
    if piece == "eternity":
        m, frame, _top, path = finger_ring(body, side, "Ring", width=0.0022)
        for p, n in zip(path[::2], radial(frame, path[::2]), strict=True):
            v, f = gem(0.0008, 6)
            m.add(Frame.of(p + n * 0.0006, n, frame.m[:, 2]).place(v), f, "stone", flat=True)
        return m
    return None


# ------------------------------------------------------------------ ankles


def ankle(body, side, up=0.035):
    """The leg's section `up` meters above the ankle joint (frame x forward,
    z down the leg)."""
    S = "Left" if side == "l" else "Right"
    foot = body.end(f"mixamorig:{S}Foot")
    axis = foot - body.end(f"mixamorig:{S}Leg")
    return body.section(foot - unit(axis) * up, axis, around=[0, -1.0, 0])


def rest_on(body, loop, clear, rounds=3):
    """A loop pushed out of the skin and smoothed, so a sagging chain lies
    on the top of the foot instead of sinking into it."""
    for _ in range(rounds):
        loop = smooth_loop(np.array([body.outside(p, clear) for p in loop]), 1)
    return np.array([body.outside(p, clear * 0.8) for p in loop])


def ankles(body, side, piece):
    """Anklets (KINDS["ankle"]); None for an unknown id."""
    frame, radii = ankle(body, side)

    def sag(extra, droop, r):
        return rest_on(body, ring_around(frame, radii, extra, 64, droop=droop), r + 0.0006)

    loop = sag(0.003, 0.012, 0.0007)
    if piece == "chain-anklet":
        return chain(loop, 0.0006)
    if piece == "double-anklet":
        m = chain(loop, 0.0006)
        return m.merge(chain(sag(0.005, 0.02, 0.0006), 0.0006))
    if piece == "charm-anklet":
        m = chain(loop, 0.0007)
        outs = radial(frame, loop)
        for k, i in enumerate((52, 0, 12)):
            p, n = loop[i], outs[i]
            fr = Frame.of(p + n * 0.001 + frame.m[:, 2] * 0.0035, n, -frame.m[:, 2])
            if k == 1:
                m.merge(stud_at(fr, 0.0045, pin=p))
            else:
                m.merge(plate(fr, heart_outline(0.007) if k == 0 else star_outline(0.0075), 0.0015))
                m.pins[-1] = p
        return m
    if piece == "beaded-anklet":
        return beads(sag(0.0024, 0.008, 0.0022), 0.0022, ("stone", "stone", "metal"))
    if piece == "pearl-anklet":
        return beads(sag(0.0027, 0.008, 0.0025), 0.0025, ("pearl",))
    if piece == "bell-anklet":
        m = chain(loop, 0.0007)
        outs = radial(frame, loop)
        for i in range(0, 64, 11):
            p, n = loop[i], outs[i]
            v, f = sphere(0.0024, 10, 6)
            m.add(v + p + n * 0.0026 + frame.m[:, 2] * 0.002, f, "metal", pin=p)
        return m
    if piece == "tennis-anklet":
        return stones(sag(0.0028, 0.01, 0.0016), out_of(frame), 0.0014)
    if piece == "cuban-anklet":
        return curb(sag(0.0028, 0.008, 0.002), out_of(frame), 0.0055, 0.004, 0.0009)
    return None


# ------------------------------------------------------------------ catalog


def ears(anchors, side, piece):
    """Earrings, lobe and upper ear (KINDS["lobe"], KINDS["upper"]); None if unknown."""
    if piece == "stud":
        return stud(anchors, side, 0.0045)
    if piece == "stud-heart":
        return stud(anchors, side, 0.0062, shape=heart_outline(0.0062))
    if piece == "stud-star":
        return stud(anchors, side, 0.0065, shape=star_outline(0.0065))
    if piece == "huggie":
        return hoop(anchors, side, 0.0047, 0.0012, minor=10)
    if piece == "hoop-small":
        return hoop(anchors, side, 0.0085, 0.0008)
    if piece == "hoop-medium":
        return hoop(anchors, side, 0.0125, 0.0009)
    if piece == "hoop-large":
        return hoop(anchors, side, 0.02, 0.0011)
    if piece == "hoop-huge":
        return hoop(anchors, side, 0.031, 0.0014)
    if piece == "drop":
        return dangle(anchors, side, 0.008, lambda fr: teardrop_stone(fr, 0.0065))
    if piece == "pearl-drop":
        return dangle(anchors, side, 0.007, lambda fr: pearl_at(fr, 0.0042))
    if piece == "chandelier":
        return dangle(anchors, side, 0.005, chandelier)
    if piece == "threader":
        return threader(anchors, side)
    if piece == "climber":
        return climber(anchors, side)
    if piece == "helix-stud":
        return upper_stud(anchors, side, 120, 0.003)
    if piece == "helix-hoop":
        return rim_hoop(anchors, side, 120, 0.0045, 0.0007)
    if piece == "helix-trio":
        return helix_trio(anchors, side)
    if piece == "ear-cuff":
        return cuff(anchors, side, 180, 0)
    if piece == "cuff-stack":
        return cuff(anchors, side, 180)
    if piece == "conch-hoop":
        return conch_hoop(anchors, side)
    if piece == "conch-stud":
        return stud_at(ear_frame(anchors, side, anchors.ear[side]["conch"]), 0.0038)
    if piece == "industrial":
        return industrial(anchors, side)
    if piece == "star-cluster":
        return star_cluster(anchors, side)
    return None


# Piece ids by body area. Each id is a branch of its area's function above;
# the ids match JEWELRY in src/game/avatar/jewelry.ts.
KINDS = {
    "lobe": ("stud", "stud-heart", "stud-star", "huggie", "hoop-small", "hoop-medium", "hoop-large", "hoop-huge",
             "drop", "pearl-drop", "chandelier", "threader", "climber"),
    "upper": ("helix-stud", "helix-hoop", "helix-trio", "ear-cuff", "cuff-stack", "conch-hoop", "conch-stud",
              "industrial", "star-cluster"),
    "collar": ("velvet-choker", "pearl-choker", "tennis-choker", "chain-choker", "cuban", "herringbone",
               "collar-torque", "beaded-choker"),
    "necklace": ("box-chain", "rope-chain", "solitaire", "heart", "locket", "name-plate", "pearl-strand", "layered",
                 "star", "moon", "medallion", "bar"),
    "wrist": ("watch-classic", "watch-dress", "watch-sport", "watch-digital", "smartwatch", "bangle", "bangle-stack",
              "chain-bracelet", "charm-bracelet", "cuff", "tennis-bracelet", "beaded-bracelet"),
    "hand": ("band", "engagement", "ring-stack", "signet", "cocktail", "midi", "every-finger", "two-finger", "thumb",
             "eternity"),
    "ankle": ("chain-anklet", "double-anklet", "charm-anklet", "beaded-anklet", "pearl-anklet", "bell-anklet",
              "tennis-anklet", "cuban-anklet"),
}
PIECES = {piece: kind for kind, pieces in KINDS.items() for piece in pieces}
# Areas built once per side (l and r); the neck's are single.
SIDED = {"lobe", "upper", "wrist", "hand", "ankle"}


def build_piece(body, anchors, piece, side):
    """One piece's mesh for one side (None for the neck's)."""
    kind = PIECES[piece]
    if kind in ("lobe", "upper"):
        return ears(anchors, side, piece)
    if kind == "collar":
        return collar(body, piece)
    if kind == "necklace":
        return necklace(body, piece)
    if kind == "wrist":
        return wrists(body, side, piece)
    if kind == "hand":
        return hands(body, side, piece)
    return ankles(body, side, piece)


# These clearance classes are measured from the base skin. The game selects
# the appropriate target using each garment's observed neckline and sleeves.
FIT_STANDOFFS = {
    "collar": (("over_top", 0.015), ("over_outer", 0.04)),
    "necklace": (("over_top", 0.015), ("over_outer", 0.04)),
    "wrist": (("over_sleeve", 0.008),),
}


def fit_offset(body, p, standoff, kind):
    """Keep a necklace's original drop while moving it out of the clothing.
    In Blender's horizontal plane, radial clearance avoids pulling a chain
    or rigid pendant upward into the neckline on the larger male body.
    """
    if kind in ("collar", "necklace"):
        neck = body.end("mixamorig:Neck")
        radial = np.array([p[0] - neck[0], p[1] - neck[1], 0.0])
        return unit(radial) * standoff if np.linalg.norm(radial) > 1e-6 else np.zeros(3)
    loc, normal, _i, _d = body.bvh.find_nearest(Vector(p))
    return np.asarray(normal) * standoff if loc is not None else np.zeros(3)


def fit_keys(body, anchors, ob, piece, side, mesh):
    """Preserve all original vertices on every clothing-fit target.

    The wrist's section-radius expansion keeps a watch strap circular. For
    neck pieces, retain the existing drop and move pins and chain points
    radially outward, so a thick garment cannot shorten a pendant into its
    collar. A linked wrist piece whose count changes retains its topology.
    """
    kind = PIECES[piece]
    for name, standoff in FIT_STANDOFFS.get(kind, ()):
        variant = build_piece(body.over(standoff), anchors, piece, side) if kind == "wrist" else None
        if variant is not None and variant.verts.shape == mesh.verts.shape and variant.f == mesh.f:
            coordinates = variant.verts
        else:
            groups = np.concatenate(mesh.group)
            pin_shifts = [fit_offset(body, pin, standoff, kind) for pin in mesh.pins]
            coordinates = np.array([
                p + (pin_shifts[g] if g >= 0 else fit_offset(body, p, standoff, kind))
                for p, g in zip(mesh.verts, groups, strict=True)
            ])
        assert len(coordinates) == len(ob.data.vertices)
        key = ob.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set("co", coordinates.ravel())
        key.value = 0


def imported_fit_keys(body, ob, kind):
    """Imported meshes retain every vertex and material, including their
    authored skin fit and body morphs. Offset their existing surface without
    regenerating or changing the source topology."""
    base = np.array([v.co[:] for v in ob.data.vertices])
    for name, standoff in FIT_STANDOFFS.get(kind, ()):
        coordinates = np.array([p + fit_offset(body, p, standoff, kind) for p in base])
        key = ob.shape_key_add(name=name, from_mix=False)
        key.data.foreach_set("co", coordinates.ravel())
        key.value = 0


def snapshot(ctx):
    """Saves what the pieces are built from, for the quick rebuild."""
    np.savez_compressed(
        os.path.join(HERE, ".cache", f"jewelry-body{ctx.SUFFIX}.npz"),
        PB=ctx.PB, W=ctx.W, BONES=np.array(ctx.BONES),
        FACES=np.array([np.array(f) for f in ctx.FACES["body"]], dtype=object),
        KEYS=np.array(list(ctx.KEYS)), DELTAS=np.stack(list(ctx.KEYS.values())),
        ENDS=np.array(list(ctx.ENDS)), ENDPTS=np.stack([np.array(e) for e in ctx.ENDS.values()]),
        GROUND=ctx.GROUND, SCALE=ctx.SCALE, EARS=np.stack([ctx.target(t) for t in EARS]),
    )


def restore(suffix):
    """A stand-in ctx from the snapshot, with the skin as an object."""
    d = np.load(os.path.join(HERE, ".cache", f"jewelry-body{suffix}.npz"), allow_pickle=True)
    ground, scale = float(d["GROUND"]), float(d["SCALE"])

    def to_blender(a, offset=True):
        a = np.atleast_2d(a)
        out = np.stack([a[:, 0], -a[:, 2], a[:, 1] - (ground if offset else 0)], 1)
        return out * scale

    def new_object(name, verts, faces, mat_slots=()):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    ears = dict(zip(EARS, d["EARS"], strict=True))
    ctx = SimpleNamespace(
        PB=d["PB"], W=d["W"], BONES=[str(b) for b in d["BONES"]],
        FACES={"body": [list(f) for f in d["FACES"]]},
        KEYS={str(k): v for k, v in zip(d["KEYS"], d["DELTAS"], strict=True)},
        ENDS={str(k): v for k, v in zip(d["ENDS"], d["ENDPTS"], strict=True)},
        to_blender=to_blender, new_object=new_object, target=ears.__getitem__, SUFFIX=suffix,
    )
    skin = sorted({i for f in ctx.FACES["body"] for i in f})
    remap = {old: new for new, old in enumerate(skin)}
    body = new_object("Body", ctx.PB[skin], [[remap[i] for i in f] for f in ctx.FACES["body"]])
    body.data.materials.append(bpy.data.materials.new("skin"))
    for p in body.data.polygons:
        p.use_smooth = True
    return ctx, body


def downloaded_jewelry(ctx, only):
    """Fit community proxies to their original body anchors and mirror single-sided pieces."""
    manifest = json.loads((Path(HERE) / "src/jewelry.json").read_text())
    body = Body(ctx)
    for piece, spec in manifest.items():
        if only and piece not in only.split(","):
            continue
        sided = spec["kind"] in SIDED
        for side in ("l", "r") if sided else (None,):
            folder = spec["sources"][-1 if side == "r" else 0]
            root = Path(proxies.ASSETS) / "clothes" / folder
            definition, = root.glob("*.mhclo")
            clo = proxies.read_mhclo(str(definition))
            uvs, faces = proxies.read_obj(str(root / clo["obj"]))
            verts = ctx.to_blender(proxies.fit(clo, ctx.P))
            if piece == "collar-chain":
                verts = np.array([body.outside(v, 0.0015) for v in verts])
            weights = proxies.mix(clo, ctx.W)
            keys = {name: proxies.mix(clo, delta) for name, delta in ctx.KEYS.items()}
            if sided:
                sign = 1 if side == "l" else -1
                half = [(vs, ts) for vs, ts in faces if np.mean(verts[vs, 0]) * sign > 0]
                if half:
                    faces = half
                else:
                    verts[:, 0] *= -1
                    faces = [(vs[::-1], ts[::-1]) for vs, ts in faces]
                    for delta in keys.values():
                        delta[:, 0] *= -1
                    # The source ring is on one hand. Transfer its weights
                    # to the same bones on the opposite hand.
                    opposite = [
                        name.replace("Left", "Right") if "Left" in name else name.replace("Right", "Left")
                        for name in ctx.BONES
                    ]
                    weights = weights[:, [ctx.BONES.index(name) if name in ctx.BONES else i for i, name in enumerate(opposite)]]
            used = sorted({i for vs, _ in faces for i in vs})
            remap = {old: new for new, old in enumerate(used)}
            name = f"Jewelry_{piece}" + (f"-{side}" if side else "")
            ob = ctx.new_object(name, verts[used], [[remap[i] for i in vs] for vs, _ in faces])
            if piece == "lace-choker":
                image = proxies.detail_texture(str(root / "lacechoker.png"), 512, keep_colour=True)
                ob.data.materials.append(proxies.textured("lace", image, alpha=True))
                uv = ob.data.uv_layers.new(name="UVMap").data
                index = 0
                for _, ts in faces:
                    for t in ts:
                        uv[index].uv = uvs[t]
                        index += 1
            else:
                ob.data.materials.append(role_material(spec["role"]))
            for poly in ob.data.polygons:
                poly.use_smooth = True
            if spec["stone"] and spec["role"] == "metal":
                # The source rings separate their gem as a small connected
                # mesh island, so the full band stays metal.
                ob.data.materials.append(role_material("stone"))
                parent = list(range(len(used)))
                def find(i):
                    while parent[i] != i:
                        parent[i] = parent[parent[i]]
                        i = parent[i]
                    return i
                for poly in ob.data.polygons:
                    first = find(poly.vertices[0])
                    for i in poly.vertices[1:]:
                        parent[find(i)] = first
                counts = {}
                for i in range(len(used)):
                    key = find(i)
                    counts[key] = counts.get(key, 0) + 1
                gem_part = min(counts, key=counts.get)
                for poly in ob.data.polygons:
                    if find(poly.vertices[0]) == gem_part:
                        poly.material_index = 1
            # Keep dense source jewelry small enough to combine into avatar batches.
            if len(ob.data.polygons) > 5000 and os.environ.get("JEWELRY_DETAIL") != "high":
                mod = ob.modifiers.new("decimate", "DECIMATE")
                mod.ratio = 5000 / len(ob.data.polygons)
                bpy.context.view_layer.objects.active = ob
                bpy.ops.object.modifier_apply(modifier=mod.name)
                tree = KDTree(len(used))
                for i, vi in enumerate(used):
                    tree.insert(verts[vi], i)
                tree.balance()
                used = [used[tree.find(v.co)[1]] for v in ob.data.vertices]
            proxies.attach(ctx, ob, weights[used], {key: delta[used] for key, delta in keys.items()})
            imported_fit_keys(body, ob, spec["kind"])
            print(f"community jewelry {name}: {len(ob.data.polygons)} faces", flush=True)
            yield ob


def build(ctx, body_ob, body_src):
    """Every piece, skinned; yields Jewelry_<name> objects."""
    if os.environ.get("JEWELRY_ONLY"):
        snapshot(ctx)
    body = Body(ctx)
    anchors = Anchors(body)
    made = []
    only = os.environ.get("JEWELRY_PIECES")  # e.g. "stud,cuban": just those
    for piece, kind in PIECES.items():
        if only and piece not in only.split(","):
            continue
        for side in ("l", "r") if kind in SIDED else (None,):
            mesh = build_piece(body, anchors, piece, side)
            if mesh is None:
                continue
            name = f"Jewelry_{piece}" + (f"-{side}" if side else "")
            ob = mesh.obj(ctx, name)
            bind(body, ob, mesh)
            fit_keys(body, anchors, ob, piece, side, mesh)
            made.append(ob)
    made.extend(downloaded_jewelry(ctx, only))
    preview = os.environ.get("JEWELRY_PREVIEW")
    if preview:
        render_previews(body, anchors, body_ob, made, preview)
    yield from made


# ------------------------------------------------------------------ previews


def render_previews(body, anchors, body_ob, made, out):
    """A close-up of each piece (on her left, or the neck), alone:
    <out>/<piece>.png."""
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.render.resolution_x = scene.render.resolution_y = 360
    for role in ROLES:
        role_material(role).diffuse_color = ROLE_COLORS[role]
    skin = bpy.data.materials.get("skin")
    if skin:
        skin.diffuse_color = (0.8, 0.6, 0.5, 1)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    S = body.end
    ear = anchors.ear["l"]
    views = {
        "lobe": (ear["hole"] - [0, 0, 0.012], ear["out"] * 0.12 + [0, -0.06, 0], 0.075),
        "upper": (ear["hole"] + ear["fwd"] * ear["mid"][0] + ear["up"] * ear["mid"][1], ear["out"] * 0.12 + [0, -0.04, 0], 0.06),
        "collar": (S("mixamorig:Neck") + [0, 0, 0.02], np.array([0, -0.5, 0.08]), 0.2),
        "necklace": (S("mixamorig:Neck") - [0, 0, 0.1], np.array([0, -0.5, 0.05]), 0.34),
        "wrist": (S("mixamorig:LeftHand"), dorsal(body, "l") * 0.3 + [0, -0.06, 0], 0.12),
        "hand": (S("mixamorig:LeftHand") - [0, 0, 0.065], dorsal(body, "l") * 0.3, 0.13),
        "ankle": (S("mixamorig:LeftFoot") + [0, 0, 0.02], np.array([0.12, -0.4, 0.12]), 0.16),
    }
    for ob in made:
        ob.hide_render = True
    for ob in made:
        name = ob.name.removeprefix("Jewelry_")
        if name.endswith("-r"):
            continue
        ob.hide_render = False
        target, offset, size = views[PIECES[name.removesuffix("-l")]]
        cam_data.ortho_scale = size
        cam.location = Vector(target + offset)
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = os.path.join(out, f"{name.removesuffix('-l')}.png")
        bpy.ops.render.render(write_still=True)
        ob.hide_render = True


if __name__ == "__main__":
    # the quick rebuild: blender ... --python jewelry.py -- <out dir> [m]
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ctx, body_ob = restore("-m" if "m" in args[1:] else "")
    os.environ["JEWELRY_PREVIEW"] = args[0] if args else "/tmp/jewelry"
    list(build(ctx, body_ob, None))
