#!/usr/bin/env bash
# Convert the newly sourced recordings from an original-assets
# checkout into level-matched, mono, 48 kHz street vendor sound effects.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SOURCE="$1/freesound"
ffmpeg -v error -i "$SOURCE/792921/original.wav" \
  -af 'loudnorm=I=-22:TP=-3:LRA=11,volume=-3dB,afade=t=in:d=0.07,afade=t=out:st=9.93:d=0.07' \
  -t 10 -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-grill.ogg"
ffmpeg -v error -i "$SOURCE/868480/original.wav" \
  -af 'loudnorm=I=-22:TP=-2:LRA=11,afade=t=in:d=0.04,afade=t=out:st=3.15:d=0.12' \
  -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-coffee.ogg"
ffmpeg -v error -ss 0.5 -i "$SOURCE/652638/original.mp3" -t 3.2 \
  -af 'atrim=duration=3.2,loudnorm=I=-22:TP=-3:LRA=11,volume=-3dB,afade=t=in:d=0.05,afade=t=out:st=3.0:d=0.2' \
  -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-popcorn.ogg"
ffmpeg -v error -i "$SOURCE/60608/original.mp3" \
  -af 'acompressor=threshold=0.06:ratio=2:attack=20:release=250,loudnorm=I=-22:TP=-3:LRA=11,afade=t=in:d=0.12,afade=t=out:st=15.15:d=0.35' \
  -ac 1 -ar 48000 -c:a libopus -b:a 64k -y "$ROOT/public/audio/ice-cream-jingle.ogg"
