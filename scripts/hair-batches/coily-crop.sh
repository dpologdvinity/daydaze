#!/usr/bin/env bash
# Build Coily Crop with its authored silhouette and cutout, one body at a time.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the licensed source directory}"
: "${DOLL_OUT:?Set DOLL_OUT to the durable output directory}"
: "${DOLL_SEX:?Set DOLL_SEX to female or male}"
[[ "$DOLL_SEX" == female || "$DOLL_SEX" == male ]] || exit 2
mkdir -p "$DOLL_OUT"
count=$(pgrep -fc 'blender (--background|-b)' || true)
if (( count >= 2 )); then
  echo "Blender capacity is occupied; retry when a slot frees." >&2
  exit 1
fi
env -u HAIR_TRIS -u HAIR_FULL HAIR_SKIP_SKIN=1 HAIR_ONLY=coily-crop nice -n 19 blender --background --factory-startup --threads 4 --python-exit-code 1 --python art/doll/blender/build_doll.py
