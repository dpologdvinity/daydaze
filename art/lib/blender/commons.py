"""Search and fetch reference photos from Wikimedia Commons (stdlib only, plain Python, no Blender).

Why: every benchmark build lost time to Commons rate limits ("You are making too many
requests"), non-JSON replies without a User-Agent, and full-size originals. This helper
sends a polite, email-free User-Agent, waits 3 s between calls, caches search JSON for a day,
and keeps only reusable licenses.

Safety rules (same as acquire.py): https on port 443 only, host allowlist
(commons.wikimedia.org, upload.wikimedia.org, thumb.wikimedia.org), every redirect hop re-checked, a byte cap on every
response, a private 0700 per-user cache, and `fetch_thumb` writes one file into a NEW EMPTY directory
you pass in. The image is untrusted data: nothing is executed or parsed beyond its bytes.

Licenses kept: CC0, public domain and CC BY (any version). CC BY-SA is share-alike, so it is dropped
unless you pass `allow_sa=True` (CLI `--allow-sa`). Everything else (NC, ND, GFDL-only, fair use,
unknown) is dropped. Record CC BY hits in docs/assets.md with author and url.
The URL/redirect/cache-dir guards are acquire.py's (parameterized), not copies.

CLI (isolated, so a planted module cannot be imported; each call costs 1 request + 3 s):
    python3 -I art/lib/blender/commons.py search "wristwatch cutout" 8 [--allow-sa]
    python3 -I art/lib/blender/commons.py thumb "File:Example.jpg" 1280 /tmp/commons/watch [--allow-sa]
"""

from __future__ import annotations

import hashlib
import html
import http.client
import importlib.util
import json
import os
import re
import sys
import tempfile
import time
import unicodedata
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

try:
    import acquire
except ModuleNotFoundError:  # `python3 -I` leaves the script directory off sys.path: load the sibling by path
    _spec = importlib.util.spec_from_file_location("acquire", Path(__file__).resolve().with_name("acquire.py"))
    assert _spec and _spec.loader
    acquire = importlib.util.module_from_spec(_spec)
    sys.modules["acquire"] = acquire
    _spec.loader.exec_module(acquire)

UA = "daydaze-reference/0.1 (+https://github.com/dpologdvinity/daydaze)"  # no email: the permission classifier blocks it
API = "https://commons.wikimedia.org/w/api.php"
# thumb.wikimedia.org is where the API puts most `thumburl`s (CDN of the same operator); leaving it out silently dropped
# every such file as "not found" (search returned nothing, thumb refused valid CC BY titles).
ALLOWED_HOSTS = frozenset({"commons.wikimedia.org", "upload.wikimedia.org", "thumb.wikimedia.org"})
CACHE_NAME = "daydaze-commons"
REQUEST_GAP_S = 3.0
TIMEOUT_S = 60
MAX_TOTAL_S = 60.0  # wall-clock cap for one search / fetch_thumb call
MAX_JSON_BYTES = 2 * 1024 * 1024
MAX_IMAGE_BYTES = 25 * 1024 * 1024
CACHE_TTL_S = 24 * 3600
RECHECK_TTL_S = 300  # a cached reply may not vouch for a license when downloading for longer than this
# LicenseShortName allowlists (lowercased, ASCII only); the canonical text is built by us, never copied from the API.
_CC0_RE = re.compile(r"cc0(?: 1\.0)?(?: universal)?", re.ASCII)
_PD_RE = re.compile(r"public domain|pd[- ][a-z0-9 -]{0,40}", re.ASCII)
_BY_RE = re.compile(r"cc[- ]by[- ]([0-9]\.[0-9])(?: [a-z]{2,3})?", re.ASCII)
_SA_RE = re.compile(r"cc[- ]by[- ]sa[- ]([0-9]\.[0-9])(?: [a-z]{2,3})?", re.ASCII)
_TAG_RE = re.compile(r"<[^>]*>")
_IMG_EXT_RE = re.compile(r"\.(jpe?g|png|webp|gif|tiff?)")

