#!/usr/bin/env python3
"""Extracts a MakeHuman clothes asset-pack .zip into .cache/mhassets/clothes/
and prints starter entries for garments.json, wardrobe.ts, closet.ts,
docs/assets.md, and src/game/core/credits.ts. Dev tool (plain Python 3, no
Blender); run before build_doll.py when adding a MakeHuman clothes pack.

Usage:
    python3 art/doll/blender/import_zip_pack.py local-assets/makehuman/underwear01_cc0.zip
    python3 art/doll/blender/import_zip_pack.py local-assets/makehuman/underwear01_cc0.zip --apply
    python3 art/doll/blender/import_zip_pack.py local-assets/makehuman/underwear01_cc0.zip --apply --only='bra|panty'

Only safe file names inside `clothes/<folder>/` are extracted: the .mhclo,
the .obj it names, the .mhmat it names, and the diffuseTexture the .mhmat
names (thumbnails, bump/normal maps, and other extras are skipped).
"""

import argparse
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path, PurePosixPath

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
DEST = HERE / ".cache" / "mhassets" / "clothes"
GARMENTS_JSON = HERE / "src" / "garments.json"
# NOTE (stale): wardrobe.ts, closet.ts and credits.ts now live under
# src/game/avatar/ and src/game/core/; these three paths predate that move, so
# --register fails on them until they are updated.
WARDROBE_TS = REPO / "src" / "game" / "wardrobe.ts"
CLOSET_TS = REPO / "src" / "game" / "closet.ts"
ASSETS_MD = REPO / "docs" / "assets.md"
CREDITS_TS = REPO / "src" / "game" / "credits.ts"


def header(text: str, key: str) -> str | None:
    """Return value of `# key value` or `key value` line in a proxy file."""
    for line in text.splitlines():
        words = line.lstrip("# ").split(maxsplit=1)
        if len(words) == 2 and words[0].lower() == key:
            return words[1].strip()
    return None


def safe_name(name: str) -> str:
    """Reject paths with separators or traversal."""
    cleaned = name.strip().replace("\\", "/")
    base = PurePosixPath(cleaned).name
    if base in ("", ".", "..") or "/" in base or "\\" in base:
        raise ValueError(f"unsafe file name in proxy header: {name!r}")
    return base


def slug(folder: str) -> str:
    """Convert MakeHuman folder name into a kebab-case garment id."""
    return re.sub(r"[^a-z0-9]+", "-", folder.lower()).strip("-")


def guess_slot(name: str) -> str:
    """Best-effort slot guess from asset name."""
    low = name.lower()
    if any(k in low for k in ("dress", "gown", "babydoll", "teddy", "bodysuit", "jumpsuit", "coveralls", "romper", "singlet", "leotard", "swimsuit")):
        return "Dress"
    if any(k in low for k in ("jacket", "coat", "cardigan", "cape", "cloak", "blazer", "vest", "waistcoat", "hoodie")):
        return "Outer"
    if any(k in low for k in ("panty", "panties", "brief", "thong", "string", "slip", "short", "skirt", "pant", "jean", "legging", "stocking", "pantyhose", "bottom", "suspender")):
        return "Bottom"
    return "Top"


def license_from_zip(zip_path: Path) -> str:
    """The license a pack's file name claims (cc0 / cc-by), else CHECK_LICENSE
    to make the owner verify it on the pack's page."""
    low = zip_path.name.lower()
    if "cc0" in low:
        return "CC0 1.0"
    if "cc-by" in low or "ccby" in low:
        return "CC-BY"
    return "CHECK_LICENSE"


def scan_pack(zf: zipfile.ZipFile) -> dict[str, dict[str, str]]:
    """Group zip members under clothes/<folder>/ -> {filename: member_name}."""
    folders: dict[str, dict[str, str]] = {}
    for info in zf.infolist():
        if info.is_dir():
            continue
        parts = PurePosixPath(info.filename).parts
        if len(parts) != 3 or parts[0] != "clothes":
            continue
        _, folder, fname = parts
        folders.setdefault(folder, {})[fname] = info.filename
    return folders


