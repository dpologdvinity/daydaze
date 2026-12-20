#!/usr/bin/env bash
# Rebuild the Glow Bowl trophy GLB from its archived placement source.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
src=${1:?Pass the placement source GLB (glow-bowl-celestial-strike.glb)}
out="$ROOT/public/models/meshy/glow-bowl/glow-bowl-celestial-strike.glb"
mkdir -p "$(dirname "$out")"
npx -y @gltf-transform/cli@4.5.1 optimize "$src" "$out" \
  --compress meshopt --texture-compress webp --texture-size 1024 >/dev/null
echo "glow-bowl/glow-bowl-celestial-strike $(du -k "$out" | cut -f1) KB"
