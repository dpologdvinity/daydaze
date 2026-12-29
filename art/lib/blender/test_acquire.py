"""Tests for acquire.py and decide.py: offline unit tests plus one live smoke test.

    python3 -I art/lib/blender/test_acquire.py          # all (live skipped if offline)
    python3 -I art/lib/blender/test_acquire.py --offline

The live test searches Poly Haven for 'barrel', downloads the 1k glTF of the
best CC0 hit into /tmp/acquire/barrel/, then runs kitbash.py in Blender
(normalize to 0.9 m, retint, 480x360 preview at /tmp/acquire/barrel.png).
Exit status is nonzero on any failure.
"""

from __future__ import annotations

import io
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire
import decide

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


def _sf(uid: str, name: str, label: str, faces: int = 1000, tags: tuple[str, ...] = ()) -> dict:
    """Canned Sketchfab search hit (uid, name, license label, face count, tags) for the parser tests."""
    return {"uid": uid, "name": name, "isDownloadable": True, "faceCount": faces, "viewerUrl": f"https://sketchfab.com/3d-models/{uid}",
            "license": {"label": label}, "user": {"displayName": "Ann | Co"}, "tags": [{"name": t} for t in tags],
            "thumbnails": {"images": [{"url": "https://media.sketchfab.com/a-small.jpg", "width": 64},
                                      {"url": "https://media.sketchfab.com/a-big.jpg", "width": 640}]}}


