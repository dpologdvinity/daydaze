"""Shapes for the doll's jewelry (jewelry.py): a mesh that gathers parts with
their material roles, frames to place them by, and the primitives jewelry is
made of: rings, tubes, beads, faceted stones, discs and beveled outlines
(hearts, stars, crescents, plates). Pure numpy apart from the Blender object
and materials a finished mesh becomes.

Imported by jewelry.py, accessories.py and hair_pieces.py inside headless
Blender; not run on its own. All sizes are meters. Every primitive returns
(vertices, faces[, uvs]) as numpy arrays and Python lists, ready for Mesh.add.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

# Material roles a face can take, in material-slot order. The client swaps each
# role's material for the player's chosen metal, stone, fabric color and so on.
ROLES = ("metal", "stone", "pearl", "velvet", "dial", "dark", "fabric")
# look colors for the previews and other glTF viewers; the client swaps them
ROLE_COLORS = {
    "metal": (0.95, 0.78, 0.4, 1),
    "stone": (0.85, 0.95, 1.0, 1),
    "pearl": (0.96, 0.93, 0.88, 1),
    "velvet": (0.05, 0.03, 0.05, 1),
    "dial": (0.97, 0.96, 0.93, 1),
    "dark": (0.06, 0.06, 0.07, 1),
    # bows, scrunchies, padded headbands and plastic clips, in the chosen color
    "fabric": (0.75, 0.2, 0.35, 1),
}


class Mesh:
    """Vertices, faces, per-face roles and flat or smooth shading, gathered
    from primitives; pinned parts bind as one (Mesh.add)."""

    def __init__(self):
        # parallel per-part lists: vertex arrays, per-vertex UVs and pin-group ids;
        # per-face lists: faces, role indexes and flat-shading flags; pins holds
        # the skin points rigid groups bind to (group -1 means no pin)
        self.v = []
        self.f = []
        self.role = []
        self.flat = []
        self.uv = []
        self.group = []
        self.pins = []

    def add(self, verts, faces, role="metal", flat=False, uvs=None, pin=None):
        """Adds a part; with a `pin` (a point on the skin) it binds rigidly,
        all of it moving as the skin at the pin does."""
        base = sum(len(v) for v in self.v)
        verts = np.asarray(verts, dtype=float)
        self.v.append(verts)
        self.f.extend([[base + i for i in face] for face in faces])
        self.role.extend([ROLES.index(role)] * len(faces))
        self.flat.extend([flat] * len(faces))
        self.uv.append(np.zeros((len(verts), 2)) if uvs is None else np.asarray(uvs, dtype=float))
        if pin is not None:
            self.pins.append(np.asarray(pin, dtype=float))
        self.group.append(np.full(len(verts), len(self.pins) - 1 if pin is not None else -1))
        return self

    def merge(self, other):
        """Adds every part of another mesh."""
        base = sum(len(v) for v in self.v)
        for verts, uvs, group in zip(other.v, other.uv, other.group, strict=True):
            self.v.append(verts)
            self.uv.append(uvs)
            g = group.copy()
            g[g >= 0] += len(self.pins)
            self.group.append(g)
        self.pins.extend(other.pins)
        self.f.extend([[base + i for i in face] for face in other.f])
        self.role.extend(other.role)
        self.flat.extend(other.flat)
        return self

    @property
    def verts(self):
        """All parts' vertices as one (n, 3) array (empty when there are none)."""
        return np.concatenate(self.v) if self.v else np.zeros((0, 3))

    def obj(self, ctx, name):
        """Builds the Blender object `name` via ctx.new_object: one material slot
        per role, per-face roles and shading, and the UVs set per loop."""
        ob = ctx.new_object(name, self.verts, self.f)
        for role in ROLES:
            ob.data.materials.append(role_material(role))
        # every part is a closed solid: point its faces outwards, whatever
        # winding its outline came in
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.polygons.foreach_set("material_index", self.role)
        ob.data.polygons.foreach_set("use_smooth", [not f for f in self.flat])
        uv = ob.data.uv_layers.new(name="UVMap").data
        uvs = np.concatenate(self.uv)
        li = 0
        for face in self.f:
            for i in face:
                uv[li].uv = uvs[i]
                li += 1
        return ob


