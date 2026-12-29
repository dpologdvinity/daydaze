"""Mesh eyelash styles for the Daydaze doll, from MakeHuman's CC0 packs.

Each style is a MakeHuman proxy made for the base mesh, so it is fitted to the
shaped body like any garment (proxies.build) and follows the face sliders
through the same shape keys (eye size, lid shape, blink). It is then bound
rigidly to the head, as the painted lash card on the body is.

Two kinds of source:
  * the five mindfront packs (eyelashes01_cc0.zip): every strand is real
    geometry, untextured; the client tints them with the mascara color.
  * MakeHuman's own textured cards (makehuman_system_assets_cc0.zip): a PNG
    with alpha on a thin strip; the client keeps the texture, tinted.

Exported as lashes-<style>[-m].glb (see build_doll.py and
scripts/optimize-doll.sh). The zips live in git-ignored local-assets/ (the
originals are archived on the `original-assets` branch); ensure_assets()
unpacks only the proxy, mesh and texture files into .cache/mhassets/eyelashes.
"""

import math
import zipfile
from pathlib import Path

import bmesh
from mathutils.bvhtree import BVHTree
import numpy as np
import bpy

import proxies

REPO = Path(__file__).resolve().parents[3]
# local-assets/ is git-ignored, so a worktree finds it in the main checkout
PACKS = next(
    (d for d in (REPO, *REPO.parents) if (d / "local-assets" / "makehuman").is_dir()), REPO
) / "local-assets" / "makehuman"
# style id -> (zip, proxy folder). Ids match LASHES in src/game/avatar/look.ts.
STYLES = {
    "mh-natural": ("eyelashes01_cc0.zip", "mindfront_eyelashes_01"),
    "mh-thick": ("eyelashes01_cc0.zip", "mindfront_eyelashes_03"),
    "mh-wispy": ("eyelashes01_cc0.zip", "mindfront_eyelashes_04"),
    "mh-default": ("makehuman_system_assets_cc0.zip", "eyelashes01"),
    "mh-default-2": ("makehuman_system_assets_cc0.zip", "eyelashes04"),
}
WANTED = (".mhclo", ".obj", ".png")
# The packs are scaled for MakeHuman's realistic eyes; on our stylized doll
# they read as stubble, so each strand is rebuilt at doll scale (scale_strands).
ROOT_WIDTH = 1.3  # the pack's cross-section at a strand's root...
TIP_WIDTH = 0.2  # ...tapering to nearly a point
WOMEN_STRETCH = 1.2  # strand length over the pack's
MEN_STRETCH = 1.0
# length along the lid, inner corner to outer corner (0 to 1): short at the
# inner corner, full over the outer third, a little shorter at the very end
LENGTH_AT = (0.0, 0.67, 0.9, 1.0)
LENGTH_PROFILE = (0.75, 1.0, 1.0, 0.9)
LENGTH_JITTER = 0.2  # +-, per strand
CLUMP = 0.3  # share of the way each tip moves to its clump's mean tip
# styles that get a second, jittered copy of every strand; natural and wispy
# keep the source count
DOUBLED = {"mh-thick"}
# Each strand's root sits on the lid margin (where the lid skin meets the
# eyeball, found by ray casts in lid_margin), sunk a little into the lid
ROOT_IN = 0.0004  # m toward the eye's center
# in a front view no strand point may hang lower than this under the margin
BELOW_MARGIN = 0.0003  # m
# strands this far inward of the eye's center are dropped: the lid margin
# there turns down into the tear duct and short corner strands only read as
# specks across the eye
INNER_CULL = 0.0100  # m
INNER_LOW = 0.0022  # m: or where the margin there sits this far below the eye's center
FAN_X = 0.18  # outward drift of a tip, as a share of the strand's length
FAN_SPAN = 0.012  # m from the eye's center at which the drift is full


def ensure_assets():
    """Unpacks every style's proxy files (never anything else in a zip)."""
    for zip_name, folder in set(STYLES.values()):
        dest = Path(proxies.ASSETS) / "eyelashes" / folder
        if (dest / f"{folder}.mhclo").exists():
            continue
        dest.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(PACKS / zip_name) as zf:
            for member in zf.namelist():
                path = Path(member)
                if len(path.parts) == 3 and path.parts[1] == folder and path.suffix in WANTED:
                    (dest / path.name).write_bytes(zf.read(member))


