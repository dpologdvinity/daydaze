"""Dev-only: counts skin defects of a garment's cover mask in a baked clip.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/skin_check.py -- \
        Top_suit-jacket [sex=male] [pack=social] [clips=idle,walk] [frames=6] [zmin=1.15] [zmax=1.45] [all=1] [faces=1] [lod=1] [pixels=1 pixels_z=0.5 pixels_dump=<dir>]

Imports the raw build (.cache/out), wears the garment and, for frames spread
over each clip, reports two defects. Holes: skin its cover_<garment> key masks
(the client hides it, tucks.ts) that is newly without cloth ahead of it along
its normal, so the background shows. Through: skin the mask leaves shown that
sits in front of the cloth (cloth just behind it, none ahead), so skin shows
through the garment. The mask key stays at 0: it marks, it never moves the
body (#1182). `clips` are action name prefixes; with none given, every clip
in the pack is checked.

Options (key=value after the part name): sex, pack, clips, frames, zmin/zmax
(height band, meters), all=1 (probe every body vertex), faces=1, lod=1 (the far
models), dump=1 (list each defect), pixels=1 pixels_z pixels_dump (also count
red skin pixels visible in rendered views of the legs), shot=<dir> shot_at
shot_z (render one pose). Runs as a flat script; prints a summary per clip.
"""

import os
import sys

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("DOLL_DIR") or os.path.join(HERE, ".cache", "out")  # DOLL_DIR=public/models/doll: the shipped parts
args = sys.argv[sys.argv.index("--") + 1 :]
part = args[0]
opts = dict(a.split("=") for a in args[1:])
sfx = "-m" if opts.get("sex") == "male" else ""
# lod=1 checks the far-LOD twins (body-lo and <garment>-lo): they only exist
# optimized, so point DOLL_DIR at public/models/doll and ANIM_DIR at the raw clips
lo = "-lo" if opts.get("lod") == "1" else ""
ANIMS = os.environ.get("ANIM_DIR") or OUT
count = int(opts.get("frames", 6))
pack = f"-{opts['pack']}" if opts.get("pack") else ""
faces_too = opts.get("faces") == "1"  # also probe each covered triangle's middle
dump = opts.get("dump") == '1'  # list each poking vertex (rest, posed)
wanted = [c for c in opts.get("clips", "").split(",") if c]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f"body{sfx}{lo}.glb"))
rig = next(o for o in bpy.data.objects if o.type == "ARMATURE")
MASK = "cover_" + part.split("_", 1)[1]
body = next(o for o in bpy.data.objects if o.type == "MESH" and o.data.shape_keys and MASK in o.data.shape_keys.key_blocks)
kind, name = part.split("_", 1)
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, f"{kind.lower()}-{name}{sfx}{lo}.glb"))
garment = None
for o in set(bpy.data.objects) - before:
    if o.type == "MESH" and o.name == part:  # not the importer's bone-shape icosphere
        for m in o.modifiers:
            if m.type == "ARMATURE":
                m.object = rig
        o.parent = rig
        garment = o
    elif o.type == "ARMATURE":
        bpy.data.objects.remove(o)
for ob in (body, garment):
    if ob.data.shape_keys:
        for kb in ob.data.shape_keys.key_blocks:
            kb.value = 0.0
before = set(bpy.data.objects)
# the raw bake (mocap.py; `pack=test` is its `-- id id` run) has the clips on
# an armature's bones; the shipped optimized ones animate bare nodes
bpy.ops.import_scene.gltf(filepath=os.path.join(ANIMS, f"anims{pack}{sfx}.glb"))
for o in set(bpy.data.objects) - before:
    bpy.data.objects.remove(o)
rig.animation_data_create()

# the vertices this garment's mask marks: the skin it covers
keys = body.data.shape_keys.key_blocks
n = len(body.data.vertices)
base, tuck = np.empty(n * 3), np.empty(n * 3)
keys["Basis"].data.foreach_get("co", base)
keys[MASK].data.foreach_get("co", tuck)
masked = np.abs(tuck - base).reshape(-1, 3).sum(1) > 1e-6
covered = np.where(masked)[0]
# the shown skin near the cloth, where it could come through it
_near = BVHTree.FromObject(garment, bpy.context.evaluated_depsgraph_get())
shown_near = np.array([v for v in np.where(~masked)[0] if _near.find_nearest(body.data.vertices[int(v)].co, 0.03)[0] is not None], int)
if opts.get("all") == "1":
    # every body vertex, not just the masked ones: cloth well clear of the
    # skin can still fold away from it
    covered = np.arange(n)
# zmin=1.15 looks only at the torso above the waist (meters, Blender space)
zmin = float(opts.get("zmin", -9))
zmax = float(opts.get("zmax", 9))  # 1.45 leaves out the neck, which shows above a collar
rest_z = base.reshape(-1, 3)[covered][:, 2]
covered = covered[(rest_z > zmin) & (rest_z < zmax)]
near_z = base.reshape(-1, 3)[shown_near][:, 2] if len(shown_near) else np.zeros(0)
shown_near = shown_near[(near_z > zmin) & (near_z < zmax)]
print(f"{part}: {len(covered)} of {n} body vertices masked, {len(shown_near)} shown within 3 cm of the cloth")

