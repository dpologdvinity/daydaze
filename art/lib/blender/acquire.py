"""Find and download free 3D models, textures and HDRIs (stdlib only, keyless).

Sources: Poly Haven (https://api.polyhaven.com, CC0) for models, textures and
HDRIs; ambientCG (https://ambientcg.com/api/v2, CC0) for textures, HDRIs and a
few scanned 3D models. Both are polite-by-design: one request at a time with a
small delay, a User-Agent naming the project, and the Poly Haven index cached
in a private per-user directory (~/.cache/daydaze-acquire) for a day.
Key-gated model sources (search needs a key only so every hit is downloadable):
Sketchfab (SKETCHFAB_API_TOKEN, CC0 and CC-BY only) and Poly Pizza
(POLYPIZZA_API_KEY, CC0 and CC-BY only). Run with `bash scripts/with-env.sh`;
keys go in headers only and are redacted from error text. Without a key the
source disables itself and the keyless sources still work.
Every request (and every redirect hop) must be https on an allowlisted host.

Downloaded files are untrusted data: `fetch` writes only inside `out_dir`
(rejecting absolute or `..` paths, including in zip members), caps sizes, and
logs md5 and sha256 for every file (also written to SHA256SUMS). Nothing downloaded is ever executed.

CLI (run isolated so a planted module cannot be imported):
    python3 -I art/lib/blender/acquire.py search "wooden barrel"
    python3 -I art/lib/blender/acquire.py fetch polyhaven:barrel_03 /tmp/acquire/barrel_03
    python3 -I art/lib/blender/acquire.py row polyhaven:barrel_03 "Props: oil drum"
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import tempfile
import time
import urllib.parse
import urllib.request
import zipfile
from dataclasses import dataclass, field
from pathlib import Path

# User-Agent sent on every request, naming the project.
UA = "daydaze-asset-acquire/0.1 (+https://github.com/dpologdvinity/daydaze)"
# How long the cached Poly Haven index stays fresh.
CACHE_TTL_S = 24 * 3600
PH_API = "https://api.polyhaven.com"
ACG_API = "https://ambientcg.com/api/v2/full_json"
# Hosts we will talk to. ambientCG's /get redirects to its download CDN.
ALLOWED_HOSTS = frozenset({
    "api.polyhaven.com", "polyhaven.com", "dl.polyhaven.org",
    "ambientcg.com", "acg-download.struffelproductions.com",
    "api.sketchfab.com", "sketchfab-prod-media.s3.amazonaws.com",  # verified live 2026-12-02
    "api.poly.pizza", "static.poly.pizza",
})
SF_API = "https://api.sketchfab.com/v3"
PP_API = "https://api.poly.pizza/v1.1"
SF_KEY_ENV, PP_KEY_ENV = "SKETCHFAB_API_TOKEN", "POLYPIZZA_API_KEY"
# Sketchfab license label -> our license text. Anything else (by-sa, by-nd, by-nc, standard...) is unusable.
SF_LICENSES = {"cc0 public domain": "CC0 1.0", "cc attribution": "CC-BY 4.0"}
# Default triangle ceiling for keyed (Sketchfab, Poly Pizza) models; fetch refuses larger ones.
MAX_TRIS = 400_000
# Download limits: zip member count, wall-clock seconds per fetch, bytes per file and bytes unzipped.
MAX_ZIP_MEMBERS = 5000
MAX_TOTAL_S = 15 * 60  # wall-clock cap for one fetch
MAX_FILE_BYTES = 150 * 1024 * 1024
MAX_UNZIPPED_BYTES = 400 * 1024 * 1024
# Per-request timeout and the minimum gap between requests, in seconds.
TIMEOUT_S = 60
REQUEST_GAP_S = 0.25
# Poly Haven numeric asset type <-> our kind names.
_PH_TYPES = {"hdris": 0, "textures": 1, "models": 2}
_PH_KIND = {v: k for k, v in _PH_TYPES.items()}
_ACG_KIND = {"Material": "textures", "HDRI": "hdris", "3DModel": "models"}  # API dataType

_ID_RE = re.compile(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,99}")  # asset ids and resolutions: no separators, no leading dot
_LIC_RE = re.compile(r"(CC0|CC-BY)(?: (\d\.\d))?")  # Poly Pizza licence text we accept, nothing else

# Module state: time of the last request (rate limit) and the active fetch deadline (monotonic seconds).
_last_request = 0.0
_deadline: float | None = None
_cache_dirs: dict[str, Path] = {}


@dataclass
class Asset:
    """One search hit. `id` is `<source>:<asset id>` so `fetch` needs no hints."""

    source: str  # "polyhaven" | "ambientcg"
    asset_id: str
    name: str
    kind: str  # "models" | "textures" | "hdris"
    authors: list[str]
    license: str = "CC0 1.0"
    polycount: int | None = None
    preview: str = ""
    score: float = 0.0
    tags: list[str] = field(default_factory=list)
    page: str = ""  # human page (Sketchfab / Poly Pizza)
    download: str = ""  # direct file URL (Poly Pizza only; Sketchfab needs an API call)
    likes: int | None = None  # popularity signals (Sketchfab search gives likes and views); None = not offered
    views: int | None = None
    animated: bool | None = None  # Sketchfab: has animations (animationCount > 0); None = the source does not say

    @property
    def id(self) -> str:
        """Source-qualified identifier, e.g. "sketchfab:<uid>"."""
        return f"{self.source}:{self.asset_id}"

    @property
    def url(self) -> str:
        """Human page URL, built from the id for Sketchfab so API text is never trusted."""
        if self.source == "sketchfab":  # built from the uid, never from API-supplied viewerUrl text
            return f"https://sketchfab.com/3d-models/{urllib.parse.quote(self.asset_id, safe='')}"
        if self.page:
            return self.page
        if self.source == "polyhaven":
            return f"https://polyhaven.com/a/{self.asset_id}"
        return f"https://ambientcg.com/view?id={self.asset_id}"


# ---------------------------------------------------------------- guards


def safe_join(base: Path, rel: str) -> Path:
    """Join `rel` under `base`, raising ValueError if it would escape."""
    if not rel or rel.startswith(("/", "\\")) or re.match(r"^[A-Za-z]:", rel):
        raise ValueError(f"unsafe path: {rel!r}")
    target = (base / rel).resolve()
    if base.resolve() not in target.parents:
        raise ValueError(f"unsafe path: {rel!r}")
    return target


def check_id(value: object, what: str = "id") -> str:
    """Return `value` if it is a plain identifier (letters, digits, `_.-`, no `..`); else ValueError."""
    if not isinstance(value, str) or not _ID_RE.fullmatch(value) or ".." in value:
        raise ValueError(f"unsafe {what}: {str(value)[:60]!r}")
    return value


def _valid_id(value: object) -> bool:
    """True when value passes check_id (an asset id safe to put in a URL or path)."""
    try:
        check_id(value)
    except ValueError:
        return False
    return True


def check_size(size: int, limit: int = MAX_FILE_BYTES) -> None:
    """Raise ValueError when a download is larger than limit bytes."""
    if size > limit:
        raise ValueError(f"file too large: {size} bytes > {limit}")


# ---------------------------------------------------------------- http


def redact(text: str) -> str:
    """Strip any configured API key value from text before it is shown or logged."""
    for env in (SF_KEY_ENV, PP_KEY_ENV):
        k = os.environ.get(env)
        if k:
            text = text.replace(k, "<redacted>")
    return text


def check_url(url: str, hosts: frozenset[str] | None = None) -> None:
    """Allow only https URLs on `hosts` (default ALLOWED_HOSTS; API JSON is untrusted)."""
    hosts = ALLOWED_HOSTS if hosts is None else hosts
    u = urllib.parse.urlsplit(url)
    if u.scheme != "https" or (u.hostname or "") not in hosts or u.port not in (None, 443):
        raise ValueError(f"refusing URL {url[:100]!r}: need https (port 443) on one of {sorted(hosts)}")


class _CheckedRedirect(urllib.request.HTTPRedirectHandler):
    """Re-validate scheme and host on every redirect hop."""

    def __init__(self, hosts: frozenset[str] | None = None) -> None:
        """Redirect handler limited to hosts (None means any allowed host)."""
        self.hosts = hosts

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        """Re-check every redirect target and strip auth headers when it leaves the original host."""
        check_url(newurl, self.hosts)
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new is not None and urllib.parse.urlsplit(newurl).hostname != urllib.parse.urlsplit(req.full_url).hostname:
            for h in ("Authorization", "X-auth-token"):  # never forward a key to another host
                new.remove_header(h)
        return new


_OPENER = urllib.request.build_opener(_CheckedRedirect)


def _get(url: str, binary: bool = False, headers: dict[str, str] | None = None) -> bytes:
    """Rate-limited, host-checked GET that returns the body bytes; enforces the total-time deadline."""
    global _last_request
    check_url(url)
    if _deadline is not None and time.monotonic() > _deadline:
        raise TimeoutError(f"fetch exceeded {MAX_TOTAL_S}s total")
    wait = REQUEST_GAP_S - (time.monotonic() - _last_request)
    if wait > 0:
        time.sleep(wait)
    req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
    try:
        with _OPENER.open(req, timeout=TIMEOUT_S) as resp:
            data = resp.read(MAX_FILE_BYTES + 1)
    except (OSError, ValueError) as e:  # URLError/HTTPError are OSErrors
        raise RuntimeError(redact(f"GET {urllib.parse.urlsplit(url).netloc}{urllib.parse.urlsplit(url).path}: {e}")) from None
    _last_request = time.monotonic()
    check_size(len(data))
    return data


def _json(url: str, headers: dict[str, str] | None = None) -> object:
    """GET url and decode the body as JSON."""
    return json.loads(_get(url, headers=headers))


def cache_dir(name: str = "daydaze-acquire") -> Path:
    """Private per-user cache `~/.cache/<name>` (0700, owned by us); falls back to a fresh mkdtemp. Memoized per name."""
    if name not in _cache_dirs:
        d = Path(os.environ.get("XDG_CACHE_HOME") or Path.home() / ".cache") / name
        try:
            os.makedirs(d, mode=0o700, exist_ok=True)
            st = d.stat()
            if st.st_uid != os.getuid() or st.st_mode & 0o077:
                raise PermissionError(f"{d} is not private to this user")
            _cache_dirs[name] = d
        except OSError:
            _cache_dirs[name] = Path(tempfile.mkdtemp(prefix=f"{name}-"))  # mode 0700
    return _cache_dirs[name]


def _cached_json(name: str, url: str) -> object:
    """JSON from url, cached in the cache dir for CACHE_TTL_S seconds."""
    path = cache_dir() / name
    if path.exists() and time.time() - path.stat().st_mtime < CACHE_TTL_S:
        return json.loads(path.read_text())
    data = _json(url)
    path.write_text(json.dumps(data))
    return data


# ---------------------------------------------------------------- key-gated sources


def sketchfab_key() -> str | None:
    """Sketchfab API token from the environment, or None."""
    return os.environ.get(SF_KEY_ENV) or None


def polypizza_key() -> str | None:
    """Poly Pizza API key from the environment, or None."""
    return os.environ.get(PP_KEY_ENV) or None


def _tri_count(v: object) -> int | None:
    """Count from untrusted JSON: a non-negative int or short ASCII digit string, else None (unknown).

    ``str.isdigit`` is true for "²" and ``int()`` raises on 5000-digit strings, so both are screened first.
    """
    if isinstance(v, bool):
        return None
    if isinstance(v, int):
        return v if 0 <= v < 10**12 else None
    if isinstance(v, str):
        t = v.strip()
        if t.isascii() and t.isdigit() and len(t) < 12:
            return int(t)
    return None


def parse_sketchfab(payload: dict) -> list[Asset]:
    """Keep downloadable CC0 / CC-BY models only; order is Sketchfab's relevance order. Malformed hits are skipped."""
    out: list[Asset] = []
    results = payload.get("results", [])
    for r in results if isinstance(results, list) else []:
        if not isinstance(r, dict) or not r.get("isDownloadable", True):
            continue
        lic_obj = r.get("license")
        label = lic_obj.get("label") if isinstance(lic_obj, dict) else None
        lic = SF_LICENSES.get(label.strip().lower()) if isinstance(label, str) else None
        if not lic or not _valid_id(r.get("uid")):
            continue
        images = (r.get("thumbnails") or {}).get("images", []) if isinstance(r.get("thumbnails"), dict) else []
        thumbs = [t for t in images if isinstance(t, dict) and isinstance(t.get("width", 0), (int, float))] if isinstance(images, list) else []
        thumb = max(thumbs, key=lambda t: t.get("width", 0), default={}).get("url", "")
        raw_tags = r.get("tags")
        tags = [str(t.get("name", "")) for t in raw_tags if isinstance(t, dict)] if isinstance(raw_tags, list) else []
        user = r.get("user")
        who = user.get("displayName") if isinstance(user, dict) else None
        out.append(Asset(
            "sketchfab", r["uid"], str(r.get("name", "")), "models",
            [str(who or "unknown")], lic,
            _tri_count(r.get("faceCount")), str(thumb), tags=tags,
            page=f"https://sketchfab.com/3d-models/{r['uid']}",
            likes=_tri_count(r.get("likeCount")), views=_tri_count(r.get("viewCount")),
            animated=bool(_tri_count(r.get("animationCount"))) if "animationCount" in r else None,
        ))
    return out


