"""Convert the owner's garden downloads to compact runtime glTF files.

Run from the worktree with `python art/city/pack_garden_assets.py`.
The source downloads are never modified. Requires glTF Transform 4.5.1.
"""

import hashlib
import json
import os
from pathlib import Path
import shutil
import struct
import subprocess
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile
import zlib

ROOT = Path(__file__).resolve().parents[2]
COMMON = Path(subprocess.check_output(
    ["git", "rev-parse", "--git-common-dir"], cwd=ROOT, text=True
).strip())
# Owner downloads live in the main checkout's local-assets (git-ignored); the git common dir finds it from any worktree.
SOURCE = (ROOT / COMMON).resolve().parent / "local-assets/downloads/game/curated-world/gardens/sketchfab"
VINE_SOURCE = (ROOT / COMMON).resolve().parent / "local-assets/downloads/game/curated-world/gardens/quaternius/medieval_village"
# Compact runtime GLBs ship here.
DEST = ROOT / "public/models/garden"
# Source folder -> (output name, license id that its license.txt must contain).
MODELS = {
    "pergola_ivy_arch": ("ivy-arch", "CC-BY-4.0"),
    "rose_arch": ("rose-arch", "CC-BY-4.0"),
    "village_window_box": ("flower-box", "CC0-1.0"),
    "hanging_planter": ("hanging-planter", "CC-BY-4.0"),
    "wisteria_flowers": ("wisteria", "CC-BY-4.0"),
}
# Quaternius Medieval Village vine props -> output names.
VINES = {
    "Prop_Vine1": "ivy",
    "Prop_Vine2": "ivy-2",
    "Prop_Vine4": "ivy-3",
}


def bleed_rgba_png(path: Path) -> None:
    """Copy nearest opaque leaf RGB into transparent pixels so cutout mipmaps keep no black ring."""
    data = path.read_bytes()
    pos = 8
    idat = bytearray()
    ihdr = b""
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        if ctype == b"IHDR":
            ihdr = chunk
        elif ctype == b"IDAT":
            idat.extend(chunk)
        pos += 12 + length
    width, height, depth, color_type, _, _, interlace = struct.unpack(">IIBBBBB", ihdr[:13])
    if depth != 8 or color_type != 6 or interlace != 0:
        return
    stride = width * 4
    raw = zlib.decompress(bytes(idat))
    pixels = bytearray(height * stride)
    prev = bytearray(stride)
    for y in range(height):
        filt = raw[y * (1 + stride)]
        row = bytearray(raw[y * (1 + stride) + 1:(y + 1) * (1 + stride)])
        for i in range(stride):
            a = row[i - 4] if i >= 4 else 0
            b = prev[i]
            c = prev[i - 4] if i >= 4 else 0
            if filt == 1:
                row[i] = (row[i] + a) & 0xFF
            elif filt == 2:
                row[i] = (row[i] + b) & 0xFF
            elif filt == 3:
                row[i] = (row[i] + ((a + b) >> 1)) & 0xFF
            elif filt == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                row[i] = (row[i] + (a if pa <= pb and pa <= pc else (b if pb <= pc else c))) & 0xFF
        pixels[y * stride:(y + 1) * stride] = row
        prev = row
    opaque = [pixels[i + 3] >= 128 for i in range(0, len(pixels), 4)]
    for _ in range(4):
        next_opaque = list(opaque)
        snap = bytes(pixels)
        for y in range(height):
            for x in range(width):
                idx = y * width + x
                if opaque[idx]:
                    continue
                samples = []
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < width and 0 <= ny < height and opaque[ny * width + nx]:
                        off = (ny * width + nx) * 4
                        samples.append((snap[off], snap[off + 1], snap[off + 2]))
                if samples:
                    off = idx * 4
                    pixels[off] = sum(s[0] for s in samples) // len(samples)
                    pixels[off + 1] = sum(s[1] for s in samples) // len(samples)
                    pixels[off + 2] = sum(s[2] for s in samples) // len(samples)
                    next_opaque[idx] = True
        opaque = next_opaque
    # Any remaining distant empty texels take neutral leaf grey so bilinear filtering stays bright.
    for idx, is_lit in enumerate(opaque):
        if not is_lit:
            off = idx * 4
            pixels[off] = pixels[off + 1] = pixels[off + 2] = 200
    out_raw = bytearray()
    for y in range(height):
        out_raw.append(0)
        out_raw.extend(pixels[y * stride:(y + 1) * stride])

    def png_chunk(tag: bytes, payload: bytes) -> bytes:
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", zlib.crc32(tag + payload) & 0xFFFFFFFF)

    path.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", zlib.compress(bytes(out_raw), 9))
        + png_chunk(b"IEND", b"")
    )


def gltf_transform_cmd() -> list[str]:
    """gltf-transform command pinned to 4.5.1: the installed CLI if it matches, else npx."""
    cli = shutil.which("gltf-transform")
    if cli and subprocess.check_output([cli, "--version"], text=True).strip() == "4.5.1":
        return [cli]
    return ["npx", "-y", "@gltf-transform/cli@4.5.1"]


