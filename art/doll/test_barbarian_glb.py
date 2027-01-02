"""Regression coverage for restoring source maps and safe GLB publication."""

import runpy
import tempfile
import unittest
from pathlib import Path

from glb_io import read_glb

HERE = Path(__file__).parent
restore = runpy.run_path(str(HERE / "restore-barbarian-maps.py"))
split = runpy.run_path(str(HERE / "split-large-hair-glb.py"))["split"]


class BarbarianGlbTests(unittest.TestCase):
    """Source map replacement must keep all other embedded data valid."""

    def test_replacements_relocate_later_geometry(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / "hair.glb"
            names = ["Material.001_baseColor", "Material.001_normal", "Material.001_specularGlossiness"]
            payloads = [b"texture12", b"another map", b"specular"]
            for name, data in zip(names, payloads, strict=True):
                ext = ".jpeg" if "specularGlossiness" in name else ".png"
                (root / (name + ext)).write_bytes(data)
            doc = {
                "buffers": [{"byteLength": 16}],
                "bufferViews": [
                    {"buffer": 0, "byteOffset": offset, "byteLength": 4}
                    for offset in (0, 4, 8, 12)
                ],
                "images": [{"name": name, "bufferView": i} for i, name in enumerate(names)],
                "textures": [{"extensions": {"EXT_texture_webp": {"source": i}}} for i in range(3)],
                "materials": [{
                    "name": "hair_original_barbarian-long_0",
                    "extras": {},
                    "pbrMetallicRoughness": {"baseColorFactor": [0.5, 0.5, 0.5, 1]},
                }],
            }
            restore["write_glb"](target, doc, b"aaaabbbbccccmesh")
            restore["restore"](target, root)
            restored, binary = read_glb(target)
            for view, expected in zip(restored["bufferViews"], payloads + [b"mesh"], strict=True):
                offset = view["byteOffset"]
                self.assertEqual(binary[offset:offset + view["byteLength"]], expected)

    def test_truncated_small_glb_is_rejected(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / "hair.glb"
            target.write_bytes(b"glTF")
            with self.assertRaises(ValueError):
                split(target)

    def test_unsafe_texture_name_is_rejected_before_replacement(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            target = root / "hair.glb"
            doc = {
                "buffers": [{"byteLength": 4}],
                "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": 4}],
                "images": [{"name": "Material.001_x/../../secret", "bufferView": 0}],
                "materials": [{
                    "name": "hair_original_barbarian-long_0",
                    "extras": {},
                    "pbrMetallicRoughness": {"baseColorFactor": [0.5, 0.5, 0.5, 1]},
                }],
            }
            restore["write_glb"](target, doc, b"data")
            before = target.read_bytes()
            with self.assertRaises(ValueError):
                restore["restore"](target, root)
            self.assertEqual(target.read_bytes(), before)


if __name__ == "__main__":
    unittest.main()
