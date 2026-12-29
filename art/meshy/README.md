# art/meshy/

Meshy-generated models and paintings: task logs and the scripts that compress them for the game.

Meshy costs credits: ask the owner before generating. Run the shell scripts from anywhere; `ONLY='<regex>'` limits them to matching names.

## Files

- `optimize.sh`: compresses `raw/<group>/<name>.glb` into `public/models/meshy/` (meshopt, WebP)
- `street-lo.sh`: builds -lo distance twins of the street props
- `paintings.mjs`: crops and scales Meshy paintings into `public/art/*.webp`
- `*.tsv, meshy-tasks.json`: task and credit logs (data, not scripts)