rest = base.reshape(-1, 3)  # bind pose, untucked
covered_set = set(int(v) for v in covered)
sc = bpy.context.scene


def poking():
    """Holes: masked vertices with no cloth ahead of them along their own
    normal in the current pose, each with its distance outside the cloth;
    and through: shown vertices with cloth up to 3 cm behind them and none
    ahead (keyed -1 - vertex, distance 0)."""
    dg = bpy.context.evaluated_depsgraph_get()
    bvh = BVHTree.FromObject(garment, dg)
    ev = body.evaluated_get(dg)
    me = ev.to_mesh()
    out = {}
    for v in covered:
        # local space: a clip may move the rig object itself, and the cloth's BVH is local too
        p = me.vertices[v].co
        if bvh.ray_cast(p, me.vertex_normals[v].vector, 0.08)[0] is None:
            loc, nor, _f, _d = bvh.find_nearest(p, 0.2)
            out[int(v)] = (p - loc).dot(nor) if loc is not None else 0.0
            if dump:
                print("HOLE", int(v), [round(float(c), 3) for c in rest[v]], "posed", [round(c, 3) for c in p])
    for v in shown_near:
        p, nv = me.vertices[v].co, me.vertex_normals[v].vector
        if bvh.ray_cast(p, -nv, 0.03)[0] is not None and bvh.ray_cast(p, nv, 0.08)[0] is None:
            out[-1 - int(v)] = 0.0
            if dump:
                print("THROUGH", int(v), [round(float(c), 3) for c in rest[v]], "posed", [round(c, 3) for c in p])
    if faces_too:
        # a flat cloth triangle can cut a chord through a creased skin triangle
        # (the back of a bent knee) with every vertex of both still in order
        for poly in me.polygons:
            if not all(int(v) in covered_set for v in poly.vertices):
                continue
            if bvh.ray_cast(poly.center, poly.normal, 0.08)[0] is None:
                loc, nor, _f, _d = bvh.find_nearest(poly.center, 0.2)
                out[n + poly.index] = (poly.center - loc).dot(nor) if loc is not None else 0.0
    ev.to_mesh_clear()
    return out


def probe_z(key):
    """Bind-pose height of a probe: a vertex, or a triangle (key >= n)."""
    if key < 0:
        return rest[-1 - key][2]
    if key < n:
        return rest[key][2]
    return rest[list(body.data.polygons[key - n].vertices)][:, 2].mean()




def legs_only():
    """A render copy of the body that is only its legs: the faces any of whose
    vertices has under half its weight on the thighs and calves go, so hands,
    feet, hips and head cannot count as skin showing through cloth, and so do
    those within 6 cm of the garment's lowest edge, where bare skin is meant
    to show (an ankle under a flared hem)."""
    import bmesh

    copy = body.copy()
    copy.data = body.data.copy()
    sc.collection.objects.link(copy)
    names = {g.index: g.name for g in copy.vertex_groups}
    leg = {n for n in names.values() if n.endswith(("UpLeg", "Leg"))}
    bm = bmesh.new()
    bm.from_mesh(copy.data)
    deform = bm.verts.layers.deform.active
    floor = min(v.co.z for v in garment.data.vertices) + 0.06
    gone = [
        f
        for f in bm.faces
        if any(
            sum(w for gi, w in v[deform].items() if names[gi] in leg) < 0.5 or v.co.z < floor
            for v in f.verts
        )
    ]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(copy.data)
    bm.free()
    return copy


looked = {}  # clip -> (most skin pixels in one view,)
clip_now = [""]  # the clip being looked at
legs = legs_only() if opts.get("pixels") == "1" else None


def setup_render():
    """Workbench, skin red over blue cloth, only the body and the garment."""
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "OBJECT"
    shown_body = legs or body
    shown_body.color, garment.color = (0.9, 0.2, 0.2, 1), (0.2, 0.4, 0.9, 1)
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.hide_render = o not in (shown_body, garment)