def parse_polypizza(payload: dict) -> list[Asset]:
    """Keep CC0 / CC-BY models only (Poly Pizza is CC0 or CC-BY already; verify, do not assume)."""
    out: list[Asset] = []
    results = payload.get("results", [])
    for r in results if isinstance(results, list) else []:
        if not isinstance(r, dict):
            continue
        raw_lic = r.get("Licence")
        m = _LIC_RE.fullmatch(raw_lic.strip()) if isinstance(raw_lic, str) else None
        if not m or not _valid_id(r.get("ID")) or not isinstance(r.get("Download"), str) or not r["Download"]:
            continue
        lic = f"{m[1]} {m[2] or ('1.0' if m[1] == 'CC0' else '4.0')}"  # canonical text, never API-supplied free text
        creator = r.get("Creator")
        who = creator.get("Username") if isinstance(creator, dict) else creator
        out.append(Asset(
            "polypizza", r["ID"], str(r.get("Title", "")), "models", [str(who or "unknown")], lic,
            _tri_count(r.get("Tri Count")), str(r.get("Thumbnail", "")),
            tags=[str(t) for t in r.get("Tags", [])] if isinstance(r.get("Tags"), list) else [],
            page=f"https://poly.pizza/m/{r['ID']}", download=r["Download"],
        ))
    return out


