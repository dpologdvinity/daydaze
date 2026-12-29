// Handwritten lines for the people sheltering from a thunderstorm in Downtown
// Plaza (game/city/weather/storm.ts): umbrellas turned inside out, soaked sleeves,
// everybody counting the seconds between flash and thunder. Only `idle` is
// shown so far (the city event popup); the other situations are for tappable
// crowd NPCs later. Read through `pickLine`, never directly.

import type { RoleBank } from "./types.ts";

// Bank for the storm-watcher role; CityEventPopup.tsx maps the `storm` city event to it.
export const stormWatcherBank: RoleBank = {
  "greeting-first": [
    "Quick, get under the cover! You're wringing wet already.",
    "Hi! Squeeze in, there's room by the pillar.",
    "Wild out there, huh? Welcome to the dry corner.",
    "Hey, you made it. I thought the wind took you.",
    "Over here! This spot's got the only roof that doesn't drip.",
    "Hello! Don't mind the puddle, it's mostly mine.",
    "Oh good, company. I was talking to a pigeon.",
    "Hi! Hold the umbrella a second, mine just folded in half.",
    "Come in, come in. Everybody's friends in a thunderstorm.",
    "Hey! First storm of the season? It's a big one.",
  ],
  tapped: [
    "Careful, you're shaking water all over me!",
    "Did you hear that one? The windows rattled.",
    "I'm fine, I'm fine. I just don't love the loud part.",
    "Can you see the lightning from there? It's in the clouds, not the ground.",
    "My phone says ten minutes. My phone is a liar.",
    "Don't stand by the lamppost, it's not worth it.",
    "I left my jacket at home. Smart, right? Right?",
    "You count too? One, two, three... there it is.",
    "My hair's a lost cause, so I've stopped caring.",
    "Honestly, I like it. Just not the wet socks.",
  ],
  idle: [
    "The fountain doesn't even look different. It's just all fountain now.",
    "Every flash lights up the whole plaza like a camera going off.",
    "I counted four seconds to the thunder. That's close.",
    "Somebody's umbrella just cartwheeled across the square.",
    "The rain's coming sideways. How is it coming sideways?",
    "I love how the streets shine afterward. Worth the soak.",
    "Every storm, the same man sprints past holding a newspaper over his head.",
    "Listen to that. The whole city's drumming.",
    "The pigeons have all vanished. They know something.",
    "It'll blow over. They always do. Eventually.",
  ],
  goodbye: [
    "It's easing up! Dash for it!",
    "Stay dry out there. Well, drier.",
    "Thanks for sharing the roof. See you after the storm.",
    "The clouds are thinning, look at that.",
    "Okay, I'm braving it. Wish me luck and good socks.",
    "That's the last thunder, I think. Maybe.",
    "Bye! Splash in a puddle for me.",
    "Nice riding it out with you.",
    "I'm heading home to a towel and a very large mug.",
    "See you next storm. Bring a better umbrella.",
  ],
};
