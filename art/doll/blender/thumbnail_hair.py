"""Helpers for thumbs.py: pick source-textured hair materials and their root tint.

Pure Python (no bpy), so test_thumbnail_hair.py runs it with unittest. Part of
the closet-tile renderer: styles built from downloaded hair keep their own
materials ("hair_original_*"), so the tile must not recolor them.
"""
import re


def original(name):
    """Source-backed slots retain their full imported material."""
    return name.startswith("hair_original_")


def root_colour(materials, fallback):
    """Convert the first valid source sRGB metadata color to Blender linear RGBA.

    Independent ties never determine the roots' tint. Only #rrggbb strings
    are trusted; anything else falls through to `fallback`.
    """
    for name, value in materials:
        if not original(name) or re.search(r"_tie(?:\.\d+)?$", name) or not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            continue
        rgb = [int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        # standard sRGB-to-linear transfer: Blender colors are linear
        linear = tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)
        return (*linear, 1.0)
    return fallback


def explicit_styles(styles):
    """Require unique safe IDs when rendering an explicit list of trial hair."""
    if not styles or any(not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", style) for style in styles) or len(styles) != len(set(styles)):
        raise ValueError("expected explicit unique lowercase hair IDs")
    return styles
