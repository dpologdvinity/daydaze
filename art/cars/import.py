"""Convert a downloaded vehicle (Quaternius FBX, or a Sketchfab glTF) into a game-ready GLB.

Run through scripts/import-cars.sh, which supplies the sources and optimizes the
result (CC0 packs: Realistic Car Pack Nov 2018, Public Transport Pack Feb 2017).

    blender --background --factory-startup --python art/cars/import.py -- \
        <source.fbx> <out.glb> <model-key> <near|lo>

The output has one mesh per material bucket, named after the bucket, so the
client can recolor the parts that matter without UVs or textures:

    paint  body panels; vertex color is a grey shade (1.0 primary, less for a
           second tone) that the client multiplies by the car's paint color
    glass  windows (the client tints them)
    trim   bumpers, grilles, mirrors, details
    tyre   rubber (ONE wheel, centered on the origin, axle along x)
    rim    hubs (ONE wheel, same frame; the client swaps rim styles)
    light  head, tail, siren and sign lamps; vertex color is the lamp hue

Orientation and size: nose toward +Z, centered on X and Z, wheels on y = 0,
scaled so the length is the model's `length` (meters). Wheels are found by
their object names ("FrontWheels", "BackWheels"), which also tells us which end
is the nose.

The wheels are not part of the body: `tyre` and `rim` hold a single wheel (the
front one on the +x side) around the origin, so the client can instance it four
times and spin it by distance traveled. Where the four wheels sit is printed as
a `CARWHEELS` line, which is pasted into BODY_WHEELS (src/game/driving/bodies.ts).
The distance twin (`lo`) has a plain disc for `tyre` and no `rim`.
"""

import math
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

source, output, key, detail = sys.argv[sys.argv.index("--") + 1 :]

# Per model: body length in meters; the materials that are paint, mapped to a
# shade; materials that are lamps, mapped to a color; windows. Anything else
# on the body is trim.
LAMP_HEAD = (1.0, 0.93, 0.78, 1)
LAMP_TAIL = (0.9, 0.04, 0.05, 1)
LAMP_BLUE = (0.05, 0.25, 1.0, 1)
LAMP_SIGN = (1.0, 0.7, 0.2, 1)
LAMP_RED = (1.0, 0.05, 0.05, 1)

MODELS = {
    "sedan": dict(
        length=4.5,
        gltf=True,
        paint={"Paint": 1.0},
    ),
    "hatch": dict(
        length=3.9,
        gltf=True,
        paint={"Paint": 1.0},
    ),
    "suv": dict(
        length=4.7,
        gltf=True,
        paint={"Paint": 1.0},
    ),
    "coupe": dict(
        length=4.4,
        gltf=True,
        paint={"Paint": 1.0},
    ),
    # Sketchfab sources (art/cars/.cache/<dir>/scene.gltf). `livery`: sample the
    # paint texture per face, so black panels and red stripes survive the move to
    # vertex colors. `bar`: the light bar is red on one side, blue on the other.
    # `body_tris`: the near body's budget where a vehicle needs more than 3,000.
    "sports": dict(
        length=4.5,
        gltf=True,
        paint={"Paint": 1.0},
        lens_lamps=True,  # pop-up lamps: the glass lens is the lamp you see
        lamp_window=0.25,  # and its glow sits at the lens's leading edge
    ),
    "cop": dict(
        length=4.8,
        gltf=True,
        paint={"Paint": 1.0},
        livery=True,
        bar=True,
        lamps={"Beacon": LAMP_BLUE},
    ),
    "taxi": dict(
        length=4.6,
        gltf=True,
        paint={"Paint": 1.0},
        lamps={"Beacon": LAMP_SIGN},
    ),
    "ambulance": dict(
        length=6.0,
        gltf=True,
        paint={"Paint": 1.0},
        livery=True,
        bar=True,
        lamps={"Beacon": LAMP_BLUE},
        body_tris=5000,
    ),
    # Flatout 2 School Bus: not an "Illinois '90"-style split model, so
    # `normalize_bus` first turns it into one (nose along +x, one object per wheel).
    "schoolbus": dict(
        length=8.0,
        gltf=True,
        bus=True,
        paint={"Paint": 1.0},
        body_tris=5200,  # no livery: its black stripes are too thin to read per face
    ),
}
cfg = MODELS[key]
LAMPS = {
    "Headlights": LAMP_HEAD,
    "TailLights": LAMP_TAIL,
    "Lights": LAMP_HEAD,
}
LAMPS.update(cfg.get("lamps", {}))
GREY = (0.2, 0.2, 0.2, 1)
BLACK = (0.03, 0.03, 0.03, 1)
GLASS = (0.04, 0.07, 0.14, 1)
TYRE = (0.02, 0.02, 0.025, 1)
RIM = (0.8, 0.82, 0.88, 1)
RED = (0.6, 0.03, 0.04, 1)  # a livery stripe (an ambulance's)

