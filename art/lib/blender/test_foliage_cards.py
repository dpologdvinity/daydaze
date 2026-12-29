"""Blender self-test for foliage_cards. Run:

  nice -n 19 timeout 600 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_foliage_cards.py

Builds a synthetic 4000-card canopy (alpha-cut leaf quads) and checks card
detection, edge bleed (colors filled, alpha untouched), recolor (hue moves,
alpha and MASK survive), and the far LOD (<= 1500 triangles, coverage kept).
Not run by CI (needs Blender).
"""

from __future__ import annotations

import os
import sys

import bmesh
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import foliage_cards as fc  # noqa: E402
import kitbash  # noqa: E402

kitbash.clean_scene()
rng = np.random.default_rng(3)


def leaf_material(name: str, size: int = 64) -> bpy.types.Material:
    """Green disc leaf on a transparent background whose hidden color is black (the dark-fringe case)."""
    yy, xx = np.mgrid[0:size, 0:size]
    disc = (xx - size / 2) ** 2 + (yy - size / 2) ** 2 < (size * 0.35) ** 2
    px = np.zeros((size, size, 4), dtype=np.float32)
    px[disc] = (0.1, 0.6, 0.1, 1.0)
    img = bpy.data.images.new(f"{name}_img", size, size, alpha=True)
    img.pixels.foreach_set(px.ravel())
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    pr = nt.nodes["Principled BSDF"]
    nt.links.new(t.outputs["Color"], pr.inputs["Base Color"])
    gt = nt.nodes.new("ShaderNodeMath")
    gt.operation = "GREATER_THAN"
    nt.links.new(t.outputs["Alpha"], gt.inputs[0])
    nt.links.new(gt.outputs["Value"], pr.inputs["Alpha"])
    return m


