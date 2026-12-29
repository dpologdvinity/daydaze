"""Self-check for refit_hair.py's `textures` option, on materials built the
way Blender's glTF importer builds them:

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_refit_textures.py

_maps finds the base color through nodes between it and the shader and the
normal map through its Normal Map node, takes no other image (metal-rough,
occlusion) for the base color, says whether the alpha is used, and falls
back to the only image of a material without a Principled shader; with_normal_map wires a normal map so the glTF export
carries it; grey_atlas keeps a source's alpha where it has any.
"""

import importlib
import os
import sys

import bpy
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
refit = importlib.import_module("refit_hair")


def image(name):
    """A 4x4 blank image."""
    return bpy.data.images.new(name, 4, 4)


def material(name):
    """A node material; returns (material, node tree, Principled BSDF)."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def tex(nt, img):
    """Adds an image texture node showing `img`."""
    n = nt.nodes.new("ShaderNodeTexImage")
    n.image = img
    return n


# a spec-gloss import: diffuse through a mix (vertex color tint), a normal
# map node, and a gloss image on Roughness
m, nt, bsdf = material("specgloss")
base, normal, gloss = image("diffuse"), image("normal"), image("gloss")
mix = nt.nodes.new("ShaderNodeMix")
mix.data_type = "RGBA"
nt.links.new(tex(nt, base).outputs["Color"], mix.inputs["A"])
nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
nm = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(tex(nt, normal).outputs["Color"], nm.inputs["Color"])
nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
nt.links.new(tex(nt, gloss).outputs["Color"], bsdf.inputs["Roughness"])
assert refit._maps(m) == (base, normal, False), refit._maps(m)
# a cut-out (alphaMode MASK or BLEND): the diffuse's alpha feeds Alpha
nt.links.new(nt.nodes["Image Texture"].outputs["Alpha"], bsdf.inputs["Alpha"])
assert refit._maps(m) == (base, normal, True), refit._maps(m)

# metal-rough and normal only: no base color, and the metal-rough map is not one
m, nt, bsdf = material("no-base")
nt.links.new(tex(nt, image("metalrough")).outputs["Color"], bsdf.inputs["Roughness"])
nrm = image("normal-only")
nm = nt.nodes.new("ShaderNodeNormalMap")
nt.links.new(tex(nt, nrm).outputs["Color"], nm.inputs["Color"])
nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
assert refit._maps(m) == (None, nrm, False), refit._maps(m)

# an image linked to nothing on the shader (the importer's occlusion map) isn't one
m, nt, bsdf = material("occlusion")
tex(nt, image("occlusion"))
assert refit._maps(m) == (None, None, False), refit._maps(m)

# no Principled shader at all: its first image
m = bpy.data.materials.new("emit")
m.use_nodes = True
nt = m.node_tree
nt.nodes.remove(nt.nodes["Principled BSDF"])
only = image("only")
tex(nt, only)
assert refit._maps(m) == (only, None, True), refit._maps(m)
assert refit._maps(None) == (None, None, True)

# with_normal_map: a Non-Color image through a Normal Map node into Normal
m, nt, bsdf = material("wired")
refit.with_normal_map(m, np.full((4, 4, 4), 0.5, np.float32), "wired_normal")
linked = bsdf.inputs["Normal"].links[0].from_node
assert linked.type == "NORMAL_MAP", linked.type
img = linked.inputs["Color"].links[0].from_node.image
assert img.colorspace_settings.name == "Non-Color"

# grey_atlas: opaque stays opaque, a cut-out keeps its alpha
px = np.ones((8, 8, 4), np.float32)
assert np.asarray(refit.grey_atlas(px, "opaque").pixels[:]).reshape(8, 8, 4)[..., 3].min() == 1.0
px[:4, ..., 3] = 0.0
alpha = np.asarray(refit.grey_atlas(px, "cut").pixels[:]).reshape(8, 8, 4)[..., 3]
assert alpha[:4].max() == 0.0 and alpha[4:].min() == 1.0

print("refit textures self-check passed")