bpy.ops.wm.read_factory_settings(use_empty=True)
if cfg.get("gltf"):
    bpy.ops.import_scene.gltf(filepath=source)
else:
    bpy.ops.import_scene.fbx(filepath=source)
objects = [o for o in bpy.context.scene.objects if o.type == "MESH"]

# Bake each object's transform into its vertices (FBX scale and rotation).
for o in objects:
    o.data.transform(o.matrix_world)
    o.matrix_world = Matrix.Identity(4)

# glTF sources are detailed Sketchfab models (nose toward Blender +X, axle
# along Y, wheels as four objects): `prepare_gltf` boils one down to what the
# rest of this script expects from the FBX packs, a body object plus wheel
# objects named Front*/Back* whose faces carry the pack's material names.
GLTF_NEAR_BODY_TRIS = cfg.get("body_tris", 3000)
GLTF_WHEEL_TRIS = 420  # the shared near-wheel budget (WHEEL_TRIS in game/city/budget.ts)
GLTF_UNDERBODY_TRIS = 120
GLTF_LO_LAMP_TRIS = 40  # the distance twin's lamps
GLTF_KEYS = [k for k, m in MODELS.items() if m.get("gltf")]


def tris_total(objs):
    return sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons)


def decimate(obj, target, keep=None):
    """Collapses `obj` to about `target` triangles. Faces whose material is in
    `keep` (windows, lamps) are held back, because flat quads collapse first."""
    have = tris_total([obj])
    if have <= target:
        return
    mod = obj.modifiers.new("d", "DECIMATE")
    mod.ratio = target / have
    if keep:
        group = obj.vertex_groups.new(name="keep")
        names = [m.name if m else "" for m in obj.data.materials]
        group.add(
            sorted({v for p in obj.data.polygons if names[p.material_index] in keep for v in p.vertices}),
            1.0,
            "REPLACE",
        )
        mod.vertex_group = "keep"
        mod.invert_vertex_group = True
        mod.vertex_group_factor = 10.0
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    if keep:
        obj.vertex_groups.remove(obj.vertex_groups["keep"])


def gltf_role(name):
    """(material name, kept) for a source part, or None to drop it. The names
    are the model author's: Kiri10_Hood_..., *_Glass_*, *_Brakelights_..."""
    n = name.lower()
    for gone in ("interior", "steering", "numberplate", "badge", "reverse", "blinker",
                 "suspension", "bullbar", "headlights_glass", "taillights_glass",
                 "headlight_glass", "caliper"):
        if gone in n:
            # a swept-back lens on a car with hidden lamps is the lamp that shows
            if gone == "headlight_glass" and cfg.get("lens_lamps"):
                return "Headlights"
            return None
    if "wheel" in n:
        return "wheel"
    if "brakelights" in n:
        return "TailLights"
    if "headlights" in n:
        return "Headlights"
    if "beacon" in n or "lightbar" in n:
        return "Beacon"
    if "taillights" in n:
        return "Under"  # a dark lens panel across the tail, behind the brake lamps
    if "glass" in n or "windshield" in n:
        return "Windows"
    if "bodymat" in n:
        return "Paint"
    return "Under"  # bottom, inner bumpers and trunk lid: dark trim