_last_request = 0.0
_deadline: float | None = None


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
    """Allow only https (port 443) on ALLOWED_HOSTS (acquire's check, our hosts)."""
    acquire.check_url(url, ALLOWED_HOSTS)


_OPENER = urllib.request.build_opener(acquire._CheckedRedirect(ALLOWED_HOSTS))


def cache_dir() -> Path:
    """Private per-user cache (0700, owned by us); acquire's implementation under our own name."""
    return acquire.cache_dir(CACHE_NAME)


def _atomic_write(path: Path, text: str) -> None:
    """Write via a temp file in the same directory, then os.replace (readers never see a partial file)."""
    fd, tmp = tempfile.mkstemp(dir=path.parent, prefix=".tmp-")
    try:
        with os.fdopen(fd, "w") as f:
            f.write(text)
        os.replace(tmp, path)
    except BaseException:
        Path(tmp).unlink(missing_ok=True)
        raise


def _stamp_path() -> Path:
    """Path of the timestamp file used to rate-limit requests."""
    return cache_dir() / "last_request.json"


def _last_seen() -> float:
    """Wall-clock time of the last request by ANY process (corrupt or missing stamp counts as long ago)."""
    try:
        v = json.loads(_stamp_path().read_text())
        return float(v) if isinstance(v, (int, float)) and not isinstance(v, bool) else 0.0
    except (OSError, ValueError, RecursionError):
        return 0.0


def _get(url: str, limit: int) -> bytes:
    """One polite GET: host check, 3 s spacing across processes, deadline, User-Agent, byte cap."""
    global _last_request
    check_url(url)
    wait = REQUEST_GAP_S - (time.time() - max(_last_seen(), _last_request))
    if _deadline is not None and time.monotonic() + max(wait, 0) > _deadline:
        raise TimeoutError(f"Commons call exceeded {MAX_TOTAL_S:.0f}s")
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    try:
        with _OPENER.open(req, timeout=TIMEOUT_S) as resp:
            data = resp.read(limit + 1)
    except (OSError, http.client.HTTPException) as e:  # URLError/HTTPError are OSErrors; IncompleteRead is an HTTPException
        raise RuntimeError(f"GET {urllib.parse.urlsplit(url).netloc}: {e} (HTTP 429/403 = rate limit: wait a minute)") from None
    finally:
        _last_request = time.time()
        try:
            _atomic_write(_stamp_path(), json.dumps(_last_request))
        except OSError:
            pass  # the in-process stamp still holds
    if len(data) > limit:
        raise ValueError(f"response larger than {limit} bytes")
    return data


def _api(params: dict[str, str], max_age: float = CACHE_TTL_S) -> dict:
    """Call the Commons API (cached per parameter set up to `max_age` s); non-JSON means a rate limit or a block."""
    q = urllib.parse.urlencode({"format": "json", "formatversion": "2", **params})
    cache = cache_dir() / (hashlib.sha256(q.encode()).hexdigest()[:24] + ".json")
    try:
        if time.time() - cache.stat().st_mtime < max_age:
            cached = json.loads(cache.read_text())
            if isinstance(cached, dict):
                return cached
    except (OSError, ValueError, RecursionError):
        pass  # missing or corrupt cache entry: fetch again
    raw = _get(f"{API}?{q}", MAX_JSON_BYTES)
    try:
        data = json.loads(raw)
    except (ValueError, RecursionError):
        raise RuntimeError("Commons returned non-JSON (rate limit or missing User-Agent); wait a minute and retry once") from None
    if not isinstance(data, dict):
        raise RuntimeError("unexpected Commons reply")
    try:
        _atomic_write(cache, json.dumps(data))
    except OSError:
        pass
    return data


def _license_ok(short: object, allow_sa: bool = False) -> str | None:
    """Canonical license text for an accepted LicenseShortName, else None. CC BY-SA only with `allow_sa`."""
    if not isinstance(short, str) or len(short) > 80:
        return None
    s = " ".join(short.lower().replace("_", " ").split())
    if _CC0_RE.fullmatch(s):
        return "CC0 1.0"
    if _PD_RE.fullmatch(s):
        return "Public domain"
    if m := _BY_RE.fullmatch(s):
        return f"CC BY {m[1]}"
    if allow_sa and (m := _SA_RE.fullmatch(s)):
        return f"CC BY-SA {m[1]}"
    return None


