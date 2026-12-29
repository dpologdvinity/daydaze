"""Belts and scarves for the doll (wardrobe.ts's belt and scarf slots), built
on the shaped body the way the jewelry is (jewelry.py): a belt round the
hips' own cross-section, a scarf round the base of the neck with its ends
laid down the chest, each held a little off the skin so it sits over the
clothes. Every vertex then takes the bone weights and shape keys of the skin
nearest it (jewelry.bind); buckles, rings and knots bind rigidly to one
point, so they never bend.

No free download fits: the libraries hold belts and scarves modeled on
other bodies (docs/assets.md lists the search), and these are bands, tubes
and knots, which is all a belt or scarf is. The textures are downloaded
(ambientCG's CC0 leather and linen, the hats pack's CC0 knit).

Objects are named Belt_<id> and Scarf_<id> and become belt-<id>[-m].glb and
scarf-<id>[-m].glb. Their cloth is one material named for its feel (leather,
silk, knit) with a grey detail map the client tints with the chosen color;
buckles, rings, studs and chains are "hardware-gold" or "hardware-silver",
which the client keeps metal.

    JEWELRY_ONLY=1 blender ... --python art/doll/blender/build_doll.py
        (builds these too, with the jewelry)
    blender --background --factory-startup --python art/doll/blender/accessories.py -- /tmp/acc [m]
        (after one JEWELRY_ONLY build: rebuilds them on its saved body and
        renders a front and a side view of each into /tmp/acc)
"""

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import jewelry  # noqa: E402
import proxies  # noqa: E402
from jewelry_shapes import (  # noqa: E402
    ROLES, Frame, Mesh, band, ellipse_outline, open_tube, rounded_rect, slab, sphere, torus, tube, unit,
)

# Meters a belt or scarf floats off the skin so it sits over clothes: jeans and
# skirts at the hips, a shirt under a scarf.
OVER_HIPS = 0.009
OVER_CHEST = 0.012

# Piece ids, in build order; each id is a branch of belt() / scarf() below.
BELTS = ("classic", "skinny", "western", "studded", "o-ring", "braided", "chain", "sash")
SCARVES = ("knit-scarf", "infinity-scarf", "neckerchief", "skinny-scarf", "wrap-scarf")

# ------------------------------------------------------------------ materials


def cloth(name, texture, contrast):
    """The tinted cloth: a grey detail map from a downloaded texture."""
    m = bpy.data.materials.get(name)
    if m is None:
        img = proxies.detail_texture(f"wardrobe-props/{texture}", 256, contrast=contrast)
        m = proxies.textured(name, img)
        m.name = name
    return m


def hardware(metal):
    """The shared metal material for "gold" or "silver" hardware (reused by name)."""
    name = f"hardware-{metal}"
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = (0.85, 0.66, 0.3, 1) if metal == "gold" else (0.8, 0.8, 0.82, 1)
        bsdf.inputs["Metallic"].default_value = 1.0
        bsdf.inputs["Roughness"].default_value = 0.25
    return m


# feel -> (texture under wardrobe-props/, contrast of the grey detail map).
FEELS = {
    "leather": ("leather.jpg", 0.12),
    "silk": ("silk.jpg", 0.05),
    "knit": ("ribbon.jpg", 0.25),
}


def finish(body, mesh, name, feel, metal="gold"):
    """The skinned object: cloth parts (role "fabric") in `feel`, metal
    parts in `metal` hardware."""
    ob = mesh.obj(body.ctx, name)
    jewelry.bind(body, ob, mesh)
    for i, role in enumerate(ROLES):
        if role == "fabric":
            ob.data.materials[i] = cloth(feel, *FEELS[feel])
        elif role == "metal":
            ob.data.materials[i] = hardware(metal)
    return ob


# ------------------------------------------------------------------ shapes


