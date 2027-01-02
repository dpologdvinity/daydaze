# City Photography Implementation Plan

Status: done (PR #1498).

Paths since moved (now ...): `src/game/photoAssignments.ts` (and its test) is `src/game/photo/photoAssignments.ts`.

**Goal** — Give players twelve concrete reasons to take photos around Daydaze and let them choose which prints appear at home.

**Architecture** — A pure catalog defines assignment IDs and matching rules. The existing camera sends completed captures to the save owner, while the bounded device album stores thumbnail and framing choices. The existing Collections sheet shows progress.

**Spec** — [City hobbies](../specs/2026-12-24-city-hobbies.md)

- [x] Test the catalog and capture matching in `src/game/photoAssignments.test.ts`. Cover the wrong venue and time, a weather condition, duplicate captures, and unknown stored IDs.
- [x] Implement the catalog in `src/game/photoAssignments.ts`. Track twelve known IDs and validate a capture against the venue and required city conditions.
- [x] Add a compact optional journal field to `src/game/save.ts` and merge valid progress at the same-owner save boundaries. Add focused tests for old saves and concurrent captures. Award local guest Fame; keep signed-in journals collectible until capture events can be server validated.
- [x] Use `photoRequest.ts` and `Photo.tsx` to pass the verified capture context to the save owner after image creation. An unsuccessful capture gives no credit.
- [x] Add progress and a framing control to Collections. Persist the choice with each bounded album entry and show marked prints in `ApartmentPhotos.tsx`.
- [x] Verify one complete capture, journal update, framing, and reload in a browser. Run targeted unit tests, formatting, and lint before opening the PR.
