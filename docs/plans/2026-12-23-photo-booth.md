# Photo booth implementation plan

Status: done (PR #1395). The last box (browser tests and shots) was never ticked.

Paths since moved (now ...): `src/game/photoBooth.ts` is `src/game/avatar/photoBooth.ts`; `src/client/rooms/amusementpark/` is `src/client/rooms/water/amusementpark/`.

**Goal.** Let players take solo or shared instant photos at the fair and revisit
those photos on their apartment wall.

**Architecture.** The existing photo framing and device-local album support an
isolated portrait canvas. A small room relay protocol coordinates consent,
portrait readiness and the shutter, and the world booth opens the portrait UI
when the player approaches it. The apartment displays the existing album.

**Spec.** [Photo booth design](../specs/2026-12-23-photo-booth-design.md).

## Requirements and checks

TypeScript strict, 13+ poses, 200-character game messages, device-local album
with a limit of 12, low-tier render budget, no downloaded assets without credit.
Use a capture identity per session, test invalid messages and mismatched state,
ensure duplicate shutter requests file at most one print, cancel before the
shutter when a session ends, and show storage failures.

## Tasks

- [x] Add `src/game/photoBooth.ts` and its tests. Define pose choices, booth
      approach, relay message types and the validated codec. Assert round trips,
      malformed data rejection, and whether a given shutter is due.
- [x] Implement `src/client/net/photoBooth.ts`. Follow the room relay listener
      and store pattern. An invite, accept, ready, shutter and cancel must carry the
      same session identity. Both participants must be at the booth, both ready,
      and online peers must be visible in the same room. Clear on departure,
      cancellation or timeout. The host schedules the shutter after readiness.
- [x] Refactor `src/client/world/Photo.tsx` to export a reusable framing helper.
      Update `albumSnaps.ts` to report persistence failures and deduplicate booth
      captures by optional identity. Test legacy entries and repeated capture IDs.
- [x] Add a booth prop component in `src/client/rooms/amusementpark/`, an
      accessible in-world button and a walkable approach. Acquire, normalize and
      credit the camera model. Place it with the curtain, bench, print slot and
      decorative details. Mount it from `AmusementPark.tsx`.
- [x] Add a portrait panel using `HumanDoll` and an isolated canvas with a
      fixed camera. Use its `captureReady` flags before readiness. Add pose choice,
      partner invitation, countdown, photo preview and download. Mount the lazy
      panel and relay listener from `App.tsx` and cancel on travel.
- [x] Add the apartment's photo gallery, visible only in the owner's home.
      Load thumbnail textures into a fixed wall display and dispose them on
      replacement or unmount. Link to the Collections album.
- [ ] Test solo capture, apartment reload, two-player invitation and capture,
      cancellation and the current photo button. Review low-tier shots of the
      booth and wall. Run targeted checks locally, then use draft PR CI for the
      full gate and screenshots.
