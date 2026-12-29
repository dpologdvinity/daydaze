#!/usr/bin/env bash
# Rebuild original-density variants for the new fitted wardrobe collection.
# cspell:ignore pathlib
# The regular optimized models and their distant twins remain available.
# Run from anywhere: bash scripts/build-high-wardrobe.sh (needs blender). Garments whose
# garments.json entry has `cover` and `ratio` < 1, plus footwear flagged high-density, are
# built with DOLL_DETAIL=high for both bodies, renamed `<part>-hi.glb` and optimized into
# public/models/doll/ by optimize-doll.sh (ONLY='.*-hi$').
set -euo pipefail
cd "$(dirname "$0")/.."
root="$PWD/art/doll/blender"
out="$root/.cache/high-wardrobe"
mkdir -p "$out"
# Part names (`<slot>-<id>`) that have a high-density variant, read from the Blender sources.
mapfile -t parts < <(python3 - <<'PY'
import json
from pathlib import Path
src = Path("art/doll/blender/src")
for name, entry in json.loads((src / "garments.json").read_text()).items():
    if entry.get("cover") and entry.get("ratio", 1) < 1:
        print(f"{entry['slot'].lower()}-{name}")
for pack in json.loads((src / "footwear.json").read_text()).values():
    for name, entry in pack.items():
        if any(value is True for value in entry):
            print(f"shoes-{name}")
PY
)
# OUTFIT_PARTS uses Blender's Slot_id names. Build only the high-density
# garments and footwear; the partial body's GLBs are never published.
pattern=""
for part in "${parts[@]}"; do
  slot="${part%%-*}"
  id="${part#*-}"
  pattern+="${pattern:+|}${slot^}_${id}$"
done
for sex in female male; do
  DOLL_DETAIL=high OUTFIT_ONLY=1 OUTFIT_PARTS="$pattern" DOLL_OUT="$out" DOLL_SEX="$sex" \
    blender --background --factory-startup -t 2 --python-exit-code 1 --python "$root/build_doll.py"
done
# Mark each built GLB as the `-hi` variant (both bodies: no suffix and `-m`).
for part in "${parts[@]}"; do
  for suffix in "" "-m"; do
    mv "$out/$part$suffix.glb" "$out/$part$suffix-hi.glb"
  done
done
DOLL_OUT="$out" ONLY='.*-hi$' bash scripts/optimize-doll.sh
