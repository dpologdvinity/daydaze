// Grocer dialogue bank at the market: produce drop-offs, pricing, and warm
// everyday small talk. Every line is 13+ and venue-tagged to the market.

import type { RoleBank } from "./types.ts";

// Condition shared by every grocer line: market room only.
const MARKET = { venue: "market" } as const;

// Bank for the grocer role. `action-selling`, `action-sold` and `action-nothing-to-sell` follow the farm-produce sale flow (weigh, pay, or an empty basket).
export const grocerBank: RoleBank = {
  "greeting-first": [
    {
      text: "Fresh crates are open. Bring anything worth putting on the shelf.",
      when: MARKET,
    },
    {
      text: "Morning! I buy local produce straight off the truck.",
      when: MARKET,
    },
    {
      text: "Welcome to the stand. We always make room for a good harvest.",
      when: MARKET,
    },
    {
      text: "First time trading here? Set your basket on the scale.",
      when: MARKET,
    },
    { text: "Hey there. Got greens, roots, or berries today?", when: MARKET },
    { text: "Shop's just warming up. Show me what you grew.", when: MARKET },
    {
      text: "Good timing. The afternoon crowd loves fresh-picked stuff.",
      when: MARKET,
    },
    {
      text: "Pull up a crate. Let's see what Sunny Acres sent in.",
      when: MARKET,
    },
    { text: "Welcome in! Fair prices, quick weigh-in, no fuss.", when: MARKET },
    { text: "Always glad to see a new grower at the counter.", when: MARKET },
  ],
  tapped: [
    { text: "Scale's zeroed and ready whenever you are.", when: MARKET },
    { text: "Just stacking peaches. Take your time.", when: MARKET },
    { text: "Need a paper bag for the road?", when: MARKET },
    { text: "Yep, still open till dusk.", when: MARKET },
    { text: "Checking the ripeness on this last crate.", when: MARKET },
    { text: "Say the word if you want to sell a bundle.", when: MARKET },
    { text: "Almost lost my pencil behind my ear again.", when: MARKET },
    { text: "Best light in the market hits right by the herbs.", when: MARKET },
    { text: "I can weigh it as soon as you're ready.", when: MARKET },
    { text: "Looking for a quote or just browsing?", when: MARKET },
  ],
  idle: [
    { text: "Early rain makes the sweetest tomatoes.", when: MARKET },
    { text: "Half the neighborhood asks for basil before noon.", when: MARKET },
    { text: "Good soil is worth more than a fancy sign.", when: MARKET },
    {
      text: "These crates stack nicely when nobody bumps the corner.",
      when: MARKET,
    },
    { text: "I swear the mint grows faster when I look away.", when: MARKET },
    { text: "Nothing beats the smell of fresh dirt and citrus.", when: MARKET },
    {
      text: "The weekend rush always clears the berry shelf first.",
      when: MARKET,
    },
    {
      text: "Keep the shade cloth tied or the greens wilt fast.",
      when: MARKET,
    },
    {
      text: "Rotating the display keeps the whole stall bright.",
      when: MARKET,
    },
    { text: "Local growers keep this block fed.", when: MARKET },
  ],
  goodbye: [
    { text: "Come back when the next batch is ripe!", when: MARKET },
    { text: "Thanks for stopping by the stand.", when: MARKET },
    { text: "Save me a good bunch next harvest.", when: MARKET },
    { text: "Have a bright one out there.", when: MARKET },
    { text: "Doors stay open if you grow more today.", when: MARKET },
    { text: "Take care of those seedlings.", when: MARKET },
    { text: "See you at the next weigh-in.", when: MARKET },
    { text: "Keep it fresh!", when: MARKET },
    { text: "Always a pleasure doing business.", when: MARKET },
    { text: "Catch you on the next market run.", when: MARKET },
  ],
  "action-selling": [
    { text: "Let's put that on the scale and get a number.", when: MARKET },
    { text: "Checking the weight and freshness right now.", when: MARKET },
    { text: "Nice color on those. Give me a second to tally.", when: MARKET },
    { text: "Looks solid. Ringing it into the register.", when: MARKET },
    { text: "Let's see how much the crate weighs out to.", when: MARKET },
    { text: "Fresh enough to go straight up front.", when: MARKET },
    { text: "Hold steady while the needle settles.", when: MARKET },
    { text: "Writing that down in today's ledger.", when: MARKET },
    { text: "Give me one moment to figure the fair rate.", when: MARKET },
    { text: "Sorting the best pieces for the display basket.", when: MARKET },
  ],
  "action-sold": [
    { text: "Done deal. Cash is yours, crates go out front.", when: MARKET },
    { text: "Pleasure buying from you. Those will move fast.", when: MARKET },
    { text: "Sold! Keep harvests like that coming.", when: MARKET },
    { text: "All paid up. That's a great batch.", when: MARKET },
    { text: "Register's happy, shelf's full. Thanks!", when: MARKET },
    { text: "Nice haul today. Enjoy the payout.", when: MARKET },
    { text: "Bought and bagged. See you next harvest.", when: MARKET },
    { text: "Solid quality, solid pay. Deal closed.", when: MARKET },
    { text: "The regulars are going to love those.", when: MARKET },
    { text: "Right on the money. Thanks for bringing them in.", when: MARKET },
  ],
  "action-nothing-to-sell": [
    {
      text: "Basket's empty right now. Check back after harvest!",
      when: MARKET,
    },
    {
      text: "Nothing on the scale yet. Grow a batch and bring it over.",
      when: MARKET,
    },
    { text: "Looks like you already cleared out your produce.", when: MARKET },
    {
      text: "Nothing to weigh today. Sunny Acres is waiting for you.",
      when: MARKET,
    },
    { text: "Can't pay for air! Come back with a crate.", when: MARKET },
    {
      text: "No fresh stock on hand. Water those beds and return soon.",
      when: MARKET,
    },
    { text: "You're traveling light today. Nothing to ring up.", when: MARKET },
    { text: "Come back when the crops are ready to pick.", when: MARKET },
    {
      text: "Empty hands, empty ledger. See you after the next pick.",
      when: MARKET,
    },
    {
      text: "Nothing left to sell this round. Catch you next harvest.",
      when: MARKET,
    },
  ],
};
