#!/usr/bin/env python3
"""Downloads the proxy sources the doll's closet is built from, into the
git-ignored art/doll/blender/.cache/mhassets/.

    python3 art/doll/blender/fetch_footwear.py

The shoes, legwear, hats and bags in src/footwear.json, the glasses in
src/eyewear.json, the pinned community garments (garments-community.json) and
community hair (hair-community.json), the hats' and belts' textures and the
non-proxy hats of fitted_hats.py. Every download is verified against a pinned
SHA-256 first; markers make a rerun skip what is already fetched. (src/ here
is art/doll/blender/src/.) Plain Python, no Blender. Run once before
build_doll.py.
"""

from hashlib import file_digest
import json
import shutil
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from zipfile import ZipFile

HERE = Path(__file__).resolve().parent
DESTINATION = HERE / ".cache" / "mhassets"
# MakeHuman asset-pack archive -> expected SHA-256.
CHECKSUMS = {
    "equipment03_cc-by": "9513ab6059363778f8f657375dee56f6329b86b0fb3ccad04f8c42dbd658420a",
    "glasses01_cc0": "f215c58e09e31b7ee568c814067cb47704cee6da1f6fc01cffb8e9fca37bafdd",
    "glasses02_ccby": "0db9680c53ba604f8f37915e678377bb30b6d6839f168d3d8a9a0539715ebb7a",
    "hats01_cc0": "97b70d7bd90e74ee87a49faeb7c4a1b2762b311902974db575851daaae05b50e",
    "hats03_cc-by": "2702d58fa04e57235881551c45adcda36a6eafde8043c2695375bc0b4b79f550",
    "shoes01_cc0": "ded3f70428505eabbf1f6d7b5f61196a7366ef20757103d276ad0ed336c35ada",
    "shoes02_ccby": "1b544d87dd8b3d3a9c8317e4f059be456491be979cbc9984fc53f403046f5061",
    "shoes03_ccby": "7818b43a520a90bb0286aaa1e137ddb9bbe59640c3edbdf4d9d849064ec2761b",
    "underwear04_cc0": "ea033122a9e43fb145760f7c399d2c8632a281d4ece948d5685c58301aef142c",
}


def verify(path, checksum):
    """True when the file's SHA-256 equals `checksum`."""
    with path.open("rb") as content:
        return file_digest(content, "sha256").hexdigest() == checksum


def download_verified(url, path, checksum):
    """Downloads `url` to `path` and raises ValueError if its hash differs."""
    with urlopen(url, timeout=90) as source, path.open("wb") as dest:
        shutil.copyfileobj(source, dest)
    if not verify(path, checksum):
        raise ValueError(f"Unexpected checksum for {url}")


def fetch_community():
    """Downloads every pinned file of the three community sources files."""
    sources = {}
    # footwear-community.json for shoes and hats, garments-community.json
    # for the downloaded garments (garments.py), hair-community.json for the
    # community hair doll_hair.py fits (under hair/, not clothes/)
    for pinned, kind in (
        ("footwear-community.json", "clothes"),
        ("garments-community.json", "clothes"),
        ("hair-community.json", "hair"),
    ):
        for folder, files in json.loads((HERE / "src" / pinned).read_text()).items():
            sources[(kind, folder)] = files
    for (kind, folder), files in sources.items():
        target = DESTINATION / kind / folder
        target.mkdir(parents=True, exist_ok=True)
        for name, (url, checksum) in files.items():
            dest = target / name
            if dest.is_file() and verify(dest, checksum):
                continue
            temp = dest.with_suffix(dest.suffix + ".part")
            download_verified(url, temp, checksum)
            temp.replace(dest)


def fetch_fitted_hats():
    """The beret, straw hat (OpenGameArt) and cowboy hat that fitted_hats.py uses."""
    target = DESTINATION / "wardrobe-props"
    target.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory() as temp:
        for label, checksum, members in (
            ("beret_hat_e", "962fdde85cc4aad6c24ad06a76bca20a1093bf83307a0ee04682b34d44a3b245", {
                "beret lowpoly.fbx": "beret.fbx", "beret color.png": "beret.png",
            }),
            ("straw_hat", "0ca17909ce677ec5b32a02c5c046d42659a998db59dd4a3ef03e6041136e0683", {
                "straw hat.fbx": "sun-hat.fbx", "Basket_weave_001_COLOR ": "straw.png",
                "Fabric_Knitted_002_COLOR ": "ribbon.jpg",
            }),
        ):
            marker = target / f".{label}"
            if marker.is_file() and marker.read_text() == checksum and all((target / name).is_file() for name in members.values()):
                continue
            archive = Path(temp) / f"{label}.zip"
            download_verified(f"https://opengameart.org/sites/default/files/{archive.name}", archive, checksum)
            with ZipFile(archive) as pack:
                for prefix, name in members.items():
                    member, = [item for item in pack.namelist() if item.startswith(prefix)]
                    (target / name).write_bytes(pack.read(member))
            marker.write_text(checksum)
    cowboy_hat = target / "cowboy-hat.glb"
    checksum = "77db0243e2a27e47d0e98c5ee80d931cfd5845838101e83c0ada057f718d6d61"
    if not cowboy_hat.is_file() or not verify(cowboy_hat, checksum):
        temporary = cowboy_hat.with_suffix(".part")
        download_verified("https://grab3d.com/dl/cowboy-hat/cowboy-hat.glb", temporary, checksum)
        temporary.replace(cowboy_hat)


