"""Hand-carried bags for the Daydaze doll: a clutch, a tote, a top-handle
bag and more, each a CC-BY Sketchfab model (fetch_hair.sh downloads them;
credited in docs/assets.md).

A carried bag is rigid in the right hand, not fitted to the body: every
vertex is bound to the hand bone at full weight, so it swings with the arm
through every clip. Each model is scaled to its real width, decimated, and
given the tinted detail map (proxies.detail_texture) the wardrobe dyes, with
its metal fittings in the shared hardware finish (accessories.hardware). A
bag's front and back handles are drawn together above the bag, so they meet
in one fist.

Placement, in the hand's rest frame: the bag hangs along the fingers (down,
when the arm hangs), is as wide as it is across the knuckles (index to
pinky), and thick away from the palm. A handle bag's handle top sits in the
curled fingers; a clutch's top edge lies against the palm. The client curls
the fingers to match (src/client/avatar/human/grip.ts, by the grip
GRIPS in src/game/avatar/wardrobe.ts gives each bag).

Exported as bag-<id>[-m].glb, like the fitted bags. Run on its own for a
quick look (after a JEWELRY_ONLY build has saved the body snapshot):
  blender --background --factory-startup --python art/doll/blender/carried.py -- /tmp/carried [m]
"""

import os
import sys
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import accessories  # noqa: E402
import jewelry  # noqa: E402
import proxies  # noqa: E402

# Where fetch_hair.sh puts the downloaded models (git-ignored); HAIR_DOWNLOADS overrides.
DOWNLOADS = Path(
    os.environ.get("HAIR_DOWNLOADS", Path(__file__).resolve().parents[3] / "local-assets" / "downloads")
)
# The one bone every carried-bag vertex is bound to, at full weight.
HAND = "mixamorig:RightHand"

# id: download folder, real width in meters, grip ("handle" holds the
# handle top in the fist, "clutch" the top edge against the palm), faces
# kept, feel (the client's roughness), metal materials, detail contrast,
# strip: drop loose parts that stand off the bag (a crossbody strap), and
# texture: the detail map's size (512; a fine weave needs more)
BAGS = {
    "clutch": dict(folder="bag-sketchfab-eeelabvisual-classic-clutch-88b83", width=0.27, grip="clutch",
                   faces=3000, feel="straw", contrast=0.25),
    "tote": dict(folder="bag-sketchfab-eeelabvisual-tote-bag-fbbb4", width=0.34, faces=2200, feel="canvas",
                 contrast=0.2),
    "top-handle": dict(folder="bag-sketchfab-jogetsu-purse-1e2b4", width=0.3, faces=3500, feel="leather",
                       metals=("Metal",), contrast=0.15),
    "bowl-bag": dict(folder="bag-sketchfab-eeelabvisual-woven-handbag-3c047", width=0.3, faces=3000,
                     feel="canvas", contrast=0.25),
    "hobo": dict(folder="bag-sketchfab-davidtest123-grey-purse-5ef7e", width=0.36, faces=3000, feel="leather",
                 contrast=0.15),
    "box-bag": dict(folder="bag-sketchfab-eeelabvisual-pine-lotus-handbag-6bc70", width=0.26, faces=3000,
                    feel="straw", contrast=0.25, strip=True),
    "basket-bag": dict(folder="bag-sketchfab-shushilda-woven-straw-basket-bag-cf911", width=0.42, faces=3500,
                       feel="straw", contrast=0.25, texture=1024),
    "briefcase": dict(folder="bag-sketchfab-bryansanchinolo-briefcase-2b576", width=0.42, faces=2500,
                      feel="leather", metals=("Team3_Sanchez_BriefcaseLocks",), contrast=0.15),
    "duffel": dict(folder="bag-sketchfab-zeps3d-sports-bag-4f3da", width=0.55, faces=3500, feel="canvas",
                   contrast=0.2),
}
# how much of the gap between front and back handles closes at the top
DRAW_IN = 0.9


def load(folder):
    """The model's meshes joined into one object, Z up, applied transforms."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(DOWNLOADS / folder / "extracted" / "scene.gltf"))
    meshes = [o for o in bpy.data.objects if o not in before and o.type == "MESH"]
    bpy.ops.object.select_all(action="DESELECT")
    for m in meshes:
        m.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    # keep the meshes where the import put them, then drop the empties
    bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM")
    for o in [o for o in bpy.data.objects if o not in before and o.type != "MESH"]:
        bpy.data.objects.remove(o)
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob


def coords(ob):
    """The mesh's vertex positions as a (n, 3) float32 array."""
    co = np.empty(len(ob.data.vertices) * 3, np.float32)
    ob.data.vertices.foreach_get("co", co)
    return co.reshape(-1, 3)