class KeyedSources(unittest.TestCase):
    """Sketchfab and Poly Pizza: canned JSON, no network, no real keys."""

    def setUp(self) -> None:
        self._env = dict(os.environ)
        for k in (acquire.SF_KEY_ENV, acquire.PP_KEY_ENV):
            os.environ.pop(k, None)

    def tearDown(self) -> None:
        os.environ.clear()
        os.environ.update(self._env)

    def test_decide_rigged_filter(self) -> None:
        """--rigged keeps animated (animationCount > 0) or rigged-tagged models and drops static ones and sources that do not say."""
        animated = _sf("anim1", "Sphynx Cat", "CC Attribution", tags=("cat",))
        animated["animationCount"] = 12
        static = _sf("stat1", "Curious Cat", "CC Attribution", tags=("cat",))
        static["animationCount"] = 0
        tagged = _sf("tag1", "Tabby Cat", "CC Attribution", tags=("cat", "Rigged"))
        hits = acquire.parse_sketchfab({"results": [static, animated, tagged]})
        self.assertEqual([h.animated for h in hits], [False, True, None])
        self.assertEqual([decide.is_rigged(h) for h in hits], [False, True, True])
        out = decide.recommend(hits, "cat", rigged=True)
        self.assertIn("sketchfab:anim1", out)
        self.assertNotIn("stat1", out)
        self.assertTrue(decide.recommend([hits[0]], "cat", rigged=True).startswith("build: nothing suitable"))
        self.assertIn("stat1", decide.recommend([hits[0]], "cat"))  # without the flag the static one is fine
        poly = acquire.Asset("polyhaven", "cat_01", "Cat", "models", [], tags=["cat"])
        self.assertTrue(decide.recommend([poly], "cat", rigged=True).startswith("build: nothing suitable"))

    def test_sketchfab_parse_filters_licenses(self) -> None:
        labels = ["CC0 Public Domain", "CC Attribution", "CC Attribution-ShareAlike", "CC Attribution-NoDerivs",
                  "CC Attribution-NonCommercial", "CC Attribution-NonCommercial-ShareAlike", "Standard", "Editorial"]
        hits = acquire.parse_sketchfab({"results": [_sf(f"u{i}", "Sneaker", lab) for i, lab in enumerate(labels)]})
        self.assertEqual([(h.asset_id, h.license) for h in hits], [("u0", "CC0 1.0"), ("u1", "CC-BY 4.0")])
        h = hits[0]
        self.assertEqual((h.polycount, h.preview, h.page), (1000, "https://media.sketchfab.com/a-big.jpg", "https://sketchfab.com/3d-models/u0"))

    def test_polypizza_parse_filters_licenses(self) -> None:
        def r(i: str, lic: str) -> dict:
            return {"ID": i, "Title": "Trainer", "Download": f"https://static.poly.pizza/{i}.glb", "Tri Count": "474",
                    "Creator": {"Username": "jeremy"}, "Licence": lic, "Tags": ["shoe"], "Thumbnail": "https://static.poly.pizza/t.webp"}
        hits = acquire.parse_polypizza({"results": [r("a", "CC-BY 3.0"), r("b", "CC0 1.0"), r("c", "CC-BY-NC 3.0"), r("d", "CC-BY-SA 4.0"), r("e", "")]})
        self.assertEqual([(h.asset_id, h.polycount, h.authors) for h in hits], [("a", 474, ["jeremy"]), ("b", 474, ["jeremy"])])
        self.assertEqual(hits[0].url, "https://poly.pizza/m/a")

    def test_relevance_ranking_uses_head_noun(self) -> None:
        hits = acquire.parse_sketchfab({"results": [_sf("a", "Anime Girl", "CC Attribution", tags=("girl",)),
                                                    _sf("b", "Nike-like Sneaker", "CC0 Public Domain", tags=("shoe",))]})
        self.assertTrue(decide.recommend(hits, "sneaker").startswith("download sketchfab:b"))
        self.assertTrue(decide.recommend(hits[:1], "sneaker").startswith("build"))

    def test_decide_ranking_signals_and_exclude(self) -> None:
        def car(uid: str, name: str, lic: str, likes: int, tags: tuple[str, ...] = ()) -> dict:
            d = _sf(uid, name, lic, faces=7600, tags=tags)
            d.update(likeCount=likes, viewCount=likes * 20)
            return d
        hits = acquire.parse_sketchfab({"results": [
            car("three", "Compact Hatch three-door hatchback car", "CC Attribution", 5, ("car",)),
            car("five", "Five-door hatchback car", "CC Attribution", 900, ("car",)),
            car("tag", "Hatch", "CC Attribution", 99999, ("car", "five-door", "hatchback"))]})
        self.assertEqual((hits[1].likes, hits[1].views), (900, 18000))
        msg = decide.recommend(hits, "five-door hatchback car")
        self.assertTrue(msg.startswith("download sketchfab:five"), msg)  # name words beat tags and likes alone
        self.assertIn("900 likes", msg)
        self.assertIn("7600 tris", msg)
        self.assertIn("CC-BY 4.0", msg)
        self.assertIn("by 'Ann | Co'", msg)
        msg = decide.recommend(hits, "hatchback car", exclude=["three-door"])
        self.assertNotIn("sketchfab:three", msg)
        self.assertTrue(msg.startswith("download sketchfab:"), msg)
        both = [car("a", "Hatchback car", "CC Attribution", 1), car("b", "Hatchback car", "CC Attribution", 500)]
        self.assertTrue(decide.recommend(acquire.parse_sketchfab({"results": both}), "hatchback car").startswith("download sketchfab:b"))
        self.assertTrue(decide.recommend(hits, "hatchback car", exclude=["door", "hatch"]).startswith("build"))

    def test_exclude_whole_adjacent_words(self) -> None:
        def a(name: str, tags: list[str] | None = None) -> acquire.Asset:
            return acquire.Asset("sketchfab", "u", name, "models", [], polycount=5000, tags=tags or [])
        three, five, out = a("Compact 3-door hatch"), a("Compact 5-door hatch"), a("Outdoor chair")
        self.assertTrue(decide.excluded(three, ["3-door"]))
        self.assertFalse(decide.excluded(five, ["3-door"]))
        self.assertFalse(decide.excluded(out, ["door"]))  # not a suffix match
        self.assertFalse(decide.excluded(a("door three"), ["three door"]))  # adjacency and order
        self.assertTrue(decide.excluded(a("Big 4x4 truck"), ["4x4"]))
        self.assertFalse(decide.excluded(a("Big 4x2 truck"), ["4x4"]))
        self.assertTrue(decide.excluded(a("Car", ["three-door"]), ["three door"]))
        for bad in ("", "  ", "--", "!!"):
            with self.assertRaises(ValueError):
                decide.excluded(three, [bad])
        self.assertTrue(decide.recommend([three, five], "hatch", exclude=["3-door"]).startswith("download"))

    def test_count_fields_reject_hostile_values(self) -> None:
        for bad in ("²", "9" * 5000, -3, 2.5, None, True, "-4", "1e3", "", 10**30):
            self.assertIsNone(acquire._tri_count(bad), repr(bad)[:20])
        self.assertEqual((acquire._tri_count(12), acquire._tri_count(" 34 ")), (12, 34))
        hits = acquire.parse_sketchfab({"results": [
            {**_sf("a", "Hatch", "CC0 Public Domain"), "likeCount": "²", "viewCount": "9" * 5000, "faceCount": -1},
            _sf("b", "Hatch", "CC0 Public Domain")]})
        self.assertEqual([h.asset_id for h in hits], ["a", "b"])  # the hostile hit is kept, its counts are unknown
        self.assertEqual((hits[0].likes, hits[0].views, hits[0].polycount), (None, None, None))

    def test_hosts(self) -> None:
        for ok in ("https://sketchfab-prod-media.s3.amazonaws.com/x.zip", "https://static.poly.pizza/a.glb", "https://api.sketchfab.com/v3/x"):
            acquire.check_url(ok)
        for bad in ("http://static.poly.pizza/a.glb", "file:///etc/passwd", "https://evil.s3.amazonaws.com/x.zip",
                    "https://static.poly.pizza.evil.example/a.glb"):
            with self.assertRaises(ValueError, msg=bad):
                acquire.check_url(bad)

    def test_redirect_to_unknown_host_and_key_not_forwarded(self) -> None:
        import urllib.request as ur
        h = acquire._CheckedRedirect()
        req = ur.Request("https://api.sketchfab.com/v3/x", headers={"Authorization": "Token k"})
        with self.assertRaises(ValueError):
            h.redirect_request(req, None, 302, "Found", {}, "https://evil.example/x.zip")
        new = h.redirect_request(req, None, 302, "Found", {}, "https://sketchfab-prod-media.s3.amazonaws.com/x.zip")
        self.assertIsNotNone(new)
        self.assertFalse(new.has_header("Authorization"))

    def test_download_api_checks_url_size_and_key(self) -> None:
        a = acquire.parse_sketchfab({"results": [_sf("u1", "Sneaker", "CC0 Public Domain")]})[0]
        with self.assertRaises(ValueError):  # no key
            acquire.sketchfab_gltf_zip(a)
        os.environ[acquire.SF_KEY_ENV] = "sekrit-token"
        good = {"gltf": {"url": "https://sketchfab-prod-media.s3.amazonaws.com/m.zip", "size": 100}}
        with mock.patch.object(acquire, "_json", return_value=good) as j:
            self.assertEqual(acquire.sketchfab_gltf_zip(a), ("https://sketchfab-prod-media.s3.amazonaws.com/m.zip", 100))
            self.assertEqual(j.call_args.args[1], {"Authorization": "Token sekrit-token"})
        for bad in ({"gltf": {"url": "http://sketchfab-prod-media.s3.amazonaws.com/m.zip", "size": 1}},
                    {"gltf": {"url": "https://evil.example/m.zip", "size": 1}},
                    {"gltf": {"url": "https://sketchfab-prod-media.s3.amazonaws.com/m.zip", "size": acquire.MAX_FILE_BYTES + 1}},
                    {"usdz": {}}):
            with mock.patch.object(acquire, "_json", return_value=bad), self.assertRaises(ValueError, msg=str(bad)):
                acquire.sketchfab_gltf_zip(a)

    def test_face_count_refusal(self) -> None:
        a = acquire.parse_sketchfab({"results": [_sf("u1", "Big", "CC0 Public Domain", faces=250_000)]})[0]
        with tempfile.TemporaryDirectory() as t, self.assertRaises(ValueError):
            acquire.fetch(a, Path(t) / "x")
        self.assertFalse((Path(t) / "x").exists())
        acquire.check_tris(a, 300_000)

    def test_key_redacted_from_errors(self) -> None:
        os.environ[acquire.PP_KEY_ENV] = "sekrit-key"
        boom = OSError("HTTP 500 for token sekrit-key")
        with mock.patch.object(acquire._OPENER, "open", side_effect=boom), self.assertRaises(RuntimeError) as cm:
            acquire._get("https://api.poly.pizza/v1.1/search/x", headers={"x-auth-token": "sekrit-key"})
        self.assertNotIn("sekrit-key", str(cm.exception))
        self.assertNotIn("sekrit-key", acquire.redact("a sekrit-key b"))

    def test_missing_keys_disable_sources(self) -> None:
        with mock.patch.object(acquire, "_json", side_effect=AssertionError("no network without keys")):
            hits, notes = acquire.search_keyed("sneaker")
        self.assertEqual(hits, [])
        self.assertEqual(len(notes), 2)
        self.assertTrue(all("skipped" in n and "not set" in n for n in notes))

    def test_search_keyed_with_keys(self) -> None:
        os.environ[acquire.SF_KEY_ENV] = "k1"
        os.environ[acquire.PP_KEY_ENV] = "k2"
        pp = {"results": [{"ID": "z", "Title": "Trainer", "Download": "https://static.poly.pizza/z.glb", "Creator": {"Username": "j"}, "Licence": "CC0 1.0"}]}
        sf = {"results": [_sf("s", "Sneaker", "CC Attribution")]}
        with mock.patch.object(acquire, "_json", side_effect=[sf, sf, pp]) as j:
            hits, notes = acquire.search_keyed("sneaker")
        self.assertEqual([h.id for h in hits], ["sketchfab:s", "sketchfab:s", "polypizza:z"])
        self.assertIn("license=cc0", j.call_args_list[0].args[0])
        self.assertEqual(j.call_args_list[2].args[1], {"x-auth-token": "k2"})
        self.assertEqual(notes, ["sketchfab searched", "polypizza searched"])

    def test_license_row_keyed(self) -> None:
        by, cc0 = acquire.parse_sketchfab({"results": [_sf("u1", "Red | Sneaker", "CC Attribution"), _sf("u2", "Shoe", "CC0 Public Domain")]})
        r = acquire.license_row(by, "Sneaker prop")
        self.assertEqual(r["markdown"], "| Red / Sneaker | Ann / Co (Sketchfab) | CC-BY 4.0 | https://sketchfab.com/3d-models/u1 | Sneaker prop |")
        self.assertIn('author: "Ann / Co (Sketchfab)",', r["credits_ts"])
        self.assertIn('license: "CC0 1.0",', acquire.license_row(cc0, "x")["credits_ts"])
        self.assertEqual(acquire.license_row(cc0, "x")["markdown"].count("|"), 6)

    def test_sketchfab_zip_fetch(self) -> None:
        """End to end with a canned zip: extracts under out_dir, writes SHA256SUMS."""
        a = acquire.parse_sketchfab({"results": [_sf("u1", "Sneaker", "CC0 Public Domain")]})[0]
        os.environ[acquire.SF_KEY_ENV] = "k"
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("scene.gltf", "{}")
        with tempfile.TemporaryDirectory() as t, \
                mock.patch.object(acquire, "_json", return_value={"gltf": {"url": "https://sketchfab-prod-media.s3.amazonaws.com/m.zip", "size": 1}}), \
                mock.patch.object(acquire, "_get", return_value=buf.getvalue()):
            files = acquire.fetch(a, Path(t) / "o")
            self.assertTrue((Path(t) / "o" / "scene.gltf").exists())
            self.assertIn("SHA256SUMS", [f.name for f in files])


