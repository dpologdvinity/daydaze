// Harbormaster dialogue bank at the marina: boat checks, derby windows,
// standings, and dockside tips. Venue-tagged to the marina, all 13+.

import type { RoleBank } from "./types.ts";

// Condition shared by every harbormaster line: marina room only.
const MARINA = { venue: "marina" } as const;

// Bank for the harbormaster role. `contest-*` lines react to the marina fishing
// derby result and `event-marina-derby` to a derby window opening.
export const harbormasterBank: RoleBank = {
  "greeting-first": [
    {
      text: "Welcome to the marina. Keep your line clear of the moorings.",
      when: MARINA,
    },
    { text: "Harbor's calm today. Good water for casting.", when: MARINA },
    {
      text: "First time on the dock? The derby board stays up all week.",
      when: MARINA,
    },
    {
      text: "Ahoy there. Looking to fish or just watch the tide?",
      when: MARINA,
    },
    {
      text: "Glad to see you on the boardwalk. Tide's turning soon.",
      when: MARINA,
    },
    { text: "We run clean docks and friendly derbies here.", when: MARINA },
    { text: "Check the buoys before you cast far out.", when: MARINA },
    {
      text: "Sun's bright on the channel today. Welcome aboard.",
      when: MARINA,
    },
    {
      text: "New face at the pier! Grab a rod and test the water.",
      when: MARINA,
    },
    {
      text: "Dock master's desk is open if you want to check the board.",
      when: MARINA,
    },
  ],
  tapped: [
    { text: "Just logging the tide times. Need something?", when: MARINA },
    { text: "Wind's steady out of the west right now.", when: MARINA },
    { text: "Horn blows when the next derby window opens.", when: MARINA },
    { text: "Watch your step by the wet planks.", when: MARINA },
    { text: "Need a read on the harbor forecast?", when: MARINA },
    { text: "The board updates as soon as catches come in.", when: MARINA },
    { text: "Checking the rope cleats on slip four.", when: MARINA },
    { text: "Everything's shipshape down this stretch.", when: MARINA },
    { text: "Ready to weigh a catch?", when: MARINA },
    { text: "Quiet minute between boats. What's up?", when: MARINA },
  ],
  idle: [
    { text: "Seagulls always know before the anglers do.", when: MARINA },
    { text: "Salt air makes a long shift feel short.", when: MARINA },
    {
      text: "Biggest fish usually hugs the shadow of the pilings.",
      when: MARINA,
    },
    { text: "A patient cast beats a loud splash every time.", when: MARINA },
    {
      text: "Half the charm of the pier is the creak of the boards.",
      when: MARINA,
    },
    { text: "Low tide shows you where all the barnacles hide.", when: MARINA },
    {
      text: "Never leave a loose coil where someone's boot can catch.",
      when: MARINA,
    },
    { text: "Good sunlight turns the whole bay silver.", when: MARINA },
    {
      text: "The gulls argue louder whenever the bait bucket opens.",
      when: MARINA,
    },
    { text: "Keep your gear dry and your knots tidy.", when: MARINA },
  ],
  goodbye: [
    { text: "Fair winds and tight lines.", when: MARINA },
    { text: "See you at the next derby horn.", when: MARINA },
    { text: "Watch the step heading back up the ramp.", when: MARINA },
    { text: "Catch a big one next time!", when: MARINA },
    { text: "The dock's always here when you need a breather.", when: MARINA },
    { text: "Take it easy out there on the shore.", when: MARINA },
    { text: "Good having you at the marina today.", when: MARINA },
    { text: "Keep an eye on the tide chart.", when: MARINA },
    { text: "Safe trip back into town.", when: MARINA },
    { text: "Come back when the water's glass.", when: MARINA },
  ],
  "contest-won": [
    { text: "Top of the board! You took the whole derby!", when: MARINA },
    { text: "First place is yours. Clean catch, heavy weight!", when: MARINA },
    { text: "The pier's cheering for the new derby champ.", when: MARINA },
    { text: "Nobody topped that haul. Well earned trophy!", when: MARINA },
    {
      text: "Logged at number one. That's one for the harbor wall.",
      when: MARINA,
    },
    {
      text: "First on the ledger! You read that tide like a pro.",
      when: MARINA,
    },
    { text: "Biggest catch of the window. Take a bow!", when: MARINA },
    { text: "Champion of the dock today. Nice work!", when: MARINA },
    {
      text: "The horn's for you this round. First place locked!",
      when: MARINA,
    },
    {
      text: "Outstanding fishing. That win is completely yours.",
      when: MARINA,
    },
  ],
  "contest-placed": [
    { text: "Made the podium! Strong showing on the board.", when: MARINA },
    { text: "Solid finish near the top. That's real skill.", when: MARINA },
    {
      text: "You placed near the top this window. Prize is ready.",
      when: MARINA,
    },
    { text: "Right up there with the best on the pier.", when: MARINA },
    { text: "Nice haul! You earned a spot on the board.", when: MARINA },
    { text: "Not bad at all—right in the top ranks.", when: MARINA },
    { text: "Good consistency out there. Proud finish.", when: MARINA },
    { text: "You kept it close till the final horn!", when: MARINA },
    {
      text: "Top tier catch. Keep swinging for first next time.",
      when: MARINA,
    },
    { text: "Solid placement. The regulars noticed that one.", when: MARINA },
  ],
  "contest-lost": [
    { text: "No podium this window, but the tide turns fast.", when: MARINA },
    { text: "Tough break on the weigh-in. Next horn's soon.", when: MARINA },
    { text: "That's fishing—some rounds just swim away.", when: MARINA },
    {
      text: "Short of the leaders today. Try a deeper cast next time.",
      when: MARINA,
    },
    {
      text: "Don't sweat the board. Every angler has quiet hours.",
      when: MARINA,
    },
    {
      text: "Close in spirit, light on the scale. Come back strong!",
      when: MARINA,
    },
    { text: "The fish kept you guessing this time.", when: MARINA },
    {
      text: "No trophy this round, still a great day on the dock.",
      when: MARINA,
    },
    {
      text: "Better luck on the next window. I'll save your spot.",
      when: MARINA,
    },
    { text: "Shake it off and recast when the horn sounds.", when: MARINA },
  ],
  "event-marina-derby": [
    { text: "Derby's live! Cast out and log your best catch.", when: MARINA },
    { text: "The horn just blew—marina derby is officially on!", when: MARINA },
    { text: "Every fish counts while the derby window is open.", when: MARINA },
    { text: "Check the board to see who's leading this round.", when: MARINA },
    {
      text: "Step right up to the rail. Derby clock is ticking!",
      when: MARINA,
    },
    {
      text: "Friendly competition, big bragging rights. Happy fishing!",
      when: MARINA,
    },
    {
      text: "Window's open now—show the harbor what you can reel in.",
      when: MARINA,
    },
    { text: "Clear lines, steady hands. The derby's underway!", when: MARINA },
    {
      text: "Biggest catch before the bell takes the derby crown.",
      when: MARINA,
    },
    {
      text: "Board's fresh and waiting for the first big weigh-in!",
      when: MARINA,
    },
  ],
};