def search_keyed(query: str, limit: int = 8) -> tuple[list[Asset], list[str]]:
    """Search the key-gated model sources; returns (hits, notes on searched/skipped sources)."""
    hits: list[Asset] = []
    notes: list[str] = []
    if not sketchfab_key():
        notes.append(f"sketchfab skipped: {SF_KEY_ENV} not set (run via scripts/with-env.sh)")
    else:
        try:
            found: list[Asset] = []
            for lic in ("cc0", "by"):  # server-side license filter; parse_sketchfab re-checks the label
                q = urllib.parse.urlencode({"type": "models", "q": query, "downloadable": "true",
                                            "sort_by": "-relevance", "license": lic, "count": limit})
                p = _json(f"{SF_API}/search?{q}")
                found += parse_sketchfab(p) if isinstance(p, dict) else []
            hits += found
            notes.append("sketchfab searched")
        except (RuntimeError, ValueError, TimeoutError) as e:  # one failing source must not hide the others
            notes.append(f"source sketchfab failed: {redact(str(e))}")
    key = polypizza_key()
    if not key:
        notes.append(f"polypizza skipped: {PP_KEY_ENV} not set (run via scripts/with-env.sh)")
    else:
        try:
            p = _json(f"{PP_API}/search/{urllib.parse.quote(query, safe='')}", {"x-auth-token": key})
            hits += parse_polypizza(p)[:limit] if isinstance(p, dict) else []
            notes.append("polypizza searched")
        except (RuntimeError, ValueError, TimeoutError) as e:
            notes.append(f"source polypizza failed: {redact(str(e))}")
    return hits, notes