def handle_from(co, bins=40):
    """The height where the handles start: above it, the bag's slices along
    its width are mostly empty (two thin arches, not a solid body)."""
    lo, hi = co[:, 2].min(), co[:, 2].max()
    xs = np.linspace(co[:, 0].min(), co[:, 0].max(), 21)
    full = []
    for z0 in np.linspace(lo, hi, bins + 1)[:-1]:
        s = co[(co[:, 2] >= z0) & (co[:, 2] < z0 + (hi - lo) / bins)]
        cover = len(set(np.digitize(s[:, 0], xs))) / 20 if len(s) else 0
        full.append(cover > 0.6)
    top = max(i for i, f in enumerate(full) if f)
    return lo + (top + 1) * (hi - lo) / bins


def strip(ob):
    """Drop the loose parts that stand more than a few centimeters off the
    biggest one's footprint (a crossbody strap flung out to the side)."""
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    parts = [set(island) for island in islands(bm)]
    co = coords(ob)
    main = max(parts, key=len)
    lo, hi = co[list(main)].min(0), co[list(main)].max(0)
    room = 0.15 * np.ptp(co[list(main)][:, :2], axis=0)
    drop = [
        v for part in parts
        for v in (part if (co[list(part)].min(0)[:2] < lo[:2] - room).any()
                  or (co[list(part)].max(0)[:2] > hi[:2] + room).any() else ())
    ]
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in drop], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def islands(bm):
    """Each connected set of vertex indices."""
    bm.verts.ensure_lookup_table()
    seen = set()
    for v in bm.verts:
        if v.index in seen:
            continue
        seen.add(v.index)
        stack, part = [v], []
        while stack:
            x = stack.pop()
            part.append(x.index)
            for e in x.link_edges:
                o = e.other_vert(x)
                if o.index not in seen:
                    seen.add(o.index)
                    stack.append(o)
        yield part


def shape(ob, width, grip):
    """Turn the long side to X, scale it to `width`, then put the grip point
    at the origin: the handle top (drawn together) or the clutch's top edge,
    centered in X and Y."""
    co = coords(ob)
    # models come in either orientation: turn the longer horizontal side to X
    if np.ptp(co[:, 1]) > np.ptp(co[:, 0]):
        co[:, :2] = co[:, [1, 0]] * (1, -1)
    co *= width / np.ptp(co[:, 0])
    co[:, :2] -= (co[:, :2].min(0) + co[:, :2].max(0)) / 2
    co[:, 2] -= co[:, 2].min()
    if grip == "handle":
        base, top = handle_from(co), co[:, 2].max()
        t = np.clip((co[:, 2] - base) / (top - base), 0, 1)
        co[:, 1] *= 1 - DRAW_IN * t
        # the fingers close a little under the handle's top
        co[:, 2] -= top - 0.012
    else:
        co[:, 2] -= co[:, 2].max()
    ob.data.vertices.foreach_set("co", co.ravel())
    ob.data.update()


def decimate(ob, faces):
    """Collapse-decimates to about `faces` faces (no-op when already under)."""
    if len(ob.data.polygons) > faces:
        mod = ob.modifiers.new("Decimate", "DECIMATE")
        mod.ratio = faces / len(ob.data.polygons)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.modifier_apply(modifier=mod.name)


def base_image(m):
    """The file behind a material's base color, if it has one."""
    bsdf = next((n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
    links = bsdf.inputs["Base Color"].links if bsdf else ()
    node = links[0].from_node if links else None
    return bpy.path.abspath(node.image.filepath) if node and node.type == "TEX_IMAGE" else None


def masked(path, name):
    """The texture with its dark texels (the atlas padding between the UV
    islands, a lining's shadowed inside) see-through, so detail_texture
    centers the shading on the bag's outside and a straw weave isn't
    bleached flat. The alpha only steers that mean: textured() leaves it
    unlinked. Saved in .cache."""
    src = bpy.data.images.load(path)
    w, h = src.size
    px = np.empty(w * h * 4, np.float32)
    src.pixels.foreach_get(px)
    bpy.data.images.remove(src)
    px = px.reshape(-1, 4)
    lum = px[:, :3].max(1)
    px[lum < 0.3 * np.percentile(lum, 90), 3] = 0
    # a JPEG loads without an alpha plane: copy into an image that has one
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels.foreach_set(px.ravel())
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".cache", "carried", f"{name}.png")
    os.makedirs(os.path.dirname(out), exist_ok=True)
    img.filepath_raw = out
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)
    return out


def dye(ob, bag, feel, metals, contrast, size):
    """Each source material becomes the dyed `<feel>_<bag>` detail (the
    client reads the feel before the underscore) or the shared metal finish."""
    for i, m in enumerate(ob.data.materials):
        if m.name.split(".")[0] in metals:
            ob.data.materials[i] = accessories.hardware("gold")
            continue
        name = f"{feel}_{bag}-{i}"
        image = base_image(m)
        if image:
            detail = proxies.detail_texture(masked(image, name), size, contrast=contrast)
            # the mask's alpha only steered the mean: ship the map opaque
            px = np.empty(len(detail.pixels), np.float32)
            detail.pixels.foreach_get(px)
            px[3::4] = 1
            detail.pixels.foreach_set(px)
            detail.pack()
            new = proxies.textured(name, detail)
        else:
            # untextured parts (a tote's straps) dye flat
            new = bpy.data.materials.new(name)
            new.use_nodes = True
        new.name = name
        ob.data.materials[i] = new


