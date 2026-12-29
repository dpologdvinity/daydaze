"""Offline tests for decide.py filters and the contact sheet (canned hits, fake downloader, no network).

    python3 -I art/lib/blender/test_decide.py

The sheet test runs Blender headless (skipped when `blender` is not on PATH).
"""

from __future__ import annotations

import shutil
import struct
import sys
import tempfile
import unittest
import zlib
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire
import decide


def a(i: str, name: str, tris: int | None = 500, preview: str = "https://static.poly.pizza/x.png", tags: list[str] | None = None) -> acquire.Asset:
    """Canned polypizza Asset for the filter tests (name, triangle count, tags)."""
    return acquire.Asset("polypizza", i, name, "models", [], polycount=tris, preview=preview, tags=tags or ["chair"])


def png(w: int = 8, h: int = 8) -> bytes:
    """A solid red w x h RGB PNG, stdlib only."""
    def chunk(t: bytes, d: bytes) -> bytes:
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    raw = b"".join(b"\x00" + b"\xff\x00\x00" * w for _ in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


class Filters(unittest.TestCase):
    def test_realistic(self) -> None:
        """realistic=True drops low-poly, cartoon and voxel hits."""
        hits = [a("1", "Low Poly Chair"), a("2", "Chair", tags=["chair", "cartoon"]), a("3", "Voxel Chair"), a("4", "Oak Chair")]
        out = decide.recommend(hits, "chair", realistic=True)
        self.assertIn("polypizza:4", out)
        for bad in ("polypizza:1", "polypizza:2", "polypizza:3"):
            self.assertNotIn(bad, out)
        self.assertIn("polypizza:1", decide.recommend(hits[:1], "chair"))

    def test_tris_range(self) -> None:
        """parse_tris_range validation and the triangle filter (unknown counts are excluded)."""
        self.assertEqual(decide.parse_tris_range("5000-60000"), (5000, 60000))
        for bad in ("", "5", "9-3", "a-b", "-5"):
            with self.assertRaises(ValueError):
                decide.parse_tris_range(bad)
        hits = [a("lo", "Chair", 100), a("mid", "Chair", 5000), a("none", "Chair", None)]
        out = decide.recommend(hits, "chair", tris_range=(1000, 9000))
        self.assertIn("polypizza:mid", out)
        self.assertNotIn("polypizza:lo", out)
        self.assertNotIn("polypizza:none", out)

    def test_over_max_tris_ranks_last(self) -> None:
        """A hit over acquire.MAX_TRIS sorts after a smaller one."""
        big = a("big", "Chair", acquire.MAX_TRIS + 1, tags=["chair", "chair"])
        small = a("small", "Chair", 900)
        self.assertEqual([x.asset_id for _, x in decide._rated([big, small], "chair", "models", (), False, False, None)], ["small", "big"])


class Sheet(unittest.TestCase):
    def test_refuses_nonempty_dir_and_bad_n(self) -> None:
        """contact_sheet needs a new empty directory and n >= 1."""
        d = Path(tempfile.mkdtemp())
        try:
            (d / "keep").write_text("x")
            with self.assertRaises(ValueError):
                decide.contact_sheet([(2, a("1", "Chair"))], d)
            (d / "keep").unlink()
            with self.assertRaises(ValueError):
                decide.contact_sheet([(2, a("3", "Chair"))], d, 0)
        finally:
            shutil.rmtree(d)

    def test_check_url_rejects_http_and_foreign_host(self) -> None:
        for url in ("http://static.poly.pizza/x.png", "https://evil.example.com/x.png"):
            with self.assertRaises(ValueError, msg=url):
                acquire.check_url(url)

    @unittest.skipUnless(shutil.which("blender"), "blender not on PATH")
    def test_bad_hosts_make_blank_tiles_without_a_request(self) -> None:
        d = Path(tempfile.mkdtemp()) / "sheet"
        calls: list[str] = []
        try:
            hits = [(2, a("2", "Chair", preview="https://evil.example.com/x.png")),
                    (2, a("3", "Chair", preview="http://static.poly.pizza/x.png"))]
            out = decide.contact_sheet(hits, d, 2, get=lambda url, **kw: calls.append(url) or b"")
            self.assertTrue(out.exists())
            self.assertEqual(calls, [])
        finally:
            shutil.rmtree(d.parent)

    @unittest.skipUnless(shutil.which("blender"), "blender not on PATH")
    def test_sheet_png_size(self) -> None:
        d = Path(tempfile.mkdtemp()) / "sheet"
        try:
            hits = [(2, a(str(i), f"Chair {i}")) for i in range(5)]
            hits.append((2, a("bad", "Evil", preview="https://evil.example.com/x.png")))
            out = decide.contact_sheet(hits, d, 6, get=lambda url, **kw: png(8, 4))
            w, h = struct.unpack(">II", out.read_bytes()[16:24])
            self.assertEqual((w, h), (4 * decide.TILE, 2 * (decide.TILE + decide.TEXT_H)))
        finally:
            shutil.rmtree(d.parent)


if __name__ == "__main__":
    unittest.main(verbosity=2)