def material(name):
    """One shared material per source name (new() would suffix a second ".001")."""
    return bpy.data.materials.get(name) or bpy.data.materials.new(name)


def set_material(obj, name):
    obj.data.materials.clear()
    obj.data.materials.append(material(name))
    for p in obj.data.polygons:
        p.material_index = 0


def join(objs, name):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    out = bpy.context.object
    out.name = out.data.name = name
    return out


def strip_uv(obj):
    while obj.data.uv_layers:
        obj.data.uv_layers.remove(obj.data.uv_layers[0])


def livery_names(obj):
    """Per face of `obj`: "Paint", "Black" or "Red", read from its base color
    texture at the face's UV center and corners (the source is textured, ours is
    not). Faces too small to carry a pattern simply take their texel's color."""
    import numpy as np

    img = next(n.image for n in obj.data.materials[0].node_tree.nodes if n.type == "TEX_IMAGE")
    w, h = img.size
    px = np.empty(w * h * img.channels, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, img.channels)
    uv = obj.data.uv_layers.active.data
    out = []
    for p in obj.data.polygons:
        pts = [uv[i].uv for i in p.loop_indices]
        mid = Vector((sum(q[0] for q in pts), sum(q[1] for q in pts))) / len(pts)
        # the center plus the corners pulled halfway in: a small sample of the face
        samples = [mid] + [(q + mid) / 2 for q in pts]
        rgb = [px[min(h - 1, max(0, int((q[1] % 1.0) * h))), min(w - 1, max(0, int((q[0] % 1.0) * w)))][:3] for q in samples]
        r, g, b = (float(sum(c[i] for c in rgb) / len(rgb)) for i in range(3))
        if max(r, g, b) < LIVERY_DARK:
            out.append("Black")
        elif r > 0.5 and g < 0.3 and b < 0.3:
            out.append("Red")
        else:
            out.append("Paint")
    return out


LIVERY_DARK = 0.2


def split_faces(obj, keep_first):
    """Two copies of `obj`: the faces `keep_first(center)` picks, and the rest."""
    twin = obj.copy()
    twin.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(twin)
    for o, want in ((obj, True), (twin, False)):
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if keep_first(f.calc_center_median()) != want], context="FACES")
        bm.to_mesh(o.data)
        bm.free()
    return obj, twin


def normalize_bus(parts):
    """Renames a one-object-per-material source (Flatout 2 School Bus: nose along
    +y, all four wheels in one tire object and one hub object) into the shape
    `prepare_gltf` reads: nose along +x, a body part per material, the lamps
    split into head and tail, one object per wheel named _FL_/_RL_."""
    turn_nose = Matrix.Rotation(-math.pi / 2, 4, "Z")  # +y becomes +x
    for o in parts:
        o.data.transform(turn_nose)
    names = {
        "skin": "Bus_Bodymat", "windows": "Bus_Glass", "interior": "Bus_Interior",
        "shock": "Bus_Suspension", "spring": "Bus_Suspension", "common": "Bus_Bottom",
    }
    out, wheel_bits = [], []
    for o in parts:
        mat = o.data.materials[0].name
        if mat in ("tire.001", "material"):
            wheel_bits.append(o)
        elif mat == "lights":
            head, tail = split_faces(o, lambda c: c.x > 0)
            head.name, tail.name = "Bus_Headlights", "Bus_Brakelights"
            out += [head, tail]
        else:
            o.name = names[mat]
            out.append(o)
    # tires and hubs fall apart into loose pieces; each piece belongs to the wheel
    # (side, end) its center is in
    bpy.ops.object.select_all(action="DESELECT")
    for o in wheel_bits:
        o.select_set(True)
    bpy.context.view_layer.objects.active = wheel_bits[0]
    bpy.ops.object.join()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="LOOSE")
    bpy.ops.object.mode_set(mode="OBJECT")
    pieces = [o for o in bpy.context.scene.objects if o.type == "MESH" and o not in out]
    groups = {}
    for o in pieces:
        c = sum((v.co for v in o.data.vertices), Vector()) / len(o.data.vertices)
        groups.setdefault((c.x > 0, c.y > 0), []).append(o)
    assert len(groups) == 4, "expected four wheels"
    for (front, left), objs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        w = bpy.context.object
        w.name = f"Bus_Wheel_{'F' if front else 'R'}{'L' if left else 'R'}_{len(out)}"
        out.append(w)
    return out