def plan_item(zf: zipfile.ZipFile, folder: str, files: dict[str, str], default_license: str) -> dict[str, object] | None:
    mhclos = [f for f in files if f.lower().endswith(".mhclo")]
    if not mhclos:
        return None
    mhclo_name = sorted(mhclos)[0]
    clo_text = zf.read(files[mhclo_name]).decode("utf-8", "replace")
    obj_name = safe_name(header(clo_text, "obj_file") or "")
    mat_name = safe_name(header(clo_text, "material") or "")
    wanted = [mhclo_name]
    if obj_name in files:
        wanted.append(obj_name)
    if mat_name in files:
        wanted.append(mat_name)
        mat_text = zf.read(files[mat_name]).decode("utf-8", "replace")
        diff_raw = header(mat_text, "diffusetexture")
        if diff_raw:
            diff_name = safe_name(diff_raw)
            if diff_name in files:
                wanted.append(diff_name)
    author = header(clo_text, "author") or "Unknown"
    return {
        "folder": folder,
        "id": slug(folder),
        "slot": guess_slot(folder),
        "author": author,
        "license": default_license,
        "mhclo": mhclo_name,
        "files": wanted,
    }


def human_label(folder: str) -> str:
    """Turn a MakeHuman folder name into a readable display label."""
    words = [w for w in re.split(r"[^a-zA-Z0-9]+", folder) if w]
    return " ".join(words).capitalize() or folder


def register_items(items: list[dict[str, object]], pack_name: str) -> int:
    """Append new entries to garments.json, wardrobe.ts, closet.ts, assets.md, credits.ts."""
    garments = json.loads(GARMENTS_JSON.read_text())
    new_items = [it for it in items if str(it["id"]) not in garments]
    if not new_items:
        print("No new items to register (all ids already in garments.json).")
        return 0

    for it in new_items:
        garments[str(it["id"])] = {"slot": it["slot"], "source": it["folder"]}
    GARMENTS_JSON.write_text(json.dumps(garments, indent=2) + "\n")

    wardrobe = WARDROBE_TS.read_text()
    w_marker = '  { id: "flares", slot: "bottom",'
    if w_marker not in wardrobe:
        raise RuntimeError(f"Could not find insertion marker in {WARDROBE_TS}")
    w_lines = "".join(
        f'  {{ id: "{it["id"]}", slot: "{str(it["slot"]).lower()}", label: "{human_label(str(it["folder"]))}", from: null }},\n'
        for it in new_items
    )
    WARDROBE_TS.write_text(wardrobe.replace(w_marker, w_lines + w_marker, 1))

    closet = CLOSET_TS.read_text()
    c_marker = '  "goth-jacket": ["street", "glam"],'
    if c_marker not in closet:
        raise RuntimeError(f"Could not find insertion marker in {CLOSET_TS}")
    c_lines = "".join(f'  "{it["id"]}": ["casual"],\n' for it in new_items)
    CLOSET_TS.write_text(closet.replace(c_marker, c_lines + c_marker, 1))

    assets_md = ASSETS_MD.read_text()
    a_marker = "| Corset raw "
    if a_marker not in assets_md:
        raise RuntimeError(f"Could not find insertion marker in {ASSETS_MD}")
    a_lines = "".join(
        f'| {human_label(str(it["folder"]))} | {it["author"]} | {it["license"]} | https://static.makehumancommunity.org/assets/assetpacks/{pack_name}.html | {human_label(str(it["folder"]))}, fitted to both doll rigs with a grayscale detail map for tinting. |\n'
        for it in new_items
    )
    ASSETS_MD.write_text(assets_md.replace(a_marker, a_lines + a_marker, 1))

    credits = CREDITS_TS.read_text()
    cr_marker = '      {\n        title: "Corset raw",'
    if cr_marker not in credits:
        raise RuntimeError(f"Could not find insertion marker in {CREDITS_TS}")
    cr_lines = "".join(
        "      {\n"
        f'        title: "{human_label(str(it["folder"]))}",\n'
        f'        author: "{it["author"]}",\n'
        f'        license: "{it["license"]}",\n'
        f'        url: "https://static.makehumancommunity.org/assets/assetpacks/{pack_name}.html",\n'
        "        usedFor:\n"
        f'          "{human_label(str(it["folder"]))}, fitted to both doll rigs with a grayscale detail map for tinting.",\n'
        "      },\n"
        for it in new_items
    )
    CREDITS_TS.write_text(credits.replace(cr_marker, cr_lines + cr_marker, 1))
    print(f"Registered {len(new_items)} new items in garments.json, wardrobe.ts, closet.ts, docs/assets.md, src/game/credits.ts")
    return len(new_items)


