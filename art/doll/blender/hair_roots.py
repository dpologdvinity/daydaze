"""Hair that grows from the head (the owner: "make it look like all of the
hair is coming out of the head"). Strand cards and sculpted shells made for
some other head sit on ours like a wig: the cards start above the scalp,
the hairline is the hard rim of a shell, a part shows bare skin or nothing,
and a bun or ponytail floats. Two fixes, for every style that grows hair:

- `settle`: the hair's inner layer (its roots) is pulled down onto the
  scalp: every vertex within a few millimeters of the innermost hair moves
  in along the skin normal so the roots start just over the scalp, fading
  out further up the strands so the style keeps its outline; nothing is left
  under the root cap below. The bone weights and shape keys move with it
  (every key block takes the same offset).
- `cap`: a root cap cut from the head skin (hair_built.Scalp's polar map of
  the scalp: rays from the middle of the head out to the skin, crown to
  hairline), riding the skin's bones and shape keys, carrying a painted
  texture the client tints with the hair color: dense hair combed out from
  the crown, thinning hair by hair into skin over the last few millimeters
  to one natural hairline (HAIRLINE), fine baby hairs past it at the
  forehead, temples and nape, and the style's part as a narrow line of
  scalp. Its material ends in `_cap`, so the client keeps it matte (no
  strand shine) and cuts it out by its alpha.

ROOTS says which styles get what. `apply(ctx, ob, style_id)` does both to a
built Hair_<id> object and returns it.
"""

import numpy as np
from mathutils.kdtree import KDTree

import hair_built
import proxies

# How far past the hairline (in the scalp map's t, 1 = the hairline) the cap
# reaches, for the baby hairs; and how far off the skin it stands (a coarse
# face never dips under the skull's curve).
T_MAX = 1.08
LIFT = 0.0015
# The UV disk: the scalp map's disk (radius 0.48 at the hairline) scaled so
# the cap's rim (T_MAX) stays inside the texture.
UV_SCALE = 0.49 / (0.48 * T_MAX)
UV_OFFSET = (1 - UV_SCALE) / 2
# The cap's grid: rings from the crown out, segments round (about 680
# triangles; its rim and the faces that would dip into the skull are fixed
# by clear_of_skin, not by more of them).
RINGS, SEGMENTS = 9, 40
# The inner hair settles this far over the cap.
ROOT_CLEAR = 0.0008

# Styles that grow no hair of their own (head coverings), or that already
# grow from a scalp layer built on the same map (hair_built.py's braids and
# fades), or whose rows show the scalp between them on purpose.
SKIP = {
    # The source Wavy Fringe sculpt supplies its own crown.
    "wavy-fringe",
    # Victorian Afro's visible hairline is formed by the authored ringlets.
    "ringlet-afro",
    # Bow Braids already have a source hairline around the frontal curls.
    "bow-braids",
    "hijab",
    "head-wrap",
    "turban",
    "cornrows",
    # Braided pigtails already have a painted hairline.
    "braided-pigtails",
    # The unlit crop already has a cutout hairline in its source atlas.
    "coily-crop",
    # Polybit source ribbons supply their own center-part and swept hairlines.
    "polybit-waves",
    "polybit-pony",
    # The source sculpt supplies its hairline; the cap extended onto the forehead.
    "slick-side-part",
    # The fitted VP02 short side sweep supplies its own sculpted hairline.
    "short-side-waves",
    "big-waves",
    # These source fits already supply their own hairlines at the part and nape.
    "choppy-half-bun",
    "swept-curls",
    # The VP08 mohawk source deliberately shows the shaved sides of the scalp.
    "braided-mohawk",
    # The VP08 taper already includes a scalp layer.
    "curly-taper",
    # The MotionStudioArts curls include their own textured scalp shell.
    "spiral-curls",
    "coils",
    "kinky-puff",
    "mid-curly",
    "curly-bob",
    *hair_built.STYLE_IDS,
}

