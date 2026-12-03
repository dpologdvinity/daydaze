"""Tests for acquire.py and decide.py: offline unit tests plus one live smoke test.

    python3 -I art/lib/blender/test_acquire.py          # all (live skipped if offline)
    python3 -I art/lib/blender/test_acquire.py --offline

The live test searches Poly Haven for 'barrel', downloads the 1k glTF of the
best CC0 hit into /tmp/acquire/barrel/, then runs kitbash.py in Blender
(normalize to 0.9 m, retint, 480x360 preview at /tmp/acquire/barrel.png).
Exit status is nonzero on any failure.
"""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
import tempfile
import unittest
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire  # noqa: E402
import decide  # noqa: E402

HERE = Path(__file__).resolve().parent
INDEX = {
    "barrel_03": {"name": "Barrel 03", "tags": ["barrel", "oil"], "categories": ["containers"],
                  "authors": {"Serhii Khromov": "All"}, "polycount": 1473},
    "wine_barrel_01": {"name": "Wine Barrel 01", "tags": ["wood", "barrel"], "categories": ["containers"],
                       "authors": {"A": "All"}, "polycount": 900},
    "chair": {"name": "Chair", "tags": ["wood"], "categories": ["furniture"], "authors": {"B": "All"}, "polycount": 50},
    "crate": {"name": "Crate", "tags": ["wooden", "box"], "categories": ["containers"], "authors": {"B": "All"}},
}