def hand_frame(ctx, grip, thick):
    """Bag space (X width, Y thickness, Z up, grip at the origin) to the
    hand's rest pose in Blender space."""
    def at(bone, end=0):
        return Vector(ctx.to_blender(ctx.ENDS[f"mixamorig:RightHand{bone}"][end])[0])

    wrist = at("")
    knuckles = (at("Index1") + at("Middle1") + at("Ring1") + at("Pinky1")) / 4
    down = (knuckles - wrist).normalized()
    across = at("Pinky1") - at("Index1")
    palm = down.cross(across).normalized()
    # the palm faces the side the fingers curl to, where the thumb sits
    if palm.dot(at("Thumb2") - wrist) < 0:
        palm = -palm
    up = -down
    # (width, palm, up) are the hand frame's axes: bag X, Y, Z
    width = palm.cross(up)
    rot = Matrix((width, palm, up)).transposed().to_4x4()
    length = (knuckles - wrist).length
    if grip == "handle":
        # the handle runs through the fist: a closed hand folds its fingers
        # back past the knuckle line, so the strap sits just above it, a
        # finger's depth off the palm bones
        spot = knuckles - down * 0.07 * length + palm * 0.016
    else:
        # the clutch's top edge rests in the palm, its face on the fingers
        spot = wrist + down * 0.35 * length + palm * (thick / 2 + 0.012)
    return Matrix.Translation(spot) @ rot


def bag(ctx, bag_id):
    """Builds one Bag_<id>: import, strip, shape, decimate, place in the hand,
    dye, and bind rigidly to the hand bone."""
    spec = BAGS[bag_id]
    grip = spec.get("grip", "handle")
    ob = load(spec["folder"])
    ob.name = f"Bag_{bag_id}"
    ob.data.name = ob.name
    if spec.get("strip"):
        strip(ob)
    shape(ob, spec["width"], grip)
    decimate(ob, spec["faces"])
    thick = float(np.ptp(coords(ob)[:, 1]))
    ob.data.transform(hand_frame(ctx, grip, thick))
    ob.data.update()
    dye(ob, bag_id, spec["feel"], spec.get("metals", ()), spec["contrast"], spec.get("texture", 512))
    for group in list(ob.vertex_groups):
        ob.vertex_groups.remove(group)
    ob.vertex_groups.new(name=HAND).add(list(range(len(ob.data.vertices))), 1.0, "REPLACE")
    for p in ob.data.polygons:
        p.use_smooth = True
    print(f"carried {bag_id}: {len(ob.data.polygons)} faces", flush=True)
    return ob


def build(ctx):
    """Every carried bag; yields Bag_<id>. CARRIED_BAGS="tote,clutch" builds some.
    A bag not downloaded yet (fetch_hair.sh) is skipped with a warning, so the
    jewelry, glasses, belts and scarves of the same build still export; the
    shipped files stay as they were (footwear.test.ts checks every one)."""
    only = os.environ.get("CARRIED_BAGS")
    for bag_id in BAGS:
        if only and bag_id not in only.split(","):
            continue
        if not (DOWNLOADS / BAGS[bag_id]["folder"] / "extracted" / "scene.gltf").is_file():
            print(f"carried {bag_id}: SKIPPED, not downloaded (run fetch_hair.sh)", flush=True)
            continue
        yield bag(ctx, bag_id)


def render(made, out):
    """A front and a side view of each bag in the rest-pose hand: <out>/<name>-<view>.png."""
    os.makedirs(out, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "TEXTURE"
    scene.render.resolution_x = scene.render.resolution_y = 500
    cam_data = bpy.data.cameras.new("cam")
    cam_data.type = "ORTHO"
    cam_data.ortho_scale = 0.75
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    for ob in made:
        ob.hide_render = True
    bpy.context.view_layer.update()
    for ob in made:
        ob.hide_render = False
        mid = sum((ob.matrix_world @ Vector(c) for c in ob.bound_box), Vector()) / 8
        for view, offset in (("front", (0, -1.5, 0)), ("side", (-1.5, 0, 0))):
            cam.location = mid + Vector(offset)
            cam.rotation_euler = (mid - cam.location).to_track_quat("-Z", "Y").to_euler()
            scene.render.filepath = os.path.join(out, f"{ob.name}-{view}.png")
            bpy.ops.render.render(write_still=True)
        ob.hide_render = True


if __name__ == "__main__":
    args = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ctx, _body = jewelry.restore("-m" if "m" in args[1:] else "")
    render(list(build(ctx)), args[0] if args else "/tmp/carried")
