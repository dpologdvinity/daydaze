#!/usr/bin/env bash
# Pack the five extracted sushi plates as a single tabletop display.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
npx -y @gltf-transform/cli@4.5.1 optimize "$1/vendor-sushi-plates.glb" \
  "$ROOT/public/models/meshy/street/vendor-sushi-plates.glb" \
  --compress meshopt --texture-compress webp --texture-size 1024 \
  --simplify false --instance false --palette true
npx -y @gltf-transform/cli@4.5.1 optimize "$1/vendor-sushi-plates.glb" \
  "$ROOT/public/models/meshy/street/vendor-sushi-plates-lo.glb" \
  --compress meshopt --texture-compress webp --texture-size 512 \
  --simplify-ratio 0.5 --simplify-error 0.01 --instance false --palette true
