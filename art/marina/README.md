# art/marina/

Models for the water rooms and the marina: the offshore fleet, Poly Haven dock and shore props, and the Starboard Marina decorations.

## Files

- `build_fleet.py`: Blender script that turns Quaternius' CC0 Ships pack into one-draw palette ships (cruise liner, sail ship, Viking boat, lifeboat).
- `build_ships.py`: early one-off conversion of the Quaternius sailboat FBX to glTF (superseded by `build_fleet.py`).
- `fetch_models.mjs`: downloads and optimizes the Poly Haven CC0 dock and shore props into `public/models/water/`.
- `fetch_starboard.mjs`: restores and verifies the four Starboard Marina Meshy GLBs from the pinned archive commit.

## Starboard Marina models

The four marina decorations are Meshy-generated creative variants (byte-for-byte
copies of the optimized GLBs from the [archived creative variants][variants]).
They are committed under `public/models/meshy/starboard-marina/`. To restore or
verify them from the pinned archive commit (or a local `ARCHIVE_DIR` checkout),
run:

```sh
node art/marina/fetch_starboard.mjs           # restore missing files and verify SHA-256
node art/marina/fetch_starboard.mjs --verify  # verify existing files only
```

- `starboard-boardwalk-gateway.glb`: Indigo Landfall (`variants/creative/shore/`), at the landing's exit.
- `starboard-sail-monument.glb`: Sunset Regatta (`variants/creative/shore/`), by the promenade junction.
- `starboard-tide-gauge.glb`: Tideglass (`variants/creative/shore/`), on the long dock.
- `daydaze-inshore-catch.glb`: Jade Flyer, the trophy by the fishing spot
  (from `variants/creative/trophies/`).

To prove a checkout holds the archived files, run `sha256sum` in that folder and compare:

```text
b8d6407ac9b524b91adafac9e55b4e35d0d0de9eec0305ee8b9fca239ca593ae  daydaze-inshore-catch.glb
55449f527722295fdc42587f91ebd9412fab46d27f851dddd8fc8d2ff83caa47  starboard-boardwalk-gateway.glb
123cac88d4bb5211f68cb6edda8aae9607615500715d4936f7c57bad7b8d60a0  starboard-sail-monument.glb
5e5640853be9fbaa78873927901363ef40904102e6f45b698de4768171cae6ab  starboard-tide-gauge.glb
```

The archive also holds the variant generator and a manifest with the input
and output checksums. [Creative variant sources][sources]

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
