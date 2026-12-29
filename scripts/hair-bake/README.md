# scripts/hair-bake

Helpers for the manual `hair-bake.yml` workflow, which rebakes selected refit
hair styles from licensed Sketchfab sources archived on `original-assets` and
leaves QA artifacts (nothing is committed).

| File               | What it does                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| `validate.py`      | Parses untrusted style and source lists; stages source folders only after SHA-256 and license checks    |
| `preflight.py`     | Checks the styles against `art/doll/blender/refit_hair.py`: known, full-detail, original maps, sources  |
| `run.sh`           | Builds each requested body with Blender, optimizes it and writes `gltf-transform inspect` reports       |
| `test_validate.py` | Unit tests for `validate.py` and `preflight.py` (`python3 -I -m unittest test_validate` in this folder) |
