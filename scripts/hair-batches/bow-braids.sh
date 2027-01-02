#!/usr/bin/env bash
# Trial teacherap123's full-source hair (7,678 triangles) and bow (196) on
# both dolls. Preserve the source normal map and compare all views before use.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the hair downloads directory}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
for sex in female male; do
  count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( count >= 2 )); then
    sleep 45
    count=$(pgrep -fc 'blender (--background|-b)' || true)
  fi
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY=bow-braids HAIR_SKIP_SKIN=1 DOLL_DETAIL=high DOLL_SEX="$sex" env -u HAIR_FULL -u HAIR_TRIS \
    nice -n 19 blender --background --factory-startup --threads 4 --python-exit-code 1 \
    --python art/doll/blender/build_doll.py
done