# Style id -> options, for the styles that differ from the default (no
# part, the whole scalp, baby hairs at the front and nape):
#   part:  "center", "left" or "right" (the doll's): a line of scalp from
#          the front hairline back toward the crown
#   cover: "top": only the top of the head (the sides are shaved);
#          "fade": the top, thinning out down the sides (a taper);
#          "strip": a strip down the middle (a mohawk)
#   babies: how many baby hairs (default 260); 0 for none
#   settle: False keeps the hair where it was made (cloth-like sculpts)
#   tie:   (meters back, meters up) from the head joint: where the hair is
#          gathered, so the cap's hairs run back to it (default: combed
#          out from the crown's whorl)
#   front_hairline: additional forehead scalp coverage in meters
#   tone:  the cap's gray; apply() sets it from the style's own strand
#          texture (tone()), so the cap is the same hair under the tint
ROOTS = {
    # Fill source scalp openings without compressing the original side locks.
    "face-frame": dict(settle=False, babies=0, tone=1.0, front_hairline=0.006),
    # Fill the source scalp opening without pulling the authored high pony locks.
    "high-bun-pony": dict(settle=False, babies=0, tone=1.0, tie=(0.07, 0.07)),
    # tied back: a ponytail's band, a low tail at the nape, slicked back
    "ponytail": dict(tie=(0.085, 0.045)),
    "low-pony": dict(part="center", tie=(0.07, -0.05)),
    "high-pony": dict(tie=(0.07, 0.07)),
    # parted styles, by their models' own parts
    "waves": dict(part="left"),
    "long-straight": dict(part="center"),
    "mid-straight": dict(part="center"),
    "mid-wavy": dict(part="left"),
    "sleek-side": dict(part="left"),
    "layered-long": dict(part="center"),
    "side-fringe": dict(part="right"),
    "rapunzel": dict(part="center"),
    "long-waves": dict(part="center"),
    "mermaid": dict(part="left"),
    "pigtails": dict(part="center"),
    "fishtail": dict(part="center"),
    "twin-tails": dict(part="center"),
    "slick-back": dict(babies=120, tie=(0.12, -0.03)),
    # the 2026 cuts
    "italian-bob": dict(part="center"),
    "collarbone-lob": dict(part="right"),
    "claw-clip": dict(tie=(0.08, 0.05)),
    "messy-top-bun": dict(tie=(0.03, 0.1)),
    "low-bun": dict(part="left", tie=(0.08, -0.05)),
    "slick-pony": dict(tie=(0.09, 0.02)),
    "half-up-pony": dict(part="center", tie=(0.08, 0.06)),
    "two-braids": dict(part="center", babies=180),
    "man-bun": dict(tie=(0.05, 0.08), babies=90),
    "curtains": dict(part="center", babies=90),
    "messy-fringe": dict(babies=90),
    "ivy-league": dict(part="left", babies=90),
    # a taper: the model's own texture fades the sides into skin, so the
    # cap stays on top
    "short-locs": dict(cover="fade", babies=0),
    # the slicked edges are the baby hairs: more of them
    "edges": dict(babies=520),
    # the undercut: hair on top only
    "shaved-sides": dict(cover="top", babies=0),
    "slick-undercut": dict(cover="fade", babies=0),
    "french-crop-fade": dict(cover="fade", babies=0),
    "mohawk": dict(cover="strip", babies=0),
    # a buzz cut: hair everywhere, just very short; a crisp edge
    "buzz": dict(babies=90),
    # sculpted volumes that hold their shape
    "afro": dict(settle=False),
    "puffs": dict(settle=False),
    "bantu-knots": dict(settle=False),
}


def _smooth(x):
    """Smoothstep of x clipped to 0..1."""
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def _texel_coords(size):
    """(t, phi) of every texel of the cap's texture (rows from the image's
    bottom, as Blender stores them)."""
    v, u = np.mgrid[0:size, 0:size]
    x = ((u + 0.5) / size - UV_OFFSET) / UV_SCALE - 0.5
    y = ((v + 0.5) / size - UV_OFFSET) / UV_SCALE - 0.5
    return np.hypot(x, y) / 0.48, np.arctan2(x, -y)


def _uv(t, phi):
    """Cap texture UV of scalp-map coordinates (t, phi), inside the padded disk."""
    u, v = 0.5 + 0.48 * t * np.sin(phi), 0.5 - 0.48 * t * np.cos(phi)
    return UV_OFFSET + u * UV_SCALE, UV_OFFSET + v * UV_SCALE


def _part_line(opts):
    """The part as (t, phi) points from the front hairline back toward the
    crown, or None."""
    part = opts.get("part")
    if part is None:
        return None
    # a center part runs down the middle of the forehead; a side part sits
    # over the outer corner of the eye (+phi is the doll's left)
    phi = {"center": np.pi, "left": np.radians(146), "right": -np.radians(146)}[part]
    return [(t, phi) for t in np.linspace(1.0, 0.3, 28)]