def prepare_gltf(parts):
    if cfg.get("bus"):
        parts = normalize_bus(parts)
    roles = {o: gltf_role(o.name) for o in parts}
    for o, r in roles.items():
        if r is None:
            bpy.data.objects.remove(o)
    wheels = [o for o, r in roles.items() if r == "wheel"]
    bodies = [o for o, r in roles.items() if r not in (None, "wheel")]
    for o in bodies:
        # the underbody is never seen: spend little on it, before the joins
        if roles[o] == "Under":
            box = [(min(v.co[i] for v in o.data.vertices), max(v.co[i] for v in o.data.vertices)) for i in range(3)]
            decimate(o, GLTF_UNDERBODY_TRIS)
            # collapsing an open shell this hard can fling a vertex below the wheels
            for v in o.data.vertices:
                v.co = [min(max(v.co[i], box[i][0]), box[i][1]) for i in range(3)]
    for o in bodies:
        painted = livery_names(o) if cfg.get("livery") and roles[o] == "Paint" else None
        set_material(o, roles[o])
        if painted:
            kinds = ["Paint", "Black", "Red"]
            for extra in kinds[1:]:
                o.data.materials.append(material(extra))
            for p, kind in zip(o.data.polygons, painted):
                p.material_index = kinds.index(kind)
        strip_uv(o)
        # a decimate-friendly mesh: triangles, custom normals dropped
        bpy.context.view_layer.objects.active = o
        o.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.quads_convert_to_tris()
        bpy.ops.object.mode_set(mode="OBJECT")
        o.select_set(False)
    body = join(bodies, "Body")
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.remove_doubles(threshold=0.002)
    bpy.ops.mesh.quads_convert_to_tris()
    bpy.ops.object.mode_set(mode="OBJECT")
    decimate(body, GLTF_NEAR_BODY_TRIS, keep={"Windows", "Headlights", "TailLights", "Beacon"})
    # smooth shading across gentle curves, a crease at sharp edges (shutlines)
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    # wheels: nose is toward +X; _FL/_FR/_RL/_RR in the source names
    out = [body]
    for o in wheels:
        end = "Front" if {"FL", "FR"} & set(o.name.split("_")) else "Back"  # ..._WheelStock_FL_RB1c_...
        strip_uv(o)
        decimate(o, GLTF_WHEEL_TRIS)
        pts = [v.co for v in o.data.vertices]
        # the wheel's hub (axle along Y): spokes sit nearer the axle than rubber
        cx = (min(p.x for p in pts) + max(p.x for p in pts)) / 2
        cz = (min(p.z for p in pts) + max(p.z for p in pts)) / 2
        radius = (max(p.x for p in pts) - min(p.x for p in pts)) / 2
        o.data.materials.clear()
        for m in ("Tyre", "Grey"):
            o.data.materials.append(material(m))
        for p in o.data.polygons:
            r = sum(math.hypot(o.data.vertices[v].co.x - cx, o.data.vertices[v].co.z - cz) for v in p.vertices) / len(p.vertices)
            # the sidewall's outer ring is rubber, the dish inside it is the rim
            p.material_index = 0 if r > RIM_FRACTION * radius else 1
        o.name = f"{end}Wheel_{o.name[-1]}_{len(out)}"
        out.append(o)
    return out


