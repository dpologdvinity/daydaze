#!/usr/bin/env bash
# Compresses the doll parts Blender wrote to art/doll/blender/.cache/out into
# public/models/doll/ (meshopt geometry, WebP textures), plus a simplified
# -lo twin of every worn part for dolls past the LOD distance. Simplify stays off:
# it would tear the shape keys the sliders and tucks rely on. Flatten and
# palette stay off so node extras and material names survive, and UVs stay
# on the untextured skin and eyes, which the client paints at runtime.
# Each part first loses the shape keys that don't move it (pruneMorphs.ts):
# optimize would otherwise store them as arrays of zeros.
#
# Run: bash scripts/optimize-doll.sh (after build_doll.py / mocap.py). Env:
#   DOLL_OUT      Blender output folder to read (default art/doll/blender/.cache/out)
#   DOLL_OPT_OUT  folder to write (default public/models/doll)
#   ONLY          extended regex, anchored at the start, of part names to rebuild
#   HAIR_ONLY, OUTFIT_ONLY  set by partial builds: skip the "body.glb exists" check
#   GLTF_TRANSFORM  path of a gltf-transform 4.5.1 binary (else found or fetched)
set -euo pipefail
# DOLL_OUT: where build_doll.py wrote them, when not the default
IN="${DOLL_OUT:-$(dirname "$0")/../art/doll/blender/.cache/out}"
OUT="${DOLL_OPT_OUT:-$(dirname "$0")/../public/models/doll}"
mkdir -p "$OUT"
OPTS=(--compress meshopt --texture-compress webp --texture-size 1024
  --simplify false --join false --instance false --flatten false --palette false --prune-attributes false)
LO="$(mktemp -d)"
trap 'rm -rf "$LO"' EXIT

