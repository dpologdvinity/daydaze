#!/usr/bin/env bash
# Rebuild the source-textured continuum-hair hairstyles for both doll bodies.
# Before each Blender launch, count machine-wide background Blender processes;
# do not exceed the owner's shared limit. Run each sex separately if needed.
# QA: compare source and fitted front, three-quarter and back on both bodies,
# including a controlled trial without the generated hair_roots cap. Compare
# its settled geometry, hairline and scalp coverage before choosing a fix.
# Inspect actual low-tier browser rendering for alpha sorting, and verify source
# diffuse/alpha, normal and Angel occlusion maps after export. Both near models
# must retain all distinct source geometry; make distant twins separately.
# Beatrice has 39,250 source triangles. Angel has 24,564, including 12
# duplicate-index hair faces; verify the output removes no distinct face.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to the downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
read -r -a sexes <<< "${SEXES:-female male}"
for sex in "${sexes[@]}"; do
  count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s background processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY=mid-curly,curly-bob DOLL_SEX="$sex" nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