class Hardening(unittest.TestCase):
    """Follow-up security review: path traversal, ledger injection, fail-open parsing."""

    def setUp(self) -> None:
        self._env = dict(os.environ)
        for k in (acquire.SF_KEY_ENV, acquire.PP_KEY_ENV):
            os.environ.pop(k, None)

    def tearDown(self) -> None:
        os.environ.clear()
        os.environ.update(self._env)

    def test_fetch_rejects_hostile_ids_and_resolutions(self) -> None:
        for aid in ("../../evil", "a/b", "..", "", "x" * 300, "caf\u00e9", ".hidden", "a\\b"):
            for src in ("ambientcg", "polyhaven", "polypizza", "sketchfab"):
                with tempfile.TemporaryDirectory() as t, mock.patch.object(acquire, "_get", side_effect=AssertionError("no network")), \
                        self.assertRaises(ValueError, msg=(src, aid)):
                    acquire.fetch(acquire.Asset(src, aid, "n", "textures", [], polycount=5), Path(t) / "o")
        with tempfile.TemporaryDirectory() as t, self.assertRaises(ValueError):
            acquire.fetch(acquire.Asset("ambientcg", "Wood01", "n", "textures", []), Path(t) / "o", resolution="../../x")

    def test_acg_zip_stays_inside_out_dir(self) -> None:
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            z.writestr("a.png", "x")
        a = acquire.Asset("ambientcg", "Wood01", "n", "textures", [])
        with tempfile.TemporaryDirectory() as t, mock.patch.object(acquire, "_acg_zip_url", return_value="https://ambientcg.com/z"), \
                mock.patch.object(acquire, "_get", return_value=buf.getvalue()):
            files = acquire.fetch(a, Path(t) / "o")
            self.assertTrue(all((Path(t) / "o").resolve() in f.resolve().parents for f in files))

    def test_parsers_skip_hostile_ids(self) -> None:
        self.assertEqual(acquire.parse_sketchfab({"results": [_sf("../x", "N", "CC0 Public Domain"), _sf("a|b", "N", "CC0 Public Domain")]}), [])
        pp = {"ID": "a|b", "Download": "https://static.poly.pizza/x.glb", "Licence": "CC0 1.0"}
        self.assertEqual(acquire.parse_polypizza({"results": [pp]}), [])
        self.assertEqual(acquire.rank_polyhaven("x", {"../x": {"tags": ["x"]}}, "models"), [])
        self.assertEqual(acquire.parse_ambientcg({"foundAssets": [{"assetId": "../x"}]}, "textures"), [])

    def test_license_row_hostile_fields_stay_one_row(self) -> None:
        pp = {"ID": "ok1", "Title": 'T"\\`${x}\nline | 2', "Download": "https://static.poly.pizza/x.glb",
              "Creator": {"Username": 'bob"|\n\x1b[31m'}, "Licence": "CC-BY 3.0"}
        a = acquire.parse_polypizza({"results": [pp]})[0]
        r = acquire.license_row(a, "used\nfor `x`")
        self.assertEqual(r["markdown"].count("|"), 6)
        self.assertNotIn("\n", r["markdown"])
        self.assertEqual(len(r["credits_ts"].splitlines()), 7)
        for ln in r["credits_ts"].splitlines()[1:-1]:
            key, _, val = ln.strip().partition(": ")
            self.assertIsInstance(json.loads(val.rstrip(",")), str, key)
            self.assertNotIn("\x1b", ln)
        bad = acquire.Asset("polypizza", "ok1", "n", "models", ["a"], license="CC0 | evil\n", page="https://poly.pizza/m/ok1")
        with self.assertRaises(ValueError):
            acquire.license_row(bad, "x")
        for lic in ("CC0 | evil\n", "CC0 1.0 evil", "CC-BY-NC 3.0", "cc0"):
            pp["Licence"] = lic
            self.assertEqual(acquire.parse_polypizza({"results": [pp]}), [], lic)

    def test_malformed_json_shapes_are_skipped_or_tolerated(self) -> None:
        good = _sf("g", "G", "CC0 Public Domain")
        bad = [{**good, "license": "cc0"}, {**good, "license": None}, {"uid": "x", "license": {"label": 5}}, "str", None]
        self.assertEqual(acquire.parse_sketchfab({"results": bad}), [])
        self.assertEqual(acquire.parse_sketchfab({"results": "nope"}), [])
        h = acquire.parse_sketchfab({"results": [{**good, "user": "bob", "thumbnails": ["x"], "tags": "t", "faceCount": "12", "viewerUrl": ""}]})[0]
        self.assertEqual((h.authors, h.preview, h.tags, h.polycount), (["unknown"], "", [], 12))  # digit string accepted
        self.assertEqual(h.url, "https://sketchfab.com/3d-models/g")  # not an ambientCG URL
        self.assertIsNone(acquire.parse_sketchfab({"results": [{**good, "faceCount": True}]})[0].polycount)
        pp = {"ID": "p", "Download": "https://static.poly.pizza/x.glb", "Licence": "CC0 1.0"}
        for shape in ({**pp, "Download": None}, {**pp, "Licence": 5}, {**pp, "ID": ["x"]}):
            self.assertEqual(acquire.parse_polypizza({"results": [shape]}), [])
        self.assertEqual(acquire.parse_polypizza({"results": [{**pp, "Tags": "x", "Creator": 7, "Tri Count": 12}]})[0].polycount, 12)

    def test_unknown_triangle_count_fails_closed(self) -> None:
        pp = {"ID": "p", "Download": "https://static.poly.pizza/x.glb", "Licence": "CC0 1.0"}
        a = acquire.parse_polypizza({"results": [pp]})[0]
        self.assertIsNone(a.polycount)
        with tempfile.TemporaryDirectory() as t, self.assertRaises(ValueError):
            acquire.fetch(a, Path(t) / "o")
        acquire.check_tris(a, 100, allow_unknown=True)
        with self.assertRaises(ValueError):
            acquire.check_tris(a, 100)

    def test_url_port_and_quote(self) -> None:
        with self.assertRaises(ValueError):
            acquire.check_url("https://api.polyhaven.com:8443/x")
        acquire.check_url("https://api.polyhaven.com:443/x")
        with self.assertRaises(ValueError):
            acquire.get_asset("polyhaven:a/b")
        with mock.patch.object(acquire, "_json", return_value={}) as j:
            os.environ[acquire.PP_KEY_ENV] = "k"
            acquire.search_keyed("a/b ?x")
        self.assertIn("/search/a%2Fb%20%3Fx", j.call_args.args[0])

    def test_one_keyed_failure_keeps_other_results(self) -> None:
        os.environ[acquire.SF_KEY_ENV] = "sekrit"
        os.environ[acquire.PP_KEY_ENV] = "k2"
        pp = {"results": [{"ID": "z", "Download": "https://static.poly.pizza/z.glb", "Licence": "CC0 1.0"}]}
        with mock.patch.object(acquire, "_json", side_effect=[RuntimeError("boom sekrit"), pp]):
            hits, notes = acquire.search_keyed("x")
        self.assertEqual([h.id for h in hits], ["polypizza:z"])
        self.assertEqual(notes, ["source sketchfab failed: boom <redacted>", "polypizza searched"])

    def test_cli_fetch_flags(self) -> None:
        a = acquire.Asset("polyhaven", "b", "B", "models", [])
        with mock.patch.object(acquire, "get_asset", return_value=a), mock.patch.object(acquire, "fetch", return_value=[]) as f:
            self.assertEqual(acquire._main(["fetch", "polyhaven:b", "/tmp/x", "--max-tris", "5", "--allow-unknown-tris"]), 0)
            self.assertEqual(f.call_args.args, (a, "/tmp/x", "1k", "gltf", 5, True))
            self.assertEqual(acquire._main(["fetch", "polyhaven:b", "/tmp/x", "--max-tris", "zz"]), 2)


