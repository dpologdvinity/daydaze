"""Ask the running Blender what its API really looks like, instead of guessing.

Most wrong Blender scripts fail on a name that existed in another version
(`NISHITA` sky, `dust_density`, `BLENDER_EEVEE_NEXT`, `blend_method`). This
probe reports the live truth for the installed build.

Run inside Blender (system Python has no bpy):

    blender --background --factory-startup --python art/lib/blender/api_probe.py -- \
        type ShaderNodeTexSky            # properties, enum items, defaults
        search Principled                # which bpy.types names match
        node ShaderNodeBsdfPrincipled    # input/output socket names + defaults
        try Scene.render.engine CYCLES BLENDER_EEVEE BLENDER_EEVEE_NEXT
        ops mesh.bevel                   # does the operator exist, its properties

Dynamic enums (render engine, view transform, color space) are NOT in
`bl_rna` enum_items, so `try` assigns each value and reports which ones stick.
"""

from __future__ import annotations

import sys
from typing import Any

import bpy


def _args() -> list[str]:
    """Arguments after the `--` separator."""
    argv = sys.argv
    return argv[argv.index("--") + 1 :] if "--" in argv else []


def describe_type(name: str) -> None:
    """Print every property of `bpy.types.<name>` with type, default and enum items."""
    cls = getattr(bpy.types, name, None)
    if cls is None:
        print(f"NO SUCH TYPE bpy.types.{name}")
        return
    print(f"== bpy.types.{name} ==")
    for prop in cls.bl_rna.properties:
        if prop.identifier == "rna_type":
            continue
        extra = ""
        if prop.type == "ENUM":
            extra = " items=" + ",".join(i.identifier for i in prop.enum_items)
        elif prop.type in {"FLOAT", "INT"} and getattr(prop, "hard_min", None) is not None:
            extra = f" range=[{prop.hard_min}, {prop.hard_max}]"
        default = "" if prop.type in {"POINTER", "COLLECTION"} else f" default={_default(prop)}"
        print(f"  {prop.identifier}: {prop.type}{default}{extra}")


def _default(prop: Any) -> object:
    """Default value of a property, tolerant of array and enum-flag properties."""
    try:
        value = prop.default_array if getattr(prop, "is_array", False) else prop.default
        return tuple(value) if getattr(prop, "is_array", False) else value
    except (AttributeError, TypeError):
        return "?"


def search_types(term: str) -> None:
    """List `bpy.types` names containing `term` (case-insensitive)."""
    hits = sorted(n for n in dir(bpy.types) if term.lower() in n.lower())
    print(f"{len(hits)} match(es) for {term!r}:")
    for hit in hits[:80]:
        print("  ", hit)


def describe_node(idname: str) -> None:
    """Instantiate a shader/geometry/compositor node and list its socket names."""
    tree_type = "GeometryNodeTree" if idname.startswith("GeometryNode") else "ShaderNodeTree"
    tree = bpy.data.node_groups.new("probe", tree_type)
    try:
        node = tree.nodes.new(idname)
    except RuntimeError as err:
        print(f"CANNOT CREATE {idname}: {err}")
        return
    print(f"== {idname} ==")
    for kind, sockets in (("in", node.inputs), ("out", node.outputs)):
        for sock in sockets:
            value = getattr(sock, "default_value", None)
            try:
                value = tuple(value) if hasattr(value, "__len__") else value
            except TypeError:
                pass
            print(f"  {kind} {sock.identifier!r} name={sock.name!r} {sock.type} default={value}")
    describe_type(type(node).__name__)


def try_values(path: str, values: list[str]) -> None:
    """Assign each value to a dotted path under bpy.context and report which stick."""
    root_name, *chain = path.split(".")
    root = {
        "Scene": bpy.context.scene,
        "World": bpy.context.scene.world or bpy.data.worlds.new("probe"),
    }.get(root_name)
    if root is None:
        print(f"unknown root {root_name!r}; use Scene or World")
        return
    owner = root
    for part in chain[:-1]:
        owner = getattr(owner, part)
    for value in values:
        try:
            setattr(owner, chain[-1], value)
            print(f"  OK   {path} = {value}")
        except (TypeError, ValueError, AttributeError) as err:
            print(f"  FAIL {path} = {value}: {str(err)[:90]}")


def describe_op(name: str) -> None:
    """Report whether `bpy.ops.<name>` exists and print its properties."""
    mod, _, op = name.partition(".")
    try:
        rna = getattr(getattr(bpy.ops, mod), op).get_rna_type()
    except (AttributeError, KeyError):
        print(f"NO SUCH OPERATOR bpy.ops.{name}")
        return
    print(f"== bpy.ops.{name} ==")
    for key, prop in rna.properties.items():
        if key != "rna_type":
            print(f"  {key}: {prop.type}")


def main() -> int:
    """Dispatch the sub-commands given after `--`."""
    args = _args()
    if len(args) < 2:
        print(__doc__)
        return 1
    cmd, rest = args[0], args[1:]
    handlers = {
        "type": lambda: describe_type(rest[0]),
        "search": lambda: search_types(rest[0]),
        "node": lambda: describe_node(rest[0]),
        "try": lambda: try_values(rest[0], rest[1:]),
        "ops": lambda: describe_op(rest[0]),
    }
    if cmd not in handlers:
        print(f"unknown command {cmd!r}")
        return 1
    handlers[cmd]()
    return 0


if __name__ == "__main__":
    sys.exit(main())