def strip_uvs(path, rows, across, tile=0.08, closed=True):
    """UVs for band(): u along the path in `tile`-meter repeats, v across."""
    pts = np.vstack([path, path[:1]]) if closed else path
    run = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))])[: len(path)]
    u = np.repeat(run / tile, across)
    v = np.tile(np.linspace(0, 1, across), rows)
    return np.stack([u, v], 1)


def strip(m, path, ups, height, thickness, role="fabric", closed=True, pin=None, facing=None):
    """A band along `path` (band()), with UVs, added to `m`. `facing` (one
    direction per point, away from the body) keeps an open strip's outer
    side out; band() alone guesses it from the loop's middle."""
    if facing is None:
        v, f = band(path, ups, height, thickness, closed=closed)
    else:
        v, f = ribbon(path, ups, facing, height, thickness, closed)
    m.add(v, f, role, uvs=strip_uvs(path, len(path), 8, closed=closed), pin=pin)
    return m


def ribbon(path, ups, facing, height, thickness, closed):
    """band()'s rounded strip, its thickness side turned towards `facing`."""
    path = np.asarray(path, dtype=float)
    tang = np.roll(path, -1, 0) - np.roll(path, 1, 0) if closed else np.gradient(path, axis=0)
    ups = np.array([unit(u) for u in ups])
    out = np.array([unit(np.cross(t, u)) for t, u in zip(tang, ups, strict=True)])
    out *= np.where(np.einsum("ij,ij->i", out, facing) < 0, -1, 1)[:, None]
    h, t = height / 2, thickness / 2
    corners = [(h * 0.8, t), (h, t * 0.3), (h, -t * 0.3), (h * 0.8, -t), (-h * 0.8, -t), (-h, -t * 0.3), (-h, t * 0.3), (-h * 0.8, t)]
    v = np.stack([path + ups * a + out * b for a, b in corners], 1).reshape(-1, 3)
    from jewelry_shapes import ring_faces

    return v, ring_faces(len(path), len(corners), close_rows=closed)


def outline_loop(outline, z=0.0):
    """Lifts a 2D outline to 3D at height `z`, ready for Frame.place."""
    pts = np.asarray(outline, dtype=float)
    return np.c_[pts, np.full(len(pts), z)]


def smooth_open(pts, rounds=3):
    """Smooths a polyline, keeping its ends."""
    pts = np.array(pts, dtype=float)
    for _ in range(rounds):
        pts[1:-1] = (pts[:-2] + 2 * pts[1:-1] + pts[2:]) / 4
    return pts


def lay_down(body, start, length, clear, step=0.01, lean=(0.0, 0.0)):
    """A path from `start` falling `length` meters down the front of the
    body, kept `clear` meters off the skin. Cloth hangs: it rests on what
    juts out (a bust) and falls straight below it rather than following the
    body back in, so it never moves back more than a little per step."""
    pts = [np.asarray(start, dtype=float)]
    down = unit(np.array([lean[0], lean[1], -1.0]))
    while len(pts) * step < length:
        p = body.outside(pts[-1] + down * step, clear)
        # forward is -y: no more than 0.2 step back towards the body
        p[1] = min(p[1], pts[-1][1] + 0.2 * step)
        pts.append(p)
    return smooth_open(pts, 4)


def facing_of(body, path):
    """Away from the skin at each point of a path."""
    out = []
    for p in path:
        loc, _n, _i, _d = body.bvh.find_nearest(Vector(p))
        out.append(unit(np.asarray(p) - np.array(loc)) if loc is not None else np.array([0, -1.0, 0]))
    return np.array(out)


def lying(frame, path, angle):
    """Across a band round the neck, tipped `angle` radians from straight up
    towards outward, so it lies on the shoulders instead of standing."""
    axis = frame.m[:, 2]
    rad = jewelry.radial(frame, path)
    # the band's top edge (+ups) sits in against the neck, its lower edge
    # out over the shoulders, like cloth settling down a cone
    return axis * math.cos(angle) - rad * math.sin(angle)


