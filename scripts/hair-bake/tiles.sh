#!/usr/bin/env bash
# Render only the explicitly selected feminine raw hair GLBs using the canonical
# chooser portrait. The raw bake skips skin, so use the shipped feminine body.
# Run from the repo root with DOLL_OUT and DOLL_THUMBS_OUT set and style IDs as
# arguments. PNGs are retained for QA and 192px WebP files for the chooser.
set -euo pipefail
: "${DOLL_OUT:?}" "${DOLL_THUMBS_OUT:?}"
(( $# > 0 ))
mkdir -p "$DOLL_THUMBS_OUT"
# Never replace a body from a full build. Remove only our temporary link.
if [[ ! -e "$DOLL_OUT/body.glb" ]]; then
  ln -s "$PWD/public/models/doll/body.glb" "$DOLL_OUT/body.glb"
  trap 'rm "$DOLL_OUT/body.glb"' EXIT
fi
env -u HAIR_TILE_TINT_ORIGINAL blender --background --factory-startup --python-exit-code 1 \
  --python art/doll/blender/thumbs.py -- hair-only "$@"
node --input-type=module - "$DOLL_THUMBS_OUT" "$@" <<'JS'
import sharp from "sharp";
import { join } from "node:path";
const [directory, ...styles] = process.argv.slice(2);
for (const style of styles) {
  const basename = join(directory, `hair-${style}`);
  await sharp(`${basename}.png`).resize(192, 192).webp({ quality: 84 }).toFile(`${basename}.webp`);
}
JS
