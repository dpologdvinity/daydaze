#!/usr/bin/env bash
# Rebuild both ticket machines from the unmodified zips on original-assets:
# transit/metro-card-machine.zip and transit/train-ticket-machine.zip.
# Use: bash art/street/build_transit_machines.sh <metro.zip> <train.zip>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
metro="$1"
ticket="$2"
tmp="$(mktemp -d)"
trap 'rm -r "$tmp"' EXIT
mkdir "$tmp/metro" "$tmp/ticket"
unzip -q "$metro" -d "$tmp/metro"
unzip -q "$ticket" -d "$tmp/ticket"
node "$ROOT/art/street/transit_labels.mjs" "$tmp/metro/textures"

kit="$ROOT/art/lib/blender/kitbash.py"
out="$ROOT/public/models/street"
review=()
if [[ -n "${TRANSIT_REVIEW_DIR:-}" ]]; then
  mkdir -p "$TRANSIT_REVIEW_DIR"
  review=(--png "$TRANSIT_REVIEW_DIR/fare-kiosk.png")
fi
flock /tmp/daydaze-blender.lock nice -n 19 blender --background --factory-startup --python-exit-code 1 \
  --python "$kit" -- --in "$tmp/metro/scene.gltf" --height 1.75 --glb "$tmp/fare-kiosk.glb" "${review[@]}"
review=()
if [[ -n "${TRANSIT_REVIEW_DIR:-}" ]]; then
  review=(--png "$TRANSIT_REVIEW_DIR/ticket-terminal.png")
fi
flock /tmp/daydaze-blender.lock nice -n 19 blender --background --factory-startup --python-exit-code 1 \
  --python "$kit" -- --in "$tmp/ticket/scene.gltf" --height 1.65 --hue 0.46 --sat 0.65 --val 0.65 \
  --glb "$tmp/ticket-terminal.glb" "${review[@]}"
gt=(nice -n 19 npx -y @gltf-transform/cli@4.5.1)
common=(--compress meshopt --texture-compress webp --flatten false --palette false)
"${gt[@]}" optimize "$tmp/fare-kiosk.glb" "$out/fare-kiosk.glb" "${common[@]}" --texture-size 1024 --simplify false
node --experimental-strip-types "$ROOT/art/street/strip_transit_normal.mjs" "$tmp/fare-kiosk.glb" "$tmp/fare-kiosk-far.glb"
"${gt[@]}" optimize "$tmp/fare-kiosk-far.glb" "$out/fare-kiosk-lo.glb" "${common[@]}" --texture-size 256 --simplify false
"${gt[@]}" optimize "$tmp/ticket-terminal.glb" "$out/ticket-terminal.glb" "${common[@]}" --texture-size 1024 --simplify false
"${gt[@]}" optimize "$out/ticket-terminal.glb" "$out/ticket-terminal-lo.glb" "${common[@]}" --texture-size 256 --simplify-ratio 0.75 --simplify-error 0.005