def role_material(role):
    """The Principled material named for a role (created once, reused). Only
    "metal" is fully metallic; roughness is a polished 0.2."""
    m = bpy.data.materials.get(role)
    if m is None:
        m = bpy.data.materials.new(role)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = ROLE_COLORS[role]
        bsdf.inputs["Metallic"].default_value = 1.0 if role == "metal" else 0.0
        bsdf.inputs["Roughness"].default_value = 0.2
    return m


class Frame:
    """An origin and three axes: local (x, y, z) to Blender space."""

    def __init__(self, origin, x, y, z):
        self.o = np.asarray(origin, dtype=float)
        self.m = np.stack([unit(x), unit(y), unit(z)], 1)

    def place(self, pts):
        """Local points (n, 3) to Blender space."""
        return np.asarray(pts, dtype=float) @ self.m.T + self.o

    @staticmethod
    def of(origin, z, up):
        """A frame whose z is `z` and whose y leans towards `up`."""
        z = unit(z)
        x = unit(np.cross(up, z))
        return Frame(origin, x, np.cross(z, x), z)


def unit(v):
    """v scaled to length 1 (a zero vector stays near zero, not NaN)."""
    v = np.asarray(v, dtype=float)
    return v / max(np.linalg.norm(v), 1e-12)


def ring_faces(rows, cols, close_rows=True, close_cols=True, offset=0):
    """Quads over a rows x cols vertex grid; rows wrap when close_rows."""
    faces = []
    for i in range(rows if close_rows else rows - 1):
        for j in range(cols if close_cols else cols - 1):
            a = offset + i * cols + j
            b = offset + ((i + 1) % rows) * cols + j
            c = offset + ((i + 1) % rows) * cols + (j + 1) % cols
            d = offset + i * cols + (j + 1) % cols
            faces.append([a, b, c, d])
    return faces


def torus(R, r, major=32, minor=8, sx=1.0, sy=1.0, arc=1.0):
    """A ring in the xy plane round the origin (an ellipse with sx, sy; part
    of one with arc < 1, its ends capped)."""
    closed = arc >= 1.0
    n = major if closed else major + 1
    t = np.linspace(0, 2 * math.pi * arc, n, endpoint=not closed)
    if not closed:
        t -= math.pi * arc - math.pi / 2  # centered on +y
    s = np.linspace(0, 2 * math.pi, minor, endpoint=False)
    center = np.stack([R * sx * np.cos(t), R * sy * np.sin(t), np.zeros(n)], 1)
    out = np.stack([np.cos(t), np.sin(t), np.zeros(n)], 1)
    up = np.array([0, 0, 1.0])
    v = (center[:, None] + r * (np.cos(s)[None, :, None] * out[:, None] + np.sin(s)[None, :, None] * up)).reshape(-1, 3)
    faces = ring_faces(n, minor, close_rows=closed)
    if not closed:
        for end in (0, n - 1):
            v = np.vstack([v, center[end]])
            c = len(v) - 1
            faces += [[end * minor + j, end * minor + (j + 1) % minor, c][:: 1 if end else -1] for j in range(minor)]
    return v, faces


def tube(path, r, sides=6, closed=True, twist=0.0):
    """A tube along a polyline (parallel-transport frames); u runs along it
    in units of its own radius, for link and twist patterns."""
    path = np.asarray(path, dtype=float)
    n = len(path)
    tangents = np.gradient(path, axis=0) if not closed else (np.roll(path, -1, 0) - np.roll(path, 1, 0))
    tangents = np.array([unit(t) for t in tangents])
    normal = unit(np.cross(tangents[0], [0.0, 0.0, 1.0]) if abs(tangents[0][2]) < 0.9 else np.cross(tangents[0], [1.0, 0, 0]))
    normals = []
    for t in tangents:
        normal = unit(normal - t * np.dot(normal, t))
        normals.append(normal)
    normals = np.array(normals)
    binormals = np.cross(tangents, normals)
    s = np.linspace(0, 2 * math.pi, sides, endpoint=False)
    along = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    ang = s[None, :] + twist * along[:, None] / max(r, 1e-6)
    radius = np.broadcast_to(np.asarray(r, dtype=float), (n,))[:, None, None]
    v = path[:, None] + radius * (np.cos(ang)[:, :, None] * normals[:, None] + np.sin(ang)[:, :, None] * binormals[:, None])
    uv = np.stack(np.broadcast_arrays(along[:, None] / np.max(radius), s[None, :] / (2 * math.pi)), -1)
    return v.reshape(-1, 3), ring_faces(n, sides, close_rows=closed), uv.reshape(-1, 2)