def canopy(n: int, mat: bpy.types.Material) -> bpy.types.Object:
    """n separate 0.2 m quads scattered in a 4 m ball, one polygon each, with UVs."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for _ in range(n):
        c = rng.normal(0, 1.0, 3) * (1, 1, 0.7) + (0, 0, 4)
        vs = [bm.verts.new((c[0] + dx, c[1] + dy, c[2])) for dx, dy in ((-.1, -.1), (.1, -.1), (.1, .1), (-.1, .1))]
        f = bm.faces.new(vs)
        for lp, u in zip(f.loops, ((0, 0), (1, 0), (1, 1), (0, 1)), strict=True):
            lp[uv].uv = u
    me = bpy.data.meshes.new("canopy")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new("canopy", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


mat = leaf_material("leaf")
cards = canopy(4000, mat)
assert fc.is_card_group(cards), fc.card_group_stats(cards)
panel = bpy.data.objects.new("panel", bpy.data.meshes.new("panel"))
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=2.0)
bm.to_mesh(panel.data)
bm.free()
bpy.context.scene.collection.objects.link(panel)
assert not fc.is_card_group(panel)  # one big panel is not a canopy

# bleed: hidden black texels get leaf green, alpha identical
img = kitbash._socket_image(mat, "Base Color")
w, h = img.size
before = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(before)
before = before.reshape(h, w, 4)
filled = fc.bleed_edges(img, iterations=64)  # corners of the 64 px atlas are far from the leaf
after = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(after)
after = after.reshape(h, w, 4)
assert filled > 0 and np.array_equal(before[..., 3], after[..., 3])
hidden = before[..., 3] < 0.5
assert (before[hidden][:, 1] == 0).all()
assert after[hidden][:, 1].min() > 0.5, after[hidden][:, 1].min()  # every hidden texel now green
assert np.array_equal(before[~hidden], after[~hidden])  # opaque texels unchanged

# recolor: hue shifts green toward blue, alpha untouched, keep_below_sat leaves a gray stem alone
px = np.empty(w * h * 4, dtype=np.float32)
img.pixels.foreach_get(px)
px = px.reshape(h, w, 4)
px[:4, :4] = (0.5, 0.5, 0.5, 1.0)  # a gray, fully opaque corner
img.pixels.foreach_set(px.ravel())
fc.recolor_cards(mat, hue_shift=0.3, keep_below_sat=0.2)
new = kitbash._socket_image(mat, "Base Color")
assert new is not img
out = np.empty(w * h * 4, dtype=np.float32)
new.pixels.foreach_get(out)
out = out.reshape(h, w, 4)
assert np.array_equal(out[..., 3], px[..., 3]), "alpha changed"
assert np.allclose(out[:4, :4], px[:4, :4], atol=0.01)  # 8-bit storage rounds, "gray stem recolored"
hsv_old = kitbash._rgb_to_hsv(px[32, 32, :3][None])[0]
hsv_new = kitbash._rgb_to_hsv(out[32, 32, :3][None])[0]
assert abs(((hsv_new[0] - hsv_old[0] - 0.3) + 0.5) % 1 - 0.5) < 0.02, (hsv_old, hsv_new)
pr = kitbash.ensure_principled(mat)
assert pr.inputs["Alpha"].links[0].from_node.operation == "GREATER_THAN"  # still MASK
try:
    fc.recolor_cards(bpy.data.materials.new("plain"))
    raise AssertionError("no-image material accepted")
except ValueError:
    pass

# far LOD: 4000 quads (8000 tris) + a 25k-tri trunk -> <= 1500 tris
bpy.ops.mesh.primitive_uv_sphere_add(segments=160, ring_count=80, radius=0.4)
trunk = bpy.context.active_object
lod = fc.make_far_lod([cards], max_tris=1500, trunk=trunk, trunk_tris=300)
far, far_trunk = lod
tris = sum(len(p.vertices) - 2 for o in lod for p in o.data.polygons)
assert tris <= 1500, tris
assert far["far_lod_stride"] == 7 and far["far_lod_cards_kept"] == 572, (far["far_lod_stride"], far["far_lod_cards_kept"])  # ceil(8000 / 1200)
area = sum(p.area for p in far.data.polygons)
assert abs(area / (4000 * 0.04) - 1) < 0.05, area  # grown by sqrt(stride): the same leaf area as the source
assert far.data.materials[0] is mat and far.data.uv_layers.active is not None
uvs = {tuple(round(c, 3) for c in lp.uv) for lp in far.data.uv_layers.active.data}
assert uvs == {(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)}, uvs
assert far_trunk.data.polygons and sum(len(p.vertices) - 2 for p in far_trunk.data.polygons) <= 330
assert len(cards.data.polygons) == 4000 and sum(len(p.vertices) - 2 for p in trunk.data.polygons) > 20000, "source changed"
lo_c, hi_c = kitbash.world_bbox([cards])
lo_f, hi_f = kitbash.world_bbox([far])
assert (hi_f - lo_f).length > 0.8 * (hi_c - lo_c).length, "far canopy shrank"

# under the cap already: stride 1, nothing dropped; several objects are fine
small = canopy(10, mat)
small2 = canopy(10, mat)
only = fc.make_far_lod([small, small2], max_tris=1500)
assert only[0]["far_lod_stride"] == 1 and len(only[0].data.polygons) == 20 and len(only) == 1
assert fc.card_group_stats(canopy(50, mat))["area_ratio"] > 0
scaled = canopy(200, mat)
scaled.scale = (10, 10, 10)  # world size drives the card test, not local coordinates
assert fc.is_card_group(scaled) == fc.is_card_group(canopy(200, mat)), "area ignored object scale"
try:
    fc.make_far_lod([], max_tris=1500)
    raise AssertionError("no cards accepted")
except ValueError:
    pass
# Multi-triangle cards: 600 curved cards of 3 triangles each (a strip bent in the middle). Striding over cards keeps
# every kept card whole (3 triangles, one connected piece); the old per-polygon stride cut leaves into pieces.
def strip_canopy(n: int, mat: bpy.types.Material) -> bpy.types.Object:
    """n curved leaf cards of 3 triangles each (a strip bent in the middle), scattered like `canopy`."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    for _ in range(n):
        c = rng.normal(0, 1.0, 3) * (1, 1, 0.7) + (0, 0, 4)
        a = [bm.verts.new((c[0] - 0.15, c[1] - 0.1, c[2])), bm.verts.new((c[0] - 0.15, c[1] + 0.1, c[2])),
             bm.verts.new((c[0], c[1] - 0.1, c[2] + 0.04)), bm.verts.new((c[0], c[1] + 0.1, c[2] + 0.04)),
             bm.verts.new((c[0] + 0.15, c[1] - 0.1, c[2])), bm.verts.new((c[0] + 0.15, c[1] + 0.1, c[2]))]
        for tri in ((0, 1, 2), (1, 3, 2), (2, 3, 4)):  # 3 triangles of one curved leaf
            f = bm.faces.new([a[i] for i in tri])
            for lp in f.loops:
                lp[uv].uv = (0.5, 0.5)
    me = bpy.data.meshes.new("strips")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    ob = bpy.data.objects.new("strips", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


strips = strip_canopy(600, mat)  # 1800 triangles
groups = fc._card_groups([strips])
assert len(groups) == 600 and {len(ps) for _, ps in groups} == {3}, (len(groups), {len(ps) for _, ps in groups})
lod2 = fc.make_far_lod([strips], max_tris=900)  # stride 2: every 2nd card
f2 = lod2[0]
assert f2["far_lod_stride"] == 2 and f2["far_lod_cards_kept"] == 300 and len(f2.data.polygons) == 900, (f2["far_lod_stride"], f2["far_lod_cards_kept"], len(f2.data.polygons))
bm2 = bmesh.new()
bm2.from_mesh(f2.data)
comps = fc._card_groups([f2])
assert len(comps) == 300 and all(len(ps) == 3 for _, ps in comps), "a card was cut into pieces"
bm2.free()

# Trunk: a UV-split mesh (every edge split, like an importer) still reaches trunk_tris because the far LOD welds it first.
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=0.4)
split_trunk = bpy.context.active_object
bm3 = bmesh.new()
bm3.from_mesh(split_trunk.data)
bmesh.ops.split_edges(bm3, edges=[e for i, e in enumerate(bm3.edges) if i % 3 == 0])
bm3.to_mesh(split_trunk.data)
bm3.free()
lod3 = fc.make_far_lod([cards], max_tris=1500, trunk=split_trunk, trunk_tris=300)
got = sum(len(p.vertices) - 2 for p in lod3[1].data.polygons)
assert got <= 300 and lod3[1]["far_lod_trunk_tris"] == got, got

