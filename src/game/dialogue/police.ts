// Handwritten lines for police officers: greetings, skipped bills, shoplifting
// arrests, jail release and the Precinct desk sergeant (`when: { venue: "precinct" }`).
// Registered as the `police` role in index.ts. Read through `pickLine`, never
// directly.

import type { RoleBank } from "./types.ts";

// Bank for the police role. Untagged lines are street patrol talk; lines tagged
// `precinct` belong to the cop-career desk (patrol calls, thank-yous, ranks).
// The `action-leaving-without-paying`, `state-caught-shoplifting` and
// `state-released-from-jail` lines are playful and never harsh.
export const policeBank: RoleBank = {
  "greeting-first": [
    {
      text: "Afternoon! Officer on duty. Nothing to worry about, unless you're doing something fun.",
      when: { time: ["afternoon"] },
    },
    "Hi there, friend. Mind if I ask a couple of questions? Just routine, very cozy.",
    {
      text: "Good evening! The street's quiet, which is how I like it. Keep it that way.",
      when: { time: ["evening"] },
    },
    "Hey! Friendly neighborhood officer here. Please don't make me use my whistle.",
    "Hello, {name}. We got a report about a suspicious bag. Is it yours, or a snack?",
    {
      text: "Morning! Stay on the sidewalk and we'll be best friends, I promise.",
      when: { time: ["morning"] },
    },
    "Ooh, a stop! Okay, you look harmless. Mostly harmless. Hi!",
    "Officer here. The bike lane is for bikes, not for dancing. Just so we're clear.",
    "Hey hey! Do you know where the bus stop is? I'm asking for a friend who is lost.",
    {
      text: "Evening! Sorry to bother you. The street lamp is broken and that's our business.",
      when: { time: ["evening"] },
    },
    "Hi there! Officer, at your service. The coffee shop is closed, unfortunately.",
    "Hello! I'm doing a sidewalk check. You're passing it. Well done.",
    {
      text: "Welcome to the Precinct, {name}! Grab a badge from the tray and a clipboard from the hook.",
      when: { venue: "precinct" },
    },
    {
      text: "Morning, rookie! The calls are stacking up, and the coffee is only slightly burnt.",
      when: { venue: "precinct", time: ["morning"] },
    },
    {
      text: "There you are. Tonight's patrol is quiet, and I mean quiet in a suspicious, pigeon way.",
      when: { venue: "precinct" },
    },
    {
      text: "Good to see you, {name}. Warn when it's small, ticket when it's rule-breaking, help when someone's stuck.",
      when: { venue: "precinct" },
    },
    {
      text: "Hi! Sign in at the desk. The pen is chained down because it keeps walking off.",
      when: { venue: "precinct" },
    },
    {
      text: "Officer on the desk! Ready for a shift? Eight calls, no sirens, plenty of sidewalk.",
      when: { venue: "precinct" },
    },
    {
      text: "Come on in. The radio is chatty today and the donut box is, sadly, empty.",
      when: { venue: "precinct" },
    },
    {
      text: "Hey, {name}! New shift, same city. Let's keep it kind and keep it moving.",
      when: { venue: "precinct" },
    },
    {
      text: "Welcome back. The chief says the more thank-yous you earn, the better the cookie.",
      when: { venue: "precinct" },
    },
    {
      text: "Hello! Pick up the call sheet whenever you're ready. Take your time, nobody's chasing anyone.",
      when: { venue: "precinct" },
    },
  ],
  tapped: [
    "Yes? I'm listening, but I'm also keeping an eye on the crosswalk.",
    "Can I help you? Directions, a lost wallet, or a hug? I only do the first two.",
    "Hmm? Make it quick, I'm on patrol and the donut shop is calling.",
    "Stop tapping, I'm not a vending machine. But go on, what's up?",
    "Need something? Tell me, and I'll tell you the nearest pizza place.",
    "You want to report something? Speak up, I've got good ears and bad knees.",
    "Officer on the line. Remind me, did you park in the loading zone?",
    "I can help with directions, lost pets and bad parking. Pick one.",
    "Tapping on the officer? Bold move, {name}. Are we a little bored?",
    "What's the situation? Quick version, please. The long version comes with paperwork.",
    "Oh! Hi. I thought you were the guy with the stolen bike. Carry on.",
    "Ask me away. The street is peaceful, and I'm feeling generous with my time.",
    {
      text: "Need the rules again? Warn the little stuff, ticket the parking, help the lost, walk the little ones home.",
      when: { venue: "precinct" },
    },
    {
      text: "The call sheet is right there, {name}. Read it twice, then decide once.",
      when: { venue: "precinct" },
    },
    {
      text: "Yes? If it's about the radio, it only plays polka after midnight.",
      when: { venue: "precinct" },
    },
    {
      text: "Tip from the desk: a smile costs nothing, and half the city runs on thank-yous.",
      when: { venue: "precinct" },
    },
    {
      text: "Ask away. I've been at this desk long enough to know every meter on Palm Street.",
      when: { venue: "precinct" },
    },
    {
      text: "Stuck on a call? Ask yourself what the person actually needs, then pick the button.",
      when: { venue: "precinct" },
    },
    {
      text: "Tapping the sergeant, bold! Sure. What's up?",
      when: { venue: "precinct" },
    },
    {
      text: "I could tell you all the answers, but then you'd miss the fun of being right.",
      when: { venue: "precinct" },
    },
    {
      text: "If a tourist asks for the marina, point. If a kid is lost, walk them. That's the whole secret.",
      when: { venue: "precinct" },
    },
    {
      text: "Quick question or long story? Either way, the stool by the desk is yours.",
      when: { venue: "precinct" },
    },
  ],
  idle: [
    "Patrol is slow tonight. The pigeons are doing most of the work.",
    "I'm people-watching, which is totally allowed. Also my favorite part of the job.",
    "The street is calm. A quiet night is a good night, that's the motto.",
    "Radio is buzzing about a parade, but I'm pretty sure it's just a dog in a costume.",
    "Shoes squeak, lights hum, somebody is singing a love song to a traffic cone.",
    "I'm standing very still, which takes more skill than you'd think.",
    "Coffee's cold, the sky is pink, and nobody is shoplifting right now. Good vibes.",
    "I counted the crosswalk stripes twice. Twenty-four. I'm very thorough.",
    "Patrol car's engine is ticking. It's cooling down, like me, emotionally.",
    "The lamp post is glowing. I'm glowing too, with pride in the sidewalk.",
    "Just keeping the peace, one sidewalk square at a time.",
    "Sometimes the most dangerous thing on this street is the cheese-stuffed pretzel.",
    {
      text: "The Precinct hums along. Somewhere a printer is arguing with itself.",
      when: { venue: "precinct" },
    },
    {
      text: "Patrol sheets, paper cups, a very serious plant. This is the glamorous part of the job.",
      when: { venue: "precinct" },
    },
    {
      text: "Heard on the radio: a duck crossed the avenue at the light. A model citizen.",
      when: { venue: "precinct" },
    },
    {
      text: "Quiet shift so far. I'm guarding the last cinnamon roll with my life.",
      when: { venue: "precinct" },
    },
    {
      text: "The clock on the wall is six minutes fast. We all pretend it isn't.",
      when: { venue: "precinct" },
    },
    {
      text: "Somebody left a lost umbrella again. The umbrella shelf is full of hopeful umbrellas.",
      when: { venue: "precinct" },
    },
    {
      text: "I filed a report on the vending machine. It ate my coin and gave me a pep talk.",
      when: { venue: "precinct" },
    },
    {
      text: "Radio says the carousel is playing the same song again. Brave carousel.",
      when: { venue: "precinct" },
    },
    {
      text: "Another sunny day in the city. I love when the biggest crime is a bad parking job.",
      when: { venue: "precinct" },
    },
    {
      text: "Fun fact: the whistle on my desk has never been blown. It's more of a mood.",
      when: { venue: "precinct" },
    },
  ],
  goodbye: [
    "Okay, you're all set. Stay out of trouble, and stay out of the fountain.",
    "Have a good one, friend. Keep your bag zipped and your conscience clear.",
    "Bye! Remember, the crosswalk is a suggestion for jaywalkers and a rule for me.",
    "Be safe out there, and tell your friends the officer says hi.",
    "See you around! Hopefully it's a parade and not a report.",
    "Take care, {name}. Go on, the street is all yours for now.",
    "Thanks for chatting. Please don't jaywalk on the way out, I'm watching.",
    "Catch you later! Stay bright, stay polite, stay on the sidewalk.",
    "Bye for now. If you see a runaway hat, let me know. It's a priority.",
    "Alright, back to my patrol. You enjoy the night, I'll enjoy the view.",
    "Have a great night, and watch your step. Those puddles look deep.",
    "See you! Oh, and nice shoes. I mean that in a sincerely professional way.",
    {
      text: "Good patrol, {name}. Hang up the badge and go be a citizen for a while.",
      when: { venue: "precinct" },
    },
    {
      text: "Shift's done! Grab a snack on the way out, the bodega knows your name.",
      when: { venue: "precinct" },
    },
    {
      text: "See you next shift. Stay kind out there, and watch the crosswalks.",
      when: { venue: "precinct" },
    },
    {
      text: "Nice work. The city is a little tidier because of you.",
      when: { venue: "precinct" },
    },
    {
      text: "Off you go! Take your thank-yous and spend them somewhere delicious.",
      when: { venue: "precinct" },
    },
    {
      text: "Clock out at the desk, friend. The coffee will be burnt again tomorrow.",
      when: { venue: "precinct" },
    },
    {
      text: "Thanks for the help today. The sidewalks are safer and my clipboard is lighter.",
      when: { venue: "precinct" },
    },
    {
      text: "Go on, you earned a night off. Don't jaywalk on the way home. I'm kidding. Mostly.",
      when: { venue: "precinct" },
    },
    {
      text: "Done for the day? Good. Come back when the city needs you.",
      when: { venue: "precinct" },
    },
    {
      text: "Take care, {name}. Tell the pigeons the Precinct says hi.",
      when: { venue: "precinct" },
    },
  ],
  "action-leaving-without-paying": [
    "Hold on, sir, the lady at the counter wants a word about the bag.",
    "Excuse me! You're walking out with an item that's not paid for. Let's talk.",
    "Hey, that bag has a price tag on it, friend. The receipt is in your other pocket.",
    "Stop right there, please. I'm asking nicely, which is my favorite way to ask.",
    "You didn't pay for that, {name}. Let's fix that before the street gets involved.",
    "Walking away without paying? I love the confidence, I hate the outcome.",
    "The store called. The store is upset. I am the messenger, sorry.",
    "Hands where I can see them, and the bag where I can see it too.",
    "I need you to step back inside and talk to the cashier. It's a quick chat.",
    "Looks like you forgot to pay. It happens, but the register doesn't care.",
    "Hey, slow down. Running is an automatic reason for a longer conversation.",
    "Please pause the walk, put the snack back, and we'll call it a learning moment.",
  ],
  "state-caught-shoplifting": [
    "Got you! The store sent us the footage. The footage is very dramatic.",
    "We're going to need you to come with me, {name}. Don't worry, the van is cozy.",
    "Caught with the goods, huh? That's a fine look, but not a fine decision.",
    "The alarm went off, the guard saw you, and the camera has your best side. Sorry.",
    "Stolen property in the bag. We have a process. The process has a van.",
    "Okay, big hands, hop in the van. We'll do the paperwork at the station.",
    "This is a shoplifting report. The sweater is worth more than your attitude.",
    "I'm not mad, just disappointed, and a little impressed by the sneaky plan.",
    "You're under arrest for pocketing an item. Please keep your hands visible.",
    "Let's go, friend. The cell block has bunks, cards, and a very loud vending machine.",
    "Cuffs on, bag off. We'll get your side of the story at the station, slowly.",
    "The store is closing its case, but the jail is opening its door. Let's roll.",
  ],
  "state-released-from-jail": [
    "Your time is up. Officer's note: don't be a repeat customer. Thanks.",
    "You're free to go. The gate's that way, and the sidewalk is wide and forgiving.",
    "Out you go! No hard feelings, just a stern look and a sticky sticker.",
    "Released, {name}. Stay out of the stores with the alarms, they're loud.",
    "Papers signed, cuffs off. Welcome back to the street. Try not to miss us.",
    "Okay, you're out. Shake the dust off, pick a nice bench, and reflect.",
    "Gate's open, go ahead. The sidewalk's warm and nobody's watching. Well, mostly.",
    "Sentence done! Go get a snack, the bodega has the good ones.",
    "Free to go, friend. I'd say have a nice day, but I'll settle for a quiet one.",
    "You're out. Keep your head down, your bag zipped, and your bounce still bouncy.",
    "All clear! Walk on the sidewalk, not the bench. The bench has feelings.",
    "Release complete. I'll be on the corner, not watching you. Totally not watching.",
  ],
};
