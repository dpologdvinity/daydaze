"""Compare captured PR screenshots against main's baseline images.

Outputs JSON on stdout:
  {
    "changed": {"shot-name": 12.34},   # % of pixels differing beyond threshold
    "unchanged": ["same-shot"],        # visually identical to baseline
    "added": ["new-shot"],             # no matching baseline image found
    "baselines": {"shot-name": "x.jpg"}  # the baseline file each compared shot used
  }

Usage:
  python3 scripts/shots/shot-diff.py <shots-dir> <baseline-dir>
"""

import json
import pathlib
import sys

from PIL import Image, ImageChops

# JPEG quality=85 introduces small per-channel rounding noise; ignore tiny
# deltas so unchanged shots are reliably filtered out.
# A shot counts as changed when at least MIN_CHANGED_PERCENT of its pixels differ.
CHANNEL_THRESHOLD = 4
MIN_CHANGED_PERCENT = 0.05


def find_baseline(name: str, baseline_dir: pathlib.Path) -> pathlib.Path | None:
    """Locate the matching baseline image in main's screenshots folder."""
    candidates = [
        f"{name}.png",
        f"{name}.jpg",
        f"tour-room-{name}.jpg",
        f"tour-spot-{name}.jpg",
    ]
    for candidate in candidates:
        path = baseline_dir / candidate
        if path.is_file():
            return path
    return None


def changed_percent(after_path: pathlib.Path, before_path: pathlib.Path) -> float:
    """Percentage of pixels differing above CHANNEL_THRESHOLD in any RGB channel."""
    with Image.open(after_path) as after_img, Image.open(before_path) as before_img:
        after = after_img.convert("RGB")
        before = before_img.convert("RGB")
        if after.size != before.size:
            return 100.0
        diff = ImageChops.difference(after, before)
        data = diff.getdata()
        total = len(data)
        if total == 0:
            return 0.0
        changed = sum(
            1
            for r, g, b in data
            if r > CHANNEL_THRESHOLD or g > CHANNEL_THRESHOLD or b > CHANNEL_THRESHOLD
        )
        return round((changed / total) * 100.0, 2)


def main() -> int:
    """CLI entry: print the JSON report; exit 2 on bad arguments."""
    if len(sys.argv) != 3:
        print("usage: shot-diff.py <shots-dir> <baseline-dir>", file=sys.stderr)
        return 2

    shots_dir = pathlib.Path(sys.argv[1])
    baseline_dir = pathlib.Path(sys.argv[2])

    changed: dict[str, float] = {}
    unchanged: list[str] = []
    added: list[str] = []
    baselines: dict[str, str] = {}

    if shots_dir.is_dir():
        for path in sorted(shots_dir.iterdir()):
            if path.suffix.lower() not in {".png", ".jpg"}:
                continue
            name = path.stem
            baseline = find_baseline(name, baseline_dir) if baseline_dir.is_dir() else None
            if baseline is None:
                added.append(name)
                continue
            baselines[name] = baseline.name
            pct = changed_percent(path, baseline)
            if pct >= MIN_CHANGED_PERCENT:
                changed[name] = pct
            else:
                unchanged.append(name)

    json.dump(
        {
            "changed": changed,
            "unchanged": unchanged,
            "added": added,
            "baselines": baselines,
        },
        sys.stdout,
    )
    sys.stdout.write("\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
