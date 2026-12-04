"""Search and fetch reference photos from Wikimedia Commons (stdlib only, plain Python, no Blender).

Why: every benchmark build lost time to Commons rate limits ("You are making too many
requests"), non-JSON replies without a User-Agent, and full-size originals. This helper
sends a polite, email-free User-Agent, waits 3 s between calls, caches search JSON for a day,
and keeps only reusable licenses.

Safety rules (same as acquire.py): https on port 443 only, host allowlist
(commons.wikimedia.org, upload.wikimedia.org), every redirect hop re-checked, a byte cap on every
response, a private 0700 per-user cache, and `fetch_thumb` writes one file into a NEW EMPTY directory
you pass in. The image is untrusted data: nothing is executed or parsed beyond its bytes.

Licenses kept: CC0, public domain, CC BY, CC BY-SA. Everything else (NC, ND, GFDL-only, fair use,
unknown) is dropped. Record CC BY / BY-SA hits in docs/assets.md with author and url.

CLI (isolated, so a planted module cannot be imported; each call costs 1 request + 3 s):
    python3 -I art/lib/blender/commons.py search "wristwatch cutout" 8
    python3 -I art/lib/blender/commons.py thumb "File:Example.jpg" 1280 /tmp/commons/watch
"""

from __future__ import annotations

import hashlib
import html
import json
import os
import re
import sys
import tempfile
import time
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

UA = "daydaze-reference/0.1 (+https://github.com/dpologdvinity/daydaze)"  # no email: the permission classifier blocks it
API = "https://commons.wikimedia.org/w/api.php"
ALLOWED_HOSTS = frozenset({"commons.wikimedia.org", "upload.wikimedia.org"})
REQUEST_GAP_S = 3.0
TIMEOUT_S = 60
MAX_JSON_BYTES = 2 * 1024 * 1024
MAX_IMAGE_BYTES = 25 * 1024 * 1024
CACHE_TTL_S = 24 * 3600
# LicenseShortName values we accept (lowercased, whitespace-normalized); versions are 1.0-4.0.
_LICENSE_RE = re.compile(r"cc0(?: \d\.\d)?|cc0 1\.0 universal|public domain|pd[- ].*|cc[- ]by(?:-sa)?[- ]\d\.\d(?: [a-z]{2,3})?")
_TAG_RE = re.compile(r"<[^>]+>")

_last_request = 0.0
_cache_dir: Path | None = None


@dataclass(frozen=True)
class Photo:
    """One Commons file: `thumb` is a width-limited https upload.wikimedia.org URL, `url` the original."""

    title: str
    license: str
    author: str
    url: str
    thumb: str
    width: int
    height: int
    page: str


def check_url(url: str) -> None:
    """Allow only https (port 443) on ALLOWED_HOSTS."""
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or (u.hostname or "") not in ALLOWED_HOSTS or u.port not in (None, 443):
        raise ValueError(f"refusing URL {url[:80]!r}: need https on one of {sorted(ALLOWED_HOSTS)}")


