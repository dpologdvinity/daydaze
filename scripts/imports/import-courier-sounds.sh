#!/usr/bin/env bash
# Trim the owner's original Freesound downloads into courier one-shots.
# Source files and SHA-256 checksums are archived on original-assets/freesound.
# Run: SRC=<folder of originals> bash scripts/imports/import-courier-sounds.sh
# (default SRC local-assets/courier-sounds; needs ffmpeg). Writes normalized,
# faded one-shots into public/audio/.
set -euo pipefail
SRC="${SRC:-local-assets/courier-sounds}"
OUT="$(dirname "$0")/../../public/audio"

clip() {
  local id="$1" source="$2" start="$3" duration="$4"
  local peak gain fade_at filter
  peak=$(ffmpeg -hide_banner -ss "$start" -t "$duration" -i "$SRC/$source" -ac 1 -af "highpass=f=45,volumedetect" -f null - 2>&1 | sed -nE 's/.*max_volume: (-?[0-9.]+) dB/\1/p')
  gain=$(awk -v peak="$peak" 'BEGIN { gain=-6-peak; print (gain>10?10:gain) }')
  fade_at=$(awk -v duration="$duration" 'BEGIN { print duration-0.08 }')
  filter="highpass=f=45,volume=${gain}dB,afade=t=in:d=0.008,afade=t=out:st=${fade_at}:d=0.08"
  ffmpeg -v error -y -ss "$start" -t "$duration" -i "$SRC/$source" -af "$filter" -ac 1 -ar 48000 -c:a libopus -b:a 64k "$OUT/$id.ogg"
  ffmpeg -v error -y -ss "$start" -t "$duration" -i "$SRC/$source" -af "$filter" -ac 1 -ar 44100 -c:a libmp3lame -b:a 96k "$OUT/$id.mp3"
}

clip courier-phone '524282__iainmccurdy__pay-phone.wav' 0 1.35
clip courier-handoff '451772__kyles__cardboard-box-of-jars-pickup-slide-and-put-down-on-metal-cart-in-warehouse-thud-clang.flac' 0.35 1.05
clip courier-damage-box '678536__pkbiggums__box_shatter2.wav' 0 0.95
clip courier-damage-jars '451772__kyles__cardboard-box-of-jars-pickup-slide-and-put-down-on-metal-cart-in-warehouse-thud-clang.flac' 5.85 0.85
clip courier-damage-rattle '396428__joedozer__rattling-box.wav' 0 0.85
clip courier-warning '536420__rudmer_rotteveel__electronic-timer-beeping-4x.wav' 0 1.65
clip courier-cash '459546__coral_island_studios__moolah-counting-out-bills.wav' 1.02 0.95
clip courier-success '632663__xkeril__task-successful-sfx.wav' 0 1.20
clip courier-failed '677855__el_boss__game-fail-fanfare.wav' 0 1.85
clip courier-seized '30329__erh__radio-click-3.wav' 0 1.45
