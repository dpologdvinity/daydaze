#!/usr/bin/env bash
# Trial both full-source Victorian afro fits in scratch storage. The source
# has 78,836 hair triangles and an untextured original material; its head is
# fit-only. Compare source and both fits before preparing distance models.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the hair downloads directory}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
for sex in female male; do
  HAIR_ONLY=ringlet-afro DOLL_SEX="$sex" env -u HAIR_FULL -u HAIR_TRIS \
    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
    --python art/doll/blender/build_doll.py
done