def sphere(r, seg=10, rings=6, sz=1.0):
    """A UV sphere (poles on z) of `seg` segments and `rings` bands; `sz`
    stretches it along z."""
    v = [[0, 0, -r * sz]]
    for i in range(1, rings):
        phi = math.pi * i / rings - math.pi / 2
        for j in range(seg):
            th = 2 * math.pi * j / seg
            v.append([r * math.cos(phi) * math.cos(th), r * math.cos(phi) * math.sin(th), r * sz * math.sin(phi)])
    v.append([0, 0, r * sz])
    top = len(v) - 1
    faces = [[0, 1 + (j + 1) % seg, 1 + j] for j in range(seg)]
    for i in range(rings - 2):
        for j in range(seg):
            a, b = 1 + i * seg + j, 1 + i * seg + (j + 1) % seg
            faces.append([a, b, b + seg, a + seg])
    last = 1 + (rings - 2) * seg
    faces += [[last + j, last + (j + 1) % seg, top] for j in range(seg)]
    return np.array(v), faces


def gem(r, facets=8, crown=0.35, pavilion=0.75):
    """A round brilliant, table up (+z): flat-shaded facets catch the light."""
    t = np.linspace(0, 2 * math.pi, facets, endpoint=False)
    table = np.stack([0.55 * r * np.cos(t + math.pi / facets), 0.55 * r * np.sin(t + math.pi / facets), np.full(facets, r * crown)], 1)
    girdle = np.stack([r * np.cos(t), r * np.sin(t), np.zeros(facets)], 1)
    v = np.vstack([table, girdle, [[0, 0, -r * pavilion]], [[0, 0, r * crown]]])
    culet, top = 2 * facets, 2 * facets + 1
    faces = [[top, j, (j + 1) % facets] for j in range(facets)]
    for j in range(facets):
        k = (j + 1) % facets
        faces.append([j, facets + j, facets + k, k][::-1])
        faces.append([facets + j, culet, facets + k])
    return v, faces


def cylinder(r, h, seg=16, sx=1.0, sy=1.0):
    """A capped cylinder centered on the origin, axis along z, `h` tall;
    sx and sy make its section an ellipse."""
    t = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    ring = np.stack([r * sx * np.cos(t), r * sy * np.sin(t)], 1)
    v = np.vstack([np.c_[ring, np.full(seg, -h / 2)], np.c_[ring, np.full(seg, h / 2)], [[0, 0, -h / 2], [0, 0, h / 2]]])
    faces = [[j, (j + 1) % seg, seg + (j + 1) % seg, seg + j] for j in range(seg)]
    faces += [[2 * seg, (j + 1) % seg, j] for j in range(seg)]
    faces += [[2 * seg + 1, seg + j, seg + (j + 1) % seg] for j in range(seg)]
    return v, faces


def slab(outline, thickness, bevel=None):
    """A flat shape cut from `outline` (2D, counter-clockwise) with rounded
    edges, lying in the xy plane, its faces towards +z and -z."""
    outline = np.asarray(outline, dtype=float)
    bevel = thickness * 0.35 if bevel is None else bevel
    n = len(outline)
    prev, nxt = np.roll(outline, 1, 0), np.roll(outline, -1, 0)
    edge_in = np.array([unit(e) for e in outline - prev])
    edge_out = np.array([unit(e) for e in nxt - outline])
    normal = np.array([unit([e[1], -e[0]]) for e in edge_in + edge_out])
    inset = outline - normal * bevel
    h = thickness / 2
    layers = [(inset, h), (outline, h - bevel * 0.6), (outline, -h + bevel * 0.6), (inset, -h)]
    v = np.vstack([np.c_[ring, np.full(n, z)] for ring, z in layers])
    faces = []
    for k in range(3):
        faces += [[k * n + j, (k + 1) * n + j, (k + 1) * n + (j + 1) % n, k * n + (j + 1) % n][::-1] for j in range(n)]
    tris = tessellate_polygon([[Vector((*p, 0)) for p in inset]])
    faces += [[a, b, c] for a, b, c in tris]
    faces += [[3 * n + c, 3 * n + b, 3 * n + a] for a, b, c in tris]
    return v, faces


def heart_outline(size, n=28):
    """A 2D heart (the classic parametric curve), `size` wide, point down,
    counter-clockwise."""
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    x = 16 * np.sin(t) ** 3
    y = 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
    pts = np.stack([x, y], 1) / 34 * size
    return pts[::-1]


