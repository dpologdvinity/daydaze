---
name: blender-api-probe
description: Use before writing any bpy call you are not 100% sure exists in the installed Blender (enum values, node sockets, operator names, property names); asks the live Blender instead of guessing.
---

# Probe the live Blender API

Wrong names cost whole render runs (`NISHITA` sky, `dust_density`,
`BLENDER_EEVEE_NEXT`, `Specular`, `use_auto_smooth` all failed on 5.x). Ask
first; a probe takes seconds.

```bash
P="nice -n 19 blender --background --factory-startup --python-exit-code 1 \
   --python art/lib/blender/api_probe.py --"
$P type ShaderNodeTexSky          # every property, type, default, enum items
$P node ShaderNodeBsdfPrincipled  # socket identifiers and defaults
$P search Musgrave                # which bpy.types names exist
$P ops mesh.bevel                 # operator exists? its properties
$P try Scene.render.engine CYCLES BLENDER_EEVEE_NEXT   # dynamic enums
```

- `try` is the only reliable way to test dynamic enums (render engine, view
  transform, color space): they are missing from `bl_rna` enum items. A failed
  assignment prints the list of valid values.
- `hasattr(bpy.ops.x, "y")` is always true; use `ops` instead.
- Blender takes a while to start when the machine is busy; batch several
  questions in one script rather than starting Blender per question.