class Offline(unittest.TestCase):
    def test_rank_prefers_name_and_tag_hits_then_low_poly(self) -> None:
        hits = acquire.rank_polyhaven("wood barrel", INDEX, "models")
        self.assertEqual([h.asset_id for h in hits], ["wine_barrel_01", "barrel_03", "chair"])
        self.assertNotIn("crate", [h.asset_id for h in hits])  # "wooden" is not "wood"

    def test_tie_breaks_on_polycount(self) -> None:
        idx = {"a": {"name": "A", "tags": ["x"], "polycount": 500}, "b": {"name": "B", "tags": ["x"], "polycount": 100}}
        self.assertEqual([h.asset_id for h in acquire.rank_polyhaven("x", idx, "models")], ["b", "a"])

    def test_license_row_matches_credits_format(self) -> None:
        a = acquire.rank_polyhaven("barrel_03", INDEX, "models")[0]
        r = acquire.license_row(a, "Oil drum prop, scaled to 0.9 m.")
        self.assertEqual(
            r["markdown"],
            "| Barrel 03 | Poly Haven (Serhii Khromov) | CC0 1.0 | https://polyhaven.com/a/barrel_03 | Oil drum prop, scaled to 0.9 m. |",
        )
        self.assertIn('title: "Barrel 03",', r["credits_ts"])
        self.assertIn('usedFor: "Oil drum prop, scaled to 0.9 m.",', r["credits_ts"])
        with self.assertRaises(ValueError):
            acquire.license_row(a, "a | b")

    def test_ambientcg_row(self) -> None:
        a = acquire.parse_ambientcg({"foundAssets": [{"assetId": "Wood099", "displayName": "Wood 099"}]}, "textures")[0]
        r = acquire.license_row(a, "Crate wood.")
        self.assertIn("| Wood 099 | ambientCG (Lennart Demes) | CC0 1.0 | https://ambientcg.com/view?id=Wood099 |", r["markdown"])

    def test_path_guards(self) -> None:
        base = Path(tempfile.mkdtemp())
        try:
            for bad in ("../x", "/etc/passwd", "a/../../x", "C:\\x", ""):
                with self.assertRaises(ValueError, msg=bad):
                    acquire.safe_join(base, bad)
            self.assertEqual(acquire.safe_join(base, "textures/a.jpg"), (base / "textures/a.jpg").resolve())
        finally:
            shutil.rmtree(base)

    def test_size_guard(self) -> None:
        acquire.check_size(10)
        with self.assertRaises(ValueError):
            acquire.check_size(acquire.MAX_FILE_BYTES + 1)

    def test_zip_traversal_rejected(self) -> None:
        d = Path(tempfile.mkdtemp())
        try:
            z = d / "evil.zip"
            with zipfile.ZipFile(z, "w") as zf:
                zf.writestr("../evil.txt", "x")
            out = d / "out"
            out.mkdir()
            with self.assertRaises(ValueError):
                acquire.safe_extract(z, out)
            self.assertFalse((d / "evil.txt").exists())
        finally:
            shutil.rmtree(d)

    def test_url_allowlist(self) -> None:
        for bad in ("file:///etc/passwd", "http://dl.polyhaven.org/x", "ftp://dl.polyhaven.org/x",
                    "https://evil.example/x", "https://dl.polyhaven.org.evil.example/x"):
            with self.assertRaises(ValueError, msg=bad):
                acquire.check_url(bad)
            with self.assertRaises(ValueError, msg=bad):
                acquire._get(bad)
        acquire.check_url("https://dl.polyhaven.org/file/x.gltf")
        acquire.check_url("https://acg-download.struffelproductions.com/file/x.zip")

    def test_redirect_rechecked(self) -> None:
        import urllib.request as ur
        h = acquire._CheckedRedirect()
        req = ur.Request("https://ambientcg.com/get?file=x")
        with self.assertRaises(ValueError):
            h.redirect_request(req, None, 302, "Found", {}, "https://evil.example/x.zip")
        with self.assertRaises(ValueError):
            h.redirect_request(req, None, 302, "Found", {}, "file:///etc/passwd")
        ok = h.redirect_request(req, None, 302, "Found", {}, "https://acg-download.struffelproductions.com/a.zip")
        self.assertIsNotNone(ok)

    def test_acg_attribute_by_kind(self) -> None:
        def dl(*attrs: str) -> dict:
            return {"foundAssets": [{"downloadFolders": {"default": {"downloadFiletypeCategories": {
                "zip": {"downloads": [{"attribute": a, "size": 5, "downloadLink": f"https://ambientcg.com/{a}"}
                                      for a in attrs]}}}}}]}

        self.assertEqual(acquire.acg_pick_download(dl("1K-JPG", "1K-PNG"), "textures", "1k")[0], "https://ambientcg.com/1K-JPG")
        self.assertEqual(acquire.acg_pick_download(dl("1K", "2K"), "hdris", "1k")[0], "https://ambientcg.com/1K")
        self.assertEqual(acquire.acg_pick_download(dl("LQ-1K-JPG"), "models", "1K")[0], "https://ambientcg.com/LQ-1K-JPG")
        with self.assertRaises(ValueError):
            acquire.acg_pick_download(dl("1K"), "textures", "1k")

    def test_private_cache_dir(self) -> None:
        import os
        import stat
        d = acquire.cache_dir()
        self.assertEqual(d.stat().st_uid, os.getuid())
        self.assertFalse(stat.S_IMODE(d.stat().st_mode) & 0o077)

    def test_download_reports_checksums(self) -> None:
        import contextlib
        import io
        d = Path(tempfile.mkdtemp())
        orig = acquire._get
        acquire._get = lambda url, **k: b"abc"  # type: ignore[assignment]
        try:
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                md5, sha = acquire._download("https://dl.polyhaven.org/a", d / "a")
            self.assertIn("checksum: not provided by server", buf.getvalue())
            self.assertEqual(len(sha), 64)
            with self.assertRaises(ValueError):
                acquire._download("https://dl.polyhaven.org/a", d / "b", "0" * 32)
        finally:
            acquire._get = orig  # type: ignore[assignment]
            shutil.rmtree(d)

    def test_fetch_validates_fmt_before_mkdir(self) -> None:
        d = Path(tempfile.mkdtemp()) / "new"
        with self.assertRaises(ValueError):
            acquire.fetch(acquire.Asset("polyhaven", "b", "B", "models", []), d, fmt="exe")
        self.assertFalse(d.exists())

    def test_license_row_escapes(self) -> None:
        a = acquire.Asset("polyhaven", "b", "Na|me\nx", "models", ["A|B"])
        row = acquire.license_row(a, "ok")["markdown"]
        self.assertEqual(row.count("|"), 6, row)
        self.assertNotIn("\n", row)

    def test_zip_caps(self) -> None:
        d = Path(tempfile.mkdtemp())
        try:
            out = d / "out"
            out.mkdir()
            z = d / "many.zip"
            with zipfile.ZipFile(z, "w") as zf:
                for i in range(acquire.MAX_ZIP_MEMBERS + 1):
                    zf.writestr(f"f{i}", "")
            with self.assertRaises(ValueError):
                acquire.safe_extract(z, out)
            big = d / "big.zip"
            old = acquire.MAX_UNZIPPED_BYTES
            acquire.MAX_UNZIPPED_BYTES = 10
            try:
                with zipfile.ZipFile(big, "w") as zf:
                    zf.writestr("a", "x" * 100)
                with self.assertRaises(ValueError):
                    acquire.safe_extract(big, out)
            finally:
                acquire.MAX_UNZIPPED_BYTES = old
            ab = d / "abs.zip"
            with zipfile.ZipFile(ab, "w") as zf:
                zf.writestr("/tmp/evil.txt", "x")
            with self.assertRaises(ValueError):
                acquire.safe_extract(ab, out)
            self_zip = out / "self.zip"
            with zipfile.ZipFile(self_zip, "w") as zf:
                zf.writestr("self.zip", "x")
            with self.assertRaises(ValueError):
                acquire.safe_extract(self_zip, out)
        finally:
            shutil.rmtree(d)

    def test_plan_polyhaven_model_includes_textures(self) -> None:
        tree = {"gltf": {"1k": {"gltf": {"url": "https://x/b_1k.gltf", "md5": "m",
                                         "include": {"textures/d.jpg": {"url": "https://x/d.jpg", "md5": "n"}}}}}}
        a = acquire.Asset("polyhaven", "b", "B", "models", [])
        plan = acquire.plan_polyhaven(a, tree, "1k", "gltf")
        self.assertEqual([p[0] for p in plan], ["b_1k.gltf", "textures/d.jpg"])
        with self.assertRaises(ValueError):
            acquire.plan_polyhaven(a, tree, "8k", "gltf")

    def test_fetch_refuses_nonempty_dir(self) -> None:
        d = Path(tempfile.mkdtemp())
        try:
            (d / "f").write_text("x")
            with self.assertRaises(ValueError):
                acquire.fetch(acquire.Asset("polyhaven", "b", "B", "models", []), d)
        finally:
            shutil.rmtree(d)

    def test_decide(self) -> None:
        hits = acquire.rank_polyhaven("barrel", INDEX, "models")
        msg = decide.recommend(hits, "barrel")
        self.assertTrue(msg.startswith("download polyhaven:wine_barrel_01 (CC0 1.0, 900 tris"), msg)
        self.assertTrue(decide.recommend([], "unicorn").startswith("build: nothing suitable"))
        hits[0].license = "unknown"
        self.assertNotIn("wine_barrel_01", decide.recommend(hits, "barrel"))
        self.assertTrue(decide.license_ok("CC-BY 4.0"))
        self.assertFalse(decide.license_ok("Royalty free"))

    def test_decide_relevance(self) -> None:
        def a(i: str, n: str, tags: list[str]) -> acquire.Asset:
            return acquire.Asset("polyhaven", i, n, "models", [], polycount=500, tags=tags)

        notes = a("office_notepads", "Office Notepads", ["office", "paper"])
        wood = a("painted_wooden_chair_01", "Painted Wooden Chair 01", ["chair", "wood"])
        pocket = a("vintage_pocket_watch", "Vintage Pocket Watch", ["watch", "chain"])
        self.assertTrue(decide.recommend([notes], "office chair").startswith("build: nothing suitable"))
        weak = decide.recommend([notes, wood], "office chair")
        self.assertTrue(weak.startswith("weak match, probably build"), weak)
        self.assertNotIn("notepads", weak)
        self.assertTrue(decide.recommend([pocket], "watch").startswith("weak match"))
        self.assertTrue(decide.recommend([wood], "wooden chairs").startswith("download polyhaven:painted"))
        self.assertTrue(decide.recommend([a("couch_1", "Couch", [])], "sofas").startswith("download"))  # synonym+plural
        table = a("coffee_table_round_01", "Coffee Table Round 01", ["table", "coffee"])
        self.assertTrue(decide.recommend([table], "coffee mug").startswith("build: nothing suitable"))
        self.assertTrue(decide.recommend([a("ceramic_pot", "Ceramic Pot", ["pot"])], "ceramic mug").startswith("build"))
        self.assertIn("Painted Wooden Chair", decide.recommend([wood], "chair"))


