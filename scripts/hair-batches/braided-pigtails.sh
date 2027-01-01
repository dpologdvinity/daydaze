#!/usr/bin/env bash
# Build the full source pigtails on one body at a time.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the licensed source directory}"
: "${DOLL_OUT:?Set DOLL_OUT to the durable output directory}"
: "${DOLL_SEX:?Set DOLL_SEX to female or male}"
[[ "$DOLL_SEX" == female || "$DOLL_SEX" == male ]] || exit 2
count=$(pgrep -fc 'blender (--background|-b)' || true)
if (( count >= 2 )); then
  echo "Blender capacity is occupied; retry the build when a slot is free." >&2
  exit 1
fi
mkdir -p "$DOLL_OUT"
env -u HAIR_FULL -u HAIR_TRIS HAIR_ONLY=braided-pigtails nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
