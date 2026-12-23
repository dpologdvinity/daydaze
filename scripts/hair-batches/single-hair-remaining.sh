#!/usr/bin/env bash
# Build source-material bow braids and Victorian afro into scratch storage.
# Bow hair and bow: 7,678 + 196 source triangles, with a hair normal map.
# Afro hair: 78,836 source triangles; the 14,884-triangle head is fit-only.
# Compare source and both bodies from front, three-quarter and back; verify
# the bow stays a separate tintable original material, the normal map survives,
# full distinct hair geometry remains, and the afro has no synthetic texture.
# Check fringe/skin clearance, the scalp, both body types and low-tier views.
# Rebuild distant twins, tiles and anchors after the near fits are approved.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
read -r -a sexes <<< "${SEXES:-female male}"
for sex in "${sexes[@]}"; do
  count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s background processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY="${HAIR_IDS:-bow-braids,ringlet-afro}" DOLL_SEX="$sex" env -u HAIR_FULL -u HAIR_TRIS nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