RIM_FRACTION = 0.68
if cfg.get("gltf"):
    objects = prepare_gltf(objects)


def centroid(group):
    pts = [v.co for o in group for v in o.data.vertices]
    return sum(pts, Vector()) / len(pts)


# The nose is the end the front wheels are on. Turn it toward Blender -Y,
# which glTF exports as +Z.
front = [o for o in objects if "Front" in o.name]
back = [o for o in objects if "Back" in o.name]
assert front and back, "wheel objects must be named Front*/Back*"
axis = centroid(front) - centroid(back)
axis.z = 0
angle = math.atan2(-axis.x, -axis.y)  # rotation taking `axis` onto -Y
turn = Matrix.Rotation(angle, 4, "Z")
for o in objects:
    o.data.transform(turn)

pts = [v.co for o in objects for v in o.data.vertices]
lo = Vector(tuple(min(p[i] for p in pts) for i in range(3)))
hi = Vector(tuple(max(p[i] for p in pts) for i in range(3)))
scale = cfg["length"] / (hi.y - lo.y)
center = Vector(((hi.x + lo.x) / 2, (hi.y + lo.y) / 2, lo.z))
for o in objects:
    for v in o.data.vertices:
        v.co = (v.co - center) * scale

# Bucket materials, one per mesh in the output. A vertex color node feeds the
# base color, so the exporter writes COLOR_0.
BUCKETS = ["paint", "glass", "trim", "tyre", "rim", "light"]
bucket_mat = {}
for name in BUCKETS:
    m = bpy.data.materials.new("Car" + name.capitalize())
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    vc = m.node_tree.nodes.new("ShaderNodeVertexColor")
    vc.layer_name = "Color"
    m.node_tree.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.6
    bucket_mat[name] = m


def classify(wheel, name):
    """(bucket, color) for a face with source material `name`."""
    if wheel:
        return ("rim", RIM) if name == "Grey" else ("tyre", TYRE)
    if name in cfg["paint"]:
        s = cfg["paint"][name]
        return "paint", (s, s, s, 1)
    if name == "Windows":
        return "glass", GLASS
    if name in LAMPS:
        return "light", LAMPS[name]
    if name == "Grey":
        return "trim", GREY
    if name == "Red":
        return "trim", RED
    return "trim", BLACK


# Where the head and tail lamps are, for the client's night glow: the points of
# each lamp material's faces, by kind and side.
lamp_points = {}

for o in objects:
    wheel = "Wheel" in o.name
    old = [m.name if m else "" for m in o.data.materials]
    # the FBX may carry its own color layers: ours must be the only one
    while o.data.color_attributes:
        o.data.color_attributes.remove(o.data.color_attributes[0])
    colors = o.data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    chosen = []
    for p in o.data.polygons:
        bucket, color = classify(wheel, old[p.material_index] if old else "")
        chosen.append(BUCKETS.index(bucket))
        source = old[p.material_index] if old else ""
        if source in ("Headlights", "TailLights", "Lights") and not wheel:
            for v in p.vertices:
                co = o.data.vertices[v].co
                # the buses' plain "Lights" are told apart by which end they are on
                kind = "tail" if source == "TailLights" or (source == "Lights" and co.y > 0) else "head"
                lamp_points.setdefault((kind, co.x > 0), []).append(co.copy())
        if source == "Beacon" and cfg.get("bar"):
            color = LAMP_BLUE if p.center.x > 0 else LAMP_RED
        for i in p.loop_indices:
            colors.data[i].color = color
    o.data.materials.clear()
    for name in BUCKETS:
        o.data.materials.append(bucket_mat[name])
    for p, index in zip(o.data.polygons, chosen):
        p.material_index = index


