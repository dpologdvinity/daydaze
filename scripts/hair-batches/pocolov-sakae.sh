#!/usr/bin/env bash
# Rebuild the source-textured pocolov-sakae hairstyles for both doll bodies.
# Run by hand: HAIR_DOWNLOADS=<sources> DOLL_OUT=<scratch dir> bash scripts/hair-batches/pocolov-sakae.sh
# Builds the mermaid and wispy-layers styles with art/doll/blender/build_doll.py;
# optimize afterwards with scripts/optimize-doll.sh.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
for sex in female male; do
  HAIR_ONLY=mermaid,wispy-layers DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
