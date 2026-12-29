"""Import the licensed sidewalk cooler, stool and individual produce crates.

Run from a worktree using the original Sketchfab ZIP directory:
    nice -n 19 blender -b -t 1 --factory-startup --python-exit-code 1 \
        --python art/street/import_vendor_details.py -- /path/to/source-zips
STREET_FOOD_GLTF_CLI can point at an installed glTF Transform 4.5.1 CLI.
"""
# Sources are the owner's original Sketchfab ZIPs (never committed); outputs go to public/models/meshy/street/.
import io
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
from zipfile import ZipFile

import bpy

ROOT = Path(__file__).resolve().parents[2]
SOURCE = Path(sys.argv[sys.argv.index("--") + 1])
DEST = ROOT / "public/models/meshy/street"
CLI = os.environ.get("STREET_FOOD_GLTF_CLI")
COMMAND = [CLI] if CLI else ["npx", "-y", "@gltf-transform/cli@4.5.1"]


def unpack_files(archive, folder):
    """Extract the archive's files flat into folder, dropping its internal directories."""
    folder.mkdir(parents=True, exist_ok=True)
    for entry in archive.infolist():
        if not entry.is_dir():
            (folder / Path(entry.filename).name).write_bytes(archive.read(entry))


def material_from_maps(name, folder, color, normal, metallic=None, roughness=None):
    """Build a Principled material from texture maps in folder (color, normal and optional metallic or roughness)."""
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Roughness"].default_value = 0.8
    for filename, socket in [
        (color, "Base Color"), (normal, "Normal"),
        (metallic, "Metallic"), (roughness, "Roughness"),
    ]:
        if not filename:
            continue
        image = bpy.data.images.load(str(folder / filename))
        texture = nodes.new("ShaderNodeTexImage")
        texture.image = image
        if socket != "Base Color":
            image.colorspace_settings.name = "Non-Color"
        if socket == "Normal":
            normal_map = nodes.new("ShaderNodeNormalMap")
            links.new(texture.outputs["Color"], normal_map.inputs["Color"])
            links.new(normal_map.outputs["Normal"], shader.inputs[socket])
        else:
            links.new(texture.outputs["Color"], shader.inputs[socket])
    return material


def export_mesh(obj, material, path):
    """Give obj a single material and export it as a GLB."""
    obj.data.materials.clear()
    obj.data.materials.append(material)
    for poly in obj.data.polygons:
        poly.material_index = 0
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB", use_selection=True)


def optimize(source, name, ratio=1, texture_size=1024):
    """Run gltf-transform optimize (meshopt, WebP textures, optional simplify) into DEST."""
    subprocess.run([
        *COMMAND, "optimize", str(source), str(DEST / f"{name}.glb"),
        "--compress", "meshopt", "--texture-compress", "webp",
        "--texture-size", str(texture_size), "--instance", "false",
        "--palette", "false", "--simplify", str(ratio < 1).lower(),
        "--simplify-ratio", str(ratio), "--simplify-error", "0.08",
    ], check=True, cwd=ROOT)


def twins(path, name, ratio):
    """Write the near GLB and a smaller far (-lo) twin at ratio and 256 px textures."""
    optimize(path, name)
    optimize(path, f"{name}-lo", ratio, 256)


with TemporaryDirectory(prefix="daydaze-vendor-details-") as directory:
    temp = Path(directory)
    with ZipFile(SOURCE / "vietnamese-red-plastic-stool-game-ready-pbr.zip") as archive:
        stool = temp / "stool.glb"
        stool.write_bytes(archive.read("source/VN_PlasticStool_Red.glb"))
    twins(stool, "vendor-stool", 0.3)

    cooler = temp / "cooler"
    with ZipFile(SOURCE / "cooler-box.zip") as archive:
        unpack_files(archive, cooler)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(cooler / "Ice box.fbx"))
    material = material_from_maps(
        "Cooler PBR", cooler, "Ice_box_Ice_box_BaseColor.png",
        "Ice_box_Ice_box_Normal.png", "Ice_box_Ice_box_Metallic.png",
        "Ice_box_Ice_box_Roughness.png",
    )
    model = next(obj for obj in bpy.context.scene.objects if obj.type == "MESH")
    path = temp / "cooler.glb"
    export_mesh(model, material, path)
    twins(path, "vendor-cooler", 0.3)

    crate = temp / "crate"
    with ZipFile(SOURCE / "wooden-vegetable-crate.zip") as archive:
        with ZipFile(io.BytesIO(archive.read("source/woodenvegetablecrate.zip"))) as inner:
            unpack_files(inner, crate)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=str(crate / "wooden_vegetable_crate_pack.fbx"))
    material = material_from_maps(
        "Produce crate PBR", crate, "wooden_vegetable_crate_BaseColor.png",
        "wooden_vegetable_crate__Normal.png",
    )
    for name, object_name in [
        ("vendor-produce-crate", "wooden_vegetable_crate"),
        ("vendor-shallow-crate", "wooden_vegetable_crate.1"),
    ]:
        path = temp / f"{name}.glb"
        export_mesh(bpy.data.objects[object_name], material, path)
        optimize(path, name)
