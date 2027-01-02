"""Tests for untrusted hair-bake input and source verification.

Run: cd scripts/hair-bake && python3 -I -m unittest test_validate
"""
import hashlib
from pathlib import Path
import tempfile
import unittest

from preflight import check
from validate import names, stage, tile_source_run


class ValidateTest(unittest.TestCase):
    def test_rejects_invalid_or_duplicate_names(self):
        for value in ("", "../bad", "good,good", "good, bad", "bad;echo"):
            with self.subTest(value=value), self.assertRaises(ValueError):
                names(value)
        self.assertEqual(names("good,other-style"), ["good", "other-style"])

    def test_tile_run_id_and_body(self):
        self.assertEqual(tile_source_run("", "male"), "")
        self.assertEqual(tile_source_run("12345678", "both"), "12345678")
        for value in ("0", "../123", "123;echo", "1" * 21):
            with self.subTest(value=value), self.assertRaises(ValueError):
                tile_source_run(value, "female")
        with self.assertRaises(ValueError):
            tile_source_run("12345678", "male")

    def test_registry_requires_original_full_detail_and_exact_sources(self):
        registry = {"cut": {"src": "package", "textures": True, "original_maps": True}}
        check(["cut"], ["package"], registry, float("inf"))
        for change in ({"tris": 1000}, {"thin": 0.1}, {"ribbons": (1, 2, 3)}, {"original_maps": False}):
            with self.subTest(change=change), self.assertRaises(ValueError):
                check(["cut"], ["package"], {"cut": registry["cut"] | change}, float("inf"))
        with self.assertRaises(ValueError):
            check(["cut"], ["wrong"], registry, float("inf"))
        with self.assertRaises(ValueError):
            check(["missing"], ["package"], registry, float("inf"))

    def test_checksum_and_license_are_required_for_every_file(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            folder = root / "archive/hair/sketchfab/sample/extracted"
            folder.mkdir(parents=True)
            (folder / "scene.gltf").write_text("{}")
            (folder / "license.txt").write_text("license type: CC-BY-4.0")
            archive = root / "archive"
            manifest = archive / "hair/SHA256SUMS"
            def update_manifest():
                manifest.write_text("".join(
                    f"{hashlib.sha256(path.read_bytes()).hexdigest()}  {path.relative_to(archive).as_posix()}\n"
                    for path in sorted(folder.iterdir())
                ))
            update_manifest()
            stage(archive, root / "out", ["sample"])
            self.assertTrue((root / "out/sample/extracted/scene.gltf").is_file())
            (folder / "scene.gltf").write_text("tampered")
            with self.assertRaisesRegex(ValueError, "checksum mismatch"):
                stage(archive, root / "out2", ["sample"])
            update_manifest()
            (folder / "extra").write_text("unlisted")
            with self.assertRaisesRegex(ValueError, "manifest mismatch"):
                stage(archive, root / "out3", ["sample"])
            (folder / "extra").unlink()
            (folder / "license.txt").write_text("no license")
            update_manifest()
            with self.assertRaisesRegex(ValueError, "license"):
                stage(archive, root / "out4", ["sample"])


if __name__ == "__main__":
    unittest.main()