def _distance_to(scalp, t, phi, line):
    """Distance (meters, over the skin) from each texel to a polyline of
    (t, phi) points."""
    pts = scalp.texel_points(np.clip(t, 0, 1), phi).reshape(-1, 3)
    q = np.array([scalp.texel_points(np.array(a), np.array(b)) for a, b in line])
    best = np.full(len(pts), np.inf)
    for a, b in zip(q[:-1], q[1:]):
        ab = b - a
        k = np.clip(((pts - a) @ ab) / max(ab @ ab, 1e-12), 0, 1)
        best = np.minimum(best, np.linalg.norm(pts - (a + np.outer(k, ab)), axis=1))
    return best.reshape(np.shape(t))


def _babies(scalp, count, rng, size):
    """Baby hairs: short fine wisps rooted just inside the hairline, curling
    out over the skin past it, as alpha. Most at the forehead and temples,
    some at the nape; none round the ears. Returns a (size, size) mask."""
    mask = np.zeros((size, size), bool)
    if not count:
        return mask
    for k in range(count):
        # 70% along the front (temple to temple), the rest at the nape
        if k < count * 0.7:
            phi = np.radians(rng.uniform(118, 180)) * rng.choice((-1, 1))
        else:
            phi = np.radians(rng.uniform(0, 48)) * rng.choice((-1, 1))
        mt, mphi = scalp.metric(1.0, phi)
        mt, mphi = float(mt), float(mphi)
        # rooted 0 to 2.5 mm inside the hairline, 2 to 7 mm long (the nape's
        # a little longer), bending to one side as they go
        t = 1.0 - rng.uniform(0.0, 0.0025) / mt
        length = rng.uniform(0.002, 0.007) * (1.3 if abs(phi) < np.pi / 2 else 1.0)
        bend = rng.normal(0, 0.9)
        heading = rng.normal(0, 0.35)
        steps = max(4, int(length / 0.00015))
        for i in range(steps):
            s = i / steps
            a = heading + bend * s
            t += np.cos(a) * length / steps / mt
            phi += np.sin(a) * length / steps / mphi
            if t > T_MAX - 0.004:
                break
            u, v = _uv(t, phi)
            x, y = int(u * size), int(v * size)
            if 0 <= x < size and 0 <= y < size:
                mask[y, x] = True
    return mask


def _fibers(scalp, t, phi, opts, rng):
    """Per texel, 0 to 1: which hair it falls on. Hairs are streaks of value
    noise stretched along the way the hair is combed: out from the whorl
    at the crown (a little behind the top), or, for a tied style, back from
    the hairline toward its tie, so the cap reads as combed hair. Polar
    coordinates about the whorl's axis through the middle of the head: the
    angle from the axis (along the hair) and the angle round it (across)."""
    tie = opts.get("tie")
    c = scalp.centre
    head = np.asarray(scalp.ctx.JB["head"], float)
    # a tie: (meters back, meters up) from the head joint, as strands.build
    # takes it; the whorl sits on top, 3.5 cm back
    at = head + np.array([0.0, tie[0], tie[1]]) if tie else c + np.array([0.0, 0.035, 0.12])
    axis = (at - c) / np.linalg.norm(at - c)
    e1 = np.cross(axis, [1.0, 0.0, 0.0])
    if np.linalg.norm(e1) < 0.1:
        e1 = np.cross(axis, [0.0, 1.0, 0.0])
    e1 /= np.linalg.norm(e1)
    e2 = np.cross(axis, e1)
    d = scalp.texel_points(np.clip(t, 0, T_MAX), phi) - c
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    along = np.arccos(np.clip(d @ axis, -1, 1))
    across = np.arctan2(d @ e1, d @ e2)
    # streaks about 8 mm long and a third of a millimeter wide, plus finer
    # breakup; across wraps (the noise is drawn one column wider and the
    # last column copies the first)
    rows, cols = 40, 1700
    streak = hair_built._noise((rows, cols + 1), 1.0, rng)
    streak[:, -1] = streak[:, 0]
    fine = hair_built._noise((rows * 3, cols + 1), 1.0, rng)
    fine[:, -1] = fine[:, 0]
    i = np.clip(along / np.pi * (rows - 1), 0, rows - 1).astype(int)
    fi = np.clip(along / np.pi * (rows * 3 - 1), 0, rows * 3 - 1).astype(int)
    j = ((across + np.pi) / (2 * np.pi) * cols).astype(int)
    return 0.7 * streak[i, j] + 0.3 * fine[fi, j]


