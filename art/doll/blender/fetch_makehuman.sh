#!/usr/bin/env bash
# Downloads the MakeHuman base mesh and the morph targets build_doll.py uses.
# MakeHuman's assets are CC0 1.0 (see LICENSE.ASSETS.md in their repo); the
# commit is pinned so the export is reproducible.
#
# Usage (from the repo root; everything lands in the git-ignored .cache/):
#   bash art/doll/blender/fetch_makehuman.sh [--base-only]
# --base-only stops after the base mesh, targets and rig (enough for hair-only
# refits). Otherwise it also unpacks the proxy packs and runs fetch_footwear.py.
# Files and packs already on disk are skipped, so a rerun is cheap. First step
# of the doll pipeline (art/doll/README.md).
set -euo pipefail
if [[ $# -gt 1 || ( $# -eq 1 && "$1" != "--base-only" ) ]]; then
  echo "Usage: $0 [--base-only]" >&2
  exit 2
fi
# MakeHuman commit the base mesh and targets are read from.
SHA=a8bc2d54ff0ac92e78ff71431b1023eda42bf482
BASE="https://raw.githubusercontent.com/makehumancommunity/makehuman/$SHA/makehuman/data"
OUT="$(dirname "$0")/.cache/mh"
T=targets
# The base mesh, skeleton and every morph target build_doll.py reads (SHAPE and
# KEYS there). Some targets repeat on purpose (they are used in two places and
# the loop skips what it already has).
FILES=(
  3dobjs/base.obj
  rigs/default.mhskel
  rigs/default_weights.mhw
  $T/macrodetails/universal-female-young-averagemuscle-averageweight.target
  $T/macrodetails/universal-female-young-averagemuscle-maxweight.target
  $T/macrodetails/universal-female-young-averagemuscle-minweight.target
  $T/macrodetails/universal-female-young-maxmuscle-averageweight.target
  $T/macrodetails/african-female-young.target
  $T/macrodetails/universal-male-young-averagemuscle-averageweight.target
  $T/macrodetails/universal-male-young-maxmuscle-averageweight.target
  $T/macrodetails/universal-male-young-averagemuscle-maxweight.target
  $T/macrodetails/universal-male-young-averagemuscle-minweight.target
  $T/macrodetails/african-male-young.target
  $T/macrodetails/asian-male-young.target
  $T/macrodetails/caucasian-male-young.target
  $T/macrodetails/proportions/male-young-averagemuscle-averageweight-idealproportions.target
  $T/macrodetails/asian-female-young.target
  $T/macrodetails/caucasian-female-young.target
  $T/macrodetails/proportions/female-young-averagemuscle-averageweight-idealproportions.target
  $T/macrodetails/height/female-young-averagemuscle-averageweight-maxheight.target
  $T/breast/female-young-averagemuscle-averageweight-maxcup-averagefirmness.target
  $T/breast/female-young-averagemuscle-averageweight-mincup-averagefirmness.target
  $T/bodyshapes/bodyshapes-elvs-fem-full-hourglass.target
  $T/bodyshapes/bodyshapes-elvs-fem-neat-hourglass.target
  $T/bodyshapes/bodyshapes-elvs-fem-triangle.target
  $T/bodyshapes/bodyshapes-elvs-fem-lean-column.target
  $T/hip/hip-scale-horiz-incr.target
  $T/hip/hip-waist-up.target
  $T/buttocks/buttocks-volume-incr.target
  $T/stomach/stomach-tone-incr.target
  $T/stomach/stomach-pregnant-incr.target
  $T/armslegs/l-upperarm-fat-incr.target
  $T/armslegs/r-upperarm-fat-incr.target
  $T/armslegs/l-upperleg-fat-incr.target
  $T/armslegs/r-upperleg-fat-incr.target
  $T/armslegs/l-lowerleg-fat-incr.target
  $T/armslegs/r-lowerleg-fat-incr.target
  $T/neck/neck-double-incr.target
  $T/torso/torso-scale-depth-incr.target
  $T/eyes/l-eye-scale-incr.target
  $T/eyes/r-eye-scale-incr.target
  $T/eyes/l-eye-corner1-up.target
  $T/eyes/r-eye-corner1-up.target
  $T/eyes/l-eye-corner2-up.target
  $T/eyes/r-eye-corner2-up.target
  $T/eyes/l-eye-height2-incr.target
  $T/eyes/r-eye-height2-incr.target
  $T/eyes/l-eye-bag-decr.target
  $T/eyes/r-eye-bag-decr.target
  $T/nose/nose-scale-horiz-incr.target
  $T/nose/nose-volume-decr.target
  # the ears, for the jewelry anchors (jewelry.py): the lobe, and the whole ear
  $T/ears/l-ear-lobe-incr.target
  $T/ears/r-ear-lobe-incr.target
  $T/ears/l-ear-scale-incr.target
  $T/ears/r-ear-scale-incr.target
  $T/nose/nose-point-width-decr.target
  $T/nose/nose-point-up.target
  $T/mouth/mouth-upperlip-volume-incr.target
  $T/mouth/mouth-lowerlip-volume-incr.target
  $T/mouth/mouth-cupidsbow-incr.target
  $T/mouth/mouth-scale-horiz-decr.target
  $T/cheek/l-cheek-bones-incr.target
  $T/cheek/r-cheek-bones-incr.target
  $T/cheek/l-cheek-volume-decr.target
  $T/cheek/r-cheek-volume-decr.target
  $T/chin/chin-width-incr.target
  $T/chin/chin-width-decr.target
  $T/chin/chin-prominent-decr.target
  $T/chin/chin-bones-incr.target
  $T/head/head-oval.target
  $T/head/head-scale-horiz-decr.target
  $T/eyebrows/eyebrows-trans-up.target
  $T/nose/nose-scale-horiz-decr.target
  $T/nose/nose-width1-decr.target
  $T/nose/nose-trans-up.target
  $T/eyes/l-eye-trans-up.target
  $T/eyes/r-eye-trans-up.target
  $T/forehead/forehead-scale-vert-decr.target
  $T/chin/chin-height-decr.target
  $T/head/head-fat-decr.target
  $T/neck/neck-scale-horiz-decr.target
  $T/neck/neck-scale-vert-decr.target
  $T/nose/nose-scale-horiz-decr.target
  $T/nose/nose-scale-vert-decr.target
  $T/nose/nose-scale-depth-decr.target
  $T/nose/nose-nostrils-width-decr.target
  $T/nose/nose-width1-decr.target
  $T/nose/nose-width2-decr.target
  $T/chin/chin-width-decr.target
  $T/chin/chin-height-decr.target
  $T/chin/chin-triangle.target
  $T/head/head-invertedtriangular.target
  $T/head/head-age-decr.target
  $T/cheek/l-cheek-volume-decr.target
  $T/cheek/r-cheek-volume-decr.target
  $T/cheek/l-cheek-inner-decr.target
  $T/cheek/r-cheek-inner-decr.target
  $T/mouth/mouth-upperlip-ext-up.target
  $T/mouth/mouth-lowerlip-height-incr.target
  $T/mouth/mouth-angles-up.target
  $T/eyes/l-eye-height1-incr.target
  $T/eyes/r-eye-height1-incr.target
  $T/eyes/l-eye-eyefold-up.target
  $T/eyes/r-eye-eyefold-up.target
  $T/eyes/l-eye-height2-decr.target
  $T/eyes/r-eye-height2-decr.target
  $T/eyes/l-eye-corner2-down.target
  $T/eyes/r-eye-corner2-down.target
  $T/eyes/l-eye-eyefold-down.target
  $T/eyes/r-eye-eyefold-down.target
  $T/nose/nose-point-down.target
  $T/nose/nose-hump-incr.target
  $T/nose/nose-flaring-incr.target
  $T/nose/nose-nostrils-width-incr.target
  $T/nose/nose-width3-decr.target
  $T/mouth/mouth-upperlip-volume-decr.target
  $T/mouth/mouth-lowerlip-volume-decr.target
  $T/mouth/mouth-scale-horiz-incr.target
  $T/head/head-round.target
  $T/head/head-square.target
  $T/head/head-diamond.target
  $T/head/head-fat-incr.target
  $T/macrodetails/universal-female-young-minmuscle-averageweight.target
  $T/torso/torso-scale-horiz-decr.target
  $T/torso/torso-vshape-decr.target
  $T/torso/torso-vshape-incr.target
  $T/armslegs/l-upperarm-muscle-decr.target
  $T/armslegs/r-upperarm-muscle-decr.target
  $T/armslegs/l-upperarm-shoulder-muscle-decr.target
  $T/armslegs/r-upperarm-shoulder-muscle-decr.target
  $T/armslegs/l-lowerarm-muscle-decr.target
  $T/armslegs/r-lowerarm-muscle-decr.target
  $T/armslegs/l-upperleg-fat-incr.target
  $T/armslegs/r-upperleg-fat-incr.target
  $T/armslegs/l-upperleg-muscle-decr.target
  $T/armslegs/r-upperleg-muscle-decr.target
  $T/breast/breast-volume-vert-up.target
  $T/stomach/stomach-navel-in.target
  $T/expression/units/caucasian/eye-left-closure.target
  $T/expression/units/caucasian/eye-right-closure.target
  $T/expression/units/caucasian/mouth-corner-puller.target
  $T/expression/units/caucasian/eyebrows-left-up.target
  $T/expression/units/caucasian/eyebrows-right-up.target
  $T/expression/units/caucasian/eyebrows-left-down.target
  $T/expression/units/caucasian/eyebrows-right-down.target
  $T/expression/units/caucasian/mouth-retraction.target
  $T/expression/units/caucasian/mouth-compression.target
  $T/expression/units/caucasian/neck-platysma.target
)
for f in "${FILES[@]}"; do
  [ -s "$OUT/$f" ] && continue
  mkdir -p "$OUT/$(dirname "$f")"
  curl -fsSL "$BASE/$f" -o "$OUT/$f"
done
echo "MakeHuman assets in $OUT"

# The Mixamo-compatible skeleton (52 bones with real mixamorig: names) and its
# skin weights for this same base mesh, from MPFB2. Its rigs are CC0 assets
# (LICENSE.md, section C); the commit is pinned like MakeHuman's above.
MPFB_SHA=6ff1eb358f6c1959ced77e79e6dd2406d9a71f49
MPFB="https://raw.githubusercontent.com/makehumancommunity/mpfb2/$MPFB_SHA/src/mpfb/data/rigs/standard"
for f in rig.mixamo.json weights.mixamo.json; do
  [ -s "$OUT/rigs/$f" ] && continue
  mkdir -p "$OUT/rigs"
  curl -fsSL "$MPFB/$f" -o "$OUT/rigs/$f"
done
echo "MPFB2 Mixamo rig in $OUT/rigs"

# Hair-only refits need the body and rig, but none of the proxy packs below.
if [[ "${1:-}" == "--base-only" ]]; then exit 0; fi

# Hair, clothes and shoe proxies from MakeHuman's CC0 system asset pack
# (280 MB zip; only the folders proxies.py uses are kept).
PACK="$(dirname "$0")/.cache/mhassets"
if [ ! -d "$PACK/hair/long01" ]; then
  tmp="$(mktemp -d)"
  curl -fsSL https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip -o "$tmp/cc0.zip"
  unzip -q -o "$tmp/cc0.zip" '*hair/afro01/*' '*hair/bob01/*' '*hair/braid01/*' \
    '*hair/long01/*' '*hair/ponytail01/*' '*clothes/shoes06/*' \
    '*clothes/female_sportsuit01/*' -d "$PACK"
  rm -r "$tmp"
fi
# menswear, short hair and the male far-LOD body, for the man (2026-10-26)
if [ ! -d "$PACK/proxymeshes/male1591" ]; then
  tmp="$(mktemp -d)"
  curl -fsSL https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip -o "$tmp/cc0.zip"
  unzip -q -o "$tmp/cc0.zip" '*clothes/male_*' '*hair/short0*' '*proxymeshes/male1591/*' -d "$PACK"
  rm -r "$tmp"
fi
# community hair (doll_hair.py COMMUNITY): CC0 from hair01, CC-BY from hair02
# and hair03; only the styles we wear are kept. The marker, written last, is
# bumped when the list grows, so an older or interrupted extraction is redone
if [ ! -f "$PACK/hair/.community-3" ]; then
  tmp="$(mktemp -d)"
  curl -fsSL https://files.makehumancommunity.org/asset_packs/hair01/hair01_cc0.zip -o "$tmp/hair01.zip"
  unzip -q -o "$tmp/hair01.zip" 'hair/toigo_blunt_bob_with_bangs/*' 'hair/toigo_curled_under_bob/*' \
    'hair/toigo_inverted_bob/*' 'hair/elvs_double_mh_braid/*' 'hair/rehmanpolanski_hair_bun_brown/*' \
    'hair/toigo_blunt_bob/*' 'hair/elvs_french_braid_variation/*' 'hair/littleright_bobcut_hair/*' \
    'hair/culturalibre_hair_02/*' 'hair/culturalibre_hair_05/*' 'hair/elvs_unkempt_french_braid/*' -d "$PACK"
  curl -fsSL https://files.makehumancommunity.org/asset_packs/hair02/hair02_ccby.zip -o "$tmp/hair02.zip"
  unzip -q -o "$tmp/hair02.zip" 'hair/elvs_daisy_hair/*' 'hair/elvs_katherine_hair/*' \
    'hair/elvs_ashley_may_hair/*' 'hair/elvs_hazel_hair/*' 'hair/elvs_micky_afro/*' \
    'hair/elvs_braided_rows/*' 'hair/elvs_maxwell_hair/*' 'hair/elvs_adrienne_hair/*' \
    'hair/elvs_island_princess_hair/*' 'hair/elvs_that_80s_babe_hair/*' 'hair/elvs_grump_hair/*' \
    'hair/elvs_braid_bun/*' -d "$PACK"
  curl -fsSL https://files.makehumancommunity.org/asset_packs/hair03/hair03_ccby.zip -o "$tmp/hair03.zip"
  unzip -q -o "$tmp/hair03.zip" 'hair/culturalibre_hair_17/*' 'hair/culturalibre_hair_18/*' \
    'hair/culturalibre_hair_13/*' -d "$PACK"
  rm -r "$tmp"
  touch "$PACK/hair/.community-3"
fi
python3 "$(dirname "$0")/fetch_footwear.py"
echo "MakeHuman proxies in $PACK"