def sketchfab_gltf_zip(asset: Asset) -> tuple[str, int]:
    """Ask the download API for the temporary glTF zip; returns (url, size) after host and size checks."""
    key = sketchfab_key()
    if not key:
        raise ValueError(f"{SF_KEY_ENV} not set: cannot download from Sketchfab")
    info = _json(f"{SF_API}/models/{urllib.parse.quote(check_id(asset.asset_id), safe='')}/download", {"Authorization": f"Token {key}"})
    entry = info.get("gltf") if isinstance(info, dict) else None
    if not isinstance(entry, dict) or not isinstance(entry.get("url"), str):
        raise ValueError(f"{asset.id}: no glTF download offered")
    check_url(entry["url"])
    size = entry.get("size")
    size = size if isinstance(size, int) else 0
    check_size(size)
    return entry["url"], size


def check_tris(asset: Asset, max_tris: int, allow_unknown: bool = False) -> None:
    """Refuse models over `max_tris`, and (fail closed) models whose triangle count is unknown."""
    if asset.polycount is None:
        if allow_unknown:
            return
        raise ValueError(f"{asset.id}: triangle count unknown; pass allow_unknown_tris=True (--allow-unknown-tris) to override")
    if asset.polycount > max_tris:
        raise ValueError(f"{asset.id}: {asset.polycount} triangles > max_tris={max_tris}; raise max_tris to override")


