// Handwritten lines for the coat-check attendant, keyed by situation; outfit
// reactions and tips dominate. Venue-tagged entries are for Pulse and the
// Catwalk. Registered as the `coat-check` role in index.ts. Read through
// `pickLine`, never directly.

import type { RoleBank } from "./types.ts";

// Bank for the coat-check role. `runway-theme` lines (Catwalk only) all use the
// {theme} placeholder, filled from the week's theme label in the dialogue
// context, so the weekly Catwalk theme is always named.
export const coatCheckBank: RoleBank = {
  "greeting-first": [
    // Pulse: the main dance club on Nightlife Row
    {
      text: "Pulse coat check, {name}. Hand it over, the hangers here glow in the dark.",
      when: { venue: "pulse" },
    },
    {
      text: "Welcome to Pulse! Coat check is by the door, and I'll find you a hook.",
      when: { venue: "pulse" },
    },
    {
      text: "Jacket off, glitter on. Coat check at Pulse is free, babe.",
      when: { venue: "pulse" },
    },
    {
      text: "Hi! Pulse coats go on these hangers, and your ticket goes in your pocket.",
      when: { venue: "pulse" },
    },
    {
      text: "Coat check here, friend. The dance floor's bright, so leave the heavy stuff with me.",
      when: { venue: "pulse" },
    },
    {
      text: "Welcome in. I'll tag your coat so it doesn't get lost in the sparkle pile.",
      when: { venue: "pulse" },
    },
    {
      text: "New face at Pulse? Pop your jacket here and get on the floor.",
      when: { venue: "pulse" },
    },
    {
      text: "Hand me the coat, I'll keep it warm and safe until you're sweaty and happy.",
      when: { venue: "pulse" },
    },
    {
      text: "Hey! Coat check is free and we have hooks for days. Anything else to leave here?",
      when: { venue: "pulse" },
    },
    {
      text: "Welcome to Pulse. Ticket number's on the tag. Don't lose it or I'll be sad.",
      when: { venue: "pulse" },
    },
    {
      text: "Hi, dancer. Your coat is going somewhere cozy while you go glow on the floor.",
      when: { venue: "pulse" },
    },
    "Hi! Hand me the coat, I'll keep it safe and warm.",
    "Coat check is free. Ticket's right here, don't lose it.",
    "Welcome in! Anything you want to leave behind? I'll hold it.",
    "Hey, new face. Let me take that jacket before you dance.",
    "Hola! Coats on the left, sparkle goes in the bag.",
    "Let's get your coat off, babe. The floor's already calling.",
    "Welcome. I've got the best hooks in the building.",
    "First time? Ticket number's on the tag. Easy.",
    "Hi! Give me your jacket and go find your people.",
    "Welcome in, friend. Your coat's in good hands.",
    {
      text: "Nightlife Row coat check, {name}. Hand it over, I've got you.",
      when: { neighborhood: "nightlife-row" },
    },
  ],
  tapped: [
    "Yes? Need your coat or just saying hi?",
    "Ticket, please, or just a friendly hello. Either works.",
    "Hi! One sec, I'm finding a hanger.",
    "What's up? Want to check something in?",
    "Tap again and I'll put your jacket on a hanger with a bow.",
    "Need a bag? Got a whole rack of them.",
    "Hey! Ask me anything, I know where everything is.",
    "Hi there, what can I do for you?",
    "Oh, you rang the bell. Great, let's do it.",
    "I'm the one with all the coats. What do you need?",
    "Want your jacket back or just making conversation? Both are fine.",
  ],
  idle: [
    "Coats are piling up like it's winter in here.",
    "I've got forty jackets and I know every single one.",
    "The hangers are singing tonight. Okay, that's me.",
    "Lowkey my favorite part is seeing everybody's outfit before they dance.",
    "Quiet moment at the rack, just me and forty pockets.",
    "Someone left a glitter-covered scarf. I'll keep it for them.",
    "I'm counting tickets, don't mind my lips moving.",
    "Okay, who keeps putting their sunglasses in their coat? Careful, friends.",
    "I love this little corner. It's the calmest spot in the club.",
    "Ay, the bass makes the hangers swing. Dance, hanger, dance.",
    "Fun fact, I know who came in with the best jackets tonight.",
  ],
  goodbye: [
    "Here's your coat, babe. Take care getting home!",
    "Bye! Don't forget your ticket next time.",
    "Night! Your jacket's warm and ready for the walk home.",
    "Ingat, okay? Button up, it's cold out there.",
    "Take care! Come back and I'll hang your coat again.",
    "Adios, friend. Have a safe ride home.",
    "Good night! Hope you had a great time tonight.",
    "Bye, gorgeous. Here's your coat and your good vibes.",
    "See you next time! I'll remember that fit.",
    "Night, dancer. Keep your head up on the way out.",
    "Cuídate! You were the best customer on my rack tonight.",
  ],
  "greeting-returning": [
    "Oh, you're back! Your coat's been waiting for you.",
    "Look who's back! Hand me the ticket, friend.",
    "It's been a while! Your coat still smells like the party.",
    "Hey, I remember you! Let me find your jacket.",
    "Welcome back, stranger. Did you miss the coat check?",
    "Long time! I kept your hanger for you, promise.",
    "Hi again! Your jacket is safe and sound, I checked.",
    "Back for the night? Good, I've missed your smile.",
    "You're back! I've been telling everybody about your fit.",
    "Ay, long time no see. Let's get you dancing.",
    "Welcome home. Coat check remembers you, babe.",
  ],
  "outfit-glam": [
    "That glam jacket needs a special hanger. Gorgeous.",
    "Sequins on a coat? Don't worry, I'll treat it like jewelry.",
    "This fit is serious. I'm giving it a VIP spot on the rack.",
    "Glam coat, glam person. I'll guard it with my life.",
    "Okay, that jacket is a whole statement. Hang it proudly.",
    "I'm taking extra care of this fit. It's too pretty to wrinkle.",
    "Look at you, all shimmer and no shame. I like it.",
    "The glam is strong with this one. Let me hang it nicely.",
    "That outfit needs its own spotlight. I'll find you a good hook.",
    "Ay, the coat matches the vibe. Go dance in it.",
    "Gorgeous look, and you'll get it back the same way.",
  ],
  "outfit-new-item": [
    "Ooh, a brand-new jacket! Let me give it the best hook.",
    "New coat, new energy. I'll keep it looking fresh.",
    "Your new piece is so cute. Tell me where you got it.",
    "That new jacket is a whole mood. Don't lose the ticket.",
    "Fresh outfit alert! I'll put it on the nicest hanger.",
    "New item and I already love it. Go show it off.",
    "You're rocking something new, and I'm impressed.",
    "That's a first-night jacket, so I'll keep it extra safe.",
    "Love the new look! It's perfect for the dance floor.",
    "Brand-new fit checked in. Let me take care of it.",
    "Okay, the new piece is giving. Enjoy your night.",
  ],
  "outfit-matching": [
    "Y'all matching jackets? Two tickets, one happy coat check.",
    "Matching coats, matching smiles. I'll hang them side by side.",
    "Twins at coat check! Here's your pair, partners.",
    "Matching fits check in together. I'm so into it.",
    "You two coordinated your coats? Adorable. I'll keep them close.",
    "Partners in style, here's your pair of jackets.",
    "Matching outfits? I'll hang them together so they feel loved.",
    "Coordinated and cute. Two tickets, one hook. Done.",
    "Matching jackets, matching vibes. Go dance, you two.",
    "Y'all dressed as a team tonight. Respect.",
    "Matching look, matching hearts. I'll keep them snug.",
  ],
  "state-drunk": [
    "Hey, slow down. Let me hang on to your jacket and get you water.",
    "Okay, you look a little wobbly. Sit here and sip some water.",
    "I'll hold your coat, you hold the water. Deal?",
    "Let me get you a glass of water and a seat, babe.",
    "No need to rush out. Grab some water and wait for your friend.",
    "Your ticket's safe with me. Now go sit and hydrate.",
    "Hey, you're doing great, but let's get you water and a cab.",
    "I'll call your friend to come get you. Okay?",
    "Here's your jacket, but first, water. Promise?",
    "Careful on the stairs, sweetheart. Let me help you to the bench.",
    "Proud of you for listening. Now let's get you home safe.",
  ],
  "action-tipping": [
    "Oh, you didn't have to! Thank you, babe, that's so sweet.",
    "A tip? Gracias! My coat check just got a little richer.",
    "Look at you tipping. Thank you, love, I appreciate it.",
    "Generous and kind, that's a great combo. Thanks!",
    "The tip jar says thank you, and so do I.",
    "Salamat! I'll keep your coat extra nice next time.",
    "Thanks, that goes straight to my bus fare and my snack fund.",
    "Ay, you're too kind. Thank you, friend.",
    "Big tipper energy. I'll remember you on your next visit.",
    "Thanks! Your coat has the best hook in the room now.",
    "Money in the jar, smile on my face. Good trade.",
  ],
  evening: [
    "Evening coats are heavy, so I'm glad you came in early.",
    "It's cool out tonight, so let me take that jacket.",
    "Early crowd, I love it. Let's hang up your layers.",
    "Evening, babe. Coat's off, time to dance.",
    "Dinner out? Good. Let me take the jacket and you can relax.",
    "Sun's down, so the coats are coming in. Hand it over.",
    "First hour's always busy, but I've got room for you.",
    "Hi, evening friend! Let's get that coat on a hanger.",
    "The best coats come in early. Yours looks amazing.",
    "Evening's the good time to check in a jacket. Welcome.",
    {
      text: "Evening, {name}. Coat check is open, no rush.",
      when: { time: ["evening"] },
    },
  ],
  weather: [
    "It's raining out there, so your coat is extra welcome in here.",
    "Snowy night, huh? Let me hang that jacket by the heater.",
    "Windy outside, I'll keep your coat safe from the gusts.",
    "Hot night, so you might not even need this coat. Want to check it?",
    "Chilly out, so it's coat-check weather for sure.",
    "Drizzle out, coats in, everybody dry. Come on in.",
    "Cold night, warm room. Let me hang that coat up.",
    "Thunder outside, but your coat's safe with me.",
    "Weather's a little crazy, so coat check is the best place to be.",
    "Humid out, so maybe just keep the jacket light.",
    "Rainy night, cozy coats. Hand it over and dance.",
  ],
  // The Catwalk's weekly theme: every line names it ({theme}), so a greeting
  // always does. Sloane (the Catwalk attendant) greets with these and taps
  // draw from them.
  "runway-theme": [
    {
      text: "Welcome to the Catwalk, {name}. This week's theme is {theme}, so wear it like you mean it.",
      when: { venue: "catwalk" },
    },
    {
      text: "{theme} week, {name}! I'll mind your coat, you go mind the runway.",
      when: { venue: "catwalk" },
    },
    {
      text: "Doors open, cameras ready. The theme is {theme}, and the judges notice who actually dressed for it.",
      when: { venue: "catwalk" },
    },
    {
      text: "Peek at the card by the runway, {name}: it reads how well your outfit fits {theme}. No pressure. A little pressure.",
      when: { venue: "catwalk" },
    },
    {
      text: "Change your mind about the outfit? There's a mirror right over there. {theme} deserves your best look.",
      when: { venue: "catwalk" },
    },
    {
      text: "Every walker gets the same runway and the same lights. For {theme}, what you wear is the only difference, {name}.",
      when: { venue: "catwalk" },
    },
    {
      text: "Don't stare at the judges. For {theme}, eyes up, shoulders back, and let the outfit do the talking.",
      when: { venue: "catwalk" },
    },
    {
      text: "The photographers love a good {theme} pose at the end of the runway. Hold it a beat longer than feels comfortable.",
      when: { venue: "catwalk" },
    },
    {
      text: "Thrifted, borrowed or brand new, I don't care where it came from. I care that it says {theme}, {name}.",
      when: { venue: "catwalk" },
    },
    {
      text: "Nervous is normal. I've watched people walk the {theme} runway shaking and walk off glowing.",
      when: { venue: "catwalk" },
    },
    {
      text: "Match {theme} with one hero piece and keep the rest simple. That's the whole secret, {name}.",
      when: { venue: "catwalk" },
    },
    {
      text: "Go on, {name}. The crowd votes on {theme}, the judges score, and I hold your coat. You can't lose.",
      when: { venue: "catwalk" },
    },
  ],
};