def main():
    """Optimize each garden download into the compact runtime GLBs and record provenance."""
    cmd = gltf_transform_cmd()
    if subprocess.check_output([*cmd, "--version"], text=True).strip() != "4.5.1":
        raise RuntimeError("Install @gltf-transform/cli 4.5.1 before running")
    DEST.mkdir(parents=True, exist_ok=True)
    receipt = ROOT / "art/city/sources/garden-provenance.zip"
    with ZipFile(receipt, "w", ZIP_DEFLATED) as archive:
        for source, (_, license_id) in MODELS.items():
            original = SOURCE / source
            license_file = original / "license.txt"
            if license_id not in license_file.read_text():
                raise ValueError(f"Unexpected license for {source}")
            archive.write(license_file, f"{source}/license.txt")
            hashes = {
                str(path.relative_to(original)): hashlib.sha256(path.read_bytes()).hexdigest()
                for path in sorted(original.rglob("*")) if path.is_file()
            }
            archive.writestr(f"{source}/sha256.json", json.dumps(hashes, indent=2) + "\n")
        vine_license = VINE_SOURCE / "License_Standard.txt"
        if "CC0 1.0" not in vine_license.read_text():
            raise ValueError("Unexpected license for Medieval Village MegaKit vines")
        archive.write(vine_license, "medieval_village_vines/License_Standard.txt")
        vine_files = [
            VINE_SOURCE / "T_VineLeaf_png.png",
            *[VINE_SOURCE / f"{stem}{ext}" for stem in VINES for ext in (".gltf", ".bin")],
        ]
        vine_hashes = {
            path.name: hashlib.sha256(path.read_bytes()).hexdigest()
            for path in sorted(vine_files)
        }
        archive.writestr("medieval_village_vines/sha256.json", json.dumps(vine_hashes, indent=2) + "\n")
    only = os.environ.get("GARDEN_ONLY")
    with tempfile.TemporaryDirectory(prefix="daydaze-garden-") as tmp:
        for source, (name, license_id) in MODELS.items():
            if only not in (None, source):
                continue
            original = SOURCE / source
            if license_id not in (original / "license.txt").read_text():
                raise ValueError(f"Unexpected license for {source}")
            work = Path(tmp) / source
            shutil.copytree(original, work)
            scene = work / "scene.gltf"
            document = json.loads(scene.read_text())
            # Ivy uses cutout foliage, so depth sorting cannot hide the arch.
            if source == "pergola_ivy_arch":
                for material in document.get("materials", []):
                    if material.get("alphaMode") == "BLEND":
                        material["alphaMode"] = "MASK"
                        material["alphaCutoff"] = 0.5
            scene.write_text(json.dumps(document))
            centered = work / "centered.glb"
            subprocess.run([
                "nice", "-n", "19", *cmd,
                "center", str(scene), str(centered), "--pivot",
                "above" if source in ("hanging_planter", "wisteria_flowers") else "below",
            ], cwd=ROOT, check=True)
            subprocess.run([
                "nice", "-n", "19", *cmd,
                "optimize", str(centered), str(DEST / f"{name}.glb"),
                "--compress", "meshopt", "--simplify", "false",
                "--texture-compress", "webp", "--texture-size", "512",
                "--flatten", "false", "--palette", "false", "--join", "false",
            ], cwd=ROOT, check=True)
        if only in (None, "vines", *VINES):
            vine_work = Path(tmp) / "vines"
            vine_work.mkdir(parents=True, exist_ok=True)
            leaf_tex = vine_work / "T_VineLeaf_png.png"
            shutil.copy2(VINE_SOURCE / "T_VineLeaf_png.png", leaf_tex)
            bleed_rgba_png(leaf_tex)
            for stem, name in VINES.items():
                if only not in (None, "vines", stem):
                    continue
                for ext in (".gltf", ".bin"):
                    shutil.copy2(VINE_SOURCE / f"{stem}{ext}", vine_work / f"{stem}{ext}")
                vine_gltf = vine_work / f"{stem}.gltf"
                vine_doc = json.loads(vine_gltf.read_text())
                for mat in vine_doc.get("materials", []):
                    mat.setdefault("pbrMetallicRoughness", {})["roughnessFactor"] = 0.95
                vine_gltf.write_text(json.dumps(vine_doc))
                centered = vine_work / f"{stem}.centered.glb"
                subprocess.run([
                    "nice", "-n", "19", *cmd,
                    "center", str(vine_work / f"{stem}.gltf"), str(centered), "--pivot", "below",
                ], cwd=ROOT, check=True)
                subprocess.run([
                    "nice", "-n", "19", *cmd,
                    "optimize", str(centered), str(DEST / f"{name}.glb"),
                    "--compress", "meshopt", "--simplify", "false",
                    "--texture-compress", "webp", "--texture-size", "256",
                    "--flatten", "false", "--palette", "false", "--join", "false",
                ], cwd=ROOT, check=True)


if __name__ == "__main__":
    main()