def source_folders(styles):
    """The proxy folders a pack's styles name. A footwear style lists its
    female and male folders; an eyewear style lists one folder, then options
    (a decimate ratio, a lens mode from LENS_MODES) that name no folder."""
    folders = set()
    for spec in styles.values():
        names = [entry for entry in spec if isinstance(entry, str)]
        folders.update(name for name in names if name not in LENS_MODES)
    return folders


# eyewear.py's lens modes, which ride in an eyewear style's list
LENS_MODES = {"faces", "color"}
assert source_folders(
    {
        "sport": ["punkduck_sport-sunglasses", "faces"],
        "goggles": ["elvs_covid_goggles1", "color"],
        "aviator": ["elvs", 0.12],
    }
) == {
    "punkduck_sport-sunglasses",
    "elvs_covid_goggles1",
    "elvs",
}
assert source_folders({"boots": ["toigo_female", "toigo_male"]}) == {"toigo_female", "toigo_male"}


# ambientCG's CC0 textures for the belts and scarves (accessories.py): which
# JPEG map to extract and verify. The archive can change when repackaged.
TEXTURES = {
    "leather.jpg": ("Leather037", "Displacement", "80d4f8493847fdcb356f8180bcc0458b1edd648d726037b09cd8b5bd0d35b056"),
    "silk.jpg": ("Fabric036", "Color", "d786e4a1c229f96f781667d062817e14fdbf2ffaba81d38f4fcc04c39a0062d4"),
}


def fetch_textures():
    """The two ambientCG JPEG maps (TEXTURES), extracted from their zips."""
    target = DESTINATION / "wardrobe-props"
    target.mkdir(parents=True, exist_ok=True)
    for name, (asset, kind, checksum) in TEXTURES.items():
        dest = target / name
        if dest.is_file() and verify(dest, checksum):
            continue
        # Stage on the same filesystem so only verified maps enter the cache.
        with TemporaryDirectory(dir=target) as temp:
            stem = f"{asset}_1K-JPG"
            archive = Path(temp) / f"{stem}.zip"
            request = Request(
                f"https://ambientcg.com/get?file={archive.name}",
                # ambientCG's CDN rejects the default Python-urllib agent.
                headers={"User-Agent": "Daydaze/1.0"},
            )
            with urlopen(request, timeout=90) as source, archive.open("wb") as download:
                shutil.copyfileobj(source, download)
            member = f"{stem}_{kind}.jpg"
            partial = Path(temp) / name
            with (
                ZipFile(archive) as pack,
                pack.open(member) as source,
                partial.open("wb") as texture,
            ):
                shutil.copyfileobj(source, texture)
            if not verify(partial, checksum):
                raise ValueError(f"Unexpected checksum for ambientCG texture {member}")
            partial.replace(dest)


def main():
    """Fetches everything, then each footwear/eyewear pack's needed folders."""
    fetch_community()
    fetch_fitted_hats()
    fetch_textures()
    packs = {
        archive: styles
        for spec in ("footwear.json", "eyewear.json")
        for archive, styles in json.loads((HERE / "src" / spec).read_text()).items()
    }
    for archive, styles in packs.items():
        if archive.endswith("-community"):
            continue
        pack, _license = archive.split("_", 1)
        folders = source_folders(styles)
        marker = DESTINATION / f".{archive}-wardrobe"
        names = "\n".join([CHECKSUMS[archive], *sorted(folders)])
        if marker.is_file() and marker.read_text() == names:
            continue
        with TemporaryDirectory() as temp:
            download = Path(temp) / f"{archive}.zip"
            url = f"https://files.makehumancommunity.org/asset_packs/{pack}/{archive}.zip"
            download_verified(url, download, CHECKSUMS[archive])
            with ZipFile(download) as assets:
                extracted = set()
                for info in assets.infolist():
                    path = Path(info.filename)
                    if len(path.parts) != 3 or path.parts[0] != "clothes" or path.parts[1] not in folders:
                        continue
                    if info.is_dir() or path.name in ("..", "."):
                        continue
                    target = DESTINATION / path
                    target.parent.mkdir(parents=True, exist_ok=True)
                    with assets.open(info) as source, target.open("wb") as dest:
                        shutil.copyfileobj(source, dest)
                    if path.suffix == ".mhclo":
                        extracted.add(path.parts[1])
                if folders != extracted:
                    raise ValueError(f"Missing clothing definitions in {archive}: {sorted(folders - extracted)}")
        marker.write_text(names)


if __name__ == "__main__":
    main()
