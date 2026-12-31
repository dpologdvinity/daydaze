// Handwritten lines for door bouncers at the clubs and bars, keyed by
// situation. Venue-tagged entries cover the Violet Hour, Pulse, the Velvet
// Room and Orbit 9 (spread in from orbit.ts); untagged lines work at any door.
// Registered as the `bouncer` role in index.ts. Read through `pickLine`, never
// directly.

import type { RoleBank } from "./types.ts";
import { orbitBouncer } from "./orbit.ts";

// Bank for the bouncer role. `action-leaving-without-paying` is the walk-out
// warning (the tab is still open); venue sections are marked inline.
export const bouncerBank: RoleBank = {
  "greeting-first": [
    // The Violet Hour: the sapphic bar on Nightlife Row
    {
      text: "Welcome to the Violet Hour, {name}. Violet light on, door open, you're in the right place.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Come on in to the Violet Hour. Everyone's welcome, and the pool table's free for the first game.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Hi, love. Sunset flag's up, door's open, the Violet Hour is glad you came.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Welcome in! The regulars' corner has a seat, and it's a good one.",
      when: { venue: "violet-hour" },
    },
    {
      text: "The Violet Hour is open to anyone who's kind. Looks like that's you.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Hey! Come in out of the street. The neon's warm and the pool table's ready.",
      when: { venue: "violet-hour" },
    },
    {
      text: "The Violet Hour is glad you walked in. Door's open, go on in.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Welcome! Tonight the violet light is perfect for you. Find a seat and relax.",
      when: { venue: "violet-hour" },
    },
    {
      text: "In you come. Everybody gets a warm welcome here, promise.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Pool table's free, the music's soft, and the door's wide open. Welcome, friend.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Hi! I'm the one who checks the list, and you're definitely on mine.",
      when: { venue: "violet-hour" },
    },
    // Pulse: the main dance club on Nightlife Row
    {
      text: "Pulse is open, {name}. The floor lights up the second you step in. Go on.",
      when: { venue: "pulse" },
    },
    {
      text: "Welcome to Pulse. Coats go to the check, hearts go on the dance floor.",
      when: { venue: "pulse" },
    },
    {
      text: "Door's open at Pulse. Keep the glow, leave the bad mood at the rope.",
      when: { venue: "pulse" },
    },
    {
      text: "Name on the list or a big smile at the door? Either gets you into Pulse tonight.",
      when: { venue: "pulse" },
    },
    {
      text: "Step inside Pulse, the LED floor is already changing colors for you.",
      when: { venue: "pulse" },
    },
    {
      text: "Pulse on a night like this? Good call. Drinks at the bar, dancing everywhere else.",
      when: { venue: "pulse" },
    },
    {
      text: "First Pulse night? Watch the stairs, they glow, and so will you.",
      when: { venue: "pulse" },
    },
    {
      text: "Walk in, wave at the DJ, and find the brightest spot on the floor. That's Pulse.",
      when: { venue: "pulse" },
    },
    {
      text: "Pulse doesn't do slow entrances. Skip the staring and get in there.",
      when: { venue: "pulse" },
    },
    {
      text: "Welcome in. The bass is loud, the lights are louder, and the staff is friendly.",
      when: { venue: "pulse" },
    },
    {
      text: "I'm the one at the Pulse door. Smile, say hi, then go turn the room up.",
      when: { venue: "pulse" },
    },
    {
      text: "Evening. Name on the list, or are you here to vibe?",
      when: { time: ["evening", "late-night"] },
    },
    "Nod's yours, go on in. Coats are free at the check.",
    "Hey, first time? Stay close to the bar and you'll be fine.",
    "Welcome in. Keep the energy up and we'll get along great.",
    "Buenas noches. Show me that smile and you're in.",
    "Look at you, new face! Go have a good time.",
    "Hi there. I'm the one with the clipboard, don't be scared of me.",
    "Door's open, friend. The dance floor's calling your name.",
    "Right this way. Keep your hands to yourself and we're golden.",
    "Welcome to the club. Real talk, the music's better than the line outside.",
    {
      text: "Nightlife Row, {name}. Go in, the room's warm.",
      when: { neighborhood: "nightlife-row" },
    },
    ...orbitBouncer["greeting-first"],
  ],
  tapped: [
    // The Violet Hour: the sapphic bar on Nightlife Row
    {
      text: "Yes, love? I'm at the door of the Violet Hour, and I'm listening.",
      when: { venue: "violet-hour" },
    },
    {
      text: "You need the pool table, the bar, or a seat in the corner? Tell me which.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Hi! Whatever it is, the Violet Hour is glad you asked. What's up?",
      when: { venue: "violet-hour" },
    },
    {
      text: "Okay, you got my attention. Sunset flag's behind me, I'm all yours for a minute.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Need a seat in the regulars' corner? I'll point you right to it.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Happy to help. Ask me anything that doesn't involve a line-cutting plan.",
      when: { venue: "violet-hour" },
    },
    {
      text: "You tapped the door. Respect. What can I do for you?",
      when: { venue: "violet-hour" },
    },
    {
      text: "Pool shark or first timer? Either way, you're welcome here. Talk to me.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Hi, sweetheart. I've got a sign-up sheet and a soft spot for good questions.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Looking for the restroom or a little advice? I've got both, pick one.",
      when: { venue: "violet-hour" },
    },
    {
      text: "Whatever you need, love, I'm listening. The violet light looks good on you.",
      when: { venue: "violet-hour" },
    },
    // Pulse: the main dance club on Nightlife Row
    {
      text: "Pulse door's right here, babe. What do you need, one minute of my time?",
      when: { venue: "pulse" },
    },
    {
      text: "Yep, I'm the big voice at the door. Talk to me, I can hear you over the bass.",
      when: { venue: "pulse" },
    },
    {
      text: "Need the coat check or the bar? Tell me which glowing thing you're after.",
      when: { venue: "pulse" },
    },
    {
      text: "You got my attention, and the LED floor's got everybody else's. What's up?",
      when: { venue: "pulse" },
    },
    {
      text: "I'm holding the rope and the rhythm. Quick question or quick hello?",
      when: { venue: "pulse" },
    },
    {
      text: "Want in faster? Be nice to the people in line, then ask me again.",
      when: { venue: "pulse" },
    },
    {
      text: "You tapped the bouncer. Brave move. What's the question, friend?",
      when: { venue: "pulse" },
    },
    {
      text: "One hand on the door, one on the clipboard. Speak up, I'm listening.",
      when: { venue: "pulse" },
    },
    {
      text: "Pulse rules: be kind, dance hard, and don't climb the speakers. Got a question?",
      when: { venue: "pulse" },
    },
    {
      text: "Hi! Yes, the bouncer is listening. Keep it fun and keep it short.",
      when: { venue: "pulse" },
    },
    {
      text: "Okay, cute, you need something from the door? Lay it on me.",
      when: { venue: "pulse" },
    },
    "Yeah? I'm listening, but make it quick.",
    "Hey, I'm working. Need something, or are you just saying hi?",
    "Eyes up here, babe. What's up?",
    "Okay, you got my attention. Talk to me.",
    "The line's that way, but you can ask me anything.",
    "Need the bathroom, the bar, or the exit? Pick one.",
    "You're blocking the velvet rope. Just kidding, what's up?",
    "Bien, what do you need?",
    "I'm the friendly one. Pinky promise. What's the question?",
    "Something I can help with, or just testing my reflexes?",
    "Hey, sweetie, I'm all ears for two seconds.",
    ...orbitBouncer.tapped,
  ],
  idle: [
    "The line's long tonight. Y'all are the best kind of patient.",
    "Checking IDs makes me feel like a very tired librarian.",
    "Shoulders loose, eyes sharp. That's the whole job.",
    "The bass is shaking my clipboard. It's a good night.",
    "I'm not scary. I just have a very loud whistle.",
    "Someone out there is doing a dance I need to learn.",
    "If you see my coat, tell it I miss it.",
    "Lowkey I love the people watching from this spot.",
    "Cold drink and a stool later, I promise. Shift's long.",
    "Every single person in line is somebody's favorite. Just saying.",
    "Hay mucho ruido, and I'm loving every minute of it.",
  ],
  goodbye: [
    "Take care out there, and get home safe.",
    "Bye! Text your friends you made it.",
    "Ingat, okay? Hold on to your phone.",
    "Night, friend. Come back and I'll wave you right in.",
    "Cuídate, gorgeous. See you next weekend.",
    "Have a safe ride home. The taxis are right out front.",
    "Thanks for coming out. You were a great crowd tonight.",
    "Adios! Keep that good energy going.",
    "Good night, babe. Drink some water when you get home.",
    "Peace out, and tell your friends the door's always open.",
    "Bye, you made my shift better. Go home happy.",
  ],
  "greeting-regular": [
    "Look who's back! Door's yours, you know the drill.",
    "Hey, regular, I saved you the spot by the rail.",
    "Good to see you, {name}. Same as always, go on in.",
    "The usual crowd's here and you're the first face I wanted to see.",
    "Oh, you again? I'm so glad you came back.",
    "Welcome home. The bouncer's cheering for you tonight.",
    "You don't even need to show me, just walk in and be fabulous.",
    "Hey, you're on my good list. Go, have fun.",
    "Look at this regular, always on time. Respect.",
    "Hi again! I see you, I'm proud of you.",
    "The room's been asking about you. Go say hi.",
  ],
  evening: [
    "Evening crowd's rolling in. Dress code's just vibes.",
    "Early night, nice and easy. Walk on in.",
    "Dinner was good? Then the night's yours now.",
    "Sunset just ended and the party's just starting.",
    "Golden hour's over, neon hour's here. Welcome.",
    "Early bird gets the front spot. You're in.",
    "Hi, evening friend. Grab a drink and find your people.",
    "Real nice night for a dance, don't you think?",
    "Warm out, cool in here. You're gonna love it.",
    "Hey, the good spots fill up after eight. Hurry in.",
    "The DJ's warming up. Perfect timing, friend.",
    {
      text: "Evening, {name}. Door's open, go find a good spot.",
      when: { time: ["evening"] },
    },
  ],
  "late-night": [
    "Late-night crowd, my favorite kind. Keep it classy.",
    "It's past two. Take a water break, then dance some more.",
    "Last hour of the night, let's make it a good one.",
    "Night owls get the best music. You made it.",
    "Two more hours and then the city sleeps. Enjoy it.",
    "Nothing but good energy this late. Welcome in.",
    "The after-hours crowd is strong tonight, keep it chill.",
    "Hey, it's late, so be safe and watch your step.",
    "Last call's close. Grab your drink and head to the floor.",
    "Late nights get loud, but you're doing great.",
    "Okay, final sweep at three. Still looking good, friend.",
    {
      text: "Late night at the Velvet Room, keep it classy and we're good.",
      when: { venue: "velvet-room" },
    },
  ],
  "outfit-glam": [
    "Yes, the sparkle's approved. Walk in like you own it.",
    "That fit's dangerous. I'll let you pass, but behave.",
    "Okay, the whole outfit is a permission slip. You're in.",
    "Look at you, glam on a Tuesday. Respect.",
    "The clipboard can't keep up with this outfit. Go on in.",
    "Lipstick and a jacket like that? Walk right in, gorgeous.",
    "You match your own confidence, and that's the real dress code.",
    "That look just got you a free pass. Enjoy.",
    "Glitter approved, dance approved, you're approved.",
    "Gorgeous fit, gorgeous energy. Go have your night.",
    "I'd tell you to stop being so fabulous, but I'd be lying.",
  ],
  "outfit-matching": [
    "Oh, y'all match! Twins get in free, I make the rules.",
    "Matching fits and matching grins. Go on in, partners.",
    "You two coordinated? I love to see it. Go on.",
    "Matching jackets at the door, that's the cutest thing all night.",
    "Okay, you're a matching set and I'm a fan. In you go.",
    "Coordinated and cute. The room is lucky to have you two.",
    "Twin energy at my door, I'm obsessed. Walk in together.",
    "You two dressed up together? Gorgeous. Go find a dance floor.",
    "Matching looks, matching vibes. The table's yours.",
    "Partners in style, come on in. Stay close together.",
    "Y'all made a whole theme out of it. I respect that.",
  ],
  "state-drunk": [
    "Hey, slow down a little, okay? Water's at the bar.",
    "You good? Let's get you some water and a seat.",
    "Okay, I'm calling your friend. Where'd they go?",
    "No more drinks for you tonight, babe. Sit and hydrate.",
    "Whoa, easy there. Let me help you to the bench.",
    "You're having a great time, and I want you to get home safe.",
    "Lean on your friends, not the wall. Come on, water first.",
    "I'll call you a cab, promise. Just breathe for a minute.",
    "Hey, let's keep the fun going, so please sip some water now.",
    "Your head okay? Sit down with me and tell me where you live.",
    "Proud of you for taking a break. Let's get you home soon.",
  ],
  "action-leaving-without-paying": [
    "Hey, you forgot to settle your tab. Come back and pay up?",
    "Sorry, babe, the bar needs that tab closed before you go.",
    "Hold on, that drink's not on the house. Let's sort it out.",
    "I'm gonna need you to settle up with the bartender first.",
    "Ay, you're walking out without paying? Let's fix that.",
    "No hard feelings, but the tab's still open. Come on back.",
    "Heads up, you missed the bill. The bartender's right there.",
    "Easy mistake, happens to everyone. Just go pay up, okay?",
    "Did you forget your wallet or your manners? Either way, pay up.",
    "Let's do this the easy way. Settle the tab, then you're free to go.",
    "Hey, I'm not letting you out until that bill's paid. Sorry, friend.",
  ],
  "event-pride-night": [
    "Happy pride night! Rainbows, sparkles, and no bad vibes allowed.",
    "Pride night is in full swing. Welcome, love, you're in the right place.",
    "Look at all these flags! Go be loud and proud tonight.",
    "Pride crowd, you're my favorite crowd. Walk on in.",
    "Pride night has the best energy. Come dance, babe.",
    "Lesbian sunset flag on the wall, that's my kind of welcome.",
    "Pride night, so tonight everybody's invited. Go on, go.",
    "Everybody's safe in here tonight. Enjoy, love, and be kind.",
    "Pride night means extra sparkle at my door. Go show it off.",
    "Welcome to pride night, the only rule is have fun.",
    "Rainbow everything and happy faces. Have a blast tonight.",
  ],
};
