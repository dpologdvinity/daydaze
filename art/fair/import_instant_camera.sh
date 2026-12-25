#!/usr/bin/env bash
# Normalize the original Sketchfab instant camera and compress its textures.
# Extract sketchfab/5de7f395a4d244c4ab20038d7824574d/sketchfab_model.zip
# from original-assets, then pass the extracted scene.gltf to this script.
set -euo pipefail
source_file=$(realpath "$1")
cd "$(dirname "$0")/../.."
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
nice -n 19 blender --background --factory-startup --python-exit-code 1 \
  --python art/lib/blender/kitbash.py -- --in "$source_file" --length 0.34 \
  --glb "$work/camera.glb"
mkdir -p public/models/fair
nice -n 19 npx -y @gltf-transform/cli@4.5.1 optimize "$work/camera.glb" \
  public/models/fair/instant-camera.glb --compress meshopt --texture-compress webp --simplify false