def _online() -> bool:
    """True when the Poly Haven API answers within 8 seconds."""
    try:
        urllib.request.urlopen(urllib.request.Request("https://api.polyhaven.com/", headers={"User-Agent": acquire.UA}), timeout=8)
        return True
    except OSError:
        return False


class LiveKeyed(unittest.TestCase):
    """Needs both keys (run via `bash scripts/with-env.sh python3 -I ...`): sneaker from Sketchfab."""

    def test_sneaker_sketchfab(self) -> None:
        if not (acquire.sketchfab_key() and _online()):
            self.skipTest("no SKETCHFAB_API_TOKEN or network down")
        hits = [h for h in acquire.search_keyed("sneaker")[0] if h.source == "sketchfab"]
        hits = [h for h in hits if decide.relevance(h, "sneaker") == 2]  # name/tags must say sneaker
        for h in hits[:5]:
            print(f"\n  {h.name!r} by {h.authors[0]} {h.license} {h.polycount} tris {h.url}")
        best = next(h for h in hits if h.polycount and h.polycount <= 60_000)
        out = Path("/tmp/acquire/sneaker-sf")
        if out.exists():
            shutil.rmtree(out)
        files = acquire.fetch(best, out)
        gltf = next(f for f in files if f.suffix == ".gltf")
        png, glb = Path("/tmp/acquire/sneaker-sf.png"), Path("/tmp/acquire/sneaker-sf.glb")
        png.unlink(missing_ok=True)
        glb.unlink(missing_ok=True)
        code = (f"import sys, json, bpy; sys.path.insert(0, {str(HERE)!r}); import kitbash; "
                f"bpy.ops.wm.read_factory_settings(use_empty=True); o = kitbash.import_asset({str(gltf)!r}); "
                f"print('BBOX_RAW', [tuple(v) for v in kitbash.world_bbox(o)]); "
                f"kitbash.normalize(o, real_size_m=(0.29, 0.11, 0.12)); "
                f"m = [x for x in bpy.data.objects if x.type == 'MESH']; "
                f"print('KITBASH_REPORT', json.dumps(kitbash.report(m))); "
                f"bpy.ops.export_scene.gltf(filepath={str(glb)!r}, export_format='GLB'); "
                f"kitbash.render_preview({str(png)!r}, m, 640, 360)")
        r = subprocess.run(["nice", "-n", "19", "blender", "--background", "--factory-startup", "--python-exit-code", "1",
                            "--threads", "2", "--python-expr", code], capture_output=True, text=True, timeout=900)
        self.assertEqual(r.returncode, 0, r.stdout[-1500:] + r.stderr[-1500:])
        print("\n" + best.id, next(ln for ln in r.stdout.splitlines() if ln.startswith("KITBASH_REPORT ")))
        self.assertTrue(png.stat().st_size > 2000)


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
        suite = unittest.TestSuite(unittest.defaultTestLoader.loadTestsFromTestCase(c) for c in (Offline, KeyedSources, Hardening))
        sys.exit(not unittest.TextTestRunner(verbosity=2).run(suite).wasSuccessful())
    unittest.main(verbosity=2)
