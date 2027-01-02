"""Renders the closet's picture tiles into public/closet/: one square image
per hair style and face preset, on the built doll, so the character creator
shows options instead of words.

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/thumbs.py [-- outfits hair figures garments]
    ... -- hair crop buzz    renders only those hair tiles (the ids come from
    HAIR_STYLES in src/game/avatar/look.ts; DOLL_OUT=public/models/doll reads the
    published GLBs, which have every style, instead of the build cache)
    ... -- hair-only trial-new    renders explicit raw model IDs, including trial hair
    not yet registered in the closet; DOLL_THUMBS_OUT sets the output folder

Run after build_doll.py, then convert to WebP (192 px) with sharp, as the
commit that added it did; the client loads `/closet/<group>-<id>.webp`. Hair tiles are three-quarter views in a warm brown;
face tiles are tight front views with only that preset's key on. Set
HAIR_TILE_TINT_ORIGINAL=1 when rendering an untextured source material with the
default chooser color; this affects the preview only, not the exported model.

The explicit `-- garments` mode imports the published meshopt garment GLBs
with Blender 5.3 or newer and writes the final 192 px WebPs directly; so do
`-- shoes`, `-- jewelry` and `-- glasses`. GARMENT_ONLY=id,id limits those modes.
The flat script renders with Eevee (Cycles for the standalone-item modes).
"""

import math
import os
import re
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from carried import BAGS as CARRIED  # noqa: E402
from thumbnail_hair import explicit_styles, original, root_colour  # noqa: E402
OUT = os.environ.get("DOLL_OUT", os.path.join(HERE, ".cache", "out"))
DEST = os.environ.get("DOLL_THUMBS_OUT", os.path.join(HERE, "..", "..", "..", "public", "closet"))

LOOK_TS = Path(HERE).parents[2] / "src" / "game" / "avatar" / "look.ts"


def hair_styles():
    """The closet's hair ids, in order, read from HAIR_STYLES in
    src/game/avatar/look.ts so a new style gets a tile without touching this script.
    Archived styles (ARCHIVED_HAIR) are skipped: their tiles live in
    archive/hair/."""
    text = LOOK_TS.read_text()
    start = text.index("export const HAIR_STYLES = [")
    ids = re.findall(r'\{ id: "([^"]+)"', text[start : text.index("\n] as const", start)])
    arc = text.index("export const ARCHIVED_HAIR = {")
    archived = set(re.findall(r'^ {2}"?([a-z-]+)"?:', text[arc : text.index("\n}", arc)], re.M))
    return [i for i in ids if i not in archived]


HAIR = hair_styles()
# salon styles wearing another style's model (HAIR_MODEL in look.ts); the
# bald style has no hair model, so its tile is the bare head
WORN_AS = {"sleek-bob": "bob", "curl-cloud": "mid-curly"}
PRESETS = {
    "eye": ["almond", "round", "hooded", "upturned", "downturned"],
    "nose": ["straight", "button", "narrow", "wide", "roman"],
    "lips": ["natural", "full", "thin", "heart", "wide"],
    "face": ["oval", "round", "heart", "square", "diamond"],
}
FIGURES = ["classic", "curvy", "slim", "athletic", "plus"]
# Outfit tiles: outfit id -> (garment files, shoes, linear color); ids match OUTFITS in
# src/game/avatar/look.ts, and the garments its OUTFIT_WEAR in src/game/avatar/wardrobe.ts
OUTFITS = {
    "flares": (["top-sport-crop", "bottom-flares"], "sneakers", (0.02, 0.6, 0.55, 1)),
    "mini": (["top-bandeau", "bottom-satin-mini"], "platforms", (0.3, 0.1, 0.9, 1)),
    "fur": (["top-bandeau", "bottom-satin-mini", "outer-fur-jacket"], "boots", (0.85, 0.82, 0.95, 1)),
    "jeans": (["top-tee", "bottom-skinny-jeans"], "sneakers", (0.9, 0.45, 0.05, 1)),
    "shorts": (["top-scoop-tee", "bottom-denim-shorts"], "sneakers", (0.03, 0.03, 0.04, 1)),
    "blouse": (["top-blouse", "bottom-pencil-skirt"], "platforms", (1.0, 0.05, 0.35, 1)),
    "tracksuit-y2k": (["top-velour-hoodie", "bottom-track-pants"], "sneakers", (1.0, 0.25, 0.6, 1)),
    "baby-tee-mini": (["top-baby-tee", "bottom-pleated-mini"], "platforms", (1.0, 0.75, 0.9, 1)),
    "sequin-slip": (["dress-sequin-gown"], "platforms", (0.95, 0.8, 0.3, 1)),
    "glam-faux-fur": (["top-bandeau", "bottom-satin-mini", "outer-fur-wrap"], "boots", (1.0, 0.1, 0.5, 1)),
    "corset-maxi": (["top-corset", "bottom-maxi-skirt"], "platforms", (0.02, 0.02, 0.03, 1)),
    "cargo-crop": (["top-tube-top", "bottom-cargos"], "sneakers", (0.25, 0.3, 0.12, 1)),
    "sundress": (["dress-sundress"], "platforms", (1.0, 0.85, 0.2, 1)),
    "hoodie-bikers": (["top-cropped-hoodie", "bottom-bike-shorts"], "sneakers", (0.35, 0.15, 0.9, 1)),
}
# `-- outfits` renders only that group
SKIN = (0.55, 0.3, 0.19, 1)  # linear: a warm medium tone
HAIR_COLOUR = (0.035, 0.014, 0.008, 1)  # linear: dark brown