def _plain(text: object) -> str:
    """Untrusted HTML to one safe line: strip tags, unescape, strip tags again, drop control chars and `|`, cap at 120."""
    if not isinstance(text, str):
        return ""
    t = _TAG_RE.sub("", html.unescape(_TAG_RE.sub("", text[:4000])))
    t = "".join(" " if ch == "|" else ch for ch in t if unicodedata.category(ch)[0] != "C" or ch in "\t\n\r")
    return " ".join(t.split())[:120]


def _norm_title(title: str) -> str:
    """Commons title normalization: underscores to spaces, collapsed spaces, first letter after the prefix uppercase."""
    t = " ".join(title.replace("_", " ").split())
    prefix, _, rest = t.partition(":")
    return f"{prefix}:{rest[:1].upper()}{rest[1:]}" if rest else t


def parse_pages(payload: dict, allow_sa: bool = False, rejected: list[str] | None = None) -> list[Photo]:
    """Photos from an `action=query ... prop=imageinfo` reply; unlicensed, non-image and malformed hits are dropped.

    When ``rejected`` is a list, one ``"<title>: <reason>"`` line is appended per dropped page (license, mime, url host).
    """
    def reject(title: object, why: str) -> None:
        if rejected is not None:
            rejected.append(f"{_plain(title) or '?'}: {why}")

    q = payload.get("query")
    pages = q.get("pages", []) if isinstance(q, dict) else []
    out: list[tuple[int, Photo]] = []
    for p in pages if isinstance(pages, list) else []:
        info = p.get("imageinfo") if isinstance(p, dict) else None
        ii = info[0] if isinstance(info, list) and info and isinstance(info[0], dict) else None
        title = p.get("title") if isinstance(p, dict) else None
        if not ii or not isinstance(title, str) or not str(ii.get("mime", "")).startswith("image/"):
            reject(title, "no imageinfo or not an image")
            continue
        meta = ii.get("extmetadata") if isinstance(ii.get("extmetadata"), dict) else {}
        lic = _license_ok(((meta.get("LicenseShortName") or {}).get("value") if isinstance(meta.get("LicenseShortName"), dict) else None), allow_sa)
        url, thumb = ii.get("url"), ii.get("thumburl") or ii.get("url")
        if not lic:
            lname = meta.get("LicenseShortName")
            reject(title, f"license {_plain(lname.get('value') if isinstance(lname, dict) else None)!r} not accepted (CC0, public domain, CC BY; CC BY-SA needs --allow-sa)")
            continue
        if not isinstance(url, str) or not isinstance(thumb, str):
            reject(title, "no url")
            continue
        try:
            check_url(url)
            check_url(thumb)
        except ValueError as e:
            reject(title, f"url refused: {e}")
            continue
        art = meta.get("Artist")
        out.append((p.get("index", 0) if isinstance(p.get("index"), int) else 0, Photo(
            title, lic, _plain(art.get("value") if isinstance(art, dict) else "") or "unknown", url, thumb,
            int(ii.get("width") or 0), int(ii.get("height") or 0),
            f"https://commons.wikimedia.org/wiki/{urllib.parse.quote(title.replace(' ', '_'))}")))
    return [ph for _, ph in sorted(out, key=lambda t: t[0])]  # Commons search relevance order


# Fixed imageinfo properties requested for every search and thumbnail call.
_IIPROPS = {"prop": "imageinfo", "iiprop": "url|size|mime|extmetadata"}


def _check_width(width: object) -> int:
    """`width` must be a real int in 64..3000 (checked up front, before any request)."""
    if isinstance(width, bool) or not isinstance(width, int) or not 64 <= width <= 3000:
        raise ValueError(f"width must be an integer 64..3000, got {width!r}")
    return width


