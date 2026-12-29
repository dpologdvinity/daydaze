"""Create edited variants with clearer passageways from the original Meshy GLBs."""
from pathlib import Path
import json
import math

import bmesh
import bpy

review = Path(__file__).parent
batch = review.parent
assets = {item["name"]: item for item in json.loads((batch / "manifest.json").read_text())["assets"]}
sizes = {item["name"]: item for item in json.loads((review / "placement-manifest.json").read_text())}

def positions(obj):
    return [obj.matrix_world @ v.co for v in obj.data.vertices]

def reset_import(name):
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.import_scene.gltf(filepath=str(batch / assets[name]["file"]))
    obj, = [item for item in bpy.context.scene.objects if item.type == "MESH"]
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    points = positions(obj)
    low = [min(v[i] for v in points) for i in range(3)]
    high = [max(v[i] for v in points) for i in range(3)]
    center = [(a+b)/2 for a,b in zip(low,high)]
    rule = sizes[name]
    axis = {"x": 0, "y": 2, "z": 1}[rule["target_axis"]]
    scale = rule["target_meters"] / (high[axis]-low[axis])
    for vert in obj.data.vertices:
        vert.co.x = (vert.co.x-center[0])*scale
        vert.co.y = (vert.co.y-center[1])*scale
        vert.co.z = (vert.co.z-low[2])*scale
    obj.data.update()
    return obj

def widen(x, inner, replacement, outer):
    distance = abs(x)
    if distance >= outer:
        return x
    if distance <= inner:
        value = distance * replacement / inner
    else:
        value = replacement + (outer-replacement)*(distance-inner)/(outer-inner)
    return math.copysign(value, x)

def cut_shell(obj):
    dark = bpy.data.materials.new("Lavender tunnel lining")
    dark.diffuse_color = (0.44, 0.24, 0.36, 1)
    dark.use_nodes = True
    principled = dark.node_tree.nodes.get("Principled BSDF")
    principled.inputs["Base Color"].default_value = dark.diffuse_color
    principled.inputs["Roughness"].default_value = 0.76
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.063))
    cutter = bpy.context.object
    cutter.dimensions = (0.28, 2.4, 0.214)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    cutter.data.materials.append(dark)
    bevel = cutter.modifiers.new("Rounded tunnel corner", "BEVEL")
    bevel.width = 0.034
    bevel.segments = 5
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    bpy.context.view_layer.objects.active = obj
    cut = obj.modifiers.new("Continuous playable ball passage", "BOOLEAN")
    cut.operation = "DIFFERENCE"
    cut.solver = "EXACT"
    cut.use_hole_tolerant = True
    cut.material_mode = "TRANSFER"
    cut.object = cutter
    bpy.ops.object.modifier_apply(modifier=cut.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    # Boolean intersections can leave needle triangles at the original lip.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.dissolve_degenerate(bm, dist=0.00008, edges=list(bm.edges))
    bm.to_mesh(obj.data)
    bm.free()

def repair(name):
    obj = reset_import(name)
    if name == "lagoon-links-pearl-obstacle":
        cut_shell(obj)
    else:
        for v in obj.data.vertices:
            x, y, z = v.co
            if name == "galleria-celestial-runway-backdrop":
                v.co.x = widen(x, 0.85, 1.45, 2.6)
            elif name == "velvet-moon-stage-crown":
                strength = min(1, max(0, (1.65-z)/0.9))
                v.co.x = x + strength*(widen(x, 0.24, 0.76, 1.85)-x)
            elif name == "vinyl-vault-sound-crown":
                v.co.x = x*1.45
                v.co.z = z*1.28
            elif name == "east-district-jade-tile-moon-gate":
                v.co.x = x*1.12
                v.co.z = z*1.25
    obj.data.update()
    assert len(obj.data.polygons) > 1000
    output = batch / "variants" / "geometry" / assets[name]["group"] / (name+".glb")
    output.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(output), export_format="GLB", export_apply=True)
    print("edited", name, len(obj.data.polygons), flush=True)

for slug in ("lagoon-links-pearl-obstacle", "galleria-celestial-runway-backdrop", "velvet-moon-stage-crown",
             "vinyl-vault-sound-crown", "east-district-jade-tile-moon-gate"):
    repair(slug)
