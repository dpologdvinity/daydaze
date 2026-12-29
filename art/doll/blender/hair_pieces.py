"""The shapes of the hair pieces (JEWELRY's crown, hairBack and hairSide kinds
in src/game/avatar/jewelry.ts): claw clips, bows, a scrunchie, barrettes, hair
sticks, butterflies, flowers, stars, pins, snap clips, a rhinestone slide and
a tiara's front, one object each in public/models/doll/hair-pieces.glb.

Hairstyles differ too much to fit pieces in Blender, so each is a rigid shape
in its own frame that the client sets on the hair where a hairstyle's anchors
say its surface is (scripts/appearance/hairAnchors.ts): the origin is where it touches
the hair, +Z (glTF) points out of the hair and +Y up the head. Headbands
follow each hairstyle's arc and are built in the client. Materials are named
by role as for the jewelry (jewelry_shapes.ROLES); "fabric" takes the
piece's chosen color.

    blender --background --factory-startup --python-exit-code 1 \\
        --python art/doll/blender/hair_pieces.py
    npx -y @gltf-transform/cli@4.5.1 optimize art/doll/blender/.cache/out/hair-pieces.glb \\
        public/models/doll/hair-pieces.glb --compress meshopt --flatten false \\
        --join false --palette false --prune-attributes false --simplify false \\
        --instance false
"""

import math
import os
import sys
from types import SimpleNamespace

import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from jewelry_shapes import (  # noqa: E402
    Frame, Mesh, cylinder, ellipse_outline, gem, open_tube, rounded_rect, slab, sphere, star_outline, tube,
)

OUT = os.path.join(HERE, ".cache", "out", "hair-pieces.glb")
# local (x across, y up the head, z out of the hair) to Blender (z up): glTF
# then reads Blender's z as its y and -y as its z
BLENDER = Frame((0, 0, 0), (1, 0, 0), (0, 0, 1), (0, -1, 0))


def turn(v, ax, ay, az):
    """Rotates points about x, then y, then z (radians)."""
    cx, sx, cy, sy, cz, sz = (f(a) for a in (ax, ay, az) for f in (math.cos, math.sin))
    rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return np.asarray(v) @ (rz @ ry @ rx).T


def add(m, shape, role, at=(0, 0, 0), rot=(0, 0, 0), scale=1.0, flat=False):
    """Adds a (verts, faces) primitive to Mesh `m`: scaled, rotated by `rot`
    (see turn), then moved to `at`."""
    v, f = shape[0], shape[1]
    m.add(turn(np.asarray(v) * scale, *rot) + at, f, role, flat=flat)
    return m


def jaw(width, radius, thick, n=24, arc=0.62):
    """A curved shell along x: one jaw of a claw clip, bowed round the hair."""
    t = np.linspace(-math.pi * arc / 2, math.pi * arc / 2, n)
    xs = np.linspace(-width / 2, width / 2, 10)
    verts, faces = [], []
    for r in (radius, radius + thick):
        for x in xs:
            # tapering towards the ends, like a claw clip's comb
            taper = 1 - 0.35 * (2 * abs(x) / width) ** 2
            for a in t:
                verts.append([x, r * taper * math.sin(a), r * taper * (math.cos(a) - 1)])
    rows, cols = len(xs), n
    off = rows * cols
    for i in range(rows - 1):
        for j in range(cols - 1):
            a, b, c, d = i * cols + j, (i + 1) * cols + j, (i + 1) * cols + j + 1, i * cols + j + 1
            faces.append([a, b, c, d][::-1])
            faces.append([off + a, off + b, off + c, off + d])
    # close the four rims between the inner and outer skins
    for i in range(rows - 1):
        for j in (0, cols - 1):
            a, b = i * cols + j, (i + 1) * cols + j
            faces.append([a, b, off + b, off + a][:: 1 if j else -1])
    for j in range(cols - 1):
        for i in (0, rows - 1):
            a, b = i * cols + j, i * cols + j + 1
            faces.append([a, b, off + b, off + a][:: -1 if i else 1])
    return np.array(verts), faces


