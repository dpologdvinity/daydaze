# Skin and subsurface scattering

Function: `skin.py` `make_skin_material(seed, tone, sss_scale, pores, height)`; tones pale, light, tan, brown, deep. Score: about 5 (convincing soft SSS shading, but pores and fine detail are invisible at this size and it still looks like a smooth egg; real skin needs a sculpted head and painted maps).

## Key insight

Blender 5 Cycles has an improved multi-bounce random-walk subsurface model, so thick or separate parts no longer go black and you can use `Subsurface Weight` near 1. The Principled `Subsurface Color` input no longer exists: Base Color tints the scatter. Skin is not one color: the face has yellowish zones on top, red/pink through the middle and bluish near the bottom (a procedural skin shader maker's "color zones"), plus pores and an oily T-zone.

## Chain

Base Color = tone x zone ramp (bottom (0.92, 0.95, 1.05), middle (1.0, 0.9, 0.9), top (1.05, 1.02, 0.85) over object Z) x mottle Noise scale 6 (0.93..1.05). Subsurface Weight 1, Radius (1.0, 0.2, 0.1), Scale 0.01 (meters; raise for large objects). Pores: Voronoi F1 -> ramp -> Bump 0.25 distance 0.0008. Roughness 0.55..0.38 driven by noise (oily patches). Specular IOR Level 0.5, Sheen 0.1 (vellus hair).

## Common mistakes

- Subsurface Scale 1 on a head: translucent wax. Use millimeters for human skin.
- One flat color; no pore bump; speculars from a single hard light.
- Separate eyeballs/ears with SSS on 4.x (black seams): gone in 5.x but still keep meshes overlapping.

## Sources

- "Procedural Skin shader in Blender Version 2", Sanjay B. - https://www.youtube.com/watch?v=IMAt3nbNqsQ (color zones, AO dependence)
- "Blender 5.0 Subsurface Scattering is Better Now", CG Vortex - https://www.youtube.com/watch?v=jZOq8djg47s (multi-bounce random walk)
