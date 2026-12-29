// Handwritten lines for the fans crowding round a celebrity sighting
// (game/city/events/celebrity.ts): starstruck, squeaky, phone held high. The star
// is never named, so nobody real is impersonated. Only `idle` is shown so far
// (the city event popup); the other situations are for tappable crowd NPCs
// later. Read through `pickLine`,
// never directly.

import type { RoleBank } from "./types.ts";

// Bank for the fan role; CityEventPopup.tsx maps the `celebrity` city event to it.
export const fanBank: RoleBank = {
  "greeting-first": [
    "Oh my gosh, did you see who's here? Look, by the fountain!",
    "Hi! Quick, get in close, she's about to wave.",
    "You're here for her too? I ran all the way from the arcade.",
    "Psst. Don't make eye contact, you'll lose your mind.",
    "Hey! Is that really her? It is. It's really her.",
    "Hi! Squeeze in, there's room by the lamppost.",
    "Welcome to the crowd. Please scream responsibly.",
    "Oh, you heard too? Somebody posted it five minutes ago.",
    "Hello! Hold my phone? No, I'm kidding. Maybe.",
    "Hi! I've waited my entire life for this stroll.",
  ],
  tapped: [
    "Sorry, you're blocking my shot!",
    "She looked at me. Did you see? She looked right at me.",
    "I'm not shaking. You're shaking.",
    "Do you think she'd sign my sleeve?",
    "I'm going to say something cool. Any second now.",
    "Can you see her over the crowd? Describe everything.",
    "I have a whole speech ready and I forgot all of it.",
    "Okay, I'm calm. I am extremely calm.",
    "Be honest, is my hair okay? She might look over.",
    "Don't tell my friends. They'll be so jealous.",
  ],
  idle: [
    "Everybody's holding their phones up like tiny lanterns.",
    "Is she coming this way? She's coming this way!",
    "I'm taking a hundred photos and all of them are blurry.",
    "Somebody shouted her name and she turned around.",
    "I wore my lucky jacket today. Lucky me.",
    "The crowd keeps growing. Where do you all come from?",
    "I'd never survive a real stakeout.",
    "She laughs exactly like she does on screen.",
    "My cheeks hurt from grinning.",
    "Wave, wave, wave. Okay, she waved back at someone.",
  ],
  goodbye: [
    "She's leaving! Bye! We love you!",
    "Best day ever, I mean it. Ever.",
    "I'm going to tell this story for years.",
    "Okay, breathe. Everybody breathe.",
    "Did anyone get a photo that isn't just her elbow?",
    "See you in the next crowd. Wear comfy shoes.",
    "Thanks for saving my spot. You're a hero.",
    "That's it, the day is made. Everything else is bonus.",
    "I need to sit down. Somebody hold my snack.",
    "Bye, star! Come back to the plaza anytime!",
  ],
};
