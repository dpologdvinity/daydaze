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
LENGTHEN = 1.4  # along the strand, from its root
WIDEN = 2.4  # cross-section at the root, tapering to 1x at the tip
CURL = 0.28  # tip lift (fraction of length) up and outward, quadratic in t
# styles that get a second, jittered copy of every strand (denser than the
# painted card); natural and wispy keep the source count
DOUBLED = {"mh-thick"}
# long and dramatic fused into a solid block at full width and ran past the
# eye corner: they are thinner, feathered in length and angle, and stop at
# the outer corner (tapering over the last few strands)
# (none ship now: long and dramatic are parked in follow-up #1678)
SOFT: set[str] = set()
SOFT_WIDEN = 1.5
SOFT_LENGTH_JITTER = 0.25  # +-, per strand
SOFT_TILT = math.radians(4)  # +-, per strand
CORNER_CULL = 0.001  # m past the outer corner a root may sit
CORNER_FADE = 0.004  # m from the corner over which length falls to 60%
CORNER_REACH = 0.0015  # m a tip may reach past the corner (tanh-limited)
# Each strand's root is snapped onto the lid margin (where the lid skin meets
# the eyeball, found by ray casts in lid_margin) and sunk a little into the
# lid, so no skin shows under it
ROOT_IN = 0.0004  # m toward the eye's center
ROOT_DOWN = 0.0  # m down: the root sits on the margin, ROOT_IN sinks it into the lid
# Real lashes leave the lid margin along the eyeball's outward normal, tilted
# up by about 35 degrees, and fan outward toward the outer corner.
TILT = math.radians(36)
TILT_JITTER = math.radians(2.5)  # +-, per strand
SPIN_JITTER = math.radians(7)  # +-, about the normal, per strand
# strands this far inward of the eye's center are dropped: the lid margin
# there turns down into the tear duct and the pack's short corner strands
# only read as specks across the eye
INNER_CULL = 0.0100  # m
INNER_LOW = 0.0022  # m: or where the margin there sits this far below the eye's center
MIN_RISE = 0.42  # least upward share of a strand's axis (about 25 degrees)
FAN = 0.55  # outward share of the axis at 12 mm from the eye's center
FAN_SPAN = 0.012  # m along x over which the fan reaches FAN
# per-style overrides: natural is shorter, swings up less and curls its tips
# out along the lid, so its top edge is feathered rather than a comb
TUNE = {"mh-natural": {"stretch": 1.15, "tilt": math.radians(35), "curl_out": 0.9, "curl_up": 0.45}}
SECOND_COPY_KEEP = 0.5  # share of a soft style's second copy that is kept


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


def reshape(points, root, axis, length, outward, stretch=LENGTHEN, widen=WIDEN, curl=(0.4, 1.0)):
    """One strand's points lengthened, widened toward the root and curled."""
    rel = points - root
    t = rel @ axis / length
    lateral = rel - np.outer(t * length, axis)
    width = 1 + (widen - 1) * (1 - np.clip(t, 0, 1))
    out = root + np.outer(t * length * stretch, axis) + lateral * width[:, None]
    # bend the tip up and outward around the lid axis
    lift = np.array([outward * curl[0], 0.0, curl[1]])
    lift /= np.linalg.norm(lift)
    return out + np.outer(CURL * length * np.clip(t, 0, 1.2) ** 2, lift)


def lash_axis(root, eye, outward, tilt, rng):
    """Unit direction a strand leaves the lid margin at `root`: the eyeball's
    outward normal there, tilted up by `tilt` (with a little per-strand
    jitter), then fanned toward the outer corner by how far along x it sits."""
    normal = (root - eye) / np.linalg.norm(root - eye)
    side = np.cross(normal, [0.0, 0.0, 1.0])
    side /= max(np.linalg.norm(side), 1e-9)
    up = tilt + TILT_JITTER * rng.uniform(-1, 1)
    axis = normal * math.cos(up) + np.cross(side, normal) * math.sin(up)
    along = np.clip(outward * (root[0] - eye[0]) / FAN_SPAN, -1.0, 1.0)
    axis = axis + np.array([outward, 0.0, 0.0]) * FAN * along
    # near the inner corner the lid margin faces down, so the tilted normal
    # still points below the horizon; never let a strand hang across the eye
    axis[2] = max(axis[2], MIN_RISE * np.linalg.norm(axis))
    axis /= np.linalg.norm(axis)
    spin = SPIN_JITTER * rng.uniform(-1, 1)
    return axis * math.cos(spin) + np.cross(normal, axis) * math.sin(spin)