# Trunk that cannot reach the cap (Decimate's ratio floor is 0.2 percent, so 1 triangle out of 1200 is unreachable): loud, not silent.
soup = bpy.data.meshes.new("soup")
vs, fs = [], []
for i in range(1200):
    vs += [(i * 3.0, 0, 0), (i * 3.0 + 1, 0, 0), (i * 3.0, 1, 0)]
    fs.append((3 * i, 3 * i + 1, 3 * i + 2))
soup.from_pydata(vs, [], fs)
soup_ob = bpy.data.objects.new("soup", soup)
bpy.context.scene.collection.objects.link(soup_ob)
import warnings
with warnings.catch_warnings(record=True) as caught:
    warnings.simplefilter("always")
    soup_lod = fc.make_far_lod([small], max_tris=1500, trunk=soup_ob, trunk_tris=1)
n_soup = sum(len(p.vertices) - 2 for p in soup_lod[1].data.polygons)
assert n_soup > 1 and soup_lod[1]["far_lod_trunk_tris"] == n_soup, n_soup
assert any(issubclass(w.category, RuntimeWarning) and str(n_soup) in str(w.message) for w in caught), [str(w.message) for w in caught]
try:
    fc.make_far_lod([small], max_tris=1500, trunk=soup_ob, trunk_tris=1, on_trunk_stall="raise")
    raise AssertionError("stalled trunk accepted with on_trunk_stall=raise")
except RuntimeError as e:
    assert "stalled" in str(e), e

# Cards that touch at ONE vertex (a shared attach point) are separate cards, and the far LOD keeps them.
attach = bpy.data.meshes.new("attach")
attach.from_pydata([(0, 0, 0), (1, 0, 0), (0, 1, 0), (-1, 0, 0), (0, -1, 0)], [], [(0, 1, 2), (0, 3, 4)])
attach.uv_layers.new(name="UVMap")
attach.materials.append(mat)
attach_ob = bpy.data.objects.new("attach", attach)
bpy.context.scene.collection.objects.link(attach_ob)
assert len(fc._card_groups([attach_ob])) == 2, len(fc._card_groups([attach_ob]))
assert fc.make_far_lod([attach_ob], max_tris=10)[0]["far_lod_cards_kept"] == 2

print("FOLIAGE SELFTEST OK")
