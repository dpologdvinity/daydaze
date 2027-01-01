#!/usr/bin/env bash
# Builds the distance twins of the Meshy street props: for every
# public/models/meshy/street/<name>.glb above LO_FROM triangles, a
# <name>-lo.glb simplified (meshoptimizer, via gltf-transform) to about
# TARGET triangles with its textures cut to 256 px. MeshyStreet.tsx draws the
# twin on the low tier and beyond NEAR_FULL meters on high; the budget
# (src/game/city/street/meshyStreet.ts) prices it. A model under LO_FROM has no twin
# and is drawn as is. Re-run after replacing a prop's GLB; ONLY='<regex>'
# limits it to matching names.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
DIR="$ROOT/public/models/meshy/street"
TARGET="${TARGET:-350}"
LO_FROM="${LO_FROM:-700}"
for src in "$DIR"/*.glb; do
  name="$(basename "$src" .glb)"
  # -lo files are outputs; the rest are drawn by other code (gas stations) or unused
  # Imported vendors and the new market props use their own packing scripts.
  case "$name" in
    vendor-table) ;; # Legacy Meshy prop, packed here.
    *-lo | gas-pump | hydrant | subway-entrance | ny-hotdog-cart | avika-grill | hotdog-van | icecream-van | coffee-cart | kokorec-cart | popcorn-vendor | simit-cart | vietnam-drinks-cart | sketchfab-food-truck | panipuri-cart | vendor-*) continue ;;
  esac
  if [ -n "${ONLY:-}" ] && ! echo "$name" | grep -Eq "^($ONLY)$"; then continue; fi
  tris="$(node -e '
    const b = require("fs").readFileSync(process.argv[1]);
    const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString());
    let t = 0;
    for (const m of g.meshes) for (const p of m.primitives)
      t += g.accessors[p.indices ?? p.attributes.POSITION].count / 3;
    console.log(Math.round(t));' "$src")"
  if [ "$tris" -le "$LO_FROM" ]; then
    rm -f "$DIR/$name-lo.glb"
    continue
  fi
  # the thin, many-spotted lights and signals go lowest (hundreds of spots)
  target="$TARGET"
  texture_size=256
  simplify_error=0.05
  case "$name" in
    cobra-light) target=250 ;;
    mast-signal) target=300 ;;
    # Preserve the canopy poles, scalloped awning and individual produce.
    # The casters turn to spikes at 350 triangles, so keep more of them.
    dumpster) target=900; texture_size=256; simplify_error=0.01 ;;
    fruit-stand) target=1766; texture_size=512; simplify_error=0.01 ;;
  esac
  ratio="$(node -e 'console.log(Math.max(0.05, Math.min(0.5, process.argv[1] / process.argv[2])).toFixed(3))' "$target" "$tris")"
  npx -y @gltf-transform/cli@4.5.1 optimize "$src" "$DIR/$name-lo.glb" \
    --compress meshopt --texture-compress webp --texture-size "$texture_size" \
    --simplify-ratio "$ratio" --simplify-error "$simplify_error" >/dev/null
  echo "$name $tris tris -> ratio $ratio"
done
