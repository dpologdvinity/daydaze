# Character appearance lab

Approved in conversation: a development-only wardrobe companion for editing the
actual game avatar, imported GLBs, clothes and jewelry. The owner needs editable
position, rotation, independent size, transparency, color, materials and body
proportions, with instructions and an explicit way to save appearance code.

## Approach

Use a separate development screen linked from the wardrobe. Reuse HumanDoll and
its fitted parts, rather than a second renderer or a production wardrobe mode.
Keep appearance overrides in a tracked JSON source file consumed by HumanDoll;
a development-only Vite endpoint validates and writes this one file with an
optimistic concurrency check. Sliders preview without writing. Uploaded GLBs
stay local and can export settings; adding downloaded assets to the game still
requires the existing asset pipeline and credits.

## Behavior

Select whole worn parts or individual meshes. Transform around their bounds
center in model space; edit material properties without changing shared assets.
Expose existing face/body controls and additional per-bone scale controls.
Imported GLBs support transforms, per-mesh editing, morph targets and attachment
to the head, torso or floor. Provide orbit/zoom, camera presets, movement preview,
reset, undo/redo, named local presets, settings import/export and screenshot.
Save to code writes asset-specific transforms/materials and build-specific bone
scales. Current look/body travel in lab presets, not the player's save. Saving to code
also writes body and face art baselines while retaining player adjustments.

## Constraints

No production editor UI or write endpoint; no arbitrary filesystem writes.
Validate preset and endpoint input, preserve original assets, release owned
resources on replacement/unmount, reject stale writes and explain errors.
Document that transforms do not remodel geometry or automatically retarget rigs.