def seen(height):
    """Skin pixels showing in the current pose, summed over five views of the
    legs (behind, behind each side, each side) in a 360 px orthographic frame
    one meter across, centered `height` meters up. Only the legs' band is
    judged (a quarter to three quarters of a meter either side of `height`), so shoes, a swinging hand and the hip do not count."""
    from mathutils import Vector

    setup_render()
    cam = bpy.data.objects.get("pixcam") or bpy.data.objects.new("pixcam", bpy.data.cameras.new("pixcam"))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    cam.data.type = "ORTHO"
    cam.data.ortho_scale = 1.0
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 360
    sc.render.film_transparent = True
    total = 0
    for dx, dy in ((0, 1), (0.7, 0.7), (-0.7, 0.7), (1, 0), (-1, 0)):
        cam.location = (dx * 3, dy * 3, height)
        cam.rotation_euler = Vector((-dx, -dy, 0)).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = os.path.join(bpy.app.tempdir, "seen.png")
        bpy.ops.render.render(write_still=True)
        img = bpy.data.images.load(sc.render.filepath, check_existing=False)
        # rows 90 to 270 of 360, bottom up: 0.25 to 0.75 m about the center
        px = np.array(img.pixels[:]).reshape(360, 360, 4)[90:270].reshape(-1, 4)
        bpy.data.images.remove(img)
        # skin is red over blue cloth; the studio light shades both, so compare channels
        n = int(((px[:, 3] > 0.5) & (px[:, 0] > px[:, 2] * 1.6) & (px[:, 0] > 0.15)).sum())
        total += n
        # pixels_dump=<dir> keeps the view with the most skin of each clip
        if opts.get("pixels_dump") and n > looked.get(clip_now[0], (0,))[0]:
            import shutil

            os.makedirs(opts["pixels_dump"], exist_ok=True)
            shutil.copy(sc.render.filepath, os.path.join(opts["pixels_dump"], f"{clip_now[0]}.png"))
            looked[clip_now[0]] = (n,)
    return total


# skin the cloth never covers in the bind pose (a neck above a collar, an
# armpit) isn't a pose's fault: only what a clip newly uncovers counts
sc.frame_set(1)
bind = set(poking())
print(f"  bind pose: {sum(k >= 0 for k in bind)} holes, {sum(k < 0 for k in bind)} shown through")
worst_depth = {}
shown = {}
for act in sorted(bpy.data.actions, key=lambda a: a.name):
    if wanted and not any(act.name.startswith(w) for w in wanted):
        continue
    rig.animation_data.action = act
    if act.slots:
        rig.animation_data.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    clip_now[0] = act.name
    worst, worst_at, where, worst_split = 0, 0, {}, (0, 0)
    for i in range(count):
        sc.frame_set(int(f0 + (f1 - f0) * i / count))
        new = {v: d for v, d in poking().items() if v not in bind}
        for v, d in new.items():
            where[int(probe_z(v) * 10)] = where.get(int(probe_z(v) * 10), 0) + 1
            worst_depth[v] = max(worst_depth.get(v, 0.0), d)
        if len(new) > worst:
            worst, worst_at = len(new), i
            worst_split = (sum(k >= 0 for k in new), sum(k < 0 for k in new))
        if opts.get("pixels") == "1":
            px = seen(float(opts.get("pixels_z", 0.5)))
            # the pixels at the first frame stand for the bare skin of the pose
            shown[act.name] = max(shown.get(act.name, 0), px)
    print(f"  {act.name}: worst {worst} new (holes {worst_split[0]}, through {worst_split[1]}; frame {worst_at}/{count}), by height {dict(sorted(where.items()))}" + (f", skin pixels seen {shown[act.name]}" if shown else ""))

def shoot(path, aim, eye):
    """Workbench render, skin red over blue cloth, of the current frame."""
    setup_render()
    cam = bpy.data.objects.get("shotcam") or bpy.data.objects.new("shotcam", bpy.data.cameras.new("shotcam"))
    if cam.name not in sc.collection.objects:
        sc.collection.objects.link(cam)
    cam.location = eye
    d = np.array(aim) - np.array(eye)
    cam.rotation_euler = __import__("mathutils").Vector(d).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = 70
    sc.camera = cam
    sc.render.resolution_x = sc.render.resolution_y = 700
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)


if opts.get("shot"):
    # shot=<dir> shot_at=<clip>:<frame index>: renders the pose from behind
    # (and from the side) around the knee, to look at what the numbers say
    clip, idx = opts.get("shot_at", "walk-normal:5").split(":")
    act = next(a for a in bpy.data.actions if a.name == clip)
    rig.animation_data.action = act
    if act.slots:
        rig.animation_data.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    sc.frame_set(int(f0 + (f1 - f0) * int(idx) / count))
    h = float(opts.get("shot_z", 0.45))
    for tag, eye in (
        ("back", (0.0, 1.0, h)),
        ("backleft", (0.7, 0.7, h)),
        ("backright", (-0.7, 0.7, h)),
        ("side", (1.0, 0.0, h)),
    ):
        shoot(os.path.join(opts["shot"], f"{part}-{clip}-{idx}-{tag}.png"), (0.0, 0.0, h), eye)

if shown:
    print(f"SKIN PIXELS worst over clips {max(shown.values())}, mean of clips {sum(shown.values()) / len(shown):.0f}")
depths = np.array(list(worst_depth.values()))
print(
    f"{len(depths)} vertices poke in some pose; distance outside the cloth (mm) "
    f"p50 {np.percentile(depths, 50) * 1000:.1f} max {depths.max() * 1000:.1f}"
    if len(depths)
    else "no vertex pokes in any pose"
)
