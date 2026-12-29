#!/usr/bin/env bash
# Reproduce the private grow station's licensed Sketchfab models: fetch the young plant (copied as is) and the
# mature plant (a decimated 512 px copy for the game and a full-detail 2048 px "-hq" copy) into public/models/home-grow/.
# Needs the Sketchfab key, so it runs through scripts/with-env.sh.
set -euo pipefail
cd "$(dirname "$0")/../.."
tmp_dir=$(mktemp -d)
trap 'rm -rf "$tmp_dir"' EXIT
bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch \
  sketchfab:e08566610e344b418d387fe5aab41e79 "$tmp_dir/young"
mkdir -p public/models/home-grow
npx -y @gltf-transform/cli@4.5.1 copy "$tmp_dir/young/scene.gltf" public/models/home-grow/cannabis-young.glb
bash scripts/with-env.sh python3 -I art/lib/blender/acquire.py fetch \
  sketchfab:ea31a5768c06457ea2fd67c3eb3458b8 "$tmp_dir/mature"
npx -y @gltf-transform/cli@4.5.1 optimize "$tmp_dir/mature/scene.gltf" public/models/home-grow/cannabis-mature.glb \
  --compress meshopt --texture-compress webp --texture-size 512 --simplify-ratio 0.3 --simplify-error 0.01
npx -y @gltf-transform/cli@4.5.1 optimize "$tmp_dir/mature/scene.gltf" public/models/home-grow/cannabis-mature-hq.glb \
  --compress meshopt --texture-compress webp --texture-size 2048 --simplify false
