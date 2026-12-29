"""Offline tests for commons.py with canned Commons JSON (no network). Run:

    python3 -I art/lib/blender/test_commons.py
"""

from __future__ import annotations

import http.client
import json
import os
import sys
import tempfile
import time
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import acquire
import commons


def page(title: str, lic: str, index: int = 1, url: str = "https://upload.wikimedia.org/a/a1/X.jpg", mime: str = "image/jpeg") -> dict:
    """Canned Commons API page dict (title, license, index, url, mime) in the shape parse_pages expects."""
    return {"title": title, "index": index, "imageinfo": [{
        "url": url, "thumburl": "https://upload.wikimedia.org/thumb/X.jpg/800px-X.jpg", "width": 3000, "height": 2000, "mime": mime,
        "extmetadata": {"LicenseShortName": {"value": lic}, "Artist": {"value": '<a href="x">Jane &amp; Co</a>'}}}]}


CANNED = {"query": {"pages": [
    page("File:B.jpg", "CC BY-SA 4.0", 2), page("File:A.jpg", "CC0", 1), page("File:C.jpg", "CC BY-NC 2.0", 3),
    page("File:D.jpg", "Public domain", 4), page("File:E.jpg", "CC BY-ND 4.0", 5), page("File:F.jpg", "Fair use", 6),
    page("File:G.jpg", "CC BY 3.0", 7), page("File:H.jpg", "CC BY 4.0", 8, url="http://upload.wikimedia.org/x.jpg"),
    page("File:I.jpg", "CC BY 4.0", 9, url="https://evil.example/x.jpg"), page("File:J.ogg", "CC0", 10, mime="audio/ogg"),
    {"title": "File:K.jpg"}, "junk"]}}


