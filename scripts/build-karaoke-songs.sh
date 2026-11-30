#!/usr/bin/env bash
# Builds the Creative Commons karaoke recordings in public/audio/ from the
# artists' free instrumental MP3s, which you download first (the files are
# untrusted: keep them in their own empty directory) into $SRC, default
# /tmp/cc-karaoke. Each line is <out id> <source file> <start s> <length s>:
# the instrumental is cut from the start to the end of the sung part,
# faded out, and encoded as stereo Ogg Opus. The sources, licenses and
# changes are in docs/assets.md; the start is the Recording.offset's origin
# in src/game/karaokeBook/modern.ts.
#
# Josh Woodward's instrumentals are linked from each song page
# (https://www.joshwoodward.com/mod/song/view_song.php?song_id=<id>); his
# server refuses curl's default user agent, so send a browser's.
set -euo pipefail
SRC="${SRC:-/tmp/cc-karaoke}"
OUT="$(dirname "$0")/../public/audio"
mk() { # id source start length
  local id="$1" src="$2" start="$3" len="$4"
  ffmpeg -v error -y -ss "$start" -t "$len" -i "$SRC/$src" \
    -af "afade=t=in:d=0.3,afade=t=out:st=$(awk "BEGIN{print $len-3}"):d=3" \
    -c:a libopus -b:a 80k -application audio "$OUT/$id.ogg"
}
mk history-repeats history-repeats-instrumental.mp3 11.4 81.3
mk already-there already-there-instrumental.mp3 12.4 61.1
mk morning-blue morning-blue-instrumental.mp3 14.8 52.5