def surface_ups(body, path):
    """At each point, the direction across a strip lying on the body along
    `path`: square to the path and to the skin's normal there."""
    ups = []
    tang = np.gradient(path, axis=0)
    for p, t in zip(path, tang, strict=True):
        _loc, n, _i, _d = body.bvh.find_nearest(Vector(p))
        ups.append(unit(np.cross(np.array(n), unit(t))))
    return np.array(ups)


# ------------------------------------------------------------------ belts


def hips(body, lift, extra, count=96):
    """A loop round the body between the hip joint (lift 0) and the spine's
    first joint (lift 1), `extra` meters off the skin; x is forward."""
    a, b = body.end("mixamorig:Hips"), body.end("mixamorig:Spine")
    frame, radii = body.section(a + (b - a) * lift, b - a, around=[0, -1.0, 0])
    return frame, jewelry.smooth_loop(jewelry.ring_around(frame, radii, extra, count), 2)


def front(frame, path):
    """The loop's index straight ahead (the frame's +x)."""
    return int(np.argmax((path - frame.o) @ frame.m[:, 0]))


def buckle_frame(frame, path, i, lift=0.0):
    """Facing out of the belt's front, y up the body."""
    out = unit(path[i] - frame.o - frame.m[:, 2] * np.dot(path[i] - frame.o, frame.m[:, 2]))
    return Frame.of(path[i] + out * lift, out, frame.m[:, 2])


def frame_buckle(fr, w, h, wire, pin):
    """A rounded-rectangle frame buckle with its prong."""
    m = Mesh()
    ring = fr.place(outline_loop(rounded_rect(w, h, h * 0.3, 6)))
    v, f, uv = tube(ring, wire, 6)
    m.add(v, f, "metal", uvs=uv, pin=pin)
    prong = fr.place([[-w * 0.38, 0, wire], [w * 0.05, 0, wire * 1.6], [w * 0.12, 0, wire * 0.8]])
    v, f, uv = open_tube(prong, wire * 0.7, 5)
    m.add(v, f, "metal", uvs=uv, pin=pin)
    return m


def plate_buckle(fr, w, h, pin):
    """A western plate: a domed oval with a raised rim."""
    m = Mesh()
    v, f = slab(ellipse_outline(w, h, 36), 0.004, 0.0015)
    m.add(fr.place(v + [0, 0, 0.002]), f, "metal", pin=pin)
    rim = fr.place(outline_loop(ellipse_outline(w * 1.04, h * 1.04, 36), 0.004))
    v, f, uv = tube(rim, 0.0012, 6)
    m.add(v, f, "metal", uvs=uv, pin=pin)
    # a star in the middle
    v, f = slab(np.array(star(h * 0.32)), 0.0016, 0.0005)
    m.add(fr.place(v + [0, 0, 0.0058]), f, "metal", pin=pin)
    return m


def star(r, points=5):
    """Outline of a star: `points` tips at radius r, inner vertices at 0.45 r."""
    out = []
    for k in range(points * 2):
        a = math.pi / 2 + k * math.pi / points
        rr = r if k % 2 == 0 else r * 0.45
        out.append([rr * math.cos(a), rr * math.sin(a)])
    return out


def belt_band(body, lift, height, thickness, gap=0.0, extra=OVER_HIPS):
    """The strap round the hips; `gap` meters left open at the front (where
    rings or a knot close it). Returns (mesh, frame, path, front index)."""
    frame, path = hips(body, lift, extra + thickness / 2)
    i = front(frame, path)
    ups = np.repeat(frame.m[:, 2][None], len(path), 0)
    m = Mesh()
    if gap:
        run = np.linalg.norm(np.diff(np.vstack([path, path[:1]]), axis=0), axis=1)
        step = run.mean()
        k = int(gap / step / 2)
        keep = np.roll(np.arange(len(path)), -(i + k))[: len(path) - 2 * k]
        strip(m, path[keep], ups[keep], height, thickness, closed=False)
    else:
        strip(m, path, ups, height, thickness)
    return m, frame, path, i


