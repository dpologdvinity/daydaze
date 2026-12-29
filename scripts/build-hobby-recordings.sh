#!/usr/bin/env bash
# Cut CC0 Freesound originals into short, mono Opus hobby effects.
# SRC may point at the owner's download folder or original-assets/freesound.
# Run: SRC=<folder> bash scripts/build-hobby-recordings.sh (needs ffmpeg). Each
# clip is found by Freesound ID (`<id>__*`), trimmed, faded, gain-matched and
# written to public/audio/; credits live in docs/assets.md. The argument picks a
# set: pets, cooking, crafting, city or museum. Each `mk` line is
# <out name> <freesound id> <start s> <duration s> <fade-out start s> [gain dB].
set -euo pipefail
SRC="${SRC:-$HOME/Downloads/daydaze/hobby-sources}"
OUT="$(dirname "$0")/../public/audio"
# Cuts one clip (see the argument list above); fails unless exactly one original matches the ID.
mk() {
  local name="$1" id="$2" start="$3" duration="$4" fade="$5" gain="${6:-0}"
  local -a sources
  mapfile -t sources < <(find "$SRC" -maxdepth 2 -type f -name "${id}__*")
  if [[ ${#sources[@]} != 1 ]]; then
    echo "Expected one original recording for Freesound ID $id" >&2
    return 1
  fi
  ffmpeg -v error -y -ss "$start" -i "${sources[0]}" -t "$duration" \
    -af "volume=${gain}dB,afade=t=out:st=$fade:d=0.06" -ac 1 -ar 48000 -c:a libopus -b:a 48k "$OUT/$name.ogg"
}
case "${1:-}" in
  pets)
    mk pet-click 513862 0.43 0.15 0.09 8
    mk pet-applause 241985 0.44 3.4 3.34
    ;;
  cooking)
    mk cooking-wash 212177 1.4 1.8 1.74 2
    mk cooking-chop 829282 0.3 1.65 1.59 -3
    mk cooking-mix 671469 0.10 2.0 1.94
    mk cooking-heat 683522 1.0 2.0 1.94
    mk cooking-plate 420440 0.44 0.35 0.29 3
    ;;
  crafting)
    mk craft-paper 398896 0.12 1.25 1.19 8
    mk craft-straw 734643 0.45 2.1 2.04 14
    mk craft-ceramic 460243 0.7 0.42 0.36 13
    ;;
  city)
    mk find-pickup 822565 0 0.35 0.29 -4
    mk find-discovery 678384 0 0.18 0.12 -2
    ;;
  museum)
    mk museum-donation 878620 0 1.36 1.30
    ;;
  *)
    echo "Usage: $0 pets|cooking|crafting|city|museum" >&2
    exit 2
    ;;
esac
