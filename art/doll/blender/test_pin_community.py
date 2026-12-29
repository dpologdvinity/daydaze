"""Self-check for pin_community.py's guard on file names from proxy headers.

    python3 art/doll/blender/test_pin_community.py

A community .mhclo names its own .obj and .mhmat, and an .mhmat its
texture; those names decide where the downloads are written, so anything
but a plain file name (a path, `..`) must be refused. Plain Python (no
Blender): pin_community.py has no bpy import.
"""

import importlib
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
pin = importlib.import_module("pin_community")

assert pin.bare("kimona.obj") == "kimona.obj"
assert pin.bare("  TurtleNeck_teal.png \n") == "TurtleNeck_teal.png"
for bad in ("../../build_doll.py", "..", ".", "", "a/../b.obj", "textures/a.png", "a\\b.obj", "/etc/passwd"):
    try:
        pin.bare(bad)
    except ValueError:
        continue
    raise AssertionError(f"accepted an unsafe header file name: {bad!r}")
print("test_pin_community: ok")