def rotate_between(a, b):
    """Rotation matrix taking unit vector a onto unit vector b."""
    v = np.cross(a, b)
    c = float(a @ b)
    if c < -0.999999:
        raise ValueError("strand axis flips")
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def scale_strands(ob, ctx, double, soft=False, style=None):
    """Rebuilds the strands at doll scale: longer, fatter at the root, curled,
    and (for `double`) with a second copy jittered along the lid and in angle.
    The shape keys go through the same reshape, so the strands still follow
    the face sliders."""
    tune = TUNE.get(style, {})
    tilt_angle = tune.get("tilt", TILT)
    axis_rng = np.random.default_rng(13)
    curl = (tune.get("curl_out", 0.4), tune.get("curl_up", 1.0))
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
    # a separate stream, so the other styles' jitter stays as it was
    soft_rng = np.random.default_rng(11)
    # each eye's outer corner (the lid line runs inner to outer), as distance
    # along the outward x axis
    corners = []
    lids = []
    for side in ("l", "r"):
        line = np.asarray(ctx.lid_line(f"helper-{side}-eyelashes-2", True))
        corners.append(abs(line[-1][0]))
        # a dense polyline, so the nearest sample is the nearest lid point
        arc = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        along = np.linspace(0, arc[-1], 400)
        lids.append(np.stack([np.interp(along, arc, line[:, i]) for i in range(3)], axis=1))
    skin = BVHTree.FromPolygons(
        [tuple(v) for v in ctx.PB], [tuple(f) for f in ctx.FACES["body"]]
    )
    out_v, out_f = [], []
    out_k = {k: [] for k in keys}
    dropped = 0
    for piece in strand_pieces(faces, len(base)):
        pts = base[piece]
        eye = centers[np.argmin(np.abs(centers[:, 0] - pts[:, 0].mean()))]
        dist = np.linalg.norm(pts - eye, axis=1)
        root, tip = pts[dist.argmin()], pts[dist.argmax()]
        length = max(np.linalg.norm(tip - root), 1e-6)
        axis = (tip - root) / length
        outward = 1.0 if eye[0] > 0 else -1.0
        # where this strand's root belongs: on its eye's upper lid edge
        lid = lids[0 if eye[0] > 0 else 1]
        # (matched by x, not by 3D distance: nearest-point matching left a
        # bare gap over the apex where the pack's roots sit off the helper line)
        edge = lid[np.abs(lid[:, 0] - root[0]).argmin()]
        eye_index = 0 if eye[0] > 0 else 1
        sphere_r = ctx.EYE["lEye" if eye_index == 0 else "rEye"][1]
        x_root = edge[0]
        margin = lid_margin(skin, eye, sphere_r, x_root)
        # past the outer corner no eyeball shows: the root slides back along
        # the lid to the last x that has a margin, so the outer strands tuft
        # at the corner instead of hanging in front of the skin
        for _ in range(16):
            if margin is not None or outward * (x_root - eye[0]) < 0:
                break
            x_root -= outward * 0.0003
            margin = lid_margin(skin, eye, sphere_r, x_root)
        inner = outward * (edge[0] - eye[0]) < 0
        if margin is None or (inner and (outward * (edge[0] - eye[0]) < -INNER_CULL or margin[1] - eye[2] < -INNER_LOW)):
            # the inner corner: the lid margin turns down into the tear duct
            # and a strand there would hang across the eye, so it is dropped
            dropped += 1
            continue
        # the true lid margin, sunk a hair into the lid
        snap = np.array([x_root, margin[0] + ROOT_IN, margin[1] - ROOT_DOWN]) - root
        stretch, widen, tilt = tune.get("stretch", LENGTHEN), WIDEN, None
        if soft:
            corner = corners[0 if eye[0] > 0 else 1]
            dist = corner - abs(root[0])
            if dist < -CORNER_CULL:
                continue
            fade = 0.6 + 0.4 * min(max(dist, 0.0) / CORNER_FADE, 1.0)
            widen = SOFT_WIDEN
        copies = [None, rng.uniform(-1, 1, 3)] if double else [None]
        for jitter in copies:
            if soft and jitter is not None and soft_rng.uniform() > SECOND_COPY_KEEP:
                continue
            if soft:
                stretch = LENGTHEN * fade * (1 + SOFT_LENGTH_JITTER * soft_rng.uniform(-1, 1))
                tilt = soft_rng.normal(size=3)
                tilt = tilt / np.linalg.norm(tilt) * SOFT_TILT * soft_rng.uniform(-1, 1)

            def shape(p, jitter=jitter, stretch=stretch, tilt=tilt):
                q = reshape(p, root, axis, length, outward, stretch, widen, curl)
                if tilt is not None:
                    # a few degrees about a random axis through the root
                    ang = np.linalg.norm(tilt)
                    k = tilt / max(ang, 1e-9)
                    rel = q - root
                    q = root + rel * math.cos(ang) + np.cross(k, rel) * math.sin(ang) + np.outer(rel @ k, k) * (1 - math.cos(ang))
                if jitter is None:
                    return q
                # a few degrees about a lid-parallel axis, and a slide along it
                ang = math.radians(6) * jitter[0]
                spin = np.array([0.0, 1.0, 0.0])
                rel = q - root
                q = root + rel * math.cos(ang) + np.cross(spin, rel) * math.sin(ang)
                return q + np.array([outward * 0.0004 * jitter[1], 0.0, 0.0])

            # a strand that would reach past the corner is shortened (kept
            # straight, so it tapers instead of piling up at a flat edge)
            shrink = 1.0
            if soft:
                reach = (outward * shape(pts)[:, 0]).max() - outward * root[0]
                room = corner + CORNER_REACH - outward * root[0]
                shrink = min(1.0, max(room, 0.0) / max(reach, 1e-9))

            # swing the whole strand so its base leaves the margin along the
            # lash axis (rotating about the root, so the pack's own shape stays)
            target = root + snap
            spin = rotate_between(axis, lash_axis(target, eye, outward, tilt_angle, axis_rng))

            def place(p, shape=shape, shrink=shrink, spin=spin):
                q = shape(p)
                return root + (spin @ (q - root).T).T * shrink + snap

            index = {v: len(out_v) + i for i, v in enumerate(piece)}
            out_v.extend(place(pts))
            for k in keys:
                out_k[k].extend(place(keys[k][piece]))
            out_f.extend(tuple(index[v] for v in f) for v in piece for f in by_first.get(v, []))
    print(f"strands past the lid corners dropped: {dropped}", flush=True)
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
            scale_strands(ob, ctx, style in DOUBLED, style in SOFT, style)
        for group in list(ob.vertex_groups):
            ob.vertex_groups.remove(group)
        head = ob.vertex_groups.new(name=ctx.HEAD)
        head.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
        print(f"lashes {style}: {len(ob.data.polygons)} faces", flush=True)
        yield ob
