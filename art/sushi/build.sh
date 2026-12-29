#!/usr/bin/env bash
# Rebuild the restaurant props from the unpacked Quaternius kit.
# Usage: bash art/sushi/build.sh <KIT_DIR>
# Pipeline: art/sushi/build.py (headless Blender) -> gltf-transform optimize (meshopt,
# WebP) -> public/models/props/sushi-*.glb. Node and material names are preserved.
set -euo pipefail
kit=${1:?Pass the unpacked Sushi Restaurant Kit directory}
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
blender --background --factory-startup --python-exit-code 1 --python art/sushi/build.py -- "$kit" "$tmp"
for input in "$tmp"/*.glb; do
  name=$(basename "$input")
  npx -y @gltf-transform/cli@4.5.1 optimize "$input" "public/models/props/sushi-$name" --compress meshopt --texture-compress webp --flatten false --palette false --prune-attributes false
done
