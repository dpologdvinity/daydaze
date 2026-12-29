#!/usr/bin/env bash
# Rebuild the food props from the owner's unpacked Quaternius packs.
# Usage: bash art/food/build.sh [PACK_DIR]   (default /tmp/food-kit; needs Blender on PATH)
# Pipeline: art/food/build.py (headless Blender, one GLB per prop) -> gltf-transform
# optimize (meshopt geometry, WebP textures) -> public/models/props/. Node names,
# materials and attributes are kept (--flatten/--palette/--prune-attributes false).
set -euo pipefail
root=${1:-/tmp/food-kit}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
blender --background --factory-startup --python-exit-code 1 --python art/food/build.py -- "$root" "$tmp"
for input in "$tmp"/*.glb; do
  npx -y @gltf-transform/cli@4.5.1 optimize "$input" "public/models/props/$(basename "$input")" --compress meshopt --texture-compress webp --flatten false --palette false --prune-attributes false
done
