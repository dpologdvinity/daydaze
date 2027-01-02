# src/client/net

The online UI and its client-side stores: React hooks and glue over [`OnlineSession`](../../net/client/OnlineSession.ts), the framework-free browser client in [`src/net/client/`](../../net/client/). `session.ts` creates the one session and `online.ts` keeps it joined to the player's room; everything else here reaches the server through it. Rules and codecs for each feature live in [`src/game/`](../../game/) and [`src/net/`](../../net/); this folder only wires them to stores, the room's game relay and panels. Online play is opt-in: `?online=1`, or a valid invite link (`?join=room.copy`), switches it on; without either the game stays single-player and every `listenFor*` function here does nothing. Messages from other players are parsed by the codecs, then each handler checks the sender against the state it expects; the threat model is in [`docs/guides/security.md`](../../../docs/guides/security.md).

## Files

| File                                     | What it does                                                                                                      |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `session.ts`                             | Creates and holds the singleton `OnlineSession`; parses invite links (`?join=room.copy`)                          |
| `online.ts`                              | `useOnlineRoom`: keeps the session joined to the player's current room; re-exports `session.ts`                   |
| `useOnlineConnection.ts`                 | React hook for a live room socket, used by the first-night social option                                          |
| `OnlinePeers.tsx`                        | Draws every other player (doll or car, name, buzz tag, chat bubble) and sends your own position and action        |
| `ConnectionNote.tsx`                     | The HUD line saying why the game is offline or reconnecting                                                       |
| `devNetLog.ts` (+ `devNetLog.test.ts`)   | Development only: a log of every WebSocket frame for the dev panel                                                |
| `account.ts`                             | Account state and sign-up, login and logout calls with readable errors                                            |
| `AccountPanel.tsx`                       | The account form in the Friends panel                                                                             |
| `cloudSave.ts`                           | Syncs a signed-in player's save with their account: pull on start, then delayed pushes                            |
| `progress.ts`                            | Reports earned progress to the server, which owns XP and title; the local save is paid first                      |
| `progressRevision.ts`                    | Orders replies to those reports so a stale one never replaces newer server progress                               |
| `friends.ts`                             | The friends list store                                                                                            |
| `FriendsPanel.tsx`                       | Account controls, room copies, the strict chat setting and friend lists                                           |
| `chatPrefs.ts`                           | The chat filter setting and the one function that applies it to others' lines                                     |
| `peerCard.ts`                            | Store for the open player card and your persisted mute list (validated on load)                                   |
| `PeerCard.tsx`                           | The card for a tapped player: friend, party, ride, race, duet, cards, dance, cook-off, mute, block, report        |
| `MuseumRelayPanel.tsx`, `museumRelay.ts` | The museum lobby, explicit invitations, authoritative role/ready/round controls and physical checkpoint selection |
| `RoomCopies.tsx`                         | Lists the copies of the current room with head counts and switches between them                                   |
| `InviteButton.tsx`                       | "Copy invite link" on the room card                                                                               |
| `home.ts`                                | Apartment visits: your apartment is your own room copy, and your layout is sent on joining                        |
| `party.ts`                               | Parties over the room's game relay; followers follow the leader through doors                                     |
| `PartyPanel.tsx`                         | Party invites, members and the way out                                                                            |
| `together.ts`                            | Paired emotes (slow dance and friends): the invite, answer and stop handshake                                     |
| `TogetherPanel.tsx`                      | The popup for two-player emotes                                                                                   |
| `ride.ts`                                | Passengers: a driver offers a friend a ride                                                                       |
| `RidePanel.tsx`                          | Ride offers and who is riding with you                                                                            |
| `raceFriend.ts`                          | Racing a friend at the Speedway over the game relay                                                               |
| `RacePanel.tsx`                          | Race asks, the wait and the result                                                                                |
| `duel.ts`                                | Crazy Eights between two players over the game relay                                                              |
| `DuelPanel.tsx`                          | The Crazy Eights panel: invite, wait, then the table                                                              |
| `karaokeDuet.ts`                         | Karaoke duets over the game relay                                                                                 |
| `cookOff.ts`                             | The two-player cook-off over the game relay                                                                       |
| `CookOffInvite.tsx`                      | The popup for a cook-off challenge; accepting goes to Kamayan Hall                                                |
| `triviaNight.ts`                         | Trivia night's team scoreboard shared over the game relay                                                         |
| `galleryPots.ts`                         | Consigned pots shown by other players in Gallery 44, over the game relay                                          |
| `photoBooth.ts`                          | Photo booth sessions: the invite, pose and shutter handshake with a partner                                       |
| `photoBoothStore.ts`                     | The photo booth's shared state and session types                                                                  |
| `ReportsPanel.tsx`                       | Admin-only moderation list of recent reports with preceding chat lines                                            |

## Notes

- Mutes persist in `localStorage` and are validated on load; when storage is blocked they last only the visit.
- `ride`, `party`, `together`, `karaokeDuet`, `raceFriend`, `duel`, `cookOff`, `triviaNight`, `galleryPots` and `photoBooth` all use the room's game relay, so they only work while online play has you in a room copy; `home` joins apartment copies directly.
- Tests sit next to the modules (`*.test.ts`); `online.harness.test.ts` re-runs a suite in a child process with `?online=1`, since `session.ts` decides once at import whether play is online.

- Museum Relay uses the dedicated activity protocol in the real museum walk-in, within one city copy. Either the museum exhibit panel or an eligible peer card opens its lobby. Roles, deadlines, checkpoints, shared results and rematches come from room authority. The checkpoint action uses normal walking, and a lost connection or venue departure clears its local scene. Existing solo museum exhibits and donations keep their usual progress.
