#!/usr/bin/env bash
# Rebuild the CC-BY braids, locs, and knots from their original materials.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
for sex in female male; do
  env -u HAIR_FULL HAIR_ONLY=bantu-knots,beaded-cornrows,long-locs,bantu-wig DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
