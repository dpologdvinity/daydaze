#!/usr/bin/env bash
# Build MotionStudioArts textured coils and afros for both doll bodies.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a durable worktree or notes output directory}"
if [[ -n "${HAIR_FULL+x}" ]]; then
  echo "Unset HAIR_FULL: near hair must retain the full source geometry." >&2
  exit 1
fi
mkdir -p "$DOLL_OUT"
for sex in female male; do
  HAIR_ONLY="${HAIR_ONLY:-kinky-puff,fuzzy-coils,long-wavy-afro,thick-curls}" DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
