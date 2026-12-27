# Boxing and hospital asset imports

Original downloaded GLBs and Sketchfab zip archives are on the repository's
`original-assets` branch under `boxing/` and `hospital/`. Extract each zip to
its own empty directory. The glTF and textures remain together.

Use `art/lib/blender/kitbash.py` with `--in SOURCE --glb OUTPUT` and these
normalization options:

| Model | Source | Normalization |
| --- | --- | --- |
| boxing-ring | Metoru, Poly Pizza `vcROuZCYwB` | `--length 6.8` |
| boxing-gloves | Ginny Sutton, Sketchfab `a595b88ddbd346d9b646a10c59a1212c` | `--length 0.4` |
| punching-bag | ARTEL_3D_STUDIO, Sketchfab `2b6abd078fb34603bff4e276fec0ac40` | `--height 2.1` |
| hospital-bed | Poras_Gamer, Sketchfab `7b620df120d34bc0b9f4772d5b9c8b3d` | `--length 2.2` |
| prescription | 3Dexter, Sketchfab `b06f10f8b7b64973ba8ecca08e28ee8a` | `--height 0.14` |

Compress with glTF Transform 4.5.1 `optimize --compress meshopt
--texture-compress webp --texture-size 1024 --simplify false --palette false`.
The textured gym models also have `-hi` twins with their source texture sizes
(2048 for gloves and 4096 for the punching bag). All models keep their source
mesh detail. The room selects the high texture twin up close or on high and
ultra graphics. Untextured and tiny assets use the same full detail all the time.

The fight animation pack is baked from the owner's Mixamo library using
`MOCAP_PACKS=fight blender --background --factory-startup --python-exit-code 1
--python art/doll/blender/mocap.py` on each doll rig (`DOLL_SEX=male` for the
second). Run `ONLY='anims-fight(-m)?' bash scripts/optimize-doll.sh` afterward.

Fight effects are CC0 Freesound previews: 348243 (punch), 673424 (fall),
494789 (clothing movement), 777621 (guard impact), 763988 (crowd gasp), 871008 (boxing bell), and 752708 (small crowd cheer).
Fetch with `bash scripts/with-env.sh node scripts/assets/freesound.mjs get ID OUTPUT`.