# ---------------------------------------------------------------- search


def _tokens(text: str) -> list[str]:
    """Lowercase alphanumeric words of text, used for search scoring."""
    return [t for t in re.split(r"[^a-z0-9]+", text.lower()) if t]


def rank_polyhaven(query: str, index: dict[str, dict], kind: str) -> list[Asset]:
    """Score Poly Haven index entries: id/name hit 3, tag 2, category 1."""
    toks = _tokens(query)
    hits: list[Asset] = []
    for aid, e in index.items():
        if not _valid_id(aid) or not isinstance(e, dict):
            continue
        name_toks = set(_tokens(aid + " " + str(e.get("name", ""))))
        tags = {t for tag in e.get("tags", []) for t in _tokens(tag)}
        cats = {t for c in e.get("categories", []) for t in _tokens(c)}
        score = sum(
            3 * (t in name_toks) + 2 * (t in tags) + 1 * (t in cats) for t in toks
        )
        if score == 0:
            continue
        hits.append(
            Asset(
                source="polyhaven",
                asset_id=aid,
                name=str(e.get("name", aid)),
                kind=kind,
                authors=sorted(e.get("authors", {})),
                polycount=e.get("polycount"),
                preview=f"https://cdn.polyhaven.com/asset_img/thumbs/{aid}.png?width=256",
                score=float(score),
                tags=list(e.get("tags", [])),
            )
        )
    # Higher score first; among ties prefer the lighter mesh (None sorts last).
    hits.sort(key=lambda a: (-a.score, a.polycount if a.polycount is not None else 1e12))
    return hits


def parse_ambientcg(payload: dict, kind: str) -> list[Asset]:
    """Parse an ambientCG listing into Assets of the given kind, dropping entries with unsafe ids."""
    out: list[Asset] = []
    n = len(payload.get("foundAssets", []))
    for i, a in enumerate(payload.get("foundAssets", [])):
        if not isinstance(a, dict) or not _valid_id(a.get("assetId")):
            continue
        prev = a.get("previewImage", {})
        out.append(
            Asset(
                source="ambientcg",
                asset_id=a["assetId"],
                name=a.get("displayName") or a["assetId"],
                kind=kind,
                authors=["Lennart Demes"],  # ambientCG's convention in docs/assets.md
                preview=prev.get("256-PNG") or prev.get("128-PNG") or "",
                score=float(n - i),  # API already ranks by relevance/popularity
                tags=list(a.get("tags", [])),
            )
        )
    return out


def search(
    query: str, kinds: tuple[str, ...] = ("models", "textures", "hdris"), limit: int = 8,
    notes: list[str] | None = None,
) -> list[Asset]:
    """Search Poly Haven and ambientCG (plus Sketchfab and Poly Pizza models when their keys are set).

    Returns at most `limit` hits per kind per source; `notes` collects which keyed sources ran or were skipped.
    """
    results: list[Asset] = []
    for kind in kinds:
        ph = _cached_json(f"ph_{kind}.json", f"{PH_API}/assets?t={kind}")
        if isinstance(ph, dict):
            results += rank_polyhaven(query, ph, kind)[:limit]
        acg_type = {"models": "3d-model", "textures": "material", "hdris": "hdri"}[kind]
        q = urllib.parse.urlencode(
            {"q": query, "type": acg_type, "limit": limit, "include": "previewData,tagData"}
        )
        acg = _json(f"{ACG_API}?{q}")
        if isinstance(acg, dict):
            results += parse_ambientcg(acg, kind)
    if "models" in kinds:  # last, so keyless CC0 wins ties in decide.py's stable ordering
        keyed, n = search_keyed(query, limit)
        results += keyed
        if notes is not None:
            notes += n
    return results


