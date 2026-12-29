// Handwritten lines for the dancers in a flash mob (game/city/events/flashMob.ts):
// strangers who dropped their bags and joined in. Cheerful, out of breath,
// a little pleased with themselves. Only `idle` is shown so far (the city
// event popup, src/client/ui/panels/CityEventPopup.tsx); the other situations
// are for tappable crowd NPCs later. Read through `pickLine`, never directly.

import type { RoleBank } from "./types.ts";

// Bank for the flash-mobber role.
export const flashMobberBank: RoleBank = {
  "greeting-first": [
    "You made it! Get in the second row, we start on the beat.",
    "Hi! Don't think, just copy me. It's all hips and elbows.",
    "Welcome to the mob. Nobody here knew the steps this morning.",
    "Oh good, one more! We needed someone on the left.",
    "Hey! Drop your bag by the fountain and jump in.",
    "You're just in time. The chorus is the fun part.",
    "New dancer! Nobody will notice if you start a beat late.",
    "Hi there. Yes, this is on purpose. Yes, we're thrilled.",
    "Stand anywhere you like. The whole plaza is the stage.",
    "Hey, you! Arms up on the count of four.",
  ],
  tapped: [
    "Shh, I'm counting! Five, six, seven, eight.",
    "Can't talk, the turn's coming up. Dance with me!",
    "Ask me after the chorus. Right now I'm busy being fabulous.",
    "Yes, I'm in the mob. No, I'm not telling who organized it.",
    "Quick, do the shoulder shimmy with us.",
    "Hi! I learned this from a video in my kitchen last week.",
    "Don't stop now, we're nearly at the big finish.",
    "You can film it, but you can't stand still.",
    "Follow the girl in the yellow jacket. She knows it by heart.",
    "My feet are sore and I've never been happier.",
  ],
  idle: [
    "One, two, three, and spin.",
    "I keep missing the dip after the second chorus.",
    "Everybody's staring. Good. Wave at them.",
    "I'm going to need a long nap after this.",
    "Feel that? The whole plaza is bouncing.",
    "Somebody's grandmother just joined in. Legend.",
    "Smile! Somebody's filming from the balcony.",
    "Left, right, left, clap. Easy.",
    "I forgot every step. I'm just waving my arms now.",
    "This is the best lunch break I've ever had.",
  ],
  goodbye: [
    "That was incredible! Same time next time, whenever that is.",
    "And we vanish. Tell nobody you saw us.",
    "Thanks for dancing! You were great, honestly.",
    "Okay, everyone scatter and act natural.",
    "I'm going back to my sandwich. What a day.",
    "See you at the next one, if we ever find out when it is.",
    "Take a bow! Nobody even saw the choreographer.",
    "My heart is pounding. In a good way.",
    "That's a wrap. Go on, be normal again.",
    "Bye! Keep a little of that rhythm in your pocket.",
  ],
};
