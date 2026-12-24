"""Select original hair materials and their root tint for closet tiles."""
import re


def original(name):
    """Source-backed slots retain their full imported material."""
    return name.startswith("hair_original_")


def root_colour(materials, fallback):
    """Convert the first valid source sRGB metadata color to Blender linear RGBA."""
    for name, value in materials:
        if not original(name) or not isinstance(value, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", value):
            continue
        rgb = [int(value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        linear = tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb)
        return (*linear, 1.0)
    return fallback