def run_build() -> None:
    """Build both rigs (OUTFIT_ONLY=1), optimize GLBs, and render garment thumbnails."""
    base_cmd = [
        "blender",
        "--background",
        "--factory-startup",
        "--python-exit-code",
        "1",
        "--python",
        str(HERE / "build_doll.py"),
    ]
    for sex in ("female", "male"):
        env = dict(os.environ, OUTFIT_ONLY="1", DOLL_SEX=sex)
        print(f"Building {sex} doll outfits...")
        subprocess.run(base_cmd, env=env, cwd=REPO, check=True)
    print("Optimizing doll GLBs...")
    subprocess.run(["bash", "scripts/optimize-doll.sh"], cwd=REPO, check=True)
    print("Rendering garment thumbnails...")
    env = dict(os.environ, DOLL_OUT="public/models/doll")
    subprocess.run(
        [
            "blender",
            "--background",
            "--factory-startup",
            "--python-exit-code",
            "1",
            "--python",
            str(HERE / "thumbs.py"),
            "--",
            "garments",
        ],
        env=env,
        cwd=REPO,
        check=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Import a MakeHuman clothes pack .zip.")
    parser.add_argument("zip_path", type=Path, help="Path to the .zip asset pack")
    parser.add_argument("--apply", action="store_true", help="Extract files into .cache/mhassets/clothes/")
    parser.add_argument("--register", action="store_true", help="Also register entries in garments.json, wardrobe.ts, closet.ts, assets.md, credits.ts")
    parser.add_argument("--build", action="store_true", help="Run Blender build (both rigs), optimize-doll.sh, and thumbs.py -- garments")
    parser.add_argument("--only", default="", help="Regex filter on folder name")
    args = parser.parse_args()

    if not args.zip_path.is_file():
        print(f"File not found: {args.zip_path}", file=sys.stderr)
        return 1

    default_license = license_from_zip(args.zip_path)
    pack_name = re.sub(r"_(cc0|cc-by|ccby)$", "", args.zip_path.stem.lower())
    items: list[dict[str, object]] = []

    with zipfile.ZipFile(args.zip_path, "r") as zf:
        folders = scan_pack(zf)
        for folder in sorted(folders):
            if args.only and not re.search(args.only, folder):
                continue
            item = plan_item(zf, folder, folders[folder], default_license)
            if item is None:
                continue
            items.append(item)
            if args.apply:
                target = (DEST / folder).resolve()
                target.mkdir(parents=True, exist_ok=True)
                for fname in item["files"]:  # type: ignore[union-attr]
                    dest = (target / fname).resolve()
                    if dest.parent != target:
                        raise ValueError(f"refusing to write outside {target}: {fname!r}")
                    dest.write_bytes(zf.read(folders[folder][fname]))

    mode = "Extracted" if args.apply else "Dry run (pass --apply to extract)"
    print(f"{mode}: {len(items)} garments from {args.zip_path.name} (license: {default_license})")
    if args.register:
        register_items(items, pack_name)
    else:
        garments_snippet = {
            str(it["id"]): {"slot": it["slot"], "source": it["folder"]} for it in items
        }
        print("\n--- garments.json entries (verify each slot) ---")
        print(json.dumps(garments_snippet, indent=2))
    if args.build:
        run_build()
    elif not args.register:
        print("\n--- next steps ---")
        print("Pass --apply --register --build to extract, register, build both rigs, optimize, and render thumbnails.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