def teeth(width, radius, thick, count, length, arc=0.62):
    """Tapered teeth carrying on from both ends of a jaw (as jaw() builds it),
    the fingers that grip the hair."""
    verts, faces = [], []
    for end in (-1, 1):
        a = end * math.pi * arc / 2
        radial = np.array([0, math.sin(a), math.cos(a)])
        ahead = np.array([0, end * math.cos(a), -end * math.sin(a)])
        r = radius + thick / 2
        for i in range(count):
            x = (i - (count - 1) / 2) * width * 0.86 / count
            taper = 1 - 0.35 * (2 * abs(x) / width) ** 2
            base = np.array([x, 0, -r * taper]) + r * taper * radial
            half = width / count * 0.3
            ring = []
            for at, hw, ht in ((base, half, thick / 2), (base + ahead * length, half * 0.35, thick * 0.2)):
                for sx, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                    ring.append(at + [sx * hw, 0, 0] + sn * ht * radial)
            o = len(verts)
            verts += ring
            faces += [[o + j for j in f] for f in ([0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7])]
    return np.array(verts), faces


def claw(scale):
    """A claw clip: two opposed jaws with teeth, and a hinge bar; `scale`
    sizes the whole clip (1.0 is about 6 cm wide)."""
    m = Mesh()
    w = 0.06 * scale
    for y, z, r, width, rot in ((0.004, 0.006, 0.014, w, (0.35, 0, 0)), (-0.004, 0.005, 0.012, w * 0.92, (-0.35, 0, math.pi))):
        add(m, jaw(width, r * scale, 0.0022), "fabric", at=(0, y, z), rot=rot)
        add(m, teeth(width, r * scale, 0.0022, 7, 0.009 * scale), "fabric", at=(0, y, z), rot=rot)
    add(m, cylinder(0.0035 * scale, w * 0.7, 12), "fabric", at=(0, 0, 0.012 * scale), rot=(0, math.pi / 2, 0))
    return m


def bow(size, tails=0.05, knot_role="fabric"):
    """A bow: two loops, a knot and (when `tails` > 0, its length in m) two
    tails. `size` scales loops and knot."""
    m = Mesh()
    wing = slab(ellipse_outline(0.05 * size, 0.034 * size, 24), 0.009 * size, 0.004 * size)
    for side in (-1, 1):
        add(m, wing, "fabric", at=(side * 0.026 * size, 0.002 * size, 0.006 * size), rot=(0, side * 0.25, side * 0.22))
    add(m, slab(rounded_rect(0.014 * size, 0.018 * size, 0.005 * size), 0.012 * size), knot_role, at=(0, 0, 0.009 * size))
    if tails:
        tail = slab(rounded_rect(0.013 * size, tails, 0.004 * size), 0.003 * size, 0.0012 * size)
        for side in (-1, 1):
            add(m, tail, "fabric", at=(side * 0.009 * size, -tails / 2, 0.004 * size), rot=(0.15, 0, side * 0.2))
    return m


def scrunchie(radius=0.022, tube=0.0075, folds=14):
    """A gathered ring round +Z (the ponytail's axis), its radius set in the
    client to the ponytail's."""
    m = Mesh()
    n, k = 64, 10
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    s = np.linspace(0, 2 * math.pi, k, endpoint=False)
    r = tube * (1 + 0.28 * np.sin(folds * t))
    verts = []
    for a, rr in zip(t, r, strict=True):
        c = np.array([radius * math.cos(a), radius * math.sin(a), 0])
        out = np.array([math.cos(a), math.sin(a), 0])
        for b in s:
            verts.append(c + rr * (math.cos(b) * out + np.array([0, 0, math.sin(b)])))
    faces = [[i * k + j, ((i + 1) % n) * k + j, ((i + 1) % n) * k + (j + 1) % k, i * k + (j + 1) % k] for i in range(n) for j in range(k)]
    m.add(np.array(verts), faces, "fabric")
    return m


def bar(length, width, stones=0):
    """A metal barrette bar with `stones` gems set along it."""
    m = Mesh()
    add(m, slab(rounded_rect(length, width, width * 0.45), width * 0.4), "metal", at=(0, 0, width * 0.22))
    for i in range(stones):
        x = (i - (stones - 1) / 2) * length / (stones + 0.5)
        add(m, gem(width * 0.32, 8), "stone", at=(x, 0, width * 0.45), flat=True)
    return m