def tongue(body, frame, path, i, height, thickness, length=0.07):
    """The belt's free end, laid over the strap past the buckle towards her
    left (+x), its tip rounded off."""
    m = Mesh()
    n = len(path)
    out = unit(path[i] - frame.o)
    step = 1 if path[(i + 1) % n][0] > path[(i - 1) % n][0] else -1
    pts = []
    run = 0.0
    k = i
    while run < length:
        nxt = (k + step) % n
        run += np.linalg.norm(path[nxt] - path[k])
        k = nxt
        pts.append(path[k] + out * thickness)
    pts = np.array(pts)
    ups = np.repeat(frame.m[:, 2][None], len(pts), 0)
    ups[-1] *= 0.6  # the tip narrows
    strip(m, pts, ups, height * 0.98, thickness, closed=False)
    return m


def keeper(fr, w, h, t, pin):
    """The leather loop holding the tongue down, just past the buckle."""
    m = Mesh()
    loop = fr.place(outline_loop(rounded_rect(w, h, t, 3)) + [w * 1.6, 0, 0])
    v, f, uv = tube(loop, t * 0.5, 4)
    m.add(v, f, "fabric", uvs=uv, pin=pin)
    return m


def braid(path, offset, r, strands=3, turn=0.9):
    """Plaited strands wound round a closed path (jewelry.rope, in cloth)."""
    m = jewelry.rope(path, offset, r, strands, turn)
    m.role = [ROLES.index("fabric")] * len(m.role)
    return m


def bow(fr, size, pin):
    """A tied bow: two loops, a knot and two tails, facing out of `fr`."""
    m = Mesh()
    wing = slab(ellipse_outline(0.05 * size, 0.032 * size, 24), 0.012 * size, 0.005 * size)
    for side in (-1, 1):
        v = jewelry_turn(wing[0], 0, side * 0.35, side * 0.2) + [side * 0.027 * size, 0.004 * size, 0.008 * size]
        m.add(fr.place(v), wing[1], "fabric", pin=pin)
        tail = slab(rounded_rect(0.014 * size, 0.07 * size, 0.005 * size), 0.003 * size, 0.0012 * size)
        v = jewelry_turn(tail[0], 0.15, 0, side * 0.25) + [side * 0.012 * size, -0.04 * size, 0.004 * size]
        m.add(fr.place(v), tail[1], "fabric", pin=pin)
    v, f = sphere(0.009 * size, 12, 7, 0.7)
    m.add(fr.place(v + [0, 0, 0.012 * size]), f, "fabric", pin=pin)
    return m


def jewelry_turn(v, ax, ay, az):
    """Rotates points about x, then y, then z (radians)."""
    cx, sx, cy, sy, cz, sz = (f(a) for a in (ax, ay, az) for f in (math.cos, math.sin))
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return np.asarray(v) @ (rz @ ry @ rx).T


