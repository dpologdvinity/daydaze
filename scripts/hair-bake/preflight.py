"""Validate selected refit styles against the actual Blender-side registry."""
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
    sys.path.insert(0, os.path.join(os.getcwd(), "art/doll/blender"))
    import refit_hair  # noqa: PLC0415

    check(os.environ["HAIR_STYLES"].split(","), os.environ["HAIR_SOURCES"].split(","), refit_hair.STYLES, refit_hair.FULL)


if __name__ == "__main__":
    main()