def lamp_spot(kind):
    """A lamp pair's right-hand center in glTF axes (x right, y up, z to the nose)."""
    pts = lamp_points[(kind, True)] + [Vector((-c.x, c.y, c.z)) for c in lamp_points[(kind, False)]]
    # only the lamps at the car's end: the cop's red siren also uses TailLights
    end = min(c.y for c in pts) if kind == "head" else max(c.y for c in pts)
    pts = [c for c in pts if abs(c.y - end) < cfg.get("lamp_window", 0.5)]
    c = sum(pts, Vector()) / len(pts)
    return [round(c.x, 3), round(c.z, 3), round(-c.y, 3)]


print("CARLAMPS", key, dict(head=lamp_spot("head"), tail=lamp_spot("tail")))

bpy.ops.object.select_all(action="DESELECT")
for o in objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = objects[0]
bpy.ops.object.join()
car = bpy.context.object
# Marks the window vertices, so the distance twin's decimation can protect them
# (flat quads are the cheapest thing to collapse, and the windows are flat).
held = {BUCKETS.index("glass")}
car.vertex_groups.new(name="glass").add(
    sorted({v for p in car.data.polygons if p.material_index in held for v in p.vertices}),
    1.0,
    "REPLACE",
)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.mesh.separate(type="MATERIAL")
bpy.ops.object.mode_set(mode="OBJECT")

parts = {}
for o in list(bpy.context.scene.objects):
    if o.type != "MESH":
        continue
    if not o.data.polygons:
        bpy.data.objects.remove(o)
        continue
    bucket = o.data.materials[o.data.polygons[0].material_index].name[3:].lower()
    o.name = bucket
    o.data.name = bucket
    parts[bucket] = o

def tris_of(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def split_by_material(obj):
    """Separates `obj` into one object per bucket material, named after it."""
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.separate(type="MATERIAL")
    bpy.ops.object.mode_set(mode="OBJECT")
    # free the names of the meshes joined away (they linger as orphans)
    bpy.data.orphans_purge(do_recursive=True)
    out = {}
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH" or o in parts.values():
            continue
        if not o.data.polygons:
            bpy.data.objects.remove(o)
            continue
        name = o.data.materials[o.data.polygons[0].material_index].name[3:].lower()
        o.name = o.data.name = name
        out[name] = o
    return out


def quadrant(co):
    """Which wheel a point belongs to: (right of center, toward the tail)."""
    return (co.x > 0, co.y > 0)


def wheel_centres(tyre):
    """The four wheels as {quadrant: (center, radius, width)}: the tyre vertices
    grouped by side (x) and end (y), each group's bounding box (the axle runs
    along x)."""
    groups = {}
    # only vertices a face uses: a thinned body can leave loose ones behind
    used = {v for p in tyre.data.polygons for v in p.vertices}
    for i in sorted(used):
        co = tyre.data.vertices[i].co
        groups.setdefault(quadrant(co), []).append(co.copy())
    assert len(groups) == 4, "expected four wheels"
    out = {}
    for q, pts in groups.items():
        xs, ys, zs = ([c[i] for c in pts] for i in range(3))
        centre = Vector(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, (min(zs) + max(zs)) / 2))
        out[q] = (centre, max(max(ys) - min(ys), max(zs) - min(zs)) / 2, max(xs) - min(xs))
    return out


def lone_wheel(obj, q, centre):
    """Keeps only the faces of wheel `q`, moved so the wheel's center is the origin."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.delete(
        bm, geom=[f for f in bm.faces if quadrant(f.calc_center_median()) != q], context="FACES"
    )
    bmesh.ops.translate(bm, verts=bm.verts, vec=-centre)
    bm.to_mesh(obj.data)
    bm.free()


def wheel_disc(radius, width):
    """A plain 10-sided disc at the origin, axle along x: the distance twin's wheel."""
    bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=radius, depth=width, rotation=(0, math.pi / 2, 0))
    d = bpy.context.object
    while d.data.uv_layers:
        d.data.uv_layers.remove(d.data.uv_layers[0])
    d.data.materials.append(bucket_mat["tyre"])
    colors = d.data.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for c in colors.data:
        c.color = TYRE
    d.name = d.data.name = "tyre"
    return d