shopt -s nullglob
files=("$IN"/*.glb)
if [ ${#files[@]} -eq 0 ]; then
  echo "Error: No .glb files found in $IN. Did the Blender build fail?" >&2
  exit 1
fi

if [ -z "${ONLY:-}" ] && [ -z "${HAIR_ONLY:-}" ] && [ -z "${OUTFIT_ONLY:-}" ]; then
  if [ ! -f "$IN/body.glb" ] && [ ! -f "$IN/body-m.glb" ]; then
    echo "Error: Incomplete doll build: neither body.glb nor body-m.glb found in $IN." >&2
    exit 1
  fi
fi

# Resolve the pinned CLI once. Repeated npm exec startup dominates a large
# wardrobe build, even when its package is already cached.
# Prefer the exact cached CLI when present so a long offline build doesn't
# need to initialize npm's network client again.
if [[ -z "${GLTF_TRANSFORM:-}" ]]; then
  for candidate in "${npm_config_cache:-$HOME/.npm}"/_npx/*/node_modules/.bin/gltf-transform; do
    package="${candidate%/.bin/gltf-transform}/@gltf-transform/cli/package.json"
    if [[ -x "$candidate" && -f "$package" ]] && [[ "$(node -p 'require(process.argv[1]).version' "$package")" == 4.5.1 ]]; then
      GLTF_TRANSFORM="$candidate"
      break
    fi
  done
fi
GLTF_TRANSFORM="${GLTF_TRANSFORM:-$(npx -y -p @gltf-transform/cli@4.5.1 which gltf-transform)}"
matched=0
# Main loop over every Blender part; ONLY (see above) filters it.
for src in "${files[@]}"; do
  name="$(basename "$src" .glb)"
  # ONLY='hair-(buzz|edges)' rebuilds just the parts whose names match
  if [ -n "${ONLY:-}" ] && ! echo "$name" | grep -Eq "^($ONLY)"; then continue; fi
  matched=$((matched + 1))
  f="$LO/$name-pruned.glb"
  # the baked clips (art/doll/blender/mocap.py; anims.glb and one anims-<pack>
  # file per pack, each with a -m twin for the man): no meshes to prune; keys
  # that a straight line through their neighbors meets within ~0.2 degrees
  # go, then meshopt packs the rest
  if [[ "$name" == anims || "$name" == anims-* ]]; then
    "$GLTF_TRANSFORM" resample "$src" "$f" --tolerance 0.003
    "$GLTF_TRANSFORM" optimize "$f" "$OUT/$name.glb" "${OPTS[@]}" --meshopt-level high
    continue
  fi
  # hair also loses face-feature keys and target normals (pruneMorphs.ts)
  flag=""
  case "$name" in hair-*) flag="--hair" ;; esac
  # a hand-made far model (hair_built.py's "@lo" parts, or body-lo.glb) is
  # handled with its near model, below, so selecting the near one alone
  # (ONLY='hair-x$' or ONLY='body$') still rebuilds it
  if [[ "$name" == hair-*-lo || "$name" == body*-lo ]]; then continue; fi
  node --experimental-strip-types "$(dirname "$0")/pruneMorphs.ts" "$src" "$f" $flag
  near_opts=("${OPTS[@]}")
  if [[ "$name" == *-hi ]]; then near_opts+=(--texture-size 2048); fi
  # Preserve near hair maps at their authored dimensions and encoding.
  # The distant model alone uses the reduced atlas.
  if [[ "$name" == hair-* ]]; then
    near_opts+=(--texture-compress false --texture-size 65536)
  fi
  # The thin seams of the shared motorcycle jacket collapse at meshopt's
  # default 14-bit position precision. Keep every fitted face with 16 bits.
  case "$name" in
    outer-moto-jacket | outer-moto-jacket-m | outer-track-jacket | outer-track-jacket-m | outer-bomber | outer-bomber-m | outer-courier-jacket | outer-courier-jacket-m)
      "$GLTF_TRANSFORM" optimize "$f" "$LO/$name-precision.glb" "${near_opts[@]}" --compress false
      "$GLTF_TRANSFORM" meshopt "$LO/$name-precision.glb" "$OUT/$name.glb" --quantize-position 16
      ;;
    hair-barbarian-long | hair-barbarian-long-m)
      # Lossless WebP at the original dimensions can bring the complete sculpt
      # under the Worker asset ceiling without changing source texture pixels.
      "$GLTF_TRANSFORM" webp "$f" "$LO/$name-webp.glb" --slots '{baseColorTexture,normalTexture}' --lossless true --effort 60
      "$GLTF_TRANSFORM" optimize "$LO/$name-webp.glb" "$OUT/$name.glb" "${near_opts[@]}"
      ;;
    hair-coily-crop | hair-coily-crop-m)
      # The authored 4096×8192 cutout PNG exceeds the 25 MiB worker limit.
      # WebP quality 90 keeps its pixel dimensions and lossless alpha.
      "$GLTF_TRANSFORM" webp "$f" "$LO/$name-webp.glb" --quality 90 --effort 60
      "$GLTF_TRANSFORM" optimize "$LO/$name-webp.glb" "$OUT/$name.glb" "${near_opts[@]}"
      ;;
    hair-polybit-waves | hair-polybit-waves-m | hair-polybit-pony | hair-polybit-pony-m)
      # The three authored 4K PNGs alone exceed the 25 MiB Worker asset
      # ceiling, even with lossless WebP. Keep normals and metallic-roughness
      # lossless and encode only the base-color RGB at quality 97; WebP keeps
      # its full-size alpha lossless. Geometry stays at its source triangle count.
      "$GLTF_TRANSFORM" webp "$f" "$LO/$name-base.glb" --slots baseColorTexture --quality 97 --effort 60
      "$GLTF_TRANSFORM" webp "$LO/$name-base.glb" "$LO/$name-webp.glb" --slots '{normalTexture,metallicRoughnessTexture}' --lossless true --effort 60
      "$GLTF_TRANSFORM" optimize "$LO/$name-webp.glb" "$OUT/$name.glb" "${near_opts[@]}"
      ;;
    *) "$GLTF_TRANSFORM" optimize "$f" "$OUT/$name.glb" "${near_opts[@]}" ;;
  esac
  # High-detail variants reuse the ordinary model's distant twin.
  if [[ "$name" == *-hi ]]; then continue; fi
  # worn parts get a low-poly twin for far-off dolls: the same vertices'
  # attributes (skin weights, shape keys) on about a fifth of the triangles
  # (or the hand-made one that came with it: pruned like the automatic
  # ones, no head-shape keys and a 128 px atlas, never simplified)
  if [ -f "$IN/$name-lo.glb" ]; then
    if [[ "$name" == hair-* ]]; then
      node --experimental-strip-types "$(dirname "$0")/pruneMorphs.ts" "$IN/$name-lo.glb" "$LO/$name-lo-pruned.glb" --hair
      node --experimental-strip-types "$(dirname "$0")/pruneMorphs.ts" "$LO/$name-lo-pruned.glb" "$LO/$name-lo-bare.glb" --bare
      far_texture_size=128
      if [[ "$name" == hair-braided-pigtails || "$name" == hair-braided-pigtails-m ]]; then
        far_texture_size=256
      fi
      "$GLTF_TRANSFORM" optimize "$LO/$name-lo-bare.glb" "$OUT/$name-lo.glb" "${OPTS[@]}" --texture-size "$far_texture_size"
    else
      node --experimental-strip-types "$(dirname "$0")/pruneMorphs.ts" "$IN/$name-lo.glb" "$LO/$name-lo-pruned.glb"
      "$GLTF_TRANSFORM" optimize "$LO/$name-lo-pruned.glb" "$OUT/$name-lo.glb" "${near_opts[@]}"
    fi
    continue
  fi
  case "$name" in
    hair-* | top-* | bottom-* | dress-* | outer-* | legwear-* | hat-* | bag-* | belt-* | scarf-* | glove-* | shoes-* | swim-*)
      # hair cards only reach a fifth of their triangles at a looser error
      err=0.02
      [ -n "$flag" ] && err=0.1
      # clothes keep their hems and openings where they are: a simplified
      # hem that creeps up shows skin the body's tuck left bare (a blouse
      # over jeans) and notches a skirt's edge
      lock=(--lock-border true)
      [ -n "$flag" ] && lock=()
      ratio=0.2
      # the spiky pony's sculpt is 16k triangles: a fifth would pass the
      # far hair the street budget prices (FAR_HAIR_TRIS, src/game/city/budget.ts)
      case "$name" in hair-spiky-pony | hair-spiky-pony-m) ratio=0.16 ;;
        hair-choppy-half-bun | hair-choppy-half-bun-m) ratio=0.12 ;;
        hair-slick-pony | hair-slick-pony-m) ratio=0.16 ;;
        hair-crown-braid-curls | hair-crown-braid-curls-m) ratio=0.19 ;;
        # Keep enough of the small front locks to cover the distant hairline.
        hair-choppy-layers | hair-choppy-layers-m) ratio=0.50 ;;
        hair-long-half-up | hair-long-half-up-m) ratio=0.10 ;;
        # Keep the long original face-framing loops readable on distant dolls.
        hair-face-frame | hair-face-frame-m) ratio=0.40 ;;
        # Keep Wavy Fringe curls readable on distant dolls.
        hair-wavy-fringe | hair-wavy-fringe-m) ratio=0.29 ;;
        # Keep the authored high pony silhouette readable on distant dolls.
        hair-high-bun-pony | hair-high-bun-pony-m) ratio=0.57 ;;
        # The slightly fuller crowd twin keeps the braid loops and nape.
        hair-bow-braids | hair-bow-braids-m) ratio=0.32 ;;
        hair-slicked-flow | hair-slicked-flow-m | hair-viking-undercut | hair-viking-undercut-m) ratio=0.16 ;; esac
      # Dense separated sculpts need a looser far-only simplification to fit
      # the crowd budget; the near asset above retains the full source.
      case "$name" in
        hair-faux-hawk | hair-faux-hawk-m | hair-wavy-side-part | hair-wavy-side-part-m | hair-middle-part-flow | hair-middle-part-flow-m | hair-undercut-swoop | hair-undercut-swoop-m | hair-fade-quiff | hair-fade-quiff-m | hair-textured-fade | hair-textured-fade-m | hair-tousled-fringe | hair-tousled-fringe-m | hair-curly-top | hair-curly-top-m) ratio=0.05; err=1 ;;
      esac
      "$GLTF_TRANSFORM" simplify "$f" "$LO/$name.glb" --ratio "$ratio" --error "$err" "${lock[@]}"
      lo_opts=("${OPTS[@]}")
      # far hair: no head-shape keys, a 128 px atlas
      if [ -n "$flag" ]; then
        node --experimental-strip-types "$(dirname "$0")/pruneMorphs.ts" "$LO/$name.glb" "$LO/$name-bare.glb" --bare
        mv "$LO/$name-bare.glb" "$LO/$name.glb"
        lo_opts+=(--texture-size 128)
      fi
      # Preserve the fishnet source's full alpha map up close, with a smaller
      # texture for dolls whose fine threads occupy only a few screen pixels.
      case "$name" in
        glove-v0rt3x-*-fishnet-* | legwear-v0rt3x-*-fishnet-*) lo_opts+=(--texture-size 256) ;;
      esac
      "$GLTF_TRANSFORM" optimize "$LO/$name.glb" "$OUT/$name-lo.glb" "${lo_opts[@]}"
      ;;
  esac
done

if [ "$matched" -eq 0 ]; then
  echo "Error: No .glb files in $IN matched ONLY=${ONLY:-}." >&2
  exit 1
fi

ls -la "$OUT"
