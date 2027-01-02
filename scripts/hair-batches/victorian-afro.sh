#!/usr/bin/env bash
# Fit both bodies, or the body sexes given as arguments, from the full Victorian
# Afro source. Keep its original untextured material and 78,836 near triangles.
# The reference head is fit-only. Blender also exports a separate crowd mesh.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the hair downloads directory}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
if (( $# == 0 )); then set -- female male; fi
for sex in "$@"; do
  blender_count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( blender_count >= 2 )); then
    sleep 45
    blender_count=$(pgrep -fc 'blender (--background|-b)' || true)
  fi
  if (( blender_count >= 2 )); then
    printf '%s\n' 'Both Blender slots remain occupied.' >&2
    exit 75
  fi
  HAIR_ONLY=ringlet-afro HAIR_SKIP_SKIN=1 DOLL_DETAIL=high DOLL_SEX="$sex" env -u HAIR_FULL -u HAIR_TRIS \
    nice -n 19 blender --background --factory-startup --threads 4 --python-exit-code 1 \
    --python art/doll/blender/build_doll.py
done