# The wheels leave the body: one wheel (front, +x side) at the origin for the
# client to instance, and where the four sit, for BODY_WHEELS. glTF is x right,
# y up, z toward the nose; Blender's y is -z and its z is up.
centres = wheel_centres(parts["tyre"])
proto = (True, False)
proto_centre = centres[proto][0]
front = [c for q, (c, _, _) in centres.items() if not q[1]]
rear = [c for q, (c, _, _) in centres.items() if q[1]]
radius, width = centres[proto][1], centres[proto][2]
print(
    "CARWHEELS",
    key,
    dict(
        radius=round(radius, 3),
        width=round(width, 3),
        y=round(proto_centre.z, 3),
        frontX=round(sum(abs(c.x) for c in front) / 2, 3),
        rearX=round(sum(abs(c.x) for c in rear) / 2, 3),
        frontZ=round(-sum(c.y for c in front) / 2, 3),
        rearZ=round(-sum(c.y for c in rear) / 2, 3),
    ),
)
for name in ("tyre", "rim"):  # the buses have no hubs
    if name in parts:
        lone_wheel(parts[name], proto, proto_centre)

if detail == "lo":
    # The distance twin: the body thinned as one mesh (so paint, trim and
    # glass cannot pull apart at the seams), a plain disc for the wheel, no hubs.
    if "rim" in parts:
        bpy.data.objects.remove(parts.pop("rim"))
    bpy.data.objects.remove(parts.pop("tyre"))
    tyre = wheel_disc(radius, width)
    # glTF bodies keep their lamps out of the thinning (it would drop them all,
    # and the client reads the light mesh): a few triangles each, thinned alone
    held_lamps = key in GLTF_KEYS and "light" in parts
    body_parts = [
        parts.pop(name) for name in ("paint", "trim", "glass", "light") if name in parts and not (held_lamps and name == "light")
    ]
    if held_lamps:
        decimate(parts["light"], GLTF_LO_LAMP_TRIS)
    bpy.ops.object.select_all(action="DESELECT")
    for o in body_parts:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body_parts[0]
    bpy.ops.object.join()
    body = bpy.context.object
    # the joined mesh keeps the first part's name; free "paint" for the split
    body.name = body.data.name = "lodbody"
    # about 850 triangles for the body: the low tier draws this twin from
    # every distance, and the budget (src/game/city/budget.ts) prices a dozen.
    # The windows are held back from the decimation: left to it, the cheap
    # flat quads of the glass collapse first and the glass goes thin.
    mod = body.modifiers.new("lod", "DECIMATE")
    mod.ratio = min(1.0, 840 / tris_of(body))
    mod.use_symmetry = True
    mod.symmetry_axis = "X"
    mod.vertex_group = "glass"
    mod.invert_vertex_group = True  # weight 1 here means "collapse freely"
    mod.vertex_group_factor = 10.0
    bpy.ops.object.modifier_apply(modifier=mod.name)
    parts.update(split_by_material(body))
    parts["tyre"] = tyre

total = sum(len(o.data.polygons) for o in parts.values())
tris = 0
for o in parts.values():
    for p in o.data.polygons:
        tris += len(p.vertices) - 2
print("CARTRIS", key, detail, tris, {b: sum(len(p.vertices) - 2 for p in o.data.polygons) for b, o in parts.items()})

# loose vertices (left over from thinning) would widen bounds and bloat the file
for o in parts.values():
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(o.data)
    bm.free()

bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=output, export_format="GLB", use_selection=True)