def texture(scalp, opts, size=1024, seed=31):
    """The cap's atlas (h, w, 4), gray (the client tints it): alpha is the
    hair's coverage, the gray its strand-by-strand shading."""
    rng = np.random.default_rng(seed)
    t, phi = _texel_coords(size)
    inside = t <= T_MAX
    # meters in from the hairline, over the skin (negative past it)
    h = (1 - t) * scalp.metric(np.clip(t, 0, 1), phi)[0]
    # the hairline wanders a little, hair by hair
    h = h + 0.0012 * (hair_built._noise((size, size), 9, rng) - 0.5)
    # it thins into skin over 6 mm at the forehead, wider at the nape
    a = np.degrees(np.abs(phi))
    h += opts.get("front_hairline", 0.0) * _smooth((75 - a) / 35)
    band = 0.006 + 0.004 * _smooth((90 - a) / 60)
    density = _smooth(h / band)
    cover = opts.get("cover")
    if cover == "top":
        # an undercut: hair from the crown to about two thirds of the way
        # down, clipped short below
        density = density * _smooth((0.62 - t) / 0.05)
    elif cover == "strip":
        # a mohawk: a strip down the middle, the sides shaved
        x = np.abs(scalp.texel_points(np.clip(t, 0, 1), phi)[..., 0] - scalp.centre[0])
        density = density * _smooth((0.03 - x) / 0.008)
    elif cover == "fade":
        # a taper: full on top, thinning out over the temples and nape
        density = density * _smooth((0.86 - t) / 0.22)
    fiber = _fibers(scalp, t, phi, opts, rng)
    alpha = (fiber < density * 1.02) & inside
    line = _part_line(opts)
    if line is not None:
        # a part: a millimeter of scalp, hairs thinning toward it
        d = _distance_to(scalp, t, phi, line)
        alpha &= fiber < _smooth((d - 0.0005) / 0.0025) * 1.02
    alpha |= _babies(scalp, opts.get("babies", 260), rng, size) & inside
    # the strands' own mean gray, so under the same tint and root-to-tip
    # shading (shade_strands) the cap reads as the same hair
    grey = np.clip(opts.get("tone", 0.8) * (0.8 + 0.4 * fiber), 0, 1)
    out = np.zeros((size, size, 4), np.float32)
    out[..., 0] = out[..., 1] = out[..., 2] = grey
    out[..., 3] = alpha
    return out


def tone(ob):
    """The mean gray of a hair object's strand textures where they are
    opaque (0.8 for untextured hair, or hair keeping original source
    textures whose runtime dye normalizes them to mean 1)."""
    greys = []
    for mat in ob.data.materials:
        if mat and mat.name.startswith("hair_original_"):
            continue
        nodes = mat.node_tree.nodes if mat and mat.node_tree else []
        for node in nodes:
            img = getattr(node, "image", None)
            if node.type != "TEX_IMAGE" or img is None or not img.size[0]:
                continue
            px = np.empty(img.size[0] * img.size[1] * 4, np.float32)
            img.pixels.foreach_get(px)
            px = px.reshape(-1, 4)
            solid = px[:, 3] > 0.5
            if solid.any():
                greys.append(float(px[solid, :3].mean()))
    return float(np.median(greys)) if greys else 0.8


def cap(ctx, scalp, style_id, opts):
    """The root cap for one style: a grid over the scalp from the crown to
    just past the hairline, skinned to the head like the skin under it."""
    # keep-filters for the partial covers (see ROOTS "cover")
    def top(t, phi):
        return t < 0.7

    def strip(t, phi):
        return abs(scalp.direction(t, phi)[0]) < 0.42

    keep = {"top": top, "strip": strip}.get(opts.get("cover"))
    ob, tris, barys = scalp.cap(
        f"Roots_{style_id}", RINGS, SEGMENTS, lambda t, phi: LIFT, t_max=T_MAX, atlas=(UV_OFFSET, UV_OFFSET, UV_SCALE), keep=keep
    )
    clear_of_skin(scalp, ob)
    img = hair_built.image(f"roots_{style_id}", texture(scalp, opts))
    ob.data.materials.append(proxies.textured(f"hair_{style_id}_roots_cap", img, alpha=True))
    weights, keys = hair_built.skin_mix(ctx, tris, barys)
    proxies.attach(ctx, ob, weights, keys)
    return ob


