"""Self-check for hair_roots.py's root-cap texture map:

    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/test_hair_roots.py

The cap's UVs (_uv) and the texture's texel coordinates (_texel_coords) must
be the same map: a point of the scalp map lands on the texel that maps back
to it, the hairline and the cap's rim (T_MAX) stay inside the texture, and
every option in ROOTS is one the module knows, and tone() skips original source
materials. Needs Blender for the tone() check.
"""

import importlib
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
roots = importlib.import_module("hair_roots")

SIZE = 512
t, phi = roots._texel_coords(SIZE)
# texel -> (t, phi) -> UV -> texel again
u, v = roots._uv(t, phi)
assert np.allclose(u * SIZE - 0.5, np.arange(SIZE)[None, :], atol=1e-6), "u does not round-trip"
assert np.allclose(v * SIZE - 0.5, np.arange(SIZE)[:, None], atol=1e-6), "v does not round-trip"
# the rim, all the way round, inside the texture with a margin
ring = np.linspace(-np.pi, np.pi, 361)
for tt in (1.0, roots.T_MAX):
    ru, rv = roots._uv(np.full_like(ring, tt), ring)
    assert ru.min() > 0.0 and ru.max() < 1.0 and rv.min() > 0.0 and rv.max() < 1.0, f"t={tt} leaves the texture"
# the crown is the middle; the front (phi = +-pi) is toward v = 1 - like the
# scalp map's own disk (hair_built.Scalp.uv)
assert np.allclose(roots._uv(0.0, 0.0), (0.5, 0.5))
assert roots._uv(1.0, np.pi)[1] > 0.5 and roots._uv(1.0, 0.0)[1] < 0.5
known = {"part", "cover", "babies", "settle", "tie", "tone"}
for sid, opts in roots.ROOTS.items():
    assert set(opts) <= known, f"{sid}: unknown options {set(opts) - known}"
    assert opts.get("part") in (None, "center", "left", "right"), sid
    assert opts.get("cover") in (None, "top", "fade", "strip"), sid
# Original source materials keep dark authored RGB values that the client
# normalizes when dyeing; tone() must skip them so the root cap stays 0.8.
bpy = importlib.import_module("bpy")
mesh = bpy.data.meshes.new("tone_test")
ob = bpy.data.objects.new("tone_test", mesh)
mat = bpy.data.materials.new("hair_original_tone_test")
tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
img = bpy.data.images.new("dark_source", 2, 2, alpha=True)
img.pixels.foreach_set([0.04, 0.01, 0.01, 1.0] * 4)
tex.image = img
ob.data.materials.append(mat)
assert roots.tone(ob) == 0.8, f"expected 0.8 for hair_original_*, got {roots.tone(ob)}"
print("hair_roots self-check passed")
