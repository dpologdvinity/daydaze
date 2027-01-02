#!/usr/bin/env bash
# Trial the full MotionStudioArts source (84,024 curl and 1,242 scalp
# triangles) on both bodies. Verify all source maps and compare each fit.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the hair downloads directory}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
for sex in female male; do
  count=$(pgrep -xc blender || true)
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY=curl-shag DOLL_SEX="$sex" env -u HAIR_FULL -u HAIR_TRIS \
    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
    --python art/doll/blender/build_doll.py
done
