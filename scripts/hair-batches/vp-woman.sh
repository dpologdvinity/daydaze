#!/usr/bin/env bash
# Build source-material woman collection sculpt candidates for fit review.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a durable output directory}"
if [[ -n "${HAIR_FULL+x}" || -n "${HAIR_TRIS+x}" ]]; then
  echo "Unset HAIR_FULL and HAIR_TRIS: near hair must retain full source geometry." >&2
  exit 1
fi
mkdir -p "$DOLL_OUT"
for sex in female male; do
  HAIR_ONLY="${HAIR_ONLY:-wispy-bob,round-bob,swept-lob,curly-top-bun,big-waves,wavy-low-pony,short-side-waves,sleek-side-bob,flip-layers,half-up-braid,swoop-bob,center-bob,loose-braids,fringe-bob,flared-bob,long-bangs}" DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