def belt(body, ctx, piece):
    """Builds the Belt_<piece> object; raises KeyError for an unknown id."""
    if piece == "classic":
        m, frame, path, i = belt_band(body, 0.55, 0.032, 0.004)
        fr = buckle_frame(frame, path, i, 0.004)
        m.merge(frame_buckle(fr, 0.046, 0.04, 0.0028, path[i]))
        m.merge(tongue(body, frame, path, i, 0.032, 0.004))
        m.merge(keeper(fr, 0.012, 0.036, 0.003, path[i]))
        return finish(body, m, f"Belt_{piece}", "leather", "gold")
    if piece == "skinny":
        m, frame, path, i = belt_band(body, 0.85, 0.016, 0.003)
        fr = buckle_frame(frame, path, i, 0.003)
        m.merge(frame_buckle(fr, 0.026, 0.022, 0.0018, path[i]))
        m.merge(tongue(body, frame, path, i, 0.016, 0.003, 0.05))
        return finish(body, m, f"Belt_{piece}", "leather", "silver")
    if piece == "western":
        m, frame, path, i = belt_band(body, 0.5, 0.038, 0.005)
        fr = buckle_frame(frame, path, i, 0.005)
        m.merge(plate_buckle(fr, 0.075, 0.052, path[i]))
        return finish(body, m, f"Belt_{piece}", "leather", "silver")
    if piece == "studded":
        m, frame, path, i = belt_band(body, 0.5, 0.036, 0.004)
        fr = buckle_frame(frame, path, i, 0.004)
        m.merge(frame_buckle(fr, 0.05, 0.044, 0.003, path[i]))
        m.merge(tongue(body, frame, path, i, 0.036, 0.004))
        n = len(path)
        for k in range(0, n, 3):
            if min((k - i) % n, (i - k) % n) < 8:
                continue
            out = unit(path[k] - frame.o)
            sfr = Frame.of(path[k] + out * 0.002, out, frame.m[:, 2])
            for row in (-0.009, 0.009):
                v, f = sphere(0.0034, 4, 2)  # a four-sided pyramid stud
                v = jewelry_turn(v, 0, 0, math.pi / 4) * [1, 1, 0.8]
                m.add(sfr.place(v + [0, row, 0]), f, "metal", flat=True, pin=path[k])
        return finish(body, m, f"Belt_{piece}", "leather", "silver")
    if piece == "o-ring":
        m, frame, path, i = belt_band(body, 0.6, 0.03, 0.004, gap=0.07)
        fr = buckle_frame(frame, path, i, 0.004)
        for dx in (-0.012, 0.012):
            v, f = torus(0.019, 0.0028, 32, 8)
            m.add(fr.place(v + [dx, 0, 0]), f, "metal", pin=path[i])
        return finish(body, m, f"Belt_{piece}", "leather", "gold")
    if piece == "braided":
        frame, path = hips(body, 0.55, OVER_HIPS + 0.004, 112)
        m = braid(path, 0.0045, 0.0042, 3, 1.0)
        i = front(frame, path)
        fr = buckle_frame(frame, path, i, 0.006)
        m.merge(frame_buckle(fr, 0.042, 0.036, 0.0026, path[i]))
        return finish(body, m, f"Belt_{piece}", "leather", "gold")
    if piece == "chain":
        m = Mesh()
        for lift, droop, wire in ((0.55, 0.0, 0.0013), (0.3, -0.05, 0.0011)):
            a, b = body.end("mixamorig:Hips"), body.end("mixamorig:Spine")
            frame, radii = body.section(a + (b - a) * lift, b - a, around=[0, -1.0, 0])
            path = jewelry.smooth_loop(jewelry.ring_around(frame, radii, OVER_HIPS + 0.002, 128, droop), 2)
            m.merge(jewelry.curb(path, jewelry.out_of(frame), 0.014, 0.008, wire))
        i = front(frame, path)
        fr = buckle_frame(frame, path, i, 0.004)
        # a short drop with a disc at the front
        drop = fr.place([[0, 0, 0], [0, -0.03, 0.001], [0, -0.05, 0.002]])
        v, f, uv = open_tube(drop, 0.001, 5)
        m.add(v, f, "metal", uvs=uv, pin=path[i])
        v, f = slab(ellipse_outline(0.016, 0.016, 24), 0.0016, 0.0005)
        m.add(fr.place(v + [0, -0.058, 0.002]), f, "metal", pin=path[i])
        return finish(body, m, f"Belt_{piece}", "silk", "gold")
    if piece == "sash":
        # at the natural waist, over a loose top: further off the skin
        m, frame, path, i = belt_band(body, 1.25, 0.07, 0.004, extra=OVER_HIPS + 0.022)
        # tied at her left front
        n = len(path)
        side = max(range(n), key=lambda k: (path[k] - frame.o) @ (frame.m[:, 0] + frame.m[:, 1] * 0.8))
        fr = buckle_frame(frame, path, side, 0.006)
        m.merge(bow(fr, 1.2, path[side]))
        return finish(body, m, f"Belt_{piece}", "silk")
    raise KeyError(piece)


