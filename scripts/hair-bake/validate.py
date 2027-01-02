"""Validate a hair-bake request and stage checksum-verified Sketchfab sources.

Also a CLI for .github/workflows/hair-bake.yml (tests: test_validate.py): `main` reads
HAIR_STYLES, HAIR_SOURCES, HAIR_SEX, SOURCE_ARCHIVE and HAIR_DOWNLOADS from the
environment (`--inputs-only` validates without staging). `names`
parses the untrusted style and source lists; `stage` copies each Sketchfab source
folder out of the checked-out `original-assets` archive only after every file
matches hair/SHA256SUMS and the license is CC-BY 4.0 or CC0.
"""

import hashlib
import os
from pathlib import Path
import re
import shutil
import sys

# Lowercase kebab-case IDs only: no paths, spaces or shell metacharacters.
NAME = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*\Z")


def names(value, pattern=NAME):
    """Parse a nonempty comma-separated list without allowing paths or repeats."""
    items = value.split(",")
    if not items or any(not pattern.fullmatch(item) for item in items) or len(items) != len(set(items)):
        raise ValueError("expected unique comma-separated lowercase IDs")
    return items


def stage(archive, destination, folders):
    """Verify every file in each source against the archived manifest, then copy."""
    archive = Path(archive)
    destination = Path(destination)
    entries = {}
    for line in (archive / "hair/SHA256SUMS").read_text().splitlines():
        digest, path = line.split("  ", 1)
        if path in entries:
            raise ValueError(f"duplicate checksum entry: {path}")
        entries[path] = digest
    for folder in folders:
        prefix = f"hair/sketchfab/{folder}/"
        source = archive / prefix
        if not source.is_dir() or not (source / "extracted/scene.gltf").is_file():
            raise ValueError(f"missing glTF source: {folder}")
        license_path = source / "extracted/license.txt"
        if not license_path.is_file() or not re.search(r"license type:\s*CC-(?:BY-4\.0|0-1\.0)", license_path.read_text(), re.I):
            raise ValueError(f"missing or unsupported source license: {folder}")
        expected = {path for path in entries if path.startswith(prefix)}
        files = [p for p in source.rglob("*") if p.is_file() or p.is_symlink()]
        actual = {p.relative_to(archive).as_posix() for p in files}
        if not expected or actual != expected:
            raise ValueError(f"archive manifest mismatch: {folder}")
        for path in files:
            relative = path.relative_to(archive).as_posix()
            if path.is_symlink() or hashlib.sha256(path.read_bytes()).hexdigest() != entries[relative]:
                raise ValueError(f"checksum mismatch: {relative}")
        shutil.copytree(source, destination / folder)


def tile_source_run(value, body):
    """Optional positive workflow-run ID for a feminine chooser-only retry."""
    if value and (not re.fullmatch(r"[1-9][0-9]{0,19}", value) or body == "male"):
        raise ValueError("expected a successful bake run ID and a feminine body for chooser tiles")
    return value


def main():
    """Validate the workflow inputs from the environment, then stage the sources."""
    names(os.environ["HAIR_STYLES"])
    folders = names(os.environ["HAIR_SOURCES"], re.compile(r"[a-z0-9][a-z0-9-]*\Z"))
    if os.environ["HAIR_SEX"] not in ("female", "male", "both"):
        raise ValueError("invalid body selection")
    run = tile_source_run(os.environ.get("HAIR_TILES_FROM_RUN", ""), os.environ["HAIR_SEX"])
    if "--inputs-only" not in sys.argv and not run:
        stage(os.environ["SOURCE_ARCHIVE"], os.environ["HAIR_DOWNLOADS"], folders)


if __name__ == "__main__":
    main()
