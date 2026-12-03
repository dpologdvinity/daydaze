"""Organic-scenery generators for headless Blender 5.3: one import for all.

Usage inside a Blender script (``blender --background --python x.py``)::

    sys.path.insert(0, "art/lib/blender")
    from organic import make_rock, make_ground_patch, make_foliage, sky_and_light

See ``.agents/skills/blender-organic-natural/SKILL.md`` for the API, parameter
ranges and the realism checklist. Modules: ``organic_rock`` (rocks),
``organic_ground`` (terrain, trail, litter), ``organic_foliage`` (leaves, ferns,
grass, shrubs), ``organic_sky`` (sky, sun, haze, beams), ``organic_nodes``
(shared shader and mesh helpers).
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))

from organic_foliage import FOLIAGE_KINDS, make_foliage
from organic_ground import GROUND_KINDS, make_ground_patch
from organic_nodes import tri_count
from organic_rock import ROCK_KINDS, make_rock
from organic_sky import configure_preview, sky_and_light

__all__ = [
    "FOLIAGE_KINDS",
    "GROUND_KINDS",
    "ROCK_KINDS",
    "configure_preview",
    "make_foliage",
    "make_ground_patch",
    "make_rock",
    "sky_and_light",
    "tri_count",
]
