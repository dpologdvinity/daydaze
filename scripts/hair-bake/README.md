# scripts/hair-bake

Helpers for the manual `hair-bake.yml` workflow, which rebakes selected refit
hair styles from licensed Sketchfab sources archived on `original-assets` and
leaves QA artifacts (nothing is committed). Feminine and both-body bakes also
include selected closet chooser tiles under `tiles/` (PNG and 192 px WebP).
The chooser retains the source-backed material by default.

| File               | What it does                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| `validate.py`      | Parses untrusted style and source lists; stages source folders only after SHA-256 and license checks    |
| `preflight.py`     | Checks the styles against `art/doll/blender/refit_hair.py`: known, full-detail, original maps, sources  |
| `run.sh`           | Builds each requested body with Blender, optimizes it and writes `gltf-transform inspect` reports       |
| `tiles.sh`         | Renders explicitly selected feminine raw hair with the shipped body, then writes PNG and WebP tiles     |
| `test_validate.py` | Unit tests for `validate.py` and `preflight.py` (`python3 -I -m unittest test_validate` in this folder) |

## Chooser tiles from an existing bake

Dispatch the workflow with `tiles_from_run` set to a successful Hair bake run
that has the requested feminine raw models. Supply the requested style IDs and
source package names again; pick `female` (or `both`). The workflow checks the
prior run, downloads its archived raw models and licenses, and renders only
the selected portraits without rebuilding geometry. For example:

```sh
gh workflow run hair-bake.yml --ref main \
  -f styles=example-cut -f sources=hair-sketchfab-example \
  -f body=female -f tiles_from_run=123456789
```

To render a downloaded raw artifact locally with the same scene, run
`DOLL_OUT=/path/to/raw DOLL_THUMBS_OUT=/path/to/tiles bash scripts/hair-bake/tiles.sh example-cut`
from the repository root. Existing body files and closet tiles are not
modified.
