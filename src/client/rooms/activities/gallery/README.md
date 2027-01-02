# activities/gallery

Gallery 44 on Gallery Row, split out of `../Gallery.tsx`.

- `shop.ts`: white-cube fit-out beyond the hung work.
- `PaintPanel.tsx`: easel overlay, a small paint canvas (mouse or touch).
- `painting.ts`: store holding the player's own painting so it can hang on
  the open wall.

- `MuralPanel.tsx`: designated legal stencil editor, four private slots, undo/redo and keyboard/touch controls.
- `MuralWall.tsx` and `muralCanvas.ts`: the same bounded stencil polygons rendered on the gallery's private wall and editor.
- `muralDesk.ts` and `useMuralDesk.ts`: local player save bridge with revision checks and ordinary hobby milestones. Public collaboration and moderation are tracked separately in #2715.
