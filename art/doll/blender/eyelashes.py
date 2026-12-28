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
    "mh-long": ("eyelashes01_cc0.zip", "mindfront_eyelashes_02"),
    "mh-thick": ("eyelashes01_cc0.zip", "mindfront_eyelashes_03"),
    "mh-wispy": ("eyelashes01_cc0.zip", "mindfront_eyelashes_04"),
    "mh-dramatic": ("eyelashes01_cc0.zip", "mindfront_eyelashes_05"),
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
DOUBLED = {"mh-long", "mh-thick", "mh-dramatic"}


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


def reshape(points, root, axis, length, outward):
    """One strand's points lengthened, widened toward the root and curled."""
    rel = points - root
    t = rel @ axis / length
    lateral = rel - np.outer(t * length, axis)
    width = 1 + (WIDEN - 1) * (1 - np.clip(t, 0, 1))
    out = root + np.outer(t * length * LENGTHEN, axis) + lateral * width[:, None]
    # bend the tip up and outward around the lid axis
    lift = np.array([outward * 0.4, 0.0, 1.0])
    lift /= np.linalg.norm(lift)
    return out + np.outer(CURL * length * np.clip(t, 0, 1.2) ** 2, lift)


def scale_strands(ob, ctx, double):
    """Rebuilds the strands at doll scale: longer, fatter at the root, curled,
    and (for `double`) with a second copy jittered along the lid and in angle.
    The shape keys go through the same reshape, so the strands still follow
    the face sliders."""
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
    out_v, out_f = [], []
    out_k = {k: [] for k in keys}
    for piece in strand_pieces(faces, len(base)):
        pts = base[piece]
        eye = centers[np.argmin(np.abs(centers[:, 0] - pts[:, 0].mean()))]
        dist = np.linalg.norm(pts - eye, axis=1)
        root, tip = pts[dist.argmin()], pts[dist.argmax()]
        length = max(np.linalg.norm(tip - root), 1e-6)
        axis = (tip - root) / length
        outward = 1.0 if eye[0] > 0 else -1.0
        copies = [None, rng.uniform(-1, 1, 3)] if double else [None]
        for jitter in copies:
            def place(p, jitter=jitter):
                q = reshape(p, root, axis, length, outward)
                if jitter is None:
                    return q
                # a few degrees about a lid-parallel axis, and a slide along it
                ang = math.radians(6) * jitter[0]
                spin = np.array([0.0, 1.0, 0.0])
                rel = q - root
                q = root + rel * math.cos(ang) + np.cross(spin, rel) * math.sin(ang)
                return q + np.array([outward * 0.0004 * jitter[1], 0.0, 0.0])

            index = {v: len(out_v) + i for i, v in enumerate(piece)}
            out_v.extend(place(pts))
            for k in keys:
                out_k[k].extend(place(keys[k][piece]))
            out_f.extend(tuple(index[v] for v in f) for v in piece for f in by_first.get(v, []))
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
            scale_strands(ob, ctx, style in DOUBLED)
        for group in list(ob.vertex_groups):
            ob.vertex_groups.remove(group)
        head = ob.vertex_groups.new(name=ctx.HEAD)
        head.add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
        print(f"lashes {style}: {len(ob.data.polygons)} faces", flush=True)
        yield ob
