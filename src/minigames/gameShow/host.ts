// The game-show host's patter on game-show night: handwritten lines for the
// welcome, a buzz, a right answer, a wrong one, each wedge the wheel can land
// on, and the closing word by score. Each bank has ten or more; hostLine walks
// a bank by index so neighboring rounds never repeat a line. Pure. Used by
// `GameShow.tsx`; the lines are handwritten, never generated. The wedge
// moments mirror the wedge kinds in `src/game/events/gameShow.ts`.

import { WEDGES } from "../../game/events/gameShow.ts";

/** Every moment the host speaks at: the show's open, a buzz, a right or wrong
 * answer, one per wheel wedge kind (`cash`, `bonus`, `double`, `bankrupt`,
 * `free-spin`), a second free spin in a row, and the closing word. */
export const HOST_MOMENTS = [
  "open",
  "buzz",
  "right",
  "wrong",
  "cash",
  "bonus",
  "double",
  "bankrupt",
  "free-spin",
  "free-spin-again",
  "high",
  "low",
] as const;
export type HostMoment = (typeof HOST_MOMENTS)[number];

/** The handwritten bank per moment (10 lines each). */
export const HOST_LINES: Record<HostMoment, readonly string[]> = {
  open: [
    "Welcome to the show, contestant! The lights are warm and the wheel is hungry.",
    "Eight rounds, three clues each. Buzz early for big points, buzz wrong for a lesson.",
    "Ladies, gentlemen and everyone fabulous: it's game-show night on the roof!",
    "Thumb on the buzzer, smile on your face. Let's play.",
    "The city is our studio audience and they are rooting for you. Mostly.",
    "I wrote every clue myself, so if one is silly, take it up with my sense of humor.",
    "Remember, the faster you buzz the more it pays. The braver, the better.",
    "Stand tall, breathe deep and don't look at the bankrupt wedge.",
    "Round one is coming up. Somebody cue the dramatic music!",
    "Let's make some television. Clue number one, coming right up.",
  ],
  buzz: [
    "You buzzed! The whole roof just gasped. What's your answer?",
    "In so fast! Bold. I like bold. Pick your answer!",
    "Ding! Contestant buzzing in. The answer, please.",
    "Hands off, everybody else. It's your moment.",
    "That's a confident buzz. Let's see if it's a correct one.",
    "Locked in! No take-backs on a buzz.",
    "The buzzer has spoken. Now you speak.",
    "I heard that buzz from three tables away. Go on, then.",
    "Whoa, somebody's feeling lucky. Answer me!",
    "You hit it like a pro. Which one will it be?",
  ],
  right: [
    "That is correct! Give this person a big hand!",
    "Right on the money, and I do love money.",
    "Yes! Now to the wheel!",
    "Correct, and with style. Somebody check that buzzer for sparks.",
    "You knew it! The crowd roars. Okay, it's three people clapping. They roar.",
    "That's the answer! Step up to the wheel, champion.",
    "Spot on! Let's see what luck has in store.",
    "Brilliant! The wheel has been waiting for you.",
    "A correct answer! I'm choosing to believe it was skill.",
    "Right again! The wheel is going to love you.",
  ],
  wrong: [
    "Ooh, that's a no from me. You're locked out of this round.",
    "Not quite. The stake takes a little tumble.",
    "Close, but this is a game show, not a game almost.",
    "Wrong! But what a buzz. A little bit of points gone, a lot of style kept.",
    "Sorry, the answer was over there. You'll get the next one.",
    "That one stings. Shake it off, we've got more rounds.",
    "Locked out! It happens to the best of us and also to me.",
    "Oof. The crowd made a sad trombone noise, I swear.",
    "No, but the confidence was a ten out of ten.",
    "We'll call that a learning experience. A small penalty and a big lesson.",
  ],
  cash: [
    "Cash! Add it to the pile, contestant.",
    "A nice slice of cash! The stage lights love you.",
    "Cha-ching! That's money in the bank.",
    "Cash on the wheel! The best kind of wedge.",
    "Look at that, a tidy bit of extra points. Well spun!",
    "Cash, cash, cash! I'll be taking none of it, sadly.",
    "That's a good spin. Cash for the champion!",
    "Points on points! Thank you, wheel.",
    "It clicked, it slowed, it landed on cash. Beautiful.",
    "A healthy bonus to your round. Keep it up!",
  ],
  bonus: [
    "Bonus! The big wedge! Everybody scream!",
    "That's the bonus wedge! The wheel is feeling generous tonight.",
    "A bonus for you, contestant. Somebody throw confetti!",
    "Bonus points, and a very smug wheel.",
    "The golden wedge! I have chills.",
    "You hit the bonus! That is not an easy landing.",
    "Bonus time! Take it before the wheel changes its mind.",
    "What a spin! A big bonus for a big answer.",
    "Bonus! The roof is cheering. The pigeons are cheering.",
    "The bonus! I've seen it three times this year and each was gorgeous.",
  ],
  double: [
    "Double! Your round's points just doubled! Somebody get the calculator!",
    "Double it up! This is what we play for.",
    "Two times the fun, two times the points!",
    "The double wedge! The crowd is on its feet!",
    "Doubled! I told you the wheel was a flirt.",
    "That is a double! You can't make this stuff up.",
    "Double, double and a little bit of trouble. Wonderful!",
    "Look at your total grow. Double points, contestant!",
    "A double! Remember this moment when you're telling the story later.",
    "The wheel gave you a double. Say thank you, wheel.",
  ],
  bankrupt: [
    "Bankrupt! Only this round's points, I promise. The rest are safe.",
    "Oh no! The wheel has taken this round's points. It has no shame.",
    "Bankrupt-lite! A small tragedy and a big gasp.",
    "Ooh, the bankrupt wedge! Everyone make a sad face.",
    "The wheel gives and the wheel takes. Chin up!",
    "Not the wedge you wanted, but there's more game ahead.",
    "Bankrupt! Your earlier rounds are still yours, so don't panic.",
    "That one hurt. Breathe. The next round is a fresh start.",
    "And just like that, the round's points are gone. Dramatic, isn't it?",
    "The wheel is a rascal. On to the next round!",
  ],
  "free-spin": [
    "Free spin! The wheel gives you another go!",
    "A free spin! Go on, spin it again and dream big.",
    "Free spin, which means more suspense. I adore it.",
    "The wheel wants to see you again. Spin!",
    "A free spin! The best kind of second chance.",
    "Oh, it's a free spin. Don't waste it!",
    "The crowd wants another spin and so do I.",
    "Free spin! Same wheel, new hopes.",
    "You land on free spin. The wheel's apology is accepted.",
    "Spin again, my friend. This is the good part.",
  ],
  "free-spin-again": [
    "Free spin on the free spin! The wheel is showing off!",
    "Two free spins in a row! I have never seen that. I've seen it twice this week.",
    "A free spin again! The wheel is practically begging you to stay.",
    "Free spin number two! I'm paying you a little something for the nerve.",
    "The wheel gave you a second free spin, so I'll give you a small bonus. Don't tell anyone.",
    "Again?! The wheel just landed on free spin twice. Somebody check it for mischief.",
    "Double free spin! That's a hundred extra points and a lot of gasping.",
    "It's the free-spin hat trick, almost. Take your hundred and smile.",
    "Free spin twice in a row, which counts as a miracle on this roof.",
    "I'll allow it: the second free spin pays a hundred. The wheel needs a break.",
  ],
  high: [
    "What a show! That's a championship total. Somebody get this contestant a trophy!",
    "You were brilliant tonight. The wheel loves you and so do I.",
    "A big finish and a bigger total. Take your coins and your applause.",
    "Incredible! You could host this show yourself.",
    "That is a game-show winner's score. Give yourself a snap.",
    "You buzzed, you answered, you spun. Gold standard!",
    "Top of the leaderboard energy. Take a bow, champion.",
    "I'm going to need harder clues. You're too good.",
    "The crowd is on its feet! That's how you do game-show night.",
    "A masterclass in buzzing. Thank you for playing!",
  ],
  low: [
    "Well, you showed up and gave it a spin. That counts.",
    "A tough night, but the roof air was nice, right?",
    "You didn't win the big one, but you won the stories. Come back next Wednesday.",
    "Chin up! Even legends have a rough round.",
    "The wheel wasn't kind tonight. Rematch next week?",
    "Every great contestant started somewhere, usually confused, usually here.",
    "You gave it your all. That's worth some coins.",
    "Thanks for playing! Go tell the regulars about your best buzz.",
    "A game to forget, a night to remember. See you next time.",
    "Not your night, but the spotlight suits you. Come back soon.",
  ],
};

/** The host's line for a moment; `n` (a round number, say) walks the bank,
 * wrapping around (negatives too; a non-finite `n` falls back to line 0). */
export function hostLine(moment: HostMoment, n: number): string {
  const bank = HOST_LINES[moment];
  const i = ((Math.trunc(n) % bank.length) + bank.length) % bank.length;
  return bank[i] ?? bank[0] ?? "";
}

/** The closing moment for a total: 1600 points or more is high (the "game-show"
 * grade-A bar in `src/game/economy/prizes.ts`). */
export function hostClosing(totalPoints: number): "high" | "low" {
  return totalPoints >= 1600 ? "high" : "low";
}

/** The host's reaction to a round's wheel landings (wedge indices into
 * `WEDGES`): the last wedge's kind, or its own line when a free spin lands on
 * a free spin. Falls back to `cash` when there are no landings. */
export function wheelMoment(landings: readonly number[]): HostMoment {
  const kinds = landings.map((i) => WEDGES[i]?.kind);
  const last = kinds[kinds.length - 1];
  if (kinds.length > 1 && kinds[0] === "free-spin" && last === "free-spin")
    return "free-spin-again";
  return last ?? "cash";
}
