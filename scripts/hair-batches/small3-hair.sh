#!/usr/bin/env bash
# Rebuild both full-detail styles into a scratch directory for fit evaluation.
# Compare source and fitted front, three-quarter and back on both bodies.
# Previous trials sat high: coily-crop also rode back; choppy-layers obscured
# the face. Fix fit without thinning, and inspect alpha and low-tier rendering.
# The coily source is unlit; verify the exported material is tintable and keeps
# its original alpha and texture dimensions. The layered source uses a rotated
# diffuse map: verify the transform occurs exactly once after export.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
read -r -a sexes <<< "${SEXES:-female male}"
for sex in "${sexes[@]}"; do
  count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s background processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY=coily-crop,choppy-layers DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
