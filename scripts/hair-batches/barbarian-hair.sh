#!/usr/bin/env bash
# Build one full-detail barbarian hair body variant for fit review.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a durable output directory}"
: "${DOLL_SEX:?Set DOLL_SEX to female or male}"
if [[ "$DOLL_SEX" != female && "$DOLL_SEX" != male ]]; then
  echo "DOLL_SEX must be female or male." >&2
  exit 1
fi
if [[ -n "${HAIR_FULL+x}" || -n "${HAIR_TRIS+x}" ]]; then
  echo "Unset HAIR_FULL and HAIR_TRIS: near hair must retain full source geometry." >&2
  exit 1
fi
mkdir -p "$DOLL_OUT"
HAIR_ONLY=barbarian-long nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