def butterfly(size, at, rot):
    """A butterfly clip: four wings and a body, placed at `at` turned by `rot`."""
    m = Mesh()
    wing = slab(ellipse_outline(0.012 * size, 0.009 * size, 16), 0.0016, 0.0006)
    low = slab(ellipse_outline(0.008 * size, 0.006 * size, 14), 0.0016, 0.0006)
    for side in (-1, 1):
        add(m, wing, "fabric", at=(side * 0.0055 * size, 0.003 * size, 0.0016), rot=(0, side * 0.3, side * 0.35))
        add(m, low, "fabric", at=(side * 0.0045 * size, -0.0045 * size, 0.0014), rot=(0, side * 0.3, -side * 0.5))
    add(m, cylinder(0.0011 * size, 0.012 * size, 8), "metal", at=(0, 0, 0.0025), rot=(math.pi / 2, 0, 0))
    m.v = [turn(v, *rot) + at for v in m.v]
    return m


def flower(size, petals=5, petal_role="fabric", heart_role="pearl"):
    """A flower: `petals` petals round a bead heart, lying flat on the hair."""
    m = Mesh()
    petal = slab(ellipse_outline(0.009 * size, 0.014 * size, 16), 0.0025 * size, 0.001 * size)
    for k in range(petals):
        a = 2 * math.pi * k / petals
        add(m, petal, petal_role, at=(math.sin(a) * 0.0075 * size, math.cos(a) * 0.0075 * size, 0.002 * size), rot=(0.18, 0, -a))
    add(m, sphere(0.0042 * size, 12, 7), heart_role, at=(0, 0, 0.0045 * size))
    return m


def star_clip(size, at, rot):
    """A flat metal star hair clip."""
    m = Mesh()
    add(m, slab(star_outline(0.016 * size), 0.0025, 0.0009), "metal", at=(0, 0, 0.002))
    m.v = [turn(v, *rot) + at for v in m.v]
    return m


def pin_cross():
    """Two bobby pins crossed in an X."""
    m = Mesh()
    for a in (0.6, -0.6):
        path = turn([[0, -0.028, 0.0012], [0, 0.026, 0.0012], [0, 0.028, 0.0006]], 0, 0, a)
        v, f, uv = open_tube(path, 0.0007, 5)
        m.add(v, f, "metal", uvs=uv)
    return m


def snap_clip(at, rot):
    """A snap clip: a flat fabric-covered tab."""
    m = Mesh()
    outline = np.array([[0.0, 0.026], [0.0055, 0.02], [0.006, -0.004], [0.0035, -0.022], [0.0, -0.026],
                        [-0.0035, -0.022], [-0.006, -0.004], [-0.0055, 0.02]])
    add(m, slab(outline, 0.002, 0.0008), "fabric", at=(0, 0, 0.0015))
    m.v = [turn(v, *rot) + at for v in m.v]
    return m


def tiara_front():
    """The tiara's front: a filigree crest of peaks and stones over the
    headband (which the client draws along the hair), its base on the origin."""
    m = Mesh()
    for i, (x, h, s) in enumerate(((0, 0.03, 0.0065), (0.016, 0.02, 0.0045), (-0.016, 0.02, 0.0045),
                                   (0.029, 0.012, 0.0035), (-0.029, 0.012, 0.0035))):
        peak = np.array([[0, h], [s * 0.55, h * 0.45], [s, 0.0], [-s, 0.0], [-s * 0.55, h * 0.45]])
        add(m, slab(peak[::-1], 0.0018, 0.0005), "metal", at=(x, 0.001, 0.0012), rot=(-0.12, 0, -x * 4))
        add(m, gem(s * (0.55 if i else 0.75), 8), "stone", at=(x, h * 0.42, 0.0035), rot=(-0.12, 0, 0), flat=True)
        # a bead on every point
        add(m, sphere(s * 0.2, 10, 6), "metal", at=turn([x, h + 0.0012, 0.0012], -0.12, 0, -x * 4))
    # filigree scrolls between the peaks, and small stones along the base
    for x in (-0.0225, -0.008, 0.008, 0.0225):
        t = np.linspace(0, 2 * math.pi, 16, endpoint=False)
        loop = np.stack([x + 0.0035 * np.sin(t), 0.0065 + 0.0042 * np.cos(t), np.full(16, 0.0012)], 1)
        v, f, uv = tube(turn(loop, -0.12, 0, 0), 0.0005, 5)
        m.add(v, f, "metal", uvs=uv)
    for x in np.linspace(-0.032, 0.032, 11):
        add(m, gem(0.0011, 6), "stone", at=(x, 0.0024, 0.0022), flat=True)
    path = [[x, 0.001 + 0.0005 * math.cos(x * 40), 0.0012] for x in np.linspace(-0.036, 0.036, 15)]
    v, f, uv = open_tube(np.array(path), 0.0012, 6)
    m.add(v, f, "metal", uvs=uv)
    return m


