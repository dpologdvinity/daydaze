"""Pack licensed small street vendors and individual menu boards.

The source files are the owner's original Sketchfab downloads and the
Sketchfab glTF packages fetched into local-assets/downloads/street-food.
All models are centered and scaled to their prop heights by MeshyStreet.
Run after pack-street-food.sh to replace its close versions of the three
stationary vans/grill with full source geometry and larger color textures.
Run: nice -n 19 python3 art/street/pack_street_food_extras.py
"""

import json
import math
import os
import struct
import sys
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[2]
COMMON = Path(subprocess.check_output(
    ["git", "rev-parse", "--git-common-dir"], cwd=ROOT, text=True
).strip())
SOURCE = (ROOT / COMMON).resolve().parent / "local-assets/downloads/street-food"
DEST = ROOT / "public/models/meshy/street"
CLI = os.environ.get("STREET_FOOD_GLTF_CLI")
COMMAND = [CLI] if CLI else ["npx", "-y", "@gltf-transform/cli@4.5.1"]
# output name -> (source file under SOURCE, simplify ratio of the intermediate near copy, final far ratio);
# a ratio of 1 means keep the full geometry (see optimize()).
CARTS = {
    "kokorec-cart": ("street_food_vendor_challenge_-_kokorec.glb", 0.25, 0.04),
    "vietnam-drinks-cart": ("vietnam.glb", 0.25, 0.04),
    "simit-cart": ("simit-cart-f1c3d0/scene.gltf", 1, 0.35),
    "coffee-cart": ("coffee-cart-1a97f8/scene.gltf", 0.35, 0.06),
    "popcorn-vendor": ("popcorn-cart-60f3f5/scene.gltf", 1, 0.2),
}


def optimize(source, name, ratio, error, texture_size, destination=DEST, palette=True):
    """Run gltf-transform optimize (meshopt, WebP, simplify to ratio within error) into destination."""
    subprocess.run([
        *COMMAND, "optimize",
        str(source), str(destination / f"{name}.glb"), "--compress", "meshopt",
        "--texture-compress", "webp", "--texture-size", str(texture_size),
        "--instance", "false", "--palette", str(palette).lower(),
        "--simplify", str(ratio < 1).lower(),
        "--simplify-ratio", str(ratio), "--simplify-error", str(error),
    ], check=True, cwd=ROOT)


def triangle_count(path):
    """Triangle count of a GLB, read from its index accessors."""
    with path.open("rb") as stream:
        stream.read(12)
        size, _ = struct.unpack("<II", stream.read(8))
        data = json.loads(stream.read(size))
    return sum(data["accessors"][part["indices"]]["count"] // 3
               for mesh in data["meshes"] for part in mesh["primitives"])


def reduce_lod(path, temp):
    """Reduce a GLB's triangles when it has more than 1600, using a Node script or the CLI."""
    if triangle_count(path) <= 1600:
        return
    result = temp / "reduced.glb"
    script = ROOT / "art/street/reduce_food_lod.mjs"
    if CLI:
        command = ["node", str(script), CLI, str(path), str(result)]
    else:
        command = ["npm", "exec", "--package=@gltf-transform/cli@4.5.1", "--",
                   "sh", "-c", 'node "$1" "$(command -v gltf-transform)" "$2" "$3"',
                   "sh", str(script), str(path), str(result)]
    subprocess.run(command, check=True, cwd=ROOT)
    result.replace(path)


def rotated_glb(source, target, degrees):
    """Use the same glTF Y rotation as the Blender distance model."""
    with source.open("rb") as stream:
        magic, version, _ = struct.unpack("<III", stream.read(12))
        size, chunk = struct.unpack("<II", stream.read(8))
        gltf = json.loads(stream.read(size))
        binary = stream.read()
    radians = math.radians(degrees) / 2
    scene = gltf["scenes"][gltf.get("scene", 0)]
    scene_nodes = scene["nodes"]
    scene["nodes"] = [len(gltf["nodes"])]
    gltf["nodes"].append({
        "rotation": [0, math.sin(radians), 0, math.cos(radians)],
        "children": scene_nodes,
    })
    data = json.dumps(gltf, separators=(",", ":")).encode()
    data += b" " * (-len(data) % 4)
    target.write_bytes(struct.pack("<IIIII", magic, version, 20 + len(data) + len(binary),
                                  len(data), chunk) + data + binary)