# ---------------------------------------------------------------- fetch


def _download(url: str, dest: Path, md5: str | None = None) -> tuple[str, str]:
    """Download `url` to `dest`; returns (md5, sha256). Says so if no md5 was given."""
    data = _get(url)
    digest = hashlib.md5(data).hexdigest()
    sha = hashlib.sha256(data).hexdigest()
    if md5 and digest != md5:
        raise ValueError(f"md5 mismatch for {url}: {digest} != {md5}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_bytes(data)
    check = "checksum: verified" if md5 else "checksum: not provided by server"
    print(f"  {dest.name}  {len(data)} bytes  md5={digest}  sha256={sha}  {check}")
    return digest, sha


def _ph_files(aid: str, res: str, fmt: str, tree: dict) -> list[tuple[str, str, str | None]]:
    """(relative path, url, md5) entries for one resolution+format of a model."""
    try:
        entry = tree[fmt][res][fmt]
    except KeyError:
        raise ValueError(f"{aid}: no {fmt} at {res}") from None
    files = [(entry["url"].rsplit("/", 1)[-1], entry["url"], entry.get("md5"))]
    for rel, inc in entry.get("include", {}).items():
        files.append((rel, inc["url"], inc.get("md5")))
    return files


def plan_polyhaven(asset: Asset, tree: dict, res: str, fmt: str) -> list[tuple[str, str, str | None]]:
    """Which files to download for a Poly Haven asset (pure, unit-testable)."""
    if asset.kind == "models":
        return _ph_files(asset.asset_id, res, fmt, tree)
    if asset.kind == "hdris":
        e = tree["hdri"][res]["hdr"]
        return [(e["url"].rsplit("/", 1)[-1], e["url"], e.get("md5"))]
    plan = []
    for slot in ("Diffuse", "nor_gl", "Rough", "Metal", "Displacement", "arm"):
        e = tree.get(slot, {}).get(res, {})
        e = e.get("jpg") or e.get("png")
        if e:
            plan.append((e["url"].rsplit("/", 1)[-1], e["url"], e.get("md5")))
    return plan


def acg_attribute(kind: str, res: str) -> str:
    """ambientCG download attribute per asset kind (verified against the live API)."""
    r = res.upper()
    try:
        return {"textures": f"{r}-JPG", "hdris": r, "models": f"LQ-{r}-JPG"}[kind]
    except KeyError:
        raise ValueError(f"unknown kind {kind!r}") from None


def acg_pick_download(payload: dict, kind: str, res: str) -> tuple[str, int]:
    """(downloadLink, size) of the zip for `kind` at `res` from a full_json payload."""
    want = acg_attribute(kind, res)
    for a in payload.get("foundAssets", []):
        for folder in a["downloadFolders"].values():
            for cat in folder["downloadFiletypeCategories"].values():
                for d in cat["downloads"]:
                    if d["attribute"] == want:
                        return d["downloadLink"], d["size"]
    raise ValueError(f"no {want} download")


def _acg_zip_url(asset: Asset, res: str) -> str:
    """Resolve the download URL of one ambientCG asset at resolution res, size-checked."""
    q = urllib.parse.urlencode({"id": asset.asset_id, "include": "downloadData"})
    payload = _json(f"{ACG_API}?{q}")
    if not isinstance(payload, dict):
        raise ValueError(f"{asset.asset_id}: unexpected ambientCG response")
    url, size = acg_pick_download(payload, asset.kind, res)
    check_size(size)
    return url


def safe_extract(zip_path: Path, out_dir: Path) -> list[str]:
    """Extract a zip refusing traversal, absolute paths and oversized archives."""
    names: list[str] = []
    with zipfile.ZipFile(zip_path) as zf:
        infos = zf.infolist()
        if len(infos) > MAX_ZIP_MEMBERS:
            raise ValueError(f"zip has {len(infos)} members > {MAX_ZIP_MEMBERS}")
        check_size(sum(i.file_size for i in infos), MAX_UNZIPPED_BYTES)
        for info in infos:
            if info.is_dir():
                continue
            dest = safe_join(out_dir, info.filename)
            if dest == zip_path.resolve():
                raise ValueError(f"zip member overwrites the archive: {info.filename!r}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            dest.write_bytes(zf.read(info))
            names.append(info.filename)
    return names


def fetch(
    asset: Asset, out_dir: str | Path, resolution: str = "1k", fmt: str = "gltf", max_tris: int = MAX_TRIS,
    allow_unknown_tris: bool = False,
) -> list[Path]:
    """Download `asset` into the NEW EMPTY directory `out_dir`; returns file paths."""
    global _deadline
    check_id(asset.asset_id, "asset id")
    check_id(resolution, "resolution")
    if fmt not in ("gltf", "blend", "fbx"):
        raise ValueError(f"unsupported fmt {fmt!r}")
    if asset.source not in ("polyhaven", "ambientcg", "sketchfab", "polypizza"):
        raise ValueError(f"unknown source {asset.source}")
    if asset.source in ("sketchfab", "polypizza"):
        check_tris(asset, max_tris, allow_unknown_tris)
    out = Path(out_dir)
    if out.exists() and any(out.iterdir()):
        raise ValueError(f"{out} is not empty; use a new directory per asset")
    out.mkdir(parents=True, exist_ok=True)
    _deadline = time.monotonic() + MAX_TOTAL_S
    sums: list[str] = []
    written: list[Path] = []
    try:
        if asset.source == "polyhaven":
            tree = _json(f"{PH_API}/files/{asset.asset_id}")
            if not isinstance(tree, dict):
                raise ValueError(f"{asset.asset_id}: unexpected Poly Haven response")
            for rel, url, md5 in plan_polyhaven(asset, tree, resolution.lower(), fmt):
                dest = safe_join(out, rel)
                sums.append(f"{_download(url, dest, md5)[1]}  {rel}")
                written.append(dest)
        elif asset.source == "sketchfab":
            url, _ = sketchfab_gltf_zip(asset)
            zpath = out / "sketchfab_model.zip"
            sums.append(f"{_download(url, zpath)[1]}  {zpath.name}")
            written = [safe_join(out, n) for n in safe_extract(zpath, out)]
            written.append(zpath)
        elif asset.source == "polypizza":
            dest = safe_join(out, re.sub(r"[^A-Za-z0-9_.-]", "_", asset.asset_id) + ".glb")
            sums.append(f"{_download(asset.download, dest)[1]}  {dest.name}")
            written = [dest]
        else:
            zpath = safe_join(out, re.sub(r"[^A-Za-z0-9_.-]", "_", f"{asset.asset_id}_{resolution.upper()}") + ".zip")
            sums.append(f"{_download(_acg_zip_url(asset, resolution), zpath)[1]}  {zpath.name}")
            written = [safe_join(out, n) for n in safe_extract(zpath, out)]
            written.append(zpath)
    finally:
        _deadline = None
    sha_file = out / "SHA256SUMS"
    sha_file.write_text("\n".join(sums) + "\n")
    written.append(sha_file)
    return written


def get_asset(spec: str) -> Asset:
    """Resolve `polyhaven:<id>` / `ambientcg:<id>` to an Asset (one request)."""
    source, _, aid = spec.partition(":")
    check_id(aid, "asset id")
    if source == "polyhaven":
        e = _json(f"{PH_API}/info/{urllib.parse.quote(aid, safe='')}")
        if not isinstance(e, dict):
            raise ValueError(f"cannot resolve {spec!r}")
        return Asset(
            "polyhaven", aid, str(e.get("name", aid)), _PH_KIND[int(e["type"])],
            sorted(e.get("authors", {})), polycount=e.get("polycount"),
            tags=list(e.get("tags", [])),
        )
    if source == "sketchfab":
        e = _json(f"{SF_API}/models/{urllib.parse.quote(aid, safe='')}")
        hits = parse_sketchfab({"results": [e]}) if isinstance(e, dict) else []
        if hits:
            return hits[0]
    if source == "polypizza" and polypizza_key():
        e = _json(f"{PP_API}/model/{urllib.parse.quote(aid, safe='')}", {"x-auth-token": polypizza_key() or ""})
        hits = parse_polypizza({"results": [e]}) if isinstance(e, dict) else []
        if hits:
            return hits[0]
    if source == "ambientcg":
        q = urllib.parse.urlencode({"id": aid, "include": "previewData"})
        payload = _json(f"{ACG_API}?{q}")
        if isinstance(payload, dict):
            found = payload.get("foundAssets", [])
            kind = _ACG_KIND.get(found[0].get("dataType", "") if found else "", "textures")
            hits = parse_ambientcg(payload, kind)
            if hits:
                return hits[0]
    raise ValueError(f"cannot resolve {spec!r}")


# ---------------------------------------------------------------- ledger


def license_row(asset: Asset, used_for: str) -> dict[str, str]:
    """Return the docs/assets.md row and the src/game/core/credits.ts entry text.

    credits.test.ts needs all five fields identical in both, no pipes, plain
    text, absolute URLs. CC0 still gets a row (the ledger is the audit trail).
    """
    if "|" in used_for:
        raise ValueError("used_for must not contain a pipe")
    check_id(asset.asset_id, "asset id")

    def clean(t: str) -> str:  # a pipe, control char or newline would break the markdown row / TS literal
        return re.sub(r"\s+", " ", re.sub(r"[\x00-\x1f\x7f-\x9f\u2028\u2029]", " ", t.replace("|", "/"))).strip()

    if not _LIC_RE.fullmatch(asset.license):
        raise ValueError(f"unexpected license {asset.license!r}")
    if not re.fullmatch(r"https://[A-Za-z0-9.-]+/[A-Za-z0-9_./?=%-]*", asset.url):
        raise ValueError(f"unexpected credit URL {asset.url!r}")

    names = clean(", ".join(asset.authors))
    if asset.source == "ambientcg":
        author = "ambientCG (Lennart Demes)"
    elif asset.source in ("sketchfab", "polypizza"):
        author = f"{names or 'unknown'} ({'Sketchfab' if asset.source == 'sketchfab' else 'Poly Pizza'})"
    else:
        author = f"Poly Haven ({names})" if names else "Poly Haven"
    cells = [clean(asset.name), clean(author), asset.license, asset.url, clean(used_for)]
    ts = "\n".join(
        [
            "      {",
            f"        title: {json.dumps(cells[0])},",
            f"        author: {json.dumps(cells[1])},",
            f"        license: {json.dumps(cells[2])},",
            f"        url: {json.dumps(cells[3])},",
            f"        usedFor: {json.dumps(cells[4])},",
            "      },",
        ]
    )
    return {"markdown": "| " + " | ".join(cells) + " |", "credits_ts": ts}


def _main(argv: list[str]) -> int:
    """CLI entry: `search <words>` prints matching assets; other commands download and log them."""
    if len(argv) >= 2 and argv[0] == "search":
        notes: list[str] = []
        for a in search(" ".join(argv[1:]), notes=notes):
            tri = f"{a.polycount} tris" if a.polycount else "-"
            print(f"{a.id:34} {a.kind:8} {a.license:8} {tri:>10}  {a.name}  [{', '.join(a.authors)}]")
        print("; ".join(notes))
        return 0
    if len(argv) >= 3 and argv[0] == "fetch":  # fetch <spec> <dir> [res] [fmt] [--max-tris N] [--allow-unknown-tris]
        rest = argv[1:]
        allow = "--allow-unknown-tris" in rest
        rest = [a for a in rest if a != "--allow-unknown-tris"]
        max_tris = MAX_TRIS
        if "--max-tris" in rest:
            k = rest.index("--max-tris")
            if k + 1 >= len(rest) or not rest[k + 1].isdigit() or int(rest[k + 1]) <= 0:
                print("--max-tris needs a positive integer", file=sys.stderr)
                return 2
            max_tris = int(rest[k + 1])
            del rest[k : k + 2]
        if not 2 <= len(rest) <= 4:
            print(__doc__)
            return 2
        res = rest[2] if len(rest) > 2 else "1k"
        fmt = rest[3] if len(rest) > 3 else "gltf"
        for p in fetch(get_asset(rest[0]), rest[1], res, fmt, max_tris, allow):
            print(p)
        return 0
    if len(argv) == 3 and argv[0] == "row":
        r = license_row(get_asset(argv[1]), argv[2])
        print(r["markdown"], r["credits_ts"], sep="\n\n")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(_main(sys.argv[1:]))
