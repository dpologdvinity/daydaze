# Character Lab

Character Lab is a development-only character appearance editor. It uses the
same human avatar, hair, fitted clothing and jewelry as the game. Use it to
fit prospective assets and experiment with the character before changing art
settings. The editor is excluded from production builds.

## Open it

Run `npm run dev`, then open **Open Character Lab** in the wardrobe, or visit
`http://localhost:5173/?lab=character`. If the dev server uses another port,
use that port instead. The lab opens separately from your game save.

## Find your way around

Choose **Character**, **Hair**, **Clothes**, **Jewelry** or **Imported GLB**.
Choose what to wear, then select **Piece** and, if needed, **Whole piece or
individual mesh**. Clicking a piece in the studio also selects it. Jewelry slots can
be edited independently: moving an earring does not move a necklace.

- Drag the studio background to orbit; scroll to zoom; right-drag to pan or use the arrow keys
  (Up moves the view up; they keep their usual job in sliders and menus).
- **front**, **side**, **back** and **Face close-up** reset the camera.
- **Still** holds a pose for fitting. **Idle**, **Walk** and **Dance** reveal
  clipping and how fitted parts follow the skeleton.
- **Compare original fit** temporarily removes art overrides and the local
  import. It keeps your wardrobe selection and body/face sliders.
- **Hide clothes (bare body)** takes off every garment and the shoes, and
  drops the body's tucks under them, so you see the body alone. Hair and
  jewelry stay. It changes only the preview, never the saved look.
- **View** draws the character as Wireframe, X-ray or Normals (surface
  direction); Shaded is the normal look. **Show only the selected piece** hides
  everything but the piece chosen under Selected piece, and **Turntable** spins
  the character slowly. They change only the preview; nothing is saved or
  exported, and imported GLBs keep their own look.
- **Screenshot** downloads the studio view as a PNG.
- **Screenshot (transparent)** downloads the character on a transparent
  background (the studio floor grid and background color are left out).
- **Studio lighting & background** changes the inspection environment.

## Move and reshape pieces

**Move, rotate & resize** provides sliders and numeric fields. X is left/right,
Y up/down and Z front/back in model space. Move values use the model’s local units; compressed models can have a
different scale. Start with small moves. Rotation uses degrees. Size 1 is original; 0.5 is half size and 2 is double.
**Uniform size** changes all three axes together. Individual **Size X/Y/Z**
changes width, height and depth independently.

**On-screen handles** adds move, rotate or resize handles for the selection.
Drag an axis or ring, then release to apply the fit. For precise fitting use
the numeric fields. Fit changes happen in rest space before skinning, so game
clothing continues to bend with its original skeleton. Extreme edits can
stretch or clip; inspect multiple angles and motion previews.

**Split: loose pieces** (with an individual mesh chosen) cuts a mesh into its
disconnected islands: hair cards, bows, straps. **Split: body regions** cuts a
skinned mesh by the bone each vertex follows most: head and neck, torso, hips,
arms, legs. Each piece then appears in the mesh list ("Hair · piece 2",
"Shirt · left arm") to move, turn, resize, recolor or hide like any mesh, and
**Merge the pieces back** undoes it. A split keeps up to 32 pieces (the
smallest loose ones join the last). A mesh with several materials, one connected
piece, or no skin weights cannot be split that way. Splits are saved with the
other edits in `appearance.json`.

**Show this piece** toggles visibility. **Reset fitting** restores position,
rotation and size; **Reset selected piece completely** also clears material
changes. **Undo** and **Redo** retain the last 80 editing steps.

## Color, transparency and surface

Materials initially keep their original appearance. Enable an override to
edit that property; disabling it restores the asset's original value.

- **Color** tints the existing material and texture, using a color picker or
  six-digit hex value. A tint does not repaint the texture.
- **Opacity**: 1 is solid and 0 invisible. Lower values make the surface
  transparent and can change how overlapping hair cards sort.
- **Transparency cutoff** removes texture pixels below a threshold. Use it
  to clean hair-card edges; too much removes fine strands.
- **Roughness**: 0 is shiny, 1 matte. **Metallic** controls the metallic response.
- **Visible sides** can show both sides of thin hair cards or cloth.
- **Show mesh wireframe** reveals the surface triangles.

## Body and face

**Build & body shape** exposes the game's body builds, figures, natural skin
palette, weight, muscle, bust, hips, waist and height. **Face proportions**
exposes the existing face sliders.

**Extra body proportions** scales named skeleton regions: head, neck,
shoulders, torso, upper arms, forearms, hands, thighs, lower legs and feet.
**Advanced: individual bone** exposes local X/Y/Z scaling for every Mixamo
bone. Bone axes are local to that bone, unlike piece fitting's model axes.
Scaling a parent also changes its descendants. These controls do not sculpt
new anatomy; use modest changes and check joints and clothes in motion.

## Drop in a GLB

Drop a `.glb` into the studio or use **Imported GLB → Choose GLB file**. Files
must be self-contained GLB version 2, with embedded textures, under 80 MB.
Meshopt compression is supported. For an unsupported compressed file, export
an uncompressed self-contained GLB and try again.

The lab starts the model at 35 cm wide, centered near the head.
**Hide game hair** removes the existing hairstyle while fitting a head
attachment; turn it off for earrings, hats and other additions. Choose
**Attach to**:

- **Head** for hair, hats, earrings and face accessories.
- **Torso** for clothing and necklaces.
- **Floor** for a whole character, shoes or an asset that should stand alone.

Edit the whole import in studio meters. Its individual meshes can be fitted separately
in their native model units. Any imported shape keys appear as **Morph**
sliders. The model follows one attachment point; the lab does not retarget a
foreign skeleton, add skin weights, or turn rigid clothes into fitted clothes.
The original file on disk is never changed. Loading a new GLB replaces the
current import. A failed load leaves the previous model available.

## Keep work and save to code

This browser keeps one autosaved draft. Use named presets or exports to retain independent experiments across tabs. **Save preset** stores up to
30 named experiments in this browser. Reusing a name replaces that preset.
**Export settings** downloads a portable JSON file; **Import settings** loads
one. Imported GLB bytes are not stored in presets: drop the same filename again
after a reload. Export important experiments if browser storage is unavailable.

**Review generated source** shows the settings that **Save to code** writes to
`src/client/avatar/appearance.json` in the checkout running the dev server.

Saving writes:

- Asset-specific transforms, visibility and materials for existing game parts.
- Build-specific bone proportions.
- Body and face proportion baselines for the selected build. Player sliders
  remain adjustments around those art baselines, clamped to their normal range.

These source settings affect matching game avatars and are included in builds.
The editor itself remains development-only. Wardrobe choices and imported GLBs
stay in lab presets; Save to code does not add a downloaded model to the game,
rewrite its GLB, commit, push or deploy anything. Prospective assets still need
the normal asset conversion and credit registration before being shipped.

Review the change with `git diff -- src/client/avatar/appearance.json`.
To undo a saved change, restore the desired version of that file through your
usual Git workflow. In the lab, reset controls and save again to replace edits.

If another tool changes the file, saving reports a conflict and preserves your
preview. Export your settings, inspect the changed source, then choose
**Reload source revision** before intentionally replacing it. Failed disk writes
do not clear your preview. **Reset lab to committed defaults** restores the
settings loaded when this lab module started; it does not write source itself.

Save to code works from a browser on the development machine. If a dev server
was interrupted during a write, an abandoned `appearance.json.lab-tmp` can
block later saves. Stop any dev servers for that checkout before removing the
temporary file, then restart the server to resume editing. Keep
`appearance.json`, which holds the last completed save.
