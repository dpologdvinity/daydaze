# Import Scripts

Asset import and optimization wrappers moved from `scripts/import-*.sh`.

Each script resolves the repository root via `$(dirname "$0")/../..` and wraps
its matching Blender build/convert step under `art/` plus glTF/audio
optimization into `public/`.

Run from the repo root, for example:

```bash
bash scripts/imports/import-street.sh
```

See each script's header comment for required environment variables and source
directories.