class _CheckedRedirect(urllib.request.HTTPRedirectHandler):
    """Re-validate scheme and host on every redirect hop."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):  # type: ignore[no-untyped-def]
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OPENER = urllib.request.build_opener(_CheckedRedirect)


def _get(url: str, limit: int) -> bytes:
    """One polite GET: host check, 3 s spacing, User-Agent, byte cap. Raises RuntimeError with a hint on failure."""
    global _last_request
    check_url(url)
    wait = REQUEST_GAP_S - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with _OPENER.open(req, timeout=TIMEOUT_S) as resp:
            data = resp.read(limit + 1)
    except OSError as e:
        raise RuntimeError(f"GET {urllib.parse.urlsplit(url).netloc}: {e} (HTTP 429/403 = rate limit: wait a minute)") from None
    finally:
        _last_request = time.monotonic()
    if len(data) > limit:
        raise ValueError(f"response larger than {limit} bytes")
    return data


def _api(params: dict[str, str]) -> dict:
    """Call the Commons API (cached for a day per parameter set); non-JSON means a rate limit or a block."""
    q = urllib.parse.urlencode({"format": "json", "formatversion": "2", **params})
    cache = cache_dir() / (hashlib.sha256(q.encode()).hexdigest()[:24] + ".json")
    if cache.exists() and time.time() - cache.stat().st_mtime < CACHE_TTL_S:
        return json.loads(cache.read_text())
    raw = _get(f"{API}?{q}", MAX_JSON_BYTES)
    try:
        data = json.loads(raw)
    except ValueError:
        raise RuntimeError("Commons returned non-JSON (rate limit or missing User-Agent); wait a minute and retry once") from None
    if not isinstance(data, dict):
        raise RuntimeError("unexpected Commons reply")
    cache.write_text(json.dumps(data))
    return data


def cache_dir() -> Path:
    """Private per-user cache (0700, owned by us); falls back to a fresh mkdtemp."""
    global _cache_dir
    if _cache_dir is None:
        d = Path.home() / ".cache" / "daydaze-commons"
        try:
            os.makedirs(d, mode=0o700, exist_ok=True)
            st = d.stat()
            if st.st_uid != os.getuid() or st.st_mode & 0o077:
                raise PermissionError(f"{d} is not private to this user")
            _cache_dir = d
        except OSError:
            _cache_dir = Path(tempfile.mkdtemp(prefix="daydaze-commons-"))
    return _cache_dir


def _license_ok(short: object) -> str | None:
    """Canonical license text for an accepted LicenseShortName, else None."""
    if not isinstance(short, str):
        return None
    s = " ".join(short.lower().replace("_", " ").split())
    return " ".join(short.split()) if _LICENSE_RE.fullmatch(s) and "nc" not in s.split() and "nd" not in s.split() else None


def _plain(text: object) -> str:
    """Strip HTML from an untrusted extmetadata value."""
    return " ".join(html.unescape(_TAG_RE.sub("", text)).split())[:120] if isinstance(text, str) else ""


def parse_pages(payload: dict) -> list[Photo]:
    """Photos from an `action=query ... prop=imageinfo` reply; unlicensed, non-image and malformed hits are dropped."""
    q = payload.get("query")
    pages = q.get("pages", []) if isinstance(q, dict) else []
    out: list[tuple[int, Photo]] = []
    for p in pages if isinstance(pages, list) else []:
        info = p.get("imageinfo") if isinstance(p, dict) else None
        ii = info[0] if isinstance(info, list) and info and isinstance(info[0], dict) else None
        title = p.get("title") if isinstance(p, dict) else None
        if not ii or not isinstance(title, str) or not str(ii.get("mime", "")).startswith("image/"):
            continue
        meta = ii.get("extmetadata") if isinstance(ii.get("extmetadata"), dict) else {}
        lic = _license_ok((meta.get("LicenseShortName") or {}).get("value") if isinstance(meta.get("LicenseShortName"), dict) else None)
        url, thumb = ii.get("url"), ii.get("thumburl") or ii.get("url")
        if not lic or not isinstance(url, str) or not isinstance(thumb, str):
            continue
        try:
            check_url(url)
            check_url(thumb)
        except ValueError:
            continue
        art = meta.get("Artist")
        out.append((p.get("index", 0) if isinstance(p.get("index"), int) else 0, Photo(
            title, lic, _plain(art.get("value") if isinstance(art, dict) else "") or "unknown", url, thumb,
            int(ii.get("width") or 0), int(ii.get("height") or 0),
            f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}")))
    return [ph for _, ph in sorted(out, key=lambda t: t[0])]  # Commons search relevance order


_IIPROPS = {"prop": "imageinfo", "iiprop": "url|size|mime|extmetadata"}


def search(query: str, limit: int = 8, thumb_width: int = 800) -> list[Photo]:
    """Search File: pages (1 API call); returns up to `limit` photos under CC0 / PD / CC BY / CC BY-SA, best match first."""
    if not query.strip() or not 1 <= limit <= 50:
        raise ValueError("need a query and 1 <= limit <= 50")
    data = _api({"action": "query", "generator": "search", "gsrnamespace": "6", "gsrsearch": f"{query} filetype:bitmap",
                 "gsrlimit": str(min(50, limit * 3)), "iiurlwidth": str(thumb_width), **_IIPROPS})
    return parse_pages(data)[:limit]


def fetch_thumb(title: str, width: int, out_dir: str | Path) -> Path:
    """Download a `width`-px thumbnail of `title` into `out_dir` (must not exist or be empty); returns the file path.

    The license is checked again from the API reply, never from the caller's word.
    """
    if not title.startswith("File:") or not 64 <= width <= 3000:
        raise ValueError("title must start with 'File:' and width be 64..3000")
    out = Path(out_dir)
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise ValueError(f"{out} must be a new or empty directory")
    data = _api({"action": "query", "titles": title, "iiurlwidth": str(width), **_IIPROPS})
    photos = parse_pages(data)
    if not photos:
        raise ValueError(f"{title!r} not found, not an image, or not under CC0 / PD / CC BY / CC BY-SA")
    ph = photos[0]
    body = _get(ph.thumb, MAX_IMAGE_BYTES)
    out.mkdir(parents=True, exist_ok=True)
    ext = Path(urllib.parse.urlsplit(ph.thumb).path).suffix.lower()
    ext = ext if re.fullmatch(r"\.(jpe?g|png|webp|gif|tiff?)", ext) else ".jpg"
    dest = out / (re.sub(r"[^A-Za-z0-9_-]+", "_", title[5:].rsplit(".", 1)[0])[:60].strip("_") + ext)
    dest.write_bytes(body)
    (out / "SOURCE.txt").write_text(f"{ph.title}\n{ph.license}\n{ph.author}\n{ph.page}\n")
    return dest


def main(argv: list[str]) -> int:
    """CLI: `search <query> [limit]` or `thumb <File:title> <width> <new-empty-dir>`."""
    if len(argv) >= 2 and argv[0] == "search":
        for ph in search(argv[1], int(argv[2]) if len(argv) > 2 else 8):
            print(f"{ph.title} | {ph.license} | {ph.author} | {ph.width}x{ph.height} | {ph.thumb}")
        return 0
    if len(argv) == 4 and argv[0] == "thumb":
        print(fetch_thumb(argv[1], int(argv[2]), argv[3]))
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
