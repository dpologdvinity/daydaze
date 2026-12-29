#!/usr/bin/env python3
"""Pins MakeHuman community clothes (or hair) into a sources file for
fetch_footwear.py.

    python3 art/doll/blender/pin_community.py art/doll/blender/src/garments-community.json \
        turtleneck=1104 bolero=1658 ...

Each argument is <folder>=<nid>: the asset's node id in the MakeHuman asset
index (https://files.makehumancommunity.org/sites/default/files/assets.json).
The asset's .mhclo, .obj, .mhmat and the diffuse texture its .mhmat names are
downloaded into .cache/mhassets/clothes/<folder>/ under the names the proxy
files use for each other, hashed, and written to the sources file as
{folder: {name: [url, sha256]}}, the format footwear-community.json uses.
The license and author in the index and in the .mhclo header are printed,
for docs/assets.md. Some headers say "AGPL3 ... author Unknown": MakeClothes'
default text, left in by uploaders who chose CC0 or CC-BY on the site; the
site's license is the one the closet credits (as for the newsboy cap and
the pantyhose before). Dev-only; nothing at build time runs it.

Hair goes to .cache/mhassets/hair/ instead (doll_hair.py's COMMUNITY); pin it
into src/hair-community.json with PIN_INTO=hair, naming each folder after
its .mhclo file (doll_hair.py looks for hair/<name>/<name>.mhclo).
"""

import json
import os
import sys
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, urlsplit, urlunsplit
from urllib.request import urlopen

HERE = Path(__file__).resolve().parent
INDEX = "https://files.makehumancommunity.org/sites/default/files/assets.json"
# Where the files go: clothes by default, hair with PIN_INTO=hair.
DEST = HERE / ".cache" / "mhassets" / (os.environ.get("PIN_INTO") or "clothes")


def https(url):
    """The index lists http:// URLs with raw spaces; fetch them over https."""
    parts = urlsplit(url.replace("http://", "https://", 1))
    return str(urlunsplit((parts.scheme, parts.netloc, quote(parts.path), parts.query, parts.fragment)))


def get(url):
    """The bytes at `url` (fetched over https, 90 s timeout)."""
    with urlopen(https(url), timeout=90) as response:
        return response.read()


def header(text, key):
    """A `# key value` or `key value` line's value in a proxy file, if any."""
    for line in text.splitlines():
        words = line.lstrip("# ").split(maxsplit=1)
        if len(words) == 2 and words[0].lower() == key:
            return words[1].strip()
    return None


def bare(name):
    """A downloaded file's own name for another (an .mhclo's obj_file, an
    .mhmat's texture) is untrusted: only a plain file name is accepted, so a
    header such as `obj_file ../../build_doll.py` can't write outside the
    asset's folder."""
    name = name.strip()
    if name in ("", ".", "..") or "/" in name or "\\" in name:
        raise ValueError(f"unsafe file name in a proxy header: {name!r}")
    return name


def pin(asset, folder):
    """Downloads one asset's proxy files; returns {local name: [url, sha]}."""
    files = asset["files"]
    clo = get(files["mhclo"]).decode("utf-8", "replace")
    mat = get(files["mhmat"]).decode("utf-8", "replace")
    names = {
        "mhclo": Path(urlsplit(files["mhclo"]).path).name,
        "obj": bare(header(clo, "obj_file") or Path(urlsplit(files["obj"]).path).name),
        "mhmat": bare(header(clo, "material") or Path(urlsplit(files["mhmat"]).path).name),
    }
    texture = header(mat, "diffusetexture")
    if texture and "diffuse" in files:
        names["diffuse"] = bare(Path(texture.replace("\\", "/")).name)
    print(f"{folder}: index {asset['license']} by {asset['username']}; "
          f"file license {header(clo, 'license')!r}, author {header(clo, 'author')!r}")
    pinned = {}
    target = DEST / folder
    target.mkdir(parents=True, exist_ok=True)
    for kind, name in names.items():
        data = get(files[kind])
        dest = (target / name).resolve()
        if dest.parent != target.resolve():
            raise ValueError(f"{name!r} would be written outside {target}")
        dest.write_bytes(data)
        pinned[name] = [https(files[kind]), sha256(data).hexdigest()]
    return pinned


def main():
    """Usage: pin_community.py <sources.json> folder=nid ...; adds or updates
    each folder's entry in the sources file."""
    out = Path(sys.argv[1])
    sources = json.loads(out.read_text()) if out.is_file() else {}
    index = {str(a["nid"]): a for a in json.loads(get(INDEX)).values()}
    for arg in sys.argv[2:]:
        folder, nid = arg.split("=")
        sources[folder] = pin(index[nid], folder)
    out.write_text(json.dumps(sources, indent=2) + "\n")


if __name__ == "__main__":
    main()