def star_outline(size, points=5, inner=0.45):
    """A 2D star, one tip up, `size` tip to tip; inner vertices sit at `inner`
    times the outer radius."""
    t = np.linspace(0, 2 * math.pi, points * 2, endpoint=False) + math.pi / 2
    r = np.where(np.arange(points * 2) % 2 == 0, size / 2, size / 2 * inner)
    return np.stack([r * np.cos(t), r * np.sin(t)], 1)


def moon_outline(size, n=24):
    """A crescent opening to the right."""
    t = np.linspace(math.pi * 0.25, math.pi * 1.75, n)
    outer = np.stack([np.cos(t), np.sin(t)], 1) * size / 2
    inner = np.stack([np.cos(t[::-1]) * 0.8 + 0.28, np.sin(t[::-1]) * 0.78], 1) * size / 2
    return np.vstack([outer, inner])


def rounded_rect(w, h, r, n=4):
    """A 2D rectangle with corner radius r, `n` segments per corner."""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for k in range(n + 1):
            a = math.radians(a0 + 90 * k / n)
            pts.append([cx + r * math.cos(a), cy + r * math.sin(a)])
    return np.array(pts)


def ellipse_outline(w, h, n=24):
    """A 2D ellipse of width w and height h, counter-clockwise."""
    t = np.linspace(0, 2 * math.pi, n, endpoint=False)
    return np.stack([w / 2 * np.cos(t), h / 2 * np.sin(t)], 1)


def box(w, h, d):
    """A box centered on the origin: w along x, h along y, d along z."""
    v = np.array([[x * w / 2, y * h / 2, z * d / 2] for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)])
    faces = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]
    return v, faces


def band(path, ups, height, thickness, closed=True):
    """A flat ribbon along a path: `height` across it (along each point's
    `ups`), `thickness` out from it; a rounded-off rectangle in section."""
    path = np.asarray(path, dtype=float)
    n = len(path)
    nxt = np.roll(path, -1, 0) - np.roll(path, 1, 0)
    if not closed:
        nxt = np.gradient(path, axis=0)
    out = np.array([unit(np.cross(t, u)) for t, u in zip(nxt, ups, strict=True)])
    # keep the outward side consistent: away from the loop's center
    center = path.mean(0)
    flip = np.sign(np.einsum("ij,ij->i", out, path - center))
    out *= np.where(flip == 0, 1, flip)[:, None]
    ups = np.array([unit(u) for u in ups])
    h, t = height / 2, thickness / 2
    corners = [(h * 0.8, t), (h, t * 0.3), (h, -t * 0.3), (h * 0.8, -t), (-h * 0.8, -t), (-h, -t * 0.3), (-h, t * 0.3), (-h * 0.8, t)]
    v = np.stack([path + ups * a + out * b for a, b in corners], 1).reshape(-1, 3)
    from_rows = ring_faces(n, len(corners), close_rows=closed)
    return v, from_rows


def along(path, spacing, closed=True):
    """Evenly spaced points on a polyline (and the unit tangent at each)."""
    path = np.asarray(path, dtype=float)
    pts = np.vstack([path, path[:1]]) if closed else path
    seg = np.linalg.norm(np.diff(pts, axis=0), axis=1)
    total = seg.sum()
    count = max(1, int(round(total / spacing)))
    at = np.linspace(0, total, count, endpoint=not closed)
    cum = np.concatenate([[0], np.cumsum(seg)])
    out, tang = [], []
    for d in at:
        i = min(np.searchsorted(cum, d, side="right") - 1, len(seg) - 1)
        f = (d - cum[i]) / max(seg[i], 1e-9)
        out.append(pts[i] + (pts[i + 1] - pts[i]) * f)
        tang.append(unit(pts[i + 1] - pts[i]))
    return np.array(out), np.array(tang)


def open_tube(path, r, sides=6):
    """A tube along an open polyline, its ends capped."""
    v, faces, uv = tube(path, r, sides, closed=False)
    n = len(path)
    for end, flip in ((0, True), (n - 1, False)):
        v = np.vstack([v, path[end]])
        c = len(v) - 1
        ring = [end * sides + j for j in range(sides)]
        for j in range(sides):
            tri = [ring[j], ring[(j + 1) % sides], c]
            faces.append(tri[::-1] if flip else tri)
        uv = np.vstack([uv, [0, 0]])
    return v, faces, uv
