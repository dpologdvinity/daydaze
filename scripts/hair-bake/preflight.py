"""Validate selected refit styles against the actual Blender-side registry.

Run by .github/workflows/hair-bake.yml before baking, from the repo root:
    HAIR_STYLES=a,b HAIR_SOURCES=src-a,src-b python3 -I scripts/hair-bake/preflight.py
It imports art/doll/blender/refit_hair.py and rejects styles that are unknown,
reduce near geometry, drop the original maps, or whose source folders do not
match the selected styles exactly.
"""
import math
import os
import sys


def check(styles, sources, registry, full):
    """Reject unknown, reduced, non-original or incorrectly sourced styles."""
    required = set()
    for style in styles:
        if style not in registry:
            raise ValueError(f"unknown refit style: {style}")
        opts = registry[style]
        required.add(opts["src"])
        if not opts.get("textures") or not opts.get("original_maps"):
            raise ValueError(f"{style} does not preserve original maps")
        if opts.get("thin") or opts.get("ribbons") or not math.isinf(opts.get("tris", full)):
            raise ValueError(f"{style} reduces near geometry")
    if required != set(sources):
        raise ValueError(f"source folders must exactly match the selected styles: {sorted(required)}")


def main():
    """Read HAIR_STYLES and HAIR_SOURCES from the environment and check them."""
    sys.path.insert(0, os.path.join(os.getcwd(), "art/doll/blender"))
    import refit_hair  # noqa: PLC0415

    check(os.environ["HAIR_STYLES"].split(","), os.environ["HAIR_SOURCES"].split(","), refit_hair.STYLES, refit_hair.FULL)


if __name__ == "__main__":
    main()