class Offline(unittest.TestCase):
    def setUp(self) -> None:
        """Per-test private cache dir, zero request gap, and no touching the real ~/.cache."""
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        os.chmod(self.tmp, 0o700)
        for p in (mock.patch.object(commons, "REQUEST_GAP_S", 0.0),
                  mock.patch.dict(acquire._cache_dirs, {commons.CACHE_NAME: self.tmp})):  # never touch the real ~/.cache
            p.start()
            self.addCleanup(p.stop)

    def test_parse_keeps_only_reusable_licenses_in_relevance_order(self) -> None:
        got = commons.parse_pages(CANNED)
        self.assertEqual([p.title for p in got], ["File:A.jpg", "File:D.jpg", "File:G.jpg"])  # share-alike dropped by default
        self.assertEqual([p.title for p in commons.parse_pages(CANNED, allow_sa=True)],
                         ["File:A.jpg", "File:B.jpg", "File:D.jpg", "File:G.jpg"])
        self.assertEqual(got[0].author, "Jane & Co")
        self.assertTrue(got[0].page.startswith("https://commons.wikimedia.org/wiki/File%3AA.jpg"))

    def test_url_checks(self) -> None:
        commons.check_url("https://upload.wikimedia.org/x")
        for bad in ("http://upload.wikimedia.org/x", "https://evil.example/x", "https://commons.wikimedia.org:8443/x", "file:///etc/passwd"):
            with self.assertRaises(ValueError):
                commons.check_url(bad)

    def test_redirect_to_other_host_refused(self) -> None:
        h = acquire._CheckedRedirect(commons.ALLOWED_HOSTS)
        req = urllib.request.Request("https://upload.wikimedia.org/a")
        with self.assertRaises(ValueError):
            h.redirect_request(req, None, 302, "Found", {}, "https://evil.example/b")

    def test_user_agent_has_no_email(self) -> None:
        self.assertNotIn("@", commons.UA)

    def test_search_uses_api_once_and_limits(self) -> None:
        with mock.patch.object(commons, "_api", return_value=CANNED) as api:
            got = commons.search("wristwatch", 2)
        self.assertEqual(len(got), 2)
        self.assertEqual(api.call_count, 1)
        with self.assertRaises(ValueError):
            commons.search("", 5)

    def test_fetch_thumb_writes_into_new_dir_and_rejects_bad_input(self) -> None:
        one = {"query": {"pages": [page("File:A.jpg", "CC0")]}}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(commons, "_api", return_value=one), \
                mock.patch.object(commons, "_get", return_value=b"\xff\xd8jpeg") as get:
            out = Path(d) / "new"
            dest = commons.fetch_thumb("File:A.jpg", 1280, out)
            self.assertEqual(dest.read_bytes(), b"\xff\xd8jpeg")
            self.assertEqual(dest.parent, out)
            self.assertIn("CC0", (out / "SOURCE.txt").read_text())
            self.assertEqual(get.call_args.args[0], "https://upload.wikimedia.org/thumb/X.jpg/800px-X.jpg")
            with self.assertRaises(ValueError):  # now non-empty
                commons.fetch_thumb("File:A.jpg", 1280, out)
            with self.assertRaises(ValueError):
                commons.fetch_thumb("A.jpg", 1280, Path(d) / "x")
        bad = {"query": {"pages": [page("File:C.jpg", "CC BY-NC 2.0")]}}
        with tempfile.TemporaryDirectory() as d, mock.patch.object(commons, "_api", return_value=bad):
            with self.assertRaises(ValueError):
                commons.fetch_thumb("File:C.jpg", 800, Path(d) / "y")

    def test_real_world_reply_with_thumb_host_and_parentheses(self) -> None:
        """Regression (house benchmark): a valid CC BY 2.0 file whose API reply puts thumburl on thumb.wikimedia.org was
        dropped as 'not found'. Canned from a real reply for File:Federal Style Home (3753769449).jpg."""
        title = "File:Federal Style Home (3753769449).jpg"
        thumb = "https://thumb.wikimedia.org/wikipedia/commons/thumb/8/8e/Federal_Style_Home_%283753769449%29.jpg/1280px-Federal_Style_Home_%283753769449%29.jpg?utm_source=commons.wikimedia.org"
        real = {"batchcomplete": True, "query": {"pages": [{"pageid": 26301783, "ns": 6, "title": title, "imagerepository": "local", "imageinfo": [{
            "size": 4748134, "width": 3215, "height": 2058, "thumburl": thumb, "thumbwidth": 1280, "thumbheight": 819,
            "url": "https://upload.wikimedia.org/wikipedia/commons/8/8e/Federal_Style_Home_%283753769449%29.jpg?utm_source=commons.wikimedia.org",
            "descriptionurl": "https://commons.wikimedia.org/wiki/File:Federal_Style_Home_(3753769449).jpg", "mime": "image/jpeg",
            "extmetadata": {"LicenseShortName": {"value": "CC BY 2.0"}, "Artist": {"value": '<a rel="nofollow" href="https://www.flickr.com/people/x">Some Body</a>'}}}]}]}}
        self.assertEqual([p.title for p in commons.parse_pages(real)], [title])
        with tempfile.TemporaryDirectory() as d, mock.patch.object(commons, "_api", return_value=real), \
                mock.patch.object(commons, "_get", return_value=b"\xff\xd8jpeg") as get:
            dest = commons.fetch_thumb(title, 1280, Path(d) / "h")
            self.assertTrue(dest.read_bytes().startswith(b"\xff\xd8"))
            self.assertEqual(get.call_args.args[0], thumb)
            self.assertIn("CC BY 2.0", (Path(d) / "h" / "SOURCE.txt").read_text())
        # the safety check is intact: the same reply with a thumb on a foreign host, or under a non-free license, is still refused, and says why
        evil = json.loads(json.dumps(real))
        evil["query"]["pages"][0]["imageinfo"][0]["thumburl"] = "https://evil.example/x.jpg"
        nc = json.loads(json.dumps(real))
        nc["query"]["pages"][0]["imageinfo"][0]["extmetadata"]["LicenseShortName"]["value"] = "CC BY-NC 2.0"
        for reply, needle in ((evil, "url refused"), (nc, "license 'CC BY-NC 2.0' not accepted")):
            with mock.patch.object(commons, "_api", return_value=reply), self.assertRaises(ValueError) as cm:
                commons.fetch_thumb(title, 1280, self.tmp / "no")
            self.assertIn(needle, str(cm.exception))
        with self.assertRaises(ValueError):
            commons.check_url("https://thumb.wikimedia.org:8443/x")
        with self.assertRaises(ValueError):
            commons.check_url("http://thumb.wikimedia.org/x")

    def test_non_json_reply_is_a_clear_error(self) -> None:
        with mock.patch.object(commons, "_get", return_value=b"<html>too many requests</html>"):
            with self.assertRaisesRegex(RuntimeError, "rate limit"):
                commons._api({"action": "query"})

    def test_cache_dir_is_private_and_uses_temp_xdg(self) -> None:
        with tempfile.TemporaryDirectory() as x, mock.patch.dict(os.environ, {"XDG_CACHE_HOME": x}), \
                mock.patch.dict(acquire._cache_dirs, clear=True):
            d = commons.cache_dir()
            self.assertEqual(d, Path(x) / commons.CACHE_NAME)
            self.assertEqual(d.stat().st_mode & 0o077, 0)

    def test_license_variants(self) -> None:
        ok = {"CC BY 4.0": "CC BY 4.0", "cc-by-3.0": "CC BY 3.0", "CC0": "CC0 1.0", "CC0 1.0 Universal": "CC0 1.0",
              "Public domain": "Public domain", "PD-self": "Public domain", "PD-US": "Public domain"}
        for raw, want in ok.items():
            self.assertEqual(commons._license_ok(raw), want, raw)
        for bad in ("CC BY-SA 4.0", "CC BY-NC 2.0", "CC BY-ND 4.0", "CC BY-NC-SA 4.0", "GFDL", "Attribution", "PD-US | x",
                    "PD-self\x1b[31m", "", None, 5, ["CC0"], "PD-" + "a" * 60, "CC BY 4.0\n|x"):
            self.assertIsNone(commons._license_ok(bad), repr(bad))
        self.assertEqual(commons._license_ok("CC BY-SA 4.0", allow_sa=True), "CC BY-SA 4.0")
        self.assertIsNone(commons._license_ok("CC BY-NC-SA 4.0", allow_sa=True))

    def test_plain_neutralizes_hostile_html(self) -> None:
        for raw in ("&lt;script&gt;alert(1)&lt;/script&gt;", "a|b\x1b[31mred\nline", "<b>x</b>&amp;lt;i&amp;gt;"):
            out = commons._plain(raw)
            self.assertFalse(any(ch in out for ch in "<>|\x1b\n"), (raw, out))
        self.assertEqual(commons._plain("<a href='x'>Jane &amp; Co</a>"), "Jane & Co")
        self.assertEqual(len(commons._plain("x" * 1000)), 120)
        self.assertEqual(commons._plain(None), "")

    def test_fetch_thumb_input_checks(self) -> None:
        with mock.patch.object(commons, "_api") as api:
            for t in ("File:A|B.jpg", "File:A\nB.jpg", "File:A\x1b.jpg", "A.jpg", 5):
                with self.assertRaises(ValueError, msg=repr(t)):
                    commons.fetch_thumb(t, 800, self.tmp / "o")
            for w in ("800", 8.5, None, 10, True):
                with self.assertRaises(ValueError, msg=repr(w)):
                    commons.fetch_thumb("File:A.jpg", w, self.tmp / "o")
                with self.assertRaises(ValueError, msg=repr(w)):
                    commons.search("x", 3, w)
            api.assert_not_called()
        self.assertEqual(commons.main(["thumb", "File:A.jpg", "wide", str(self.tmp / "o")]), 1)

    def test_fetch_thumb_requires_the_requested_page(self) -> None:
        other = {"query": {"pages": [page("File:Other.jpg", "CC0")]}}
        with mock.patch.object(commons, "_api", return_value=other), self.assertRaises(ValueError):
            commons.fetch_thumb("File:A.jpg", 800, self.tmp / "o")
        same = {"query": {"pages": [page("File:My file.jpg", "CC0")]}}
        with mock.patch.object(commons, "_api", return_value=same), mock.patch.object(commons, "_get", return_value=b"x"):
            self.assertEqual(commons.fetch_thumb("File:my_file.jpg", 800, self.tmp / "p").name, "My_file.jpg")

    def test_non_ascii_title_gets_a_visible_name(self) -> None:
        one = {"query": {"pages": [page("File:\u6642\u8a08.jpg", "CC0")]}}
        with mock.patch.object(commons, "_api", return_value=one), mock.patch.object(commons, "_get", return_value=b"x"):
            self.assertEqual(commons.fetch_thumb("File:\u6642\u8a08.jpg", 800, self.tmp / "q").name, "photo.jpg")

    def _fake_opener(self, body: bytes | Exception) -> mock.Mock:
        """Mock urllib opener whose response read() returns `body` (or raises it when it is an exception)."""
        resp = mock.MagicMock()
        resp.__enter__.return_value.read.side_effect = [body] if isinstance(body, bytes) else body
        op = mock.Mock()
        op.open.return_value = resp
        return op

    def test_rate_limit_is_shared_across_processes(self) -> None:
        (self.tmp / "last_request.json").write_text(json.dumps(time.time()))  # another process just called
        with mock.patch.object(commons, "REQUEST_GAP_S", 3.0), mock.patch.object(commons, "_OPENER", self._fake_opener(b"{}")), \
                mock.patch.object(commons.time, "sleep") as sl:
            commons._get("https://commons.wikimedia.org/w/api.php", 100)
        self.assertGreater(sl.call_args.args[0], 2.0)
        self.assertGreater(float((self.tmp / "last_request.json").read_text()), 0)

    def test_corrupt_stamp_and_cache_are_tolerated(self) -> None:
        (self.tmp / "last_request.json").write_text("{not json")
        self.assertEqual(commons._last_seen(), 0.0)
        params = {"action": "query"}
        with mock.patch.object(commons, "_get", return_value=b'{"ok": 1}') as get:
            commons._api(params)
            for f in self.tmp.glob("*.json"):
                if f.name != "last_request.json":
                    f.write_text("[[[[")
            self.assertEqual(commons._api(params), {"ok": 1})
            self.assertEqual(get.call_count, 2)  # corrupt cache -> refetched, not a crash
            self.assertEqual(commons._api(params), {"ok": 1})
            self.assertEqual(get.call_count, 2)  # healthy cache reused
            for f in self.tmp.glob("*.json"):
                os.utime(f, (time.time() - 3600,) * 2)
            commons._api(params, max_age=commons.RECHECK_TTL_S)
            self.assertEqual(get.call_count, 3)  # hour-old reply is too old for a license re-check

    def test_clean_errors(self) -> None:
        with mock.patch.object(commons, "_OPENER", self._fake_opener(http.client.IncompleteRead(b"x"))), \
                self.assertRaisesRegex(RuntimeError, "GET"):
            commons._get("https://commons.wikimedia.org/w/api.php", 100)
        with mock.patch.object(commons, "_get", return_value=b"[" * 200000), self.assertRaisesRegex(RuntimeError, "non-JSON"):
            commons._api({"action": "deep"})

    def test_deadline(self) -> None:
        with mock.patch.object(commons, "_deadline", time.monotonic() - 1), self.assertRaises(TimeoutError):
            commons._get("https://commons.wikimedia.org/w/api.php", 100)


if __name__ == "__main__":
    unittest.main()
