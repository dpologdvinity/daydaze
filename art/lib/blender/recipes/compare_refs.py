"""Render recipe materials flat next to real CC0 photos for honest comparison.

    nice -n 19 blender --background --factory-startup --python-exit-code 1 \
        --python art/lib/blender/recipes/compare_refs.py -- wood concrete ...

References (CC0, Poly Haven 1k diffuse JPGs) go in /tmp/blender-recipes/refs/r/:
oak_veneer_01, wood_table_001, concrete_wall_008, brown_leather, denim_fabric_03
(https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/<id>/<id>_diff_1k.jpg;
brown_leather's file is <id>_albedo_1k.jpg). Output: refs/<topic>_cmp.png.
"""

from __future__ import annotations

import os
import sys
from collections.abc import Callable

import bpy

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))

from blender.recipes import leather, masonry, preview, wood

R = "/tmp/blender-recipes/refs"


def _wood() -> tuple[str, Callable[[], bpy.types.Material], float]:
    """Oak veneer: (reference photo path, material factory, comparison scale)."""
    return f"{R}/r/oak_veneer_01_diff_1k.jpg", lambda: wood.make_wood_material(3, "oak", "oiled", knots=False, wear=0.0), 0.8


def _wood2() -> tuple[str, Callable[[], bpy.types.Material], float]:
    """Walnut table wood: (reference photo path, material factory, comparison scale)."""
    return f"{R}/r/wood_table_001_diff_1k.jpg", lambda: wood.make_wood_material(4, "walnut", "oiled", knots=True, wear=0.0), 0.8


def _concrete() -> tuple[str, Callable[[], bpy.types.Material], float]:
    """Concrete wall: (reference photo path, material factory, comparison scale)."""
    return f"{R}/r/concrete_wall_008_diff_1k.jpg", lambda: masonry.make_concrete_material(1, "concrete", "8a8576"), 0.9


def _leather() -> tuple[str, Callable[[], bpy.types.Material], float]:
    """Brown leather: (reference photo path, material factory, comparison scale)."""
    return f"{R}/r/brown_leather_albedo_1k.jpg", lambda: leather.make_leather_material(1, "5a3010", folds=0.2), 0.1


def _fabric() -> tuple[str, Callable[[], bpy.types.Material], float]:
    """Denim twill fabric: (reference photo path, material factory, comparison scale)."""
    return f"{R}/r/denim_fabric_03_diff_1k.jpg", lambda: leather.make_fabric_material(1, "2f5784", weave="twill", threads_per_unit=2400.0), 0.025


CASES = {"wood": _wood, "wood2": _wood2, "concrete": _concrete, "leather": _leather, "fabric": _fabric}

if __name__ == "__main__":
    names = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else list(CASES)
    for n in names:
        ref, mat, width = CASES[n]()
        preview.flat_render(mat, f"{R}/{n}_cg.png", width)
        preview.side_by_side(f"{R}/{n}_cg.png", ref, f"{R}/{n}_cmp.png")
        print("wrote", n)