def lash_material(name, folder):
    """Dark strand material; the textured cards keep their PNG with alpha."""
    png = Path(proxies.ASSETS) / "eyelashes" / folder / f"{folder}.png"
    if png.exists():
        return proxies.textured(name, bpy.data.images.load(str(png)), alpha=True)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.0033, 0.0024, 0.0024, 1)
    return mat


def components(bm):
    """Connected pieces of the mesh (each strand, and any lid strip), as
    lists of faces."""
    seen, pieces = set(), []
    for start in bm.faces:
        if start.index in seen:
            continue
        seen.add(start.index)
        stack, piece = [start], []
        while stack:
            face = stack.pop()
            piece.append(face)
            for vert in face.verts:
                for other in vert.link_faces:
                    if other.index not in seen:
                        seen.add(other.index)
                        stack.append(other)
        pieces.append(piece)
    return pieces


def drop_lower(ob, ctx):
    """Removes the strand packs' lower lashes and lid strip. They hang off
    the lid once fitted, so the strand styles are upper lashes only (the
    painted lower-lash choice stays). Each piece (strand or strip) is told
    apart by its height above its own eye's center: the upper and lower rows
    form two clusters, and the biggest gap between pieces' heights splits
    them, whatever the body's eye height or lash droop (a fixed height cut
    clipped the man's lower upper-lash strands)."""
    centers = [ctx.JB["lEye"], ctx.JB["rEye"]]
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    pieces = components(bm)
    heights = []
    for piece in pieces:
        mid = np.mean([f.calc_center_median() for f in piece], axis=0)
        eye = min(centers, key=lambda c: abs(c[0] - mid[0]))
        heights.append(mid[2] - eye[2])
    order = np.sort(heights)
    gap = int(np.argmax(np.diff(order)))
    cut = (order[gap] + order[gap + 1]) / 2
    print(f"lash pieces {len(pieces)}, cut {cut * 1000:.1f} mm, gap {np.ptp(order[gap:gap + 2]) * 1000:.1f} mm", flush=True)
    low = [f for piece, h in zip(pieces, heights) if h < cut for f in piece]
    bmesh.ops.delete(bm, geom=low, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def lid_margin(bvh, center, radius, x):
    """Where the upper lid really meets the eyeball at this x: scans straight
    down the front (a ray along +y) for the highest z where the eyeball shows
    before the skin does, then returns (y, z) of that margin, or None. The
    lash helper line sits lower than the man's real lid, so a root snapped to
    it lands over the iris."""
    dx = x - center[0]
    for z in np.arange(center[2] + 0.014, center[2] - 0.010, -0.0002):
        dz = z - center[2]
        rest = radius**2 - dx**2 - dz**2
        if rest <= 0:
            continue
        sphere = center[1] - math.sqrt(rest)
        hit = bvh.ray_cast((x, -0.5, z), (0.0, 1.0, 0.0))
        if hit[0] is None or hit[0].y > sphere - 0.0002:
            above = bvh.ray_cast((x, -0.5, z + 0.0004), (0.0, 1.0, 0.0))
            return (above[0].y if above[0] is not None else sphere), z
    return None


def strand_pieces(faces, count):
    """Vertex index arrays of each connected strand (union-find over faces)."""
    parent = list(range(count))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    for face in faces:
        for v in face[1:]:
            parent[find(v)] = find(face[0])
    groups = {}
    for v in range(count):
        groups.setdefault(find(v), []).append(v)
    return [np.array(g) for g in groups.values() if len(g) > 1]


def margin_profile(skin, eye, radius, outward):
    """The lid margin's z along an eye, as (x distances outward from the eye's
    center, z): every 0.25 mm wherever the eyeball shows. Beyond its ends the
    limit is held at the end value (see margin_limit)."""
    xs, zs = [], []
    for d in np.arange(-0.013, 0.019, 0.00025):
        m = lid_margin(skin, eye, radius, eye[0] + outward * d)
        if m is not None:
            xs.append(d)
            zs.append(m[1])
    return np.array(xs), np.array(zs)


def margin_limit(profile, outward, eye, x):
    """Lowest z a strand point at world x may have: the margin there less 0.3 mm."""
    xs, zs = profile
    return float(np.interp(outward * (x - eye[0]), xs, zs)) - BELOW_MARGIN


def strand_points(p, spec):
    """A pack strand's points `p` (any shape key's copy of the base mesh) mapped
    onto this strand's new curve: a quadratic Bezier that leaves the lid margin
    along the eyeball normal, then bends up and outward. The pack's own
    cross-section is kept, scaled 1.3x at the root down to 0.2x at the tip."""
    root, axis, length = spec["root0"], spec["axis0"], spec["length0"]
    rel = p - root
    t = np.clip(rel @ axis / length, 0.0, 1.0)
    lateral = rel - np.outer(rel @ axis, axis)
    # the pack axis's own side/binormal basis, right-handed with the axis
    s0 = np.cross(axis, [0.0, 0.0, 1.0])
    s0 /= np.linalg.norm(s0)
    b0 = np.cross(axis, s0)
    la, lb = lateral @ s0, lateral @ b0
    p0, p1, p2 = spec["p0"], spec["p1"], spec["p2"]
    u = t[:, None]
    # (quadratic Bezier plus a tip pull toward the clump, growing with u^2)
    centre = (1 - u) ** 2 * p0 + 2 * u * (1 - u) * p1 + u**2 * p2 + u**2 * spec["pull"]
    tangent = 2 * (1 - u) * (p1 - p0) + 2 * u * (p2 - p1) + 2 * u * spec["pull"]
    tangent /= np.linalg.norm(tangent, axis=1)[:, None]
    side = np.cross(tangent, [0.0, 0.0, 1.0])
    side /= np.linalg.norm(side, axis=1)[:, None]
    normal = np.cross(tangent, side)
    width = ROOT_WIDTH + (TIP_WIDTH - ROOT_WIDTH) * t
    out = centre + width[:, None] * (la[:, None] * side + lb[:, None] * normal)
    if spec["slide"] is not None:
        # a thick style's second copy: a few degrees about a lid-parallel
        # axis through the root, and a slide along the lid
        ang = math.radians(6) * spec["slide"][0]
        q = out - p0
        out = p0 + q * math.cos(ang) + np.cross([0.0, 1.0, 0.0], q) * math.sin(ang)
        out = out + np.array([spec["outward"] * 0.0004 * spec["slide"][1], 0.0, 0.0])
    return out


def make_spec(root0, axis0, length0, target, eye, outward, size, rise, fan, slide):
    """One strand's curve: it leaves `target` (a point on the lid margin) along
    the eyeball's outward normal there, raised by `rise` radians about the lid
    tangent, and ends 0.6 of its length above and 0.4 forward of the root."""
    normal = (target - eye) / np.linalg.norm(target - eye)
    side = np.cross(normal, [0.0, 0.0, 1.0])
    side /= max(np.linalg.norm(side), 1e-9)
    start = normal * math.cos(rise) + np.cross(side, normal) * math.sin(rise)
    flat = np.array([normal[0], normal[1], 0.0])
    flat /= max(np.linalg.norm(flat), 1e-9)
    tip = target + size * (0.4 * flat + 0.6 * np.array([0.0, 0.0, 1.0]) + np.array([outward * FAN_X * fan, 0.0, 0.0]))
    return {
        "root0": root0, "axis0": axis0, "length0": length0, "outward": outward,
        "p0": target, "p1": target + 0.45 * size * start, "p2": tip,
        "pull": np.zeros(3), "slide": slide,
    }


def violation(pts, spec, profile, eye):
    """How far (m) the lowest offender sits under the front-view margin limit; <= 0 passes."""
    out = spec["outward"]
    limit = np.array([margin_limit(profile, out, eye, x) for x in pts[:, 0]])
    return float((limit - pts[:, 2]).max())


def scale_strands(ob, ctx, double, style=None):
    """Rebuilds the strands as fine lashes that hug the eye. Each strand keeps
    the pack's cross-section but follows a new curve from the lid margin (see
    make_spec): shortest at the inner corner, longest over the outer third,
    with per-strand length jitter, tips pulled together in clusters of 3 to 5,
    and (for `double`) a second jittered copy (`style` is only informational). In a front view no strand point
    may sit more than BELOW_MARGIN under the lid margin at its x (it would
    cover the iris): offenders are raised, then shortened, and the build fails
    if one still does. The shape keys go through the same mapping."""
    male = ctx.SUFFIX == "-m"
    me = ob.data
    base = np.array([v.co[:] for v in me.vertices])
    keys = {}
    if me.shape_keys:
        for kb in me.shape_keys.key_blocks[1:]:
            keys[kb.name] = np.array([d.co[:] for d in kb.data])
    faces = [tuple(p.vertices) for p in me.polygons]
    centers = np.array([ctx.JB["lEye"], ctx.JB["rEye"]])
    by_first = {}
    for f in faces:
        by_first.setdefault(f[0], []).append(f)
    rng = np.random.default_rng(7)
    # each eye's lid line (inner to outer), as a dense polyline, and the span
    # of its outward distance from the eye's center
    lids, spans, profiles = [], [], []
    skin = BVHTree.FromPolygons(
        [tuple(v) for v in ctx.PB], [tuple(f) for f in ctx.FACES["body"]]
    )
    for i, side in enumerate(("l", "r")):
        line = np.asarray(ctx.lid_line(f"helper-{side}-eyelashes-2", True))
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        along = np.linspace(0, arc[-1], 400)
        lids.append(np.stack([np.interp(along, arc, line[:, k]) for k in range(3)], axis=1))
        outward = 1.0 if centers[i][0] > 0 else -1.0
        spans.append((outward * (line[0][0] - centers[i][0]), outward * (line[-1][0] - centers[i][0])))
        radius = ctx.EYE["lEye" if i == 0 else "rEye"][1]
        profiles.append(margin_profile(skin, centers[i], radius, outward))
    # the men's doll gets the pack's own length; the women's a longer lash
    stretch = MEN_STRETCH if male else WOMEN_STRETCH
    strands = []  # (eye index, spec list) in the pack's order
    dropped = 0
    for n, piece in enumerate(strand_pieces(faces, len(base))):
        pts = base[piece]
        i = int(np.argmin(np.abs(centers[:, 0] - pts[:, 0].mean())))
        eye = centers[i]
        outward = 1.0 if eye[0] > 0 else -1.0
        dist = np.linalg.norm(pts - eye, axis=1)
        root0, tip0 = pts[dist.argmin()], pts[dist.argmax()]
        length0 = max(np.linalg.norm(tip0 - root0), 1e-6)
        axis0 = (tip0 - root0) / length0
        # the root's place on the lid, matched by x (nearest-point matching
        # left a bare gap over the apex where the pack's roots sit off the line)
        lid = lids[i]
        x_root = lid[np.abs(lid[:, 0] - root0[0]).argmin()][0]
        sphere_r = ctx.EYE["lEye" if i == 0 else "rEye"][1]
        margin = lid_margin(skin, eye, sphere_r, x_root)
        # past the outer corner no eyeball shows: slide back along the lid to
        # the last x that has a margin, so outer strands tuft at the corner
        for _ in range(16):
            if margin is not None or outward * (x_root - eye[0]) < 0:
                break
            x_root -= outward * 0.0003
            margin = lid_margin(skin, eye, sphere_r, x_root)
        d = outward * (x_root - eye[0])
        # the inner corner turns down into the tear duct: a strand there would
        # hang across the eye (and the men's low corner strands read as specks)
        if margin is None or (d < 0 and (d < -INNER_CULL or margin[1] - eye[2] < -INNER_LOW)):
            dropped += 1
            continue
        if male and n % 4 == 3:
            continue  # men: every fourth strand goes, a lighter fringe
        target0 = np.array([x_root, margin[0] + ROOT_IN, margin[1]])
        inner, outer = spans[i]
        u = float(np.clip((d - inner) / (outer - inner), 0.0, 1.0))
        profile = np.interp(u, LENGTH_AT, LENGTH_PROFILE)
        fan = float(np.clip(d / FAN_SPAN, -0.5, 1.0))
        copies = [None, rng.uniform(-1, 1, 3)] if double else [None]
        specs = []
        for slide in copies:
            size = length0 * stretch * profile * (1 + LENGTH_JITTER * rng.uniform(-1, 1))
            rise = 0.0
            target = target0
            spec = make_spec(root0, axis0, length0, target, eye, outward, size, rise, fan, slide)
            # raise, then shorten, until nothing hangs below the margin
            for step in range(80):
                if violation(strand_points(pts, spec), spec, profiles[i], eye) <= 0:
                    break
                if step < 20:
                    rise += math.radians(3)
                else:
                    # still low (a steep corner): sink the root further into
                    # the lid and shorten
                    target = target + np.array([0.0, 0.0, 0.0001])
                    size *= 0.97
                spec = make_spec(root0, axis0, length0, target, eye, outward, size, rise, fan, slide)
            else:
                raise RuntimeError(f"lash strand {n} still hangs below the lid margin by {1000 * violation(strand_points(pts, spec), spec, profiles[i], eye):.2f} mm (d {1000 * d:.1f} mm, size {1000 * size:.1f}, rise {math.degrees(rise):.0f})")
            spec.update(piece=piece, eye=i, size=size, rise=rise, fan=fan)
            specs.append(spec)
        strands.append((i, x_root, specs))
    # clumps: neighbours along each lid in groups of 3 to 5 pull their tips
    # 30% toward the group's mean tip
    cluster_rng = np.random.default_rng(23)
    for i in (0, 1):
        row = sorted((s for s in strands if s[0] == i), key=lambda s: s[1])
        at = 0
        while at < len(row):
            group = row[at : at + int(cluster_rng.integers(3, 6))]
            at += len(group)
            mean = np.mean([s[2][0]["p2"] for s in group], axis=0)
            for _, _, specs in group:
                for spec in specs:
                    pull = CLUMP * (mean - spec["p2"])
                    pts = base[spec["piece"]]
                    for scale in (1.0, 0.5, 0.0):
                        spec["pull"] = pull * scale
                        if violation(strand_points(pts, spec), spec, profiles[i], centers[i]) <= 0:
                            break
    out_v, out_f = [], []
    out_k = {k: [] for k in keys}
    for i, _, specs in strands:
        for spec in specs:
            piece = spec["piece"]
            index = {v: len(out_v) + j for j, v in enumerate(piece)}
            pts = strand_points(base[piece], spec)
            # the hard rule, checked on the final geometry
            if violation(pts, spec, profiles[i], centers[i]) > 0:
                raise RuntimeError("lash strand hangs below the lid margin")
            out_v.extend(pts)
            for k in keys:
                out_k[k].extend(strand_points(keys[k][piece], spec))
            out_f.extend(tuple(index[v] for v in f) for v in piece for f in by_first.get(v, []))
    print(f"strands dropped at the inner corner: {dropped}; kept {len(out_v)} points", flush=True)
    mesh = bpy.data.meshes.new(me.name)
    mesh.from_pydata([tuple(v) for v in out_v], [], out_f)
    for p in mesh.polygons:
        p.use_smooth = True
    for mat in me.materials:
        mesh.materials.append(mat)
    ob.data = mesh
    bpy.data.meshes.remove(me)
    ob.shape_key_add(name="Basis")
    for name, coords in out_k.items():
        sk = ob.shape_key_add(name=name, from_mix=False)
        sk.slider_min = -1
        sk.value = 0
        sk.data.foreach_set("co", np.array(coords).ravel())


def build(ctx):
    """Every style, fitted and bound to the head (the face keys stay)."""
    ensure_assets()
    for style, (_zip, folder) in STYLES.items():
        ob = proxies.build(
            ctx, f"Lashes_{style}", f"eyelashes/{folder}/{folder}.mhclo", lash_material("lash", folder)
        )
        if folder.startswith("mindfront"):
            drop_lower(ob, ctx)
            scale_strands(ob, ctx, style in DOUBLED, style)
        for group in list(ob.vertex_groups):
            ob.vertex_groups.remove(group)
        head = ob.vertex_groups.new(name=ctx.HEAD)
        head.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
        print(f"lashes {style}: {len(ob.data.polygons)} faces", flush=True)
        yield ob
