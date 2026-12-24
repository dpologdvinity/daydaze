#!/usr/bin/env bash
# Bake only validated refit styles; leave output in runner scratch space.
set -euo pipefail
: "${HAIR_STYLES:?}" "${HAIR_SEX:?}" "${DOLL_OUT:?}" "${DOLL_OPT_OUT:?}"
mkdir -p "$DOLL_OUT" "$DOLL_OPT_OUT" "$(dirname "$DOLL_OUT")/reports"
sexes=(female male)
if [[ "$HAIR_SEX" != both ]]; then sexes=("$HAIR_SEX"); fi
for sex in "${sexes[@]}"; do
  env -u HAIR_FULL -u HAIR_TRIS HAIR_ONLY="$HAIR_STYLES" HAIR_SKIP_SKIN=1 DOLL_SEX="$sex" \
    blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
HAIR_ONLY="$HAIR_STYLES" bash scripts/optimize-doll.sh
IFS=, read -r -a styles <<< "$HAIR_STYLES"
for sex in "${sexes[@]}"; do
  suffix=""
  [[ "$sex" == male ]] && suffix=-m
  for style in "${styles[@]}"; do
    for lod in '' -lo; do
      file="$DOLL_OPT_OUT/hair-$style$suffix$lod.glb"
      test -s "$file"
      npx -y @gltf-transform/cli@4.5.1 inspect "$file" > "$(dirname "$DOLL_OUT")/reports/hair-$style$suffix$lod.txt"
    done
  done
done
