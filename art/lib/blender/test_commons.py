"""Offline tests for commons.py with canned Commons JSON (no network). Run:

    python3 -I art/lib/blender/test_commons.py
"""

from __future__ import annotations

import sys
import tempfile
import unittest
import urllib.request
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import commons


def page(title: str, lic: str, index: int = 1, url: str = "https://upload.wikimedia.org/a/a1/X.jpg", mime: str = "image/jpeg") -> dict:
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
        patcher = mock.patch.object(commons, "REQUEST_GAP_S", 0.0)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_parse_keeps_only_reusable_licenses_in_relevance_order(self) -> None:
        got = commons.parse_pages(CANNED)
        self.assertEqual([p.title for p in got], ["File:A.jpg", "File:B.jpg", "File:D.jpg", "File:G.jpg"])
        self.assertEqual(got[0].author, "Jane & Co")
        self.assertTrue(got[0].page.startswith("https://commons.wikimedia.org/wiki/File%3AA.jpg"))

    def test_url_checks(self) -> None:
        commons.check_url("https://upload.wikimedia.org/x")
        for bad in ("http://upload.wikimedia.org/x", "https://evil.example/x", "https://commons.wikimedia.org:8443/x", "file:///etc/passwd"):
            with self.assertRaises(ValueError):
                commons.check_url(bad)

    def test_redirect_to_other_host_refused(self) -> None:
        h = commons._CheckedRedirect()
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

    def test_non_json_reply_is_a_clear_error(self) -> None:
        with tempfile.TemporaryDirectory() as d, mock.patch.object(commons, "_cache_dir", Path(d)), \
                mock.patch.object(commons, "_get", return_value=b"<html>too many requests</html>"):
            with self.assertRaisesRegex(RuntimeError, "rate limit"):
                commons._api({"action": "query"})

    def test_cache_dir_is_private(self) -> None:
        d = commons.cache_dir()
        self.assertEqual(d.stat().st_mode & 0o077, 0)


if __name__ == "__main__":
    unittest.main()
