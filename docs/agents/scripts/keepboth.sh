#!/bin/bash
# keepboth.sh <files...>: resolve additive merge conflicts by keeping both sides
# (ours then theirs): deletes the <<<<<<<, ======= and >>>>>>> marker lines in
# place and nothing else. Only correct when every conflict is purely additive;
# review the diff afterwards. Used by agents merging main into a branch.
for f in "$@"; do sed -i -E '/^(<<<<<<< |=======$|>>>>>>> )/d' "$f"; done