def _begin() -> None:
    """Start the per-call wall-clock budget."""
    global _deadline
    _deadline = time.monotonic() + MAX_TOTAL_S


def search(query: str, limit: int = 8, thumb_width: int = 800, allow_sa: bool = False) -> list[Photo]:
    """Search File: pages (1 API call); returns up to `limit` CC0 / PD / CC BY photos (+ CC BY-SA if `allow_sa`), best first."""
    if not query.strip() or isinstance(limit, bool) or not isinstance(limit, int) or not 1 <= limit <= 50:
        raise ValueError("need a query and an integer 1 <= limit <= 50")
    _check_width(thumb_width)
    _begin()
    data = _api({"action": "query", "generator": "search", "gsrnamespace": "6", "gsrsearch": f"{query} filetype:bitmap",
                 "gsrlimit": str(min(50, limit * 3)), "iiurlwidth": str(thumb_width), **_IIPROPS})
    return parse_pages(data, allow_sa)[:limit]


def _safe_name(title: str, ext: str) -> str:
    """ASCII file name from a title; never hidden, never empty-stem (a non-ASCII-only title becomes `photo`)."""
    stem = re.sub(r"[^A-Za-z0-9_-]+", "_", title[5:].rsplit(".", 1)[0])[:60].strip("_-")
    return (stem or "photo") + ext


def fetch_thumb(title: str, width: int, out_dir: str | Path, allow_sa: bool = False) -> Path:
    """Download a `width`-px thumbnail of `title` into `out_dir` (must not exist or be empty); returns the file path.

    The license is checked again from a fresh (at most 5 minutes old) API reply, never from the caller's word, and
    the page the API returns must be the one requested.
    """
    _check_width(width)
    if not isinstance(title, str) or not title.startswith("File:") or len(title) > 250 \
            or any(ch == "|" or unicodedata.category(ch)[0] == "C" for ch in title):
        raise ValueError("title must start with 'File:' and contain no '|', newline or control characters")
    out = Path(out_dir)
    if out.exists() and (not out.is_dir() or any(out.iterdir())):
        raise ValueError(f"{out} must be a new or empty directory")
    _begin()
    data = _api({"action": "query", "titles": title, "iiurlwidth": str(width), **_IIPROPS}, max_age=RECHECK_TTL_S)
    rejected: list[str] = []
    photos = [p for p in parse_pages(data, allow_sa, rejected) if _norm_title(p.title) == _norm_title(title)]
    if not photos:
        why = "; ".join(rejected) or "the API returned no usable page for it (missing title, or a different page)"
        raise ValueError(f"{title!r} not usable: {why}")
    ph = photos[0]
    body = _get(ph.thumb, MAX_IMAGE_BYTES)
    out.mkdir(parents=True, exist_ok=True)
    ext = Path(urllib.parse.urlsplit(ph.thumb).path).suffix.lower()
    dest = out / _safe_name(ph.title, ext if _IMG_EXT_RE.fullmatch(ext) else ".jpg")
    dest.write_bytes(body)
    (out / "SOURCE.txt").write_text(f"{ph.title}\n{ph.license}\n{ph.author}\n{ph.page}\n")
    return dest


def main(argv: list[str]) -> int:
    """CLI: `search <query> [limit]` or `thumb <File:title> <width> <new-empty-dir>`; `--allow-sa` admits CC BY-SA."""
    allow_sa = "--allow-sa" in argv
    argv = [a for a in argv if a != "--allow-sa"]
    try:
        if len(argv) >= 2 and argv[0] == "search":
            for ph in search(argv[1], int(argv[2]) if len(argv) > 2 else 8, allow_sa=allow_sa):
                print(f"{ph.title} | {ph.license} | {ph.author} | {ph.width}x{ph.height} | {ph.thumb}")
            return 0
        if len(argv) == 4 and argv[0] == "thumb":
            print(fetch_thumb(argv[1], int(argv[2]), argv[3], allow_sa))
            return 0
    except (ValueError, RuntimeError, TimeoutError) as e:
        print(f"error: {e}", file=sys.stderr)
        return 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
