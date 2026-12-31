// Angler dialogue bank at the marina: relaxed fishing chatter on the pier.
// Venue-tagged to the marina, all 13+.

import type { RoleBank } from "./types.ts";

// Condition shared by every angler line: the lines only play at the marina room.
const MARINA = { venue: "marina" } as const;

// Bank for the angler role (marina pier). Situations: greeting-first, tapped, idle, goodbye.
export const anglerBank: RoleBank = {
  "greeting-first": [
    {
      text: "Hey. Plenty of rail space if you're casting.",
      when: MARINA,
    },
    {
      text: "Hey there. Fish are biting slow, which keeps it peaceful.",
      when: MARINA,
    },
    { text: "Pull up a spot. The bay's looking great today.", when: MARINA },
    { text: "First time out on this pier? Try near the edge.", when: MARINA },
    { text: "Good breeze off the water today.", when: MARINA },
    {
      text: "Always glad to share the rail with another angler.",
      when: MARINA,
    },
    { text: "Welcome down. Just watching my bobber drift.", when: MARINA },
    { text: "Bring a hat? The glare hits hard around noon.", when: MARINA },
    {
      text: "Nice quiet stretch right here if you want to join.",
      when: MARINA,
    },
    { text: "Hope your line's luckier than mine today.", when: MARINA },
  ],
  tapped: [
    { text: "Shh, I think something just tapped the bait.", when: MARINA },
    { text: "Nope, just a bit of seaweed again.", when: MARINA },
    { text: "Keeping my eyes on the float.", when: MARINA },
    { text: "Got a spare knot tip if you ever need one.", when: MARINA },
    { text: "Just enjoying the sound of the waves.", when: MARINA },
    { text: "Still waiting for the big one.", when: MARINA },
    {
      text: "Feels like a good day to catch dinner—or at least a story.",
      when: MARINA,
    },
    { text: "Patience is half the tackle box.", when: MARINA },
    { text: "Checking the drag on my reel real quick.", when: MARINA },
    { text: "Everything's better from the end of a dock.", when: MARINA },
  ],
  idle: [
    { text: "The water shifts color three times before sunset.", when: MARINA },
    { text: "I come down here mostly to think in peace.", when: MARINA },
    {
      text: "Little ripples near the post usually mean minnows.",
      when: MARINA,
    },
    { text: "If I catch a boot today, I'm calling it vintage.", when: MARINA },
    { text: "Nothing beats a quiet hour by the harbor.", when: MARINA },
    { text: "The gulls really think every splash is for them.", when: MARINA },
    { text: "Slow day, good coffee, decent cast.", when: MARINA },
    { text: "Loose line misses half the bites.", when: MARINA },
    { text: "Best spot on the pier shifts with the shadow.", when: MARINA },
    { text: "Even no-catch days count as a good day here.", when: MARINA },
  ],
  goodbye: [
    { text: "Tight lines out there!", when: MARINA },
    { text: "Catch you on the next tide.", when: MARINA },
    { text: "Save some luck for the rest of us.", when: MARINA },
    { text: "Take care walking back down the dock.", when: MARINA },
    { text: "Good chatting with you.", when: MARINA },
    { text: "See you around the marina.", when: MARINA },
    { text: "Hope your next cast hits big.", when: MARINA },
    { text: "Have a smooth rest of your day.", when: MARINA },
    { text: "I'll hold down the rail.", when: MARINA },
    { text: "Bye for now!", when: MARINA },
  ],
};