# ------------------------------------------------------------------ scarves


def neck_loop(body, lift, extra, count=96, drop=0.0):
    """A loop round the neck's base, `extra` off the skin, its front
    dropping `drop` meters down the chest; x forward."""
    frame, radii = jewelry.neck_section(body, lift)
    t = np.linspace(0, 2 * math.pi, count, endpoint=False)
    r = np.interp(t, np.linspace(0, 2 * math.pi, len(radii), endpoint=False), radii, period=2 * math.pi) + extra
    # the front half (cos t > 0) sags by drop * cos^2 t; the back stays level
    ring = frame.place(np.stack([r * np.cos(t), r * np.sin(t), -drop * np.maximum(0, np.cos(t)) ** 2], 1))
    ring = np.array([body.outside(p, extra * 0.7) for p in jewelry.smooth_loop(ring, 2)])
    return frame, jewelry.smooth_loop(ring, 2)


def loop_strip(m, body, frame, path, height, thickness, angle=0.9):
    """A band round the neck, lying `angle` radians over towards the
    shoulders."""
    ups = lying(frame, path, angle)
    up = frame.m[:, 2]
    facing = np.array([unit(np.cross(u, np.cross(up, u))) if abs(np.dot(u, up)) < 0.999 else r for u, r in zip(ups, jewelry.radial(frame, path), strict=True)])
    return strip(m, path, ups, height, thickness, facing=np.array([unit(f + r) for f, r in zip(facing, jewelry.radial(frame, path), strict=True)]))


def tail(m, body, start, length, width, thickness, lean=(0.0, 0.0), fringe=False, across=(1.0, 0, 0)):
    """A scarf end hanging down the front from `start`, `width` across."""
    path = lay_down(body, start, length, OVER_CHEST + thickness / 2, lean=lean)
    ups = np.repeat(unit(np.array(across))[None], len(path), 0)
    strip(m, path, ups, width, thickness, closed=False, facing=facing_of(body, path))
    if fringe:
        end, before = path[-1], path[-2]
        across = ups[-1]
        down = unit(end - before)
        for k in np.linspace(-0.45, 0.45, 9):
            root = end + across * width * k
            v, f, uv = open_tube(np.array([root, root + down * 0.025]), 0.0011, 4)
            m.add(v, f, "fabric", uvs=uv)
    return path


