#!/usr/bin/env bash
# Prepare fresh CC0 garden chore recordings for the game from original WAVs.
set -euo pipefail
# Pass the home-grow/audio folder from the original-assets branch.
source_dir=$(realpath "${1:?Usage: import-audio.sh PATH_TO_ORIGINAL_AUDIO}")
cd "$(dirname "$0")/../.."
ffmpeg -v error -y -i "$source_dir/540264__zepurple__dig.wav" -t 0.65 \
  -af 'volume=5dB,afade=t=out:st=0.55:d=0.1' -c:a libopus -b:a 96k public/audio/farm-plant.ogg
ffmpeg -v error -y -ss 0.75 -i "$source_dir/540008__moma18__elm-cir-5_13moises-m-watering-soil_3.wav" -t 2.3 \
  -af 'afade=t=in:d=0.04,afade=t=out:st=2.1:d=0.2,alimiter=limit=0.75:level=false' -c:a libopus -b:a 96k public/audio/farm-water.ogg
ffmpeg -v error -y -i "$source_dir/540265__zepurple__cut-topiary.wav" -t 0.95 \
  -af 'volume=3dB,afade=t=out:st=0.8:d=0.15' -c:a libopus -b:a 96k public/audio/farm-harvest.ogg
