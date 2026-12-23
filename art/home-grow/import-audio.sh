#!/usr/bin/env bash
# Download and prepare fresh CC0 garden chore recordings for the game.
set -euo pipefail
cd "$(dirname "$0")/../.."
source_dir=${1:-$(mktemp -d)}
if [[ $# -eq 0 ]]; then
  trap 'rm -rf "$source_dir"' EXIT
  for id in 540264 540008 540265; do
    bash scripts/with-env.sh node scripts/freesound.mjs get "$id" "$source_dir/$id.ogg"
  done
fi
ffmpeg -v error -y -i "$source_dir/540264.ogg" -t 0.65 \
  -af 'volume=5dB,afade=t=out:st=0.55:d=0.1' -c:a libopus -b:a 96k public/audio/farm-plant.ogg
ffmpeg -v error -y -ss 0.75 -i "$source_dir/540008.ogg" -t 2.3 \
  -af 'afade=t=in:d=0.04,afade=t=out:st=2.1:d=0.2,alimiter=limit=0.75:level=false' -c:a libopus -b:a 96k public/audio/farm-water.ogg
ffmpeg -v error -y -i "$source_dir/540265.ogg" -t 0.95 \
  -af 'volume=3dB,afade=t=out:st=0.8:d=0.15' -c:a libopus -b:a 96k public/audio/farm-harvest.ogg
