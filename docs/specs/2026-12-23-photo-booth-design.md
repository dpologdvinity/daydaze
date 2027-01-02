# Photo booth and apartment gallery

Status: implemented (PR #1395 / lives in `src/game/avatar/photoBooth.ts`, `src/client/world/Photo.tsx`)
Date: 2026-12-23
Issue: [#212](https://github.com/dpologdvinity/daydaze/issues/212)

## Intent

Give friends a souvenir of a day at the fair that they can see again at home.
The booth should also work as a solo dress-up activity, including offline play.

## Player experience

- Add a walk-up photo booth to the Amusement Park midway. Its illuminated
  marquee, curtains, upholstered bench, trim and example instant prints
  should look like a real retro attraction in Daydaze's glamorous fairground.
  Use a modeled portrait camera with a visible body, lens, flash housing and
  controls at the actual shutter viewpoint. Include small modeled details such
  as the coin slot, print dispenser and camera mounting hardware.
  Give it enough detail to read at both street and portrait-camera distances.
- The booth offers a solo photo or an invitation to a nearby online friend.
  Both participants must accept before the two-person session starts. They
  walk to marked positions, face the lens and choose from existing 13+ poses.
- Once everyone is in position and ready, the booth shows a three-second
  countdown, followed by a newly sourced mechanical instant-camera shutter recording and a brief visual cue.
  Respect the reduced-motion setting. A fixed portrait composition frames
  the avatars against the booth backdrop without HUD or unrelated players.
  Use a separately sourced camera self-timer beep for each countdown tick and the shutter and print mechanism recording for completion. Provide a
  high-quality portrait option with increased render resolution.
- Each participant receives a framed polaroid of the same moment. Show the
  result with a download action and confirmation that it was filed in the
  album. Solo players receive the same experience with centered framing.
- A physical gallery in the player's apartment displays recent album photos,
  including booth photos. Use real picture textures in frames or pinned prints.
  At the gallery the player can open the existing album to browse the stored
  photos. The current album limit of 12 recent snapshots applies and the
  full-size download offers a way to keep older photos.

## Approaches

1. Synchronized local capture (selected). Both players use the same booth,
   framing, pose choices and countdown. Each browser renders and saves its
   own polaroid. Pictures can differ slightly with renderer quality and timing.
   The existing room game relay can coordinate the session using small messages.
2. Send a single rendered image to both friends. This would require a new
   binary-image transfer path with size limits, access checks and storage or
   relay handling. The existing game relay allows only 200 characters per
   message. A shared image service would add substantial infrastructure for
   this feature.
3. Extend the current free-camera snapshot button. This would be cheap to
   build but would leave the shared countdown and place to pose up to players.

The owner chose for both participants to receive a copy and delegated the
capture approach. Use the first approach to provide the coordinated experience
with the existing online infrastructure and device-local album.

## Implementation boundaries

Extend `src/client/world/Photo.tsx` to share instant-print framing and capture
logic with the booth. Render the booth view with a fixed camera on demand,
including both ready avatars, and restore renderer and camera state afterward.
Each group opens an isolated portrait stage that uses the booth backdrop and
its participants’ current avatar appearances. Independent groups can take
photos simultaneously without appearing in one another’s pictures.
Keep the general Take a photo action available. A booth request has an explicit
session identity so a remount or duplicated message cannot file another photo.

Keep booth placement and walkable approach coordinates together with the
Amusement Park layout. Use the existing walk and pose controllers and the
room's world interaction conventions. Source licensed camera, booth and small prop models, starting with Sketchfab.
Build detailed geometry for components whose suitable models are unavailable. Record every
downloaded asset in `docs/assets.md` and `src/game/core/credits.ts` (was `src/game/credits.ts`), preserve the
original source archives and licenses on `original-assets`, and retain the
full model detail for close views. Fit the booth
and gallery within the low-tier render budget.

Use a small typed session protocol in the room game relay, following the patterns
in `src/client/net/together.ts`. Require a valid nearby participant and current
booth session for each accepted invite, ready message, countdown and completion.
Respect blocks and mutes. Handle simultaneous invitations, late and duplicate
messages, decline, walking away, disconnect, room changes and timeouts. Each
participant must be positioned and ready before capture. The host starts the
countdown after both players consent. Each browser counts down on its own clock
while the selected poses stay fixed, so a clock offset or delayed relay does
not shorten a participant’s countdown. A cancellation received before the shutter aborts
the photo, and each device completes its own capture after commitment. Report
a failed capture on the affected device. Cancellation releases movement and
restores the ordinary camera. For offline play the same session flow has one
local participant.

Reuse the validated snapshot store in `src/client/albumSnaps.ts` and the existing
Collections album. Photos remain on the capturing device, consistent with the
current save format and its cloud size limit. Surface a storage failure so a
player can download their print. Mount the physical gallery in the player's own
apartment, keeping its photos private when visiting someone else's apartment.
Place it where it does not overlap the door, window or furniture grid, and
manage image texture loading and disposal with the gallery component lifecycle.

## Acceptance checks

- A solo player can approach the booth, preview a pose, take one photo, see it
  in the album, return home and see the print on the wall after reload.
- Two online friends can invite, accept, pose and take a coordinated photo; both
  receive exactly one album entry with the booth caption.
- Declining, cancelling, leaving the booth, disconnecting and duplicate messages
  release the session cleanly. A pre-shutter cancellation files no photo, and
  a repeated shutter message files no duplicate. A failure after the shutter
  reports the affected capture as unsuccessful.
- Existing album data loads, and a full or blocked storage failure leaves the
  player able to download the current print.
- Visiting another apartment keeps local photos private.
- Unit tests cover the session rules, message validation and capture identity.
  Browser checks cover the solo and multiplayer flows, and low-tier screenshots
  show the booth exterior, modeled camera, portrait composition and apartment
  gallery.
