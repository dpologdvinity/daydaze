"""Offline regression checks for the ambientCG texture fetch.

Run with: python3 art/doll/blender/test_fetch_footwear.py (plain Python; the
network and the cache folder are both patched out).
"""

from hashlib import sha256
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from zipfile import ZipFile

import fetch_footwear

# stand-in for the real JPEG: only its hash matters
TEXTURE = b"original texture bytes"
TEXTURES = {
    "leather.jpg": ("Leather037", "Displacement", sha256(TEXTURE).hexdigest()),
}


def repacked_zip(texture):
    """An in-memory ambientCG-style zip: the map plus an extra packaging file
    the fetch must ignore."""
    archive = BytesIO()
    with ZipFile(archive, "w") as pack:
        pack.writestr("Leather037_1K-JPG_Displacement.jpg", texture)
        pack.writestr("Leather037_1K-JPG.usdc", b"new packaging metadata")
    archive.seek(0)
    return archive


class FetchTexturesTest(unittest.TestCase):
    """fetch_footwear.fetch_textures against a fake download."""

    def setUp(self):
        root = Path(self.enterContext(TemporaryDirectory()))
        self.enterContext(patch.object(fetch_footwear, "DESTINATION", root))
        self.enterContext(patch.object(fetch_footwear, "TEXTURES", TEXTURES))
        self.urlopen = self.enterContext(patch.object(fetch_footwear, "urlopen"))
        self.dest = root / "wardrobe-props" / "leather.jpg"

    def test_accepts_repackaged_archive_and_reuses_verified_cache(self):
        self.urlopen.return_value = repacked_zip(TEXTURE)
        fetch_footwear.fetch_textures()
        self.assertEqual(self.dest.read_bytes(), TEXTURE)
        fetch_footwear.fetch_textures()
        self.urlopen.assert_called_once()
        request = self.urlopen.call_args.args[0]
        self.assertTrue(request.get_header("User-agent"))

    def test_rejects_a_changed_map_without_installing_it(self):
        self.urlopen.return_value = repacked_zip(b"changed texture bytes")
        with self.assertRaisesRegex(ValueError, "Leather037.*Displacement"):
            fetch_footwear.fetch_textures()
        self.assertEqual(list(self.dest.parent.iterdir()), [])

    def test_replaces_a_damaged_cache_with_a_verified_map(self):
        self.dest.parent.mkdir()
        self.dest.write_bytes(b"damaged cache")
        self.urlopen.return_value = repacked_zip(TEXTURE)
        fetch_footwear.fetch_textures()
        self.assertEqual(self.dest.read_bytes(), TEXTURE)


if __name__ == "__main__":
    unittest.main()
