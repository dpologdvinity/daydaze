"""Blender self-test for scene_kit place/export_scene/interior_lighting. Run:

  nice -n 19 timeout 900 blender --background --factory-startup --python-exit-code 1 \
      --python art/lib/blender/test_scene_kit.py

Not run by CI (needs Blender); the optimize=True check needs npx and network
(it prints SKIP and moves on when gltf-transform cannot run).
"""

from __future__ import annotations

import json
import os
import struct
import sys
import tempfile

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import kitbash  # noqa: E402
import scene_kit  # noqa: E402


def box(name: str, size: tuple[float, float, float], loc: tuple[float, float, float] = (0, 0, 0)) -> bpy.types.Object:
    """A cube resized to `size` with scale applied, centered on `loc`."""
    bpy.ops.mesh.primitive_cube_add(location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.dimensions = size
    bpy.ops.object.transform_apply(scale=True)
    return ob


def glb_json(path: str) -> dict:
    """Parse the JSON chunk of a GLB without any glTF library."""
    with open(path, "rb") as f:
        _, _, _ = struct.unpack("<III", f.read(12))
        n, _ = struct.unpack("<II", f.read(8))
        return json.loads(f.read(n))


def main() -> None:
    """Run every scene_kit check in order: place, instance_report, lights, export_scene and its restore guarantees."""
    kitbash.clean_scene(force=True)
    floor = box("Floor", (6, 6, 0.2), (0, 0, 5))
    scene_kit.place(floor, (0, 0), 0)
    assert abs(kitbash.world_bbox([floor])[0].z) < 1e-4

    table = bpy.data.objects.new("Table", None)
    bpy.context.scene.collection.objects.link(table)
    top = box("Top", (1.0, 0.6, 0.05), (0, 0, 0.7))
    leg = box("Leg", (0.1, 0.1, 0.7), (0.4, 0.2, 0.35))
    top.parent = leg.parent = table
    r = scene_kit.place(table, (1.0, 2.0), 90, on=floor)
    assert abs(r.lo.z - floor.dimensions.z) < 1e-4, r  # floor top = 0.2 once floor bottom is at 0
    assert abs(r.lo.z - kitbash.world_bbox([floor])[1].z) < 1e-4
    assert abs(table.rotation_euler.z - 1.5707963) < 1e-5
    # yaw 90: geometry baked at (0.4, 0.2) lands at (1 - 0.2, 2 + 0.4)
    lo, hi = kitbash.world_bbox([leg])
    assert abs((lo.x + hi.x) / 2 - 0.8) < 1e-4 and abs((lo.y + hi.y) / 2 - 2.4) < 1e-4, (lo, hi)
    r2 = scene_kit.place(table, (1.0, 2.0), 0)
    assert abs(r2.lo.z) < 1e-4
    scene_kit.place(table, (1.0, 2.0), 0, on=floor)

    lamp_base = box("Lamp", (0.2, 0.2, 0.4))
    scene_kit.place(lamp_base, (-1, -1), 0, on=table)
    assert abs(kitbash.world_bbox([lamp_base])[0].z - kitbash.world_bbox([top, leg])[1].z) < 1e-4

    # three linked duplicates under one Empty
    grp = bpy.data.objects.new("Books", None)
    bpy.context.scene.collection.objects.link(grp)
    shared = lamp_base.data
    for i in range(3):
        d = bpy.data.objects.new(f"Book{i}", shared)
        d.parent, d.location = grp, (i * 0.3, 0, 0.1)
        bpy.context.scene.collection.objects.link(d)
    rep = scene_kit.instance_report()
    assert rep[shared.name]["count"] == 4 and not rep[shared.name]["instanced"]  # lamp_base has no parent
    lamp_base.data = lamp_base.data.copy()
    rep = scene_kit.instance_report()
    assert rep[shared.name] == {"count": 3, "parents": ["Books"], "instanced": True}, rep

    # lights
    win = box("Glass", (1, 0.02, 1), (-3, 0, 1.5))
    plan = scene_kit.interior_lighting(bpy.context.scene, window=win, lamp=(1, 2, 1.2))
    json.dumps(plan)
    lights = [o for o in bpy.context.scene.objects if o.type == "LIGHT"]
    assert len(lights) == 3 and len(plan) == 3 and win.visible_shadow is False
    assert bpy.context.scene.view_settings.view_transform == "AgX"
    try:
        scene_kit.interior_lighting(bpy.context.scene)
    except ValueError:
        pass
    else:
        raise AssertionError("expected ValueError")

    tmp = tempfile.TemporaryDirectory(prefix="scene_kit_")
    path = os.path.join(tmp.name, "s.glb")
    keep_sel = [o for o in bpy.context.scene.objects if o.type == "LIGHT"][:1]
    for o in bpy.context.scene.objects:
        o.select_set(o in keep_sel)
    keep_active = keep_sel[0]
    bpy.context.view_layer.objects.active = keep_active
    first_root = next(o for o in bpy.context.scene.objects if o.parent is None)
    res = scene_kit.export_scene(path, extras={"light_plan": json.dumps(plan)}, optimize=False)
    assert [o for o in bpy.context.scene.objects if o.select_get()] == keep_sel, "selection not restored"
    assert bpy.context.view_layer.objects.active is keep_active, "active object not restored"
    assert "light_plan" not in bpy.context.scene and "light_plan" not in first_root, "extras left on the scene or root"
    assert res["instances"][shared.name]["instanced"]
    j = glb_json(path)
    names = {n.get("name") for n in j["nodes"]}
    assert {"Table", "Top", "Leg", "Books", "Floor", "Light_Sun"} <= names, names
    by = {n.get("name"): i for i, n in enumerate(j["nodes"])}
    assert by["Top"] in j["nodes"][by["Table"]]["children"]
    inst = [n for n in j["nodes"] if "EXT_mesh_gpu_instancing" in n.get("extensions", {})]
    assert inst, "no EXT_mesh_gpu_instancing"
    assert "light_plan" in json.dumps(j)

    try:
        o = scene_kit.export_scene(path, optimize=True)
    except (RuntimeError, OSError) as e:
        print(f"SKIP optimize=True check: gltf-transform unavailable ({str(e)[:120]})")
    else:
        j2 = glb_json(o["optimized"])
        assert {"Table", "Top", "Leg"} <= {n.get("name") for n in j2["nodes"]}, [n.get("name") for n in j2["nodes"]]
        assert any("EXT_mesh_gpu_instancing" in n.get("extensions", {}) for n in j2["nodes"])
        print("optimize ok", round(o["opt_kb"], 1), "kb")
    hid = bpy.data.objects["Books"]
    hid.hide_set(True)
    try:
        scene_kit.export_scene(path, optimize=False)
    except ValueError as e:
        assert "Books" in str(e), e
    else:
        raise AssertionError("hidden object exported silently")
    hid.hide_set(False)
    tmp.cleanup()
    print("scene_kit tests passed")


main()