def reset():
    """Starts a fresh scene: Eevee, 256 px transparent PNG output, a soft
    purple-gray world and three area lights (key, fill, rim) aimed at the head."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    try:
        scene.render.engine = "BLENDER_EEVEE_NEXT"
    except TypeError:
        scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = scene.render.resolution_y = 256
    if hasattr(scene, "eevee"):
        scene.eevee.taa_render_samples = 8
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    world = bpy.data.worlds.new("w")
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.5, 0.45, 0.55, 1)
    bg.inputs[1].default_value = 0.8
    scene.world = world
    for name, at, power in (("key", (1.2, -2.0, 2.4), 260), ("fill", (-1.6, -1.2, 1.6), 90), ("rim", (0, 1.5, 2.2), 120)):
        light = bpy.data.objects.new(name, bpy.data.lights.new(name, "AREA"))
        light.data.energy = power
        light.data.size = 1.2
        light.location = at
        light.rotation_euler = (Vector((0, 0, 1.45)) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
        scene.collection.objects.link(light)


def paint(ob, colour, roughness=0.5):
    """A new flat Principled material of `colour` (linear RGBA) for object `ob`."""
    m = bpy.data.materials.new(ob.name + "_tile")
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = colour
    bsdf.inputs["Roughness"].default_value = roughness
    return m


# The tint worn garments take; main() sets it per outfit.
CLOTH = (0.75, 0.2, 0.45, 1)


def load(*parts):
    """Imports the parts and recolours them by object: skin, hair, cloth.
    glTF import renames materials, so colors go on fresh ones per object."""
    for p in parts:
        bpy.ops.import_scene.gltf(filepath=os.path.join(OUT, p + ".glb"))
    for ob in bpy.data.objects:
        if ob.type != "MESH":
            continue
        name = ob.name
        if name.startswith("Hair"):
            # each slot keeps its strand image under the tint, and the cards
            # their cut-out alpha, so the tile shows strands, not solid sheets
            roots_colour = root_colour(
                [(slot.material.name, slot.material.get("hair_source_color"))
                 for slot in ob.material_slots if slot.material], HAIR_COLOUR
            )
            for slot in ob.material_slots:
                old = slot.material
                if old and original(old.name) and not os.environ.get("HAIR_TILE_TINT_ORIGINAL"):
                    continue
                tint = roots_colour if old and re.search(r"_roots_cap(?:\.\d+)?$", old.name) else HAIR_COLOUR
                mat = paint(ob, tint, 0.75)
                # the tile's sun turns glossy strands gray at grazing angles
                spec = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
                spec.inputs["Specular IOR Level"].default_value = 0.2
                nodes = old.node_tree.nodes if old and old.use_nodes else []
                tex_old = next((n for n in nodes if n.type == "TEX_IMAGE"), None)
                if tex_old:
                    nt = mat.node_tree
                    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
                    tex = nt.nodes.new("ShaderNodeTexImage")
                    tex.image = tex_old.image
                    mix = nt.nodes.new("ShaderNodeMix")
                    mix.data_type = "RGBA"
                    mix.blend_type = "MULTIPLY"
                    mix.inputs["Factor"].default_value = 1.0
                    mix.inputs["A"].default_value = tint
                    nt.links.new(tex.outputs["Color"], mix.inputs["B"])
                    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
                    if any(l.to_socket.name == "Alpha" for l in old.node_tree.links):
                        nt.links.new(tex.outputs["Alpha"], bsdf.inputs["Alpha"])
                slot.material = mat
            continue
        elif name.startswith(("Top", "Bottom", "Dress", "Outer", "Legwear", "Swim", "Shoes")):
            mat = paint(ob, CLOTH, 0.6)
            # keep the garment's own detail map (denim, stripes) under the tint
            old = ob.active_material
            img = next((n.image for n in old.node_tree.nodes if n.type == "TEX_IMAGE"), None) if old and old.use_nodes else None
            if img:
                nt = mat.node_tree
                tex = nt.nodes.new("ShaderNodeTexImage")
                tex.image = img
                mix = nt.nodes.new("ShaderNodeMix")
                mix.data_type = "RGBA"
                mix.blend_type = "MULTIPLY"
                mix.inputs["Factor"].default_value = 1.0
                mix.inputs["A"].default_value = CLOTH
                nt.links.new(tex.outputs["Color"], mix.inputs["B"])
                bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
                nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        elif name.startswith("Eyes"):
            mat = None
        else:
            mat = None
        if mat:
            ob.data.materials.clear()
            ob.data.materials.append(mat)
            continue
        # body and eyes: keep slots, recolour by the slot's role
        for i, slot in enumerate(ob.material_slots):
            role = (slot.material.name if slot.material else "").lower()
            if "lash" in role:
                colour, rough = (0.02, 0.01, 0.01, 1), 0.6
            elif "cornea" in role:
                colour, rough = (0.05, 0.025, 0.015, 1), 0.05
            elif "eye" in role or name.startswith("Eyes"):
                colour, rough = (0.05, 0.025, 0.015, 1), 0.2
            else:
                colour, rough = SKIN, 0.5
            slot.material = paint(ob, colour, rough)


def keys(values):
    """Sets every shape key (except the Basis) to values[name], else 0. The
    outfit tiles still pass tuck_<name> keys: doll_outfits.py now writes
    cover_<name> masks instead, so those names match nothing."""
    for ob in bpy.data.objects:
        if ob.type == "MESH" and ob.data.shape_keys:
            for kb in ob.data.shape_keys.key_blocks:
                if kb.name != "Basis":
                    kb.value = values.get(kb.name, 0.0)


def camera(loc, aim, fov):
    """Adds a perspective camera at `loc` aimed at `aim` with a `fov` (degrees)."""
    scene = bpy.context.scene
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    cam.location = loc
    cam.data.angle = math.radians(fov)
    cam.rotation_euler = (Vector(aim) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam


def render(name):
    """Renders the current scene to DEST/<name>.png (convert to WebP afterward)."""
    os.makedirs(DEST, exist_ok=True)
    bpy.context.scene.render.filepath = os.path.join(DEST, name + ".png")
    bpy.ops.render.render(write_still=True)


def garment_tile_finish(garment_id):
    """Preview the opacity or knit of the two tights finishes."""
    if garment_id not in ("sheer-tights", "fishnet-tights"):
        return
    for ob in bpy.context.scene.objects:
        if ob.type != "MESH":
            continue
        for material in ob.data.materials:
            tree = material.node_tree
            surface = next(node for node in tree.nodes if node.type == "BSDF_PRINCIPLED")
            if garment_id == "sheer-tights":
                surface.inputs["Alpha"].default_value = 0.4
            else:
                texture = tree.nodes.new("ShaderNodeTexImage")
                texture.image = bpy.data.images.load(str(Path(DEST).parent / "models/doll/fishnet-mask.webp"))
                texture.image.colorspace_settings.name = "Non-Color"
                tree.links.new(texture.outputs["Color"], surface.inputs["Alpha"])


def garment_tiles(group="garment"):
    """Frame each standalone wardrobe item in its rest pose with its own material."""
    models = Path(DEST).parent / "models" / "doll"
    slots = ("top", "bottom", "dress", "outer", "legwear", "hat", "bag", "belt", "scarf", "glove") if group == "garment" else (group,)
    sources = {
        path.stem.split("-", 1)[1].removesuffix("-l") if group == "jewelry" else path.stem.split("-", 1)[1]: path
        for slot in slots
        for path in models.glob(f"{slot}-*.glb")
        if not path.stem.endswith(("-m", "-lo", "-hi")) and (group != "jewelry" or not path.stem.endswith("-r"))
    }
    if group == "garment" and "sheer-tights" in sources:
        sources["fishnet-tights"] = sources["sheer-tights"]
    if group == "garment" and (models / "hair-hijab.glb").is_file():
        sources["hijab-wrap"] = models / "hair-hijab.glb"
    if not sources:
        raise RuntimeError(f"No garment models in {models}")

    os.makedirs(DEST, exist_ok=True)
    selected = set(os.environ.get("GARMENT_ONLY", "").split(",")) - {""}
    for garment_id, source in sorted(sources.items()):
        if selected and garment_id not in selected:
            continue
        reset()
        # The importer's bone display meshes are hidden in renders.
        bpy.ops.import_scene.gltf(filepath=str(source), disable_bone_shape=True)
        garment_tile_finish(garment_id)
        scene = bpy.context.scene
        # Fit the projected mesh with an even margin on all four sides.
        # a carried bag hangs side-on in her right hand (carried.py): face it
        camera((-1, -0.32, 0.12) if garment_id in CARRIED else (0.32, -1, 0.12), (0, 0, 0), 30)
        cam = scene.camera
        rotation = cam.rotation_euler.to_quaternion()
        inverse = rotation.inverted()
        corners = [
            inverse @ (ob.matrix_world @ Vector(corner))
            for ob in scene.objects
            if ob.type == "MESH"
            for corner in ob.bound_box
        ]
        low = Vector(tuple(min(point[i] for point in corners) for i in range(3)))
        high = Vector(tuple(max(point[i] for point in corners) for i in range(3)))
        center = (low + high) / 2
        cam.location = rotation @ (center + Vector((0, 0, 2)))
        for ob in scene.objects:
            if ob.type == "LIGHT":
                ob.location += rotation @ center - Vector((0, 0, 1.45))
                ob.data.energy *= 0.035
        cam.data.type = "ORTHO"
        cam.data.ortho_scale = max(high.x - low.x, high.y - low.y) * 1.12
        scene.render.engine = "CYCLES"
        scene.cycles.samples = 8
        scene.cycles.use_denoising = True
        scene.render.resolution_x = scene.render.resolution_y = 192
        scene.render.image_settings.file_format = "WEBP"
        scene.render.image_settings.color_mode = "RGBA"
        scene.render.image_settings.quality = 84
        scene.render.filepath = os.path.join(DEST, f"{group}-{garment_id}.webp")
        bpy.ops.render.render(write_still=True)


def hair_tile(style):
    """Render one chooser portrait with the same scene for local or trial hair."""
    reset()
    load("body", *([] if style == "bald" else [f"hair-{WORN_AS.get(style, style)}"]))
    camera((0.55, -0.95, 1.6), (0, 0, 1.47), 34)
    render(f"hair-{style}")


def main():
    """Runs the groups named after `--` (all but garments when none)."""
    import sys

    only = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if only and only[0] == "hair-only":
        for style in explicit_styles(only[1:]):
            hair_tile(style)
        return
    if "garments" in only:
        garment_tiles()
    if "shoes" in only:
        garment_tiles("shoes")
    if "jewelry" in only:
        garment_tiles("jewelry")
    if "glasses" in only:
        garment_tiles("glasses")
    if not only or "outfits" in only:
        global CLOTH
        for oid, (garments, shoes, colour) in OUTFITS.items():
            CLOTH = colour
            reset()
            load("body", "hair-waves", *garments, f"shoes-{shoes}")
            keys({f"tuck_{g.split('-', 1)[1]}": 1.0 for g in garments} | {f"tuck_{shoes}": 1.0, f"in_{shoes}": 1.0})
            camera((0, -3.3, 0.95), (0, 0, 0.88), 30)
            render(f"outfit-{oid}")
        for style, colour in (
            ("one-piece", (1.0, 0.1, 0.4, 1)),
            ("bikini", (0.02, 0.6, 0.55, 1)),
            ("high-waist", (0.95, 0.55, 0.05, 1)),
            ("tankini", (0.3, 0.1, 0.9, 1)),
            ("racer", (0.02, 0.02, 0.03, 1)),
        ):
            CLOTH = colour
            reset()
            load("body", "hair-waves", f"swim-{style}")
            keys({f"tuck_{style}": 1.0})
            camera((0, -3.3, 0.95), (0, 0, 0.88), 30)
            render(f"swim-{style}")
    if not only or "hair" in only:
        # `-- hair crop buzz` renders just those ids; plain `-- hair` all of them
        for style in [a for a in only if a in HAIR] or HAIR:
            hair_tile(style)
    if only and "figures" not in only:
        return
    for group, options in {} if only else PRESETS.items():
        for o in options:
            reset()
            load("body", "hair-buns")
            keys({f"{group}_{o}": 1.0})
            # frame the feature the preset changes, so tiles differ at a glance
            shot = {
                "eye": ((0.0, -0.45, 1.548), (0.0, 0.0, 1.546), 24),
                "nose": ((0.2, -0.45, 1.51), (0.0, -0.13, 1.503), 22),
                "lips": ((0.0, -0.32, 1.485), (0.0, 0.0, 1.485), 20),
                "face": ((0.0, -0.75, 1.53), (0.0, 0.0, 1.5), 26),
            }[group]
            camera(*shot)
            render(f"{group}-{o}")
    for fig in FIGURES:
        reset()
        load("body", "swim-one-piece")
        keys({fig: 1.0, "tuck_one-piece": 1.0})
        camera((0, -3.3, 0.95), (0, 0, 0.88), 30)
        render(f"figure-{fig}")


main()
