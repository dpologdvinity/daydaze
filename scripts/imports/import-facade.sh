#!/usr/bin/env bash
# Builds the facade detail bays (window frames, shop fronts, cornices) from
# Quaternius' Downtown City MegaKit (CC0; the owner's download, unpacked to
# $KIT) with art/city/facade_bays.py, then compresses them into
# public/models/city-dream/facade.glb (meshopt). Flatten and palette stay off
# so each bay stays its own named node; attributes stay because the client
# reads the vertex colors.
#   KIT="/path/to/Exports/glTF (Godot)" bash scripts/imports/import-facade.sh
set -euo pipefail
KIT="${KIT:-/tmp/daydaze-city/kit/Exports/glTF (Godot)}"
OUT="$(dirname "$0")/../../public/models/city-dream"
mkdir -p "$OUT"
TMP="$(mktemp -d)"
KIT="$KIT" blender --background --factory-startup --python-exit-code 1 \
  --python "$(dirname "$0")/../../art/city/facade_bays.py" -- "$TMP/facade.glb" > /dev/null
npx -y @gltf-transform/cli@4.5.1 optimize "$TMP/facade.glb" "$OUT/facade.glb" \
  --compress meshopt --texture-compress webp --simplify false --join false \
  --instance false --flatten false --palette false --prune-attributes false
rm -r "$TMP"
