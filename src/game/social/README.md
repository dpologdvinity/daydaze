# src/game/social

Pure rules for crowds, NPC memory, recurring opponents, venue people/folk,
injuries, parties, peer actions, and doll reactions. No React or three.js
imports; unit tests sit beside each module as `*.test.ts`.

## Modules

- `crowd.ts`: the nine baked crowd looks, poses and the files they map to.
- `venueFolk.ts`: silent seated or standing background people per venue, plus
  the plaza bench pair, with their idle-shift routine.
- `venuePeople.ts`: staff and patrons that fill the hospital, jail,
  dealership, thrift temple and laser tag, each a tappable NPC.
- `injury.ts`: wall-clock injury recovery, the limp and paid treatment.
- `reactions.ts`: hit, trip, fall, fight and sneeze reactions: which clip,
  when one may start, and how often she trips.
- `npcMemory.ts`: what recurring NPCs remember (visit days) and which greeting
  or name they use.
- `opponents.ts`: which animation clip a paintball or laser tag rival plays.
- `party.ts`: party invite, join, leave and go messages over the game relay.
- `peerAction.ts`: the 24-character action string that tells other players what
  a doll is doing (mood, dance, seat, car, buzz, reaction).
- `sharedVenue.ts`: required physical venue for venue-gated `game`-relay
  invites and accepts (used by the server to reject out-of-venue relays).