def scarf(body, ctx, piece):
    """Builds the Scarf_<piece> object; raises KeyError for an unknown id."""
    m = Mesh()
    if piece == "knit-scarf":
        # wrapped once: a snug loop and a looser one over it, the two ends
        # hanging down her front, one longer
        frame, loop = neck_loop(body, 0.08, 0.02)
        loop_strip(m, body, frame, loop, 0.07, 0.016, 0.7)
        frame2, loop2 = neck_loop(body, -0.05, 0.034, drop=0.035)
        loop_strip(m, body, frame2, loop2, 0.075, 0.016, 1.1)
        f = loop2[front(frame2, loop2)]
        for dx, length in ((0.04, 0.44), (-0.035, 0.36)):
            tail(m, body, f + [dx, -0.012, -0.02], length, 0.1, 0.012, fringe=True)
        return finish(body, m, f"Scarf_{piece}", "knit")
    if piece == "infinity-scarf":
        # a chunky cowl: two thick loops, the outer one slumped over the chest
        for lift, extra, drop, r in ((0.08, 0.03, 0.0, 0.022), (-0.08, 0.05, 0.09, 0.026)):
            frame, loop = neck_loop(body, lift, extra, 48, drop)
            v, f, uv = tube(loop, r, 10)
            m.add(v, f, "fabric", uvs=uv * [1, 0.25])
        return finish(body, m, f"Scarf_{piece}", "knit")
    if piece == "neckerchief":
        # a silk square folded to a band, knotted at her left with two points
        frame, loop = neck_loop(body, 0.25, 0.008)
        loop_strip(m, body, frame, loop, 0.032, 0.004, 0.35)
        k = max(range(len(loop)), key=lambda j: (loop[j] - frame.o) @ (frame.m[:, 0] + frame.m[:, 1] * 1.2))
        fr = buckle_frame(frame, loop, k, 0.006)
        v, f = sphere(0.012, 12, 7, 0.8)
        m.add(fr.place(v), f, "fabric", pin=loop[k])
        for side in (-1, 1):
            tri = slab(np.array([[0, 0.008], [0.014, -0.004], [0.003, -0.065]]) * [side, 1], 0.0025, 0.001)
            m.add(fr.place(jewelry_turn(tri[0], 0.25, 0, side * 0.3) + [side * 0.005, -0.006, 0.002]), tri[1], "fabric", pin=loop[k])
        return finish(body, m, f"Scarf_{piece}", "silk")
    if piece == "skinny-scarf":
        frame, loop = neck_loop(body, 0.05, 0.014)
        loop_strip(m, body, frame, loop, 0.045, 0.005, 0.9)
        f = loop[front(frame, loop)]
        for dx in (-0.05, 0.05):
            tail(m, body, f + [dx, -0.004, -0.012], 0.5, 0.05, 0.004)
        return finish(body, m, f"Scarf_{piece}", "silk")
    if piece == "wrap-scarf":
        # a wide wrap lying over the back of the neck and the shoulders, its
        # ends hanging down either side of the front
        frame, loop = neck_loop(body, -0.04, 0.026)
        n = len(loop)
        i = front(frame, loop)
        back = np.roll(loop, -(i + n // 7), 0)[: n - 2 * (n // 7)]
        strip(m, back, lying(frame, back, 1.15), 0.09, 0.007, closed=False, facing=jewelry.radial(frame, back) + frame.m[:, 2])
        for end in (back[0], back[-1]):
            tail(m, body, end + [0, -0.006, -0.02], 0.46, 0.1, 0.007, fringe=True)
        return finish(body, m, f"Scarf_{piece}", "silk")
    raise KeyError(piece)


# ------------------------------------------------------------------ build


def build(ctx, body=None):
    """Every belt and scarf, skinned; yields Belt_<id> and Scarf_<id>."""
    body = body or jewelry.Body(ctx)
    only = os.environ.get("ACCESSORY_PIECES")  # e.g. "classic,neckerchief"
    for pieces, make in ((BELTS, belt), (SCARVES, scarf)):
        for piece in pieces:
            if not only or piece in only.split(","):
                yield make(body, body.ctx, piece)


def render(made, body_ob, out):
    """A front and a side view of each piece on the body: <out>/<name>-<view>.png."""
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x, scene.render.resolution_y = 480, 600
    skin = bpy.data.materials.get("skin")
    if skin:
        skin.diffuse_color = (0.8, 0.6, 0.5, 1)
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for ob in made:
        ob.hide_render = True
    for ob in made:
        ob.hide_render = False
        belt_piece = ob.name.startswith("Belt")
        z = 0.98 if belt_piece else 1.3
        cam_data.ortho_scale = 0.55 if belt_piece else 0.7
        for view, loc in (("front", (0.0, -1.5, z)), ("side", (1.2, -0.9, z))):
            cam.location = Vector(loc)
            cam.rotation_euler = (Vector((0, 0, z)) - cam.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(out, f"{ob.name}-{view}.png")
            bpy.ops.render.render(write_still=True)
        ob.hide_render = True


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ctx, body_ob = jewelry.restore("-m" if "m" in args[1:] else "")
    made = list(build(ctx))
    render(made, body_ob, args[0] if args else "/tmp/acc")
