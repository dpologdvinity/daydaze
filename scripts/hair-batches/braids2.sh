#!/usr/bin/env bash
# Rebuild the createaccess braided tieback for both doll bodies.
# Run by hand from anywhere: HAIR_DOWNLOADS=<sources> DOLL_OUT=<dir> bash scripts/hair-batches/braids2.sh
# Output: near GLBs in DOLL_OUT and the far variant in DOLL_OUT/far (see
# art/doll/blender/build_doll.py); optimize with scripts/optimize-doll.sh.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a durable output directory}"
mkdir -p "$DOLL_OUT" "$DOLL_OUT/far"
unset HAIR_FULL HAIR_TRIS
for sex in female male; do
  HAIR_ONLY=braided-tieback DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
  # The automatic distant simplifier stalls above the crowd's triangle budget.
  # Generate the far variant separately; the near model retains every triangle.
  HAIR_FULL=2000 HAIR_ONLY=braided-tieback DOLL_SEX="$sex" DOLL_OUT="$DOLL_OUT/far" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
  suffix=""
  if [[ "$sex" == male ]]; then suffix="-m"; fi
  cp "$DOLL_OUT/far/hair-braided-tieback$suffix.glb" "$DOLL_OUT/hair-braided-tieback$suffix-lo.glb"
done