def _online() -> bool:
    try:
        urllib.request.urlopen(urllib.request.Request("https://api.polyhaven.com/", headers={"User-Agent": acquire.UA}), timeout=8)
        return True
    except OSError:
        return False


class Live(unittest.TestCase):
    def test_barrel_drill(self) -> None:
        if not _online():
            self.skipTest("network down")
        hits = [h for h in acquire.search("barrel", kinds=("models",)) if h.source == "polyhaven" and h.license.startswith("CC0")]
        self.assertTrue(hits, "no CC0 barrel hit")
        best = hits[0]
        out = Path("/tmp/acquire/barrel")
        if out.exists():
            shutil.rmtree(out)
        files = acquire.fetch(best, out, "1k", "gltf")
        gltf = next(f for f in files if f.suffix == ".gltf")
        png = Path("/tmp/acquire/barrel.png")
        png.unlink(missing_ok=True)
        r = subprocess.run(
            ["nice", "-n", "19", "blender", "--background", "--factory-startup", "--python-exit-code", "1",
             "--python", str(HERE / "kitbash.py"), "--", "--in", str(gltf), "--height", "0.9",
             "--hue", "0.35", "--png", str(png)],
            capture_output=True, text=True, timeout=600,
        )
        self.assertEqual(r.returncode, 0, r.stdout[-1500:] + r.stderr[-1500:])
        line = next(ln for ln in r.stdout.splitlines() if ln.startswith("KITBASH_REPORT "))
        rep = json.loads(line.split(" ", 1)[1])
        print(f"\n{best.id}: {line}")
        self.assertAlmostEqual(rep["bbox_m"][2], 0.9, places=2)
        self.assertAlmostEqual(rep["min_z"], 0.0, places=3)
        self.assertEqual(rep["unapplied_scale"], [])
        self.assertTrue(png.stat().st_size > 2000)


if __name__ == "__main__":
    if "--offline" in sys.argv:
        sys.argv.remove("--offline")
        suite = unittest.defaultTestLoader.loadTestsFromTestCase(Offline)
        sys.exit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
    unittest.main(verbosity=2)