def chalkboards(temp):
    """Split each downloaded chalkboard set into single-board props."""
    # Each downloaded set has four boards on display. Isolate one board of
    # each material rather than shipping the whole showroom as a prop.
    for version, folder in [
        (1, "chalkboard-v1-d989e2"),
        (2, "chalkboard-v2-cfb2f8"),
    ]:
        for variant, node_index in [("a", 2), ("b", 6)]:
            original = SOURCE / folder
            gltf = json.loads((original / "scene.gltf").read_text())
            group = gltf["nodes"][1]
            assert node_index in group["children"]
            group["children"] = [node_index]
            staged = temp / f"menu-board-{version}-{variant}"
            staged.mkdir()
            (staged / "scene.bin").symlink_to(original / "scene.bin")
            (staged / "textures").symlink_to(original / "textures", target_is_directory=True)
            path = staged / "scene.gltf"
            path.write_text(json.dumps(gltf))
            if not ("--resume" in sys.argv and (DEST / f"{staged.name}.glb").exists()):
                optimize(path, staged.name, 1, 0.001, 1024)


with TemporaryDirectory(prefix="daydaze-street-food-") as directory:
    temp = Path(directory)
    with ZipFile(SOURCE / "street-soft-drink-vietnam-xe-ban-nuoc-viet-nam.zip") as archive:
        (temp / "vietnam.glb").write_bytes(archive.read("source/xe nuoc.glb"))
    for name, (filename, near_ratio, far_ratio) in CARTS.items():
        source = temp / filename if filename == "vietnam.glb" else SOURCE / filename
        far = DEST / f"{name}-lo.glb"
        if "--high-only" not in sys.argv:
            if name == "vietnam-drinks-cart":
                if not ("--resume" in sys.argv and far.exists()):
                    # Generic permissive simplification collapses the solid
                    # panels and glass of this particular source mesh.
                    reduced = temp / "vietnam-distance.glb"
                    subprocess.run([
                        "blender", "-b", "-t", "2", "--factory-startup",
                        "--python-exit-code", "1", "--python",
                        str(ROOT / "art/street/decimate_drinks_cart.py"), "--",
                        str(source), str(reduced),
                    ], check=True, cwd=ROOT)
                    optimize(reduced, f"{name}-lo", 1, 0.001, 256)
            elif name in {"coffee-cart", "kokorec-cart"}:
                if not ("--resume" in sys.argv and far.exists()):
                    subprocess.run([
                        "blender", "-b", "-t", "2", "--factory-startup",
                        "--python-exit-code", "1", "--python",
                        str(ROOT / "art/street/import_street_food.py"), "--",
                        str(temp), "--direct-low", "--only", name,
                    ], check=True, cwd=ROOT)
                    optimize(temp / f"{name}-lo.glb", f"{name}-lo", 1, 0.001, 1024,
                             palette=False)
            else:
                if not ("--resume" in sys.argv and far.exists()):
                    # The intermediate never overwrites the shipped close model.
                    optimize(source, name, near_ratio, 0.02, 512, temp)
                    optimize(temp / f"{name}.glb", f"{name}-lo",
                             far_ratio / near_ratio, 0.2, 256)
                    reduce_lod(far, temp)
        if "--low-only" not in sys.argv:
            # Preserve the author's complete geometry and higher resolution
            # color, normal and metal/roughness maps in close views.
            optimize(source, name, 1, 0.001, 1024)
    if "--high-only" not in sys.argv:
        chalkboards(temp)
    if "--low-only" not in sys.argv:
        for model, source_name in [
            ("avika-grill", "avika_street_food_cart.glb"),
            ("hotdog-van", "hotdog.glb"),
        ]:
            optimize(SOURCE / source_name, model, 1, 0.001, 1024)
        rotated = temp / "icecream.glb"
        rotated_glb(SOURCE / "ice_cream_truck.glb", rotated, 59)
        optimize(rotated, "icecream-van", 1, 0.001, 1024)
