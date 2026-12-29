#!/usr/bin/env bash
# Convert the newly sourced recordings from an original-assets
# checkout into level-matched, mono, 48 kHz street vendor sound effects.
# Usage: bash art/street/pack-street-food-audio.sh <ORIGINAL_ASSETS_DIR>  (needs ffmpeg)
# Each clip is trimmed, loudness-normalized (loudnorm I=-22 LUFS, true peak -2 to -3 dB),
# faded in and out to avoid clicks, and written as Ogg Opus (and MP3 where a fallback is
# needed) into public/audio/. Source recordings are credited in docs/assets.md.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# Source clips are named by their Freesound id (<id>/original.*); see docs/assets.md for authors and licenses.
SOURCE="$1/freesound"
ffmpeg -v error -i "$SOURCE/792921/original.wav" \
  -af 'loudnorm=I=-22:TP=-3:LRA=11,volume=-3dB,afade=t=in:d=0.07,afade=t=out:st=9.93:d=0.07' \
  -t 10 -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-grill.ogg"
ffmpeg -v error -i "$SOURCE/792921/original.wav" \
  -af 'loudnorm=I=-22:TP=-3:LRA=11,volume=-3dB,afade=t=in:d=0.07,afade=t=out:st=9.93:d=0.07' \
  -t 10 -ac 1 -ar 48000 -c:a libmp3lame -b:a 128k -y "$ROOT/public/audio/street-grill.mp3"
ffmpeg -v error -i "$SOURCE/868480/original.wav" \
  -af 'loudnorm=I=-22:TP=-2:LRA=11,afade=t=in:d=0.04,afade=t=out:st=3.15:d=0.12' \
  -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-coffee.ogg"
ffmpeg -v error -ss 0.5 -i "$SOURCE/652638/original.mp3" -t 3.2 \
  -af 'atrim=duration=3.2,loudnorm=I=-22:TP=-3:LRA=11,volume=-3dB,afade=t=in:d=0.05,afade=t=out:st=3.0:d=0.2' \
  -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-popcorn.ogg"
ffmpeg -v error -i "$SOURCE/60608/original.mp3" \
  -af 'acompressor=threshold=0.06:ratio=2:attack=20:release=250,loudnorm=I=-22:TP=-3:LRA=11,afade=t=in:d=0.12,afade=t=out:st=15.15:d=0.35' \
  -ac 1 -ar 48000 -c:a libopus -b:a 64k -y "$ROOT/public/audio/ice-cream-jingle.ogg"
ffmpeg -v error -i "$SOURCE/60608/original.mp3" \
  -af 'acompressor=threshold=0.06:ratio=2:attack=20:release=250,loudnorm=I=-22:TP=-3:LRA=11,afade=t=in:d=0.12,afade=t=out:st=15.15:d=0.35' \
  -ac 1 -ar 48000 -c:a libmp3lame -b:a 96k -y "$ROOT/public/audio/ice-cream-jingle.mp3"
ffmpeg -v error -ss 0.35 -i "$SOURCE/680067/original.wav" \
  -af 'atrim=duration=2.7,aformat=channel_layouts=mono,loudnorm=I=-22:TP=-3:LRA=11,volume=-2dB,afade=t=in:d=0.05,afade=t=out:st=2.55:d=0.15' \
  -t 2.7 -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-bag.ogg"
ffmpeg -v error -ss 7 -i "$SOURCE/760374/original.wav" \
  -af 'atrim=duration=3.6,aformat=channel_layouts=mono,loudnorm=I=-22:TP=-3:LRA=11,volume=-2dB,afade=t=in:d=0.05,afade=t=out:st=3.4:d=0.2' \
  -t 3.6 -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-chop.ogg"
ffmpeg -v error -i "$SOURCE/319992/original.wav" \
  -af 'aformat=channel_layouts=mono,loudnorm=I=-22:TP=-3:LRA=11,volume=-2dB,afade=t=in:d=0.04,afade=t=out:st=2.25:d=0.19' \
  -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-ice.ogg"
ffmpeg -v error -i "$SOURCE/120527/original.wav" \
  -af 'atrim=duration=2.8,aformat=channel_layouts=mono,loudnorm=I=-22:TP=-3:LRA=11,volume=-2dB,afade=t=in:d=0.04,afade=t=out:st=2.6:d=0.2' \
  -t 2.8 -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-pour.ogg"
ffmpeg -v error -ss 0.2 -i "$SOURCE/83915/original.wav" \
  -af 'atrim=duration=5,aformat=channel_layouts=mono,loudnorm=I=-22:TP=-3:LRA=11,volume=-2dB,afade=t=in:d=0.04,afade=t=out:st=4.8:d=0.2' \
  -t 5 -ac 1 -ar 48000 -c:a libopus -b:a 96k -y "$ROOT/public/audio/street-register.ogg"
