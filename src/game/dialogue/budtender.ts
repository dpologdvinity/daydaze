// Handwritten lines for the Green Haze counter hand (Jade). Registered as the
// `budtender` role in index.ts and read through `pickLine`, never directly.
// Every line is tagged to the green-haze room and avoids drug words, so the
// bank stays valid at 13+ (the venue itself is gated by ADULT_OK).

import type { RoleBank } from "./types.ts";

// Condition shared by every line: the Green Haze room only.
const HAZE = { venue: "green-haze" } as const;

/** Bank for the budtender role: counter chatter about plants, light and calm. */
export const budtenderBank: RoleBank = {
  "greeting-first": [
    { text: "Welcome to Green Haze. Shoes on, shoulders down.", when: HAZE },
    { text: "Hi there! First time? Take the comfy couch.", when: HAZE },
    { text: "Come on in, the grow lights are in a good mood.", when: HAZE },
    { text: "Hey, welcome. Ask me anything about the counter.", when: HAZE },
    {
      text: "Hi! Breathe in, it smells like a greenhouse in here.",
      when: HAZE,
    },
    { text: "Welcome in. No rush, nobody here is in a hurry.", when: HAZE },
    { text: "Hello! I'm Jade. Browse, wander, sit, all fine.", when: HAZE },
    { text: "Hey, friend. The slat wall is the best seat view.", when: HAZE },
    { text: "Glad you found us. Grab a seat and settle.", when: HAZE },
    {
      text: "Welcome! Everything on the shelf is labeled, promise.",
      when: HAZE,
    },
  ],
  tapped: [
    { text: "Need something from the counter? I've got you.", when: HAZE },
    { text: "Yes? I'm just watering the little ones.", when: HAZE },
    { text: "Hey, want a tour of the shelf?", when: HAZE },
    { text: "Take your time, I'm happy to explain any label.", when: HAZE },
    { text: "Ooh, you caught me wiping the jars. What's up?", when: HAZE },
    { text: "Looking for something mellow or something lively?", when: HAZE },
    { text: "Ask away. Slow questions are my favorite.", when: HAZE },
    { text: "I can point you to the sunniest corner of the room.", when: HAZE },
    { text: "Hi again! The couch by the window is open.", when: HAZE },
    { text: "Tell me your mood and I'll find the right shelf.", when: HAZE },
  ],
  idle: [
    { text: "The plant by the door grew an inch this week.", when: HAZE },
    { text: "I love how the lights make everything glow green.", when: HAZE },
    { text: "Quiet afternoons are for rearranging the shelf.", when: HAZE },
    { text: "Somebody left a mug on the wood shelf again.", when: HAZE },
    { text: "The slat wall took forever to oil. Worth it.", when: HAZE },
    { text: "I could listen to this playlist all day.", when: HAZE },
    { text: "Trimming leaves is the most relaxing chore.", when: HAZE },
    { text: "The couch cushions need fluffing. Again.", when: HAZE },
    { text: "Regulars always know which seat is the best.", when: HAZE },
    { text: "A little incense, a little hum. Perfect shift.", when: HAZE },
  ],
  goodbye: [
    { text: "Take care out there. Come back soon!", when: HAZE },
    { text: "See you next time, friend.", when: HAZE },
    { text: "Thanks for stopping by Green Haze.", when: HAZE },
    { text: "Go easy and drink some water.", when: HAZE },
    { text: "Bye! The couch will miss you.", when: HAZE },
    { text: "Safe trip home. Wave at the plants on the way out.", when: HAZE },
    { text: "Come by whenever the city gets loud.", when: HAZE },
    { text: "Catch you later. Stay mellow.", when: HAZE },
    { text: "Thank you! Your seat stays warm.", when: HAZE },
    { text: "Take it slow, and see you soon.", when: HAZE },
  ],
};
