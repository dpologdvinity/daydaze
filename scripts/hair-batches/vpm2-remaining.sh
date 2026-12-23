#!/usr/bin/env bash
# Build only the five remaining source-material Male Fashion Hair 02 cuts.
# Source tris: tousled-flow 5878, shag-mullet 7539, messy-quiff 52670,
# slick-undercut 3352, french-crop-fade 7000. The last two mannequin caps
# are fit references only: they extend onto the neck and are not hair.
# Compare front, three-quarter and back source views to both bodies. Resolve
# fringe and scalp coverage, checking actual alpha materials (not clay). Review
# low-tier views and original/tinted material; build low twins, tiles, anchors,
# credits and individual both-body near/far screenshots before opening a PR.
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${HAIR_DOWNLOADS:?Set HAIR_DOWNLOADS to downloaded hair sources}"
: "${DOLL_OUT:?Set DOLL_OUT to a scratch output directory}"
mkdir -p "$DOLL_OUT"
read -r -a sexes <<< "${SEXES:-female male}"
for sex in "${sexes[@]}"; do
  count=$(pgrep -fc 'blender (--background|-b)' || true)
  if (( count >= 2 )); then
    printf 'Blender capacity full (%s background processes); retry later.\n' "$count" >&2
    exit 1
  fi
  HAIR_ONLY=tousled-flow,shag-mullet,messy-quiff,slick-undercut,french-crop-fade DOLL_SEX="$sex" env -u HAIR_FULL -u HAIR_TRIS nice -n 19 blender --background --factory-startup --python-exit-code 1 --python art/doll/blender/build_doll.py
done
