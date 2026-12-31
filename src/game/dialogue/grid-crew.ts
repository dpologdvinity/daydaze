// Handwritten lines for the utility crew working the plaza substation during
// a citywide blackout (game/city/events/blackout.ts): flashlights, thermos coffee,
// and a very long checklist. Only `idle` is shown so far (the city event
// popup); the other situations are for tappable crew NPCs later. Read through
// `pickLine`, never directly.

import type { RoleBank } from "./types.ts";

// Bank for the grid-crew role; CityEventPopup.tsx maps the `blackout` city event to it.
export const gridCrewBank: RoleBank = {
  "greeting-first": [
    "Stay behind the cones, please. Thanks for coming by.",
    "Hi! Got a steady hand? I need someone to hold this flashlight.",
    "Evening! Yes, the whole city's dark. No, it's not just you.",
    "Hello, helper! Grab a vest from the truck.",
    "Hey, careful with the cables. Step over, not on.",
    "Welcome to the substation. It's louder than it looks.",
    "Hi! We could use another pair of hands. And eyes. And a flashlight.",
    "You're here to help? You're my favorite person tonight.",
    "Hello! Don't touch anything that hums.",
    "Oh good, a volunteer. Can you read a dial in the dark?",
  ],
  tapped: [
    "Not now, I'm halfway through a breaker. Hold that thought.",
    "You can ask me anything, as long as it isn't 'how long.'",
    "Lights out? We noticed. Thank you.",
    "I swear this switch was labeled this morning.",
    "Be a pal and shine that over here.",
    "Somebody on the grid pulled too hard. Probably a toaster.",
    "Take a look at this panel. Is it supposed to glow like that?",
    "I've got coffee in the truck if you're cold.",
    "The backup's coming on in stages. Patience, please.",
    "Every light in the city is counting on this wire.",
  ],
  idle: [
    "Reset the second breaker. No, the second one. Left. Your left.",
    "Everything's dark but the emergency lights, flickering like fireflies.",
    "The city sounds different without the neon buzz.",
    "Two more switches and we'll know if it holds.",
    "I like blackouts a little. Everybody looks up at the stars.",
    "Radio says the north side's coming back first.",
    "Hand me the big flashlight. The big one.",
    "Whatever tripped it, it was dramatic.",
    "Don't worry, we've done this a hundred times.",
    "Once the main relay clicks, you'll hear the whole city hum.",
  ],
  goodbye: [
    "Power's coming up! Hear that hum? That's the grid.",
    "Lights! There go the signs, one by one.",
    "That's the last breaker. Great work, everybody.",
    "Thanks for the help. The whole city owes you a lamp.",
    "Go enjoy the glow, you earned it.",
    "Told you we'd get it back. Mostly.",
    "Stand back, big switch coming up.",
    "Everything's lit again. Don't tell the pigeons it was us.",
    "Night shift's over for you. We've got paperwork.",
    "Thanks, friend. Next outage, you're on the crew.",
  ],
};