def knot():
    """The knot of a headband tie: a fat center and two side lobes."""
    m = Mesh()
    add(m, sphere(0.016, 16, 9, 0.6), "fabric", at=(0, 0, 0.006))
    for side in (-1, 1):
        add(m, sphere(0.011, 12, 7, 0.5), "fabric", at=(side * 0.012, -0.003, 0.004), rot=(0, 0, side * 0.6))
    return m


def build():
    """Builds every piece into the scene and exports them as one GLB at OUT."""
    pieces = {
        "claw-clip": claw(1.0),
        "big-claw": claw(1.45),
        "big-bow": bow(1.6, 0.075),
        "small-bow": bow(0.75, 0.0),
        "scarf-bow": bow(1.05, 0.12),
        "scrunchie": scrunchie(),
        "back-barrette": bar(0.07, 0.011, 7),
        "hair-sticks": Mesh(),
        "barrette-pair": bar(0.05, 0.008, 5),
        "butterfly-clips": Mesh(),
        "flower-clip": flower(1.3),
        "bobby-pins": pin_cross(),
        "star-clips": Mesh(),
        "pearl-pins": Mesh(),
        "snap-clips": Mesh(),
        "rhinestone-slide": bar(0.045, 0.006, 9),
        # parts the client sets along a headband
        "tiara-front": tiara_front(),
        "flower": flower(0.8, 6, "fabric", "metal"),
        "knot": knot(),
    }
    for a in (0.5, -0.5):
        v, f = cylinder(0.0025, 0.15, 10)
        pieces["hair-sticks"].add(turn(v, 0, math.pi / 2, a) + (0, 0, 0.01), f, "metal")
        for end in (-1, 1):
            v, f = sphere(0.004, 10, 6)
            pieces["hair-sticks"].add(v + turn([end * 0.075, 0, 0], 0, 0, a) + (0, 0, 0.01), f, "metal")
    for at, rot, size in (((0, 0, 0), (0, 0, 0.4), 1.2), ((0.012, 0.016, 0), (0, 0, 0.2), 0.9), ((-0.008, -0.018, 0), (0, 0, 0.7), 0.8)):
        pieces["butterfly-clips"].merge(butterfly(size, np.array(at), rot))
    for at, rot, size in (((0, 0, 0), (0, 0, 0.1), 1.1), ((0.014, 0.012, 0), (0, 0, 0.5), 0.8), ((-0.012, -0.014, 0), (0, 0, -0.3), 0.7)):
        pieces["star-clips"].merge(star_clip(size, np.array(at), rot))
    for at in ((0, 0, 0), (0.012, 0.01, 0), (-0.01, 0.014, 0), (0.004, -0.014, 0)):
        v, f = sphere(0.0035, 12, 7)
        pieces["pearl-pins"].add(v + np.array(at) + (0, 0, 0.003), f, "pearl")
    for i, x in enumerate((-0.012, 0.0, 0.012)):
        pieces["snap-clips"].merge(snap_clip(np.array([x, i * 0.004, 0]), (0, 0, 0.35)))

    bpy.ops.wm.read_factory_settings(use_empty=True)

    def new_object(name, verts, faces):
        me = bpy.data.meshes.new(name)
        me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob

    ctx = SimpleNamespace(new_object=new_object)
    # Mesh.obj expects a skinned mesh: give these rigid pieces no pins and no
    # groups, and put them in glTF orientation (see BLENDER)
    for name, mesh in pieces.items():
        mesh.v = [BLENDER.place(v) for v in mesh.v]
        mesh.pins = []
        mesh.group = [np.full(len(v), -1) for v in mesh.v]
        mesh.obj(ctx, name)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
        export_materials="EXPORT", export_animations=False, export_skins=False,
    )
    print("wrote", OUT, len(pieces), "pieces")


build()