def clear_of_skin(scalp, ob, rounds=4):
    """Lifts the cap's vertices wherever a face between them dips under
    LIFT: the skull bulges between the rings at the back of the head, and
    a flat face across the bulge cuts into it (lens-shaped holes)."""
    me = ob.data
    co = np.array([v.co[:] for v in me.vertices])
    out = np.array([scalp.skin.nearest(p)[1] for p in co])
    polys = [list(p.vertices) for p in me.polygons]
    for _ in range(rounds):
        push = np.zeros(len(co))
        for f in polys:
            pts = co[f]
            # the face's middle and the middles of its edges
            for q in [pts.mean(axis=0), *((pts + np.roll(pts, -1, axis=0)) / 2)]:
                loc, normal, _, _ = scalp.skin.nearest(q)
                deficit = LIFT - (q - loc) @ normal
                if deficit > 0:
                    push[f] = np.maximum(push[f], deficit + 0.0001)
        if not push.any():
            break
        co = co + out * push[:, None]
    me.vertices.foreach_set("co", co.ravel())
    me.update()


def heights(scalp, ob):
    """A KD tree of the cap's vertices and each one's height off the skin."""
    co = np.array([v.co[:] for v in ob.data.vertices])
    tree = KDTree(len(co))
    for i, p in enumerate(co):
        tree.insert(p, i)
    tree.balance()
    h = np.array([(p - loc) @ n for p, (loc, n, _, _) in zip(co, (scalp.skin.nearest(p) for p in co))])
    return tree, h


def settle(scalp, ob, cap_heights):
    """Pulls the hair's innermost layer down onto the scalp (see the module
    docstring). Only over the scalp (above the hairline); the lengths that
    hang past it are left alone."""
    me = ob.data
    co = np.array([v.co[:] for v in me.vertices])
    n = len(co)
    d = np.zeros(n)
    nrm = np.zeros((n, 3))
    on = np.zeros(n)
    # the roots start just over the cap: its height where it is closest
    tree, cap_h = cap_heights
    floor = np.zeros(n)
    for k, p in enumerate(co):
        floor[k] = max(cap_h[i] for _, i, _ in tree.find_n(p, 3)) + ROOT_CLEAR
        loc, normal, _, _ = scalp.skin.nearest(p)
        nrm[k] = normal
        d[k] = (p - loc) @ normal
        t, _ = scalp.locate(p)
        on[k] = _smooth((1.04 - t) / 0.08)
    roots = (on > 0.5) & (d > -0.01) & (d < 0.05)
    if roots.sum() < 20:
        return 0.0
    # the inner layer's height: low, but not the odd vertex that dips in
    gap = float(np.percentile(d[roots], 6))
    shift = max(gap - float(np.median(floor[roots])), 0.0)
    # vertices within 6 mm of the inner layer move with it; past that the
    # pull fades out over the next 8 mm, so the outline keeps its shape
    w = 1 - _smooth((d - gap - 0.006) / 0.008)
    d1 = d - shift * w
    # and nothing stays under (or in) the cap: what lies lower is lifted
    # onto the root height, softly, so layers keep their order
    s = 0.0008
    d2 = floor + s * np.logaddexp(0, (d1 - floor) / s)
    move = d - d2
    offset = -nrm * (move * on)[:, None]
    flat = offset.ravel()
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks:
            cur = np.empty(n * 3)
            kb.data.foreach_get("co", cur)
            kb.data.foreach_set("co", cur + flat)
    cur = np.empty(n * 3)
    me.vertices.foreach_get("co", cur)
    me.vertices.foreach_set("co", cur + flat)
    me.update()
    return shift


def apply(ctx, ob, style_id, scalp=None):
    """Settles a built Hair_<id> object's roots and joins its root cap.
    Returns the object (with the cap joined in) and the settle shift."""
    if style_id in SKIP:
        return ob, 0.0
    scalp = scalp or hair_built.Scalp(ctx)
    opts = {"tone": tone(ob)} | ROOTS.get(style_id, {})
    roots = cap(ctx, scalp, style_id, opts)
    shift = settle(scalp, ob, heights(scalp, roots)) if opts.get("settle", True) else 0.0
    name = ob.name
    joined = hair_built._join(ob, roots)
    joined.name = joined.data.name = name
    return joined, shift
