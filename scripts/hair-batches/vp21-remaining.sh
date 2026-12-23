#!/usr/bin/env bash
# Rebuild only the two VP21 cuts not covered by #1203, #1212 or #1260.
# Source: Hair02_Hair18 (15,014 tris) and Hair13_Hair18 (7,868 tris).
# Original Hair18_mtl is matte, untextured gray; retain it and tint at runtime.
# Review source vs both bodies from front, three-quarter and back. The previous
# half-bun trial had openings in the bangs: inspect that and the rear skin band.
# Validate near geometry and material, rebuild distant twins, tiles and both
# accessory anchors, then inspect low-tier screenshots for each body and view.
# This old WIP branch contains stale outputs for other cuts. Port only these
# two configurations and models to a clean current-main branch before a PR.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
# The old worktree uses generated strands. Do not run until each row has been
# switched to the shared original-material path on a current-main base.
for id in choppy-half-bun swept-curls; do
  if ! grep -Eq "\"$id\":.*\"original_maps\": True" art/doll/blender/refit_hair.py; then
    printf '%s lacks a verified original-material configuration.\n' "$id" >&2
    exit 1
  fi
done
mkdir -p "$DOLL_OUT"
read -r -a sexes <<< "${SEXES:-female male}"
for sex in "${sexes[@]}"; do
  count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s background processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY=choppy-half-bun,swept-curls DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
