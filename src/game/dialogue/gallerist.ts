// Gallerist dialogue bank at Gallery 44: consignment drop-offs, sales, and
// calm curator chatter. Venue-tagged to the gallery, all 13+.

import type { RoleBank } from "./types.ts";

// Condition shared by every gallerist line: Gallery 44 room only.
const GALLERY = { venue: "gallery" } as const;

// Bank for the gallerist role. `action-selling`, `action-sold` and `action-nothing-to-sell` follow the pottery consignment flow (list a finished piece, a collector buys it, or nothing to list).
export const galleristBank: RoleBank = {
  "greeting-first": [
    {
      text: "Welcome to Gallery 44. We show local ceramics on consignment.",
      when: GALLERY,
    },
    { text: "Good afternoon. Feel free to browse the plinths.", when: GALLERY },
    {
      text: "Bringing a piece from the wheel? I'd love to see it.",
      when: GALLERY,
    },
    { text: "Nice to meet you. Good light in the room today.", when: GALLERY },
    { text: "Every shelf here started in someone's hands.", when: GALLERY },
    {
      text: "First visit? We take finished pottery for display.",
      when: GALLERY,
    },
    {
      text: "Step right in. Please keep voices warm and unhurried.",
      when: GALLERY,
    },
    {
      text: "Always room for a thoughtful glaze on the east wall.",
      when: GALLERY,
    },
    {
      text: "Glad you stopped by. Collectors swing through all afternoon.",
      when: GALLERY,
    },
    { text: "Welcome. Show me what you've fired lately.", when: GALLERY },
  ],
  tapped: [
    { text: "Just adjusting a spotlight by half an inch.", when: GALLERY },
    { text: "Need a pedestal tag for a piece?", when: GALLERY },
    { text: "We check consignment sales each day.", when: GALLERY },
    { text: "That glaze really catches the afternoon sun.", when: GALLERY },
    { text: "Happy to answer any question about the room.", when: GALLERY },
    { text: "Keeping the catalog cards lined up straight.", when: GALLERY },
    { text: "Take your time—good work deserves a slow look.", when: GALLERY },
    { text: "Ready to list or collect on a sale?", when: GALLERY },
    { text: "I love when a new piece wakes up a quiet corner.", when: GALLERY },
    { text: "Just checking the spacing between plinths.", when: GALLERY },
  ],
  idle: [
    {
      text: "Empty space around a vessel matters as much as the clay.",
      when: GALLERY,
    },
    {
      text: "Collectors notice the foot ring before anything else.",
      when: GALLERY,
    },
    { text: "A subtle speckle always outperforms loud gloss.", when: GALLERY },
    { text: "White walls make every cobalt glaze sing.", when: GALLERY },
    { text: "You can tell when a maker rushed the trim.", when: GALLERY },
    { text: "Quiet rooms let the objects do the talking.", when: GALLERY },
    {
      text: "The best pieces leave you curious about the weight.",
      when: GALLERY,
    },
    {
      text: "People linger longest beside the warm earth tones.",
      when: GALLERY,
    },
    { text: "A balanced silhouette never goes out of style.", when: GALLERY },
    { text: "Every firing brings at least one happy surprise.", when: GALLERY },
  ],
  goodbye: [
    { text: "Thank you for visiting Gallery 44.", when: GALLERY },
    { text: "Do come back when the kiln cools.", when: GALLERY },
    { text: "Enjoy the rest of your day.", when: GALLERY },
    { text: "We'll keep a plinth open for your next piece.", when: GALLERY },
    { text: "Always lovely to talk craft with you.", when: GALLERY },
    { text: "See you at the next showing.", when: GALLERY },
    { text: "Take care out in the district.", when: GALLERY },
    { text: "Safe travels home.", when: GALLERY },
    { text: "Let me know whenever a new batch is ready.", when: GALLERY },
    { text: "Goodbye for now!", when: GALLERY },
  ],
  "action-selling": [
    {
      text: "Let's place this on the plinth and write the card.",
      when: GALLERY,
    },
    { text: "Checking the rim and glaze before listing it.", when: GALLERY },
    {
      text: "Lovely proportions. Logging it into the consignment book.",
      when: GALLERY,
    },
    {
      text: "Finding the best angle under the gallery track lights.",
      when: GALLERY,
    },
    {
      text: "Give me a moment to tag the price and shelf number.",
      when: GALLERY,
    },
    { text: "That shape holds the light beautifully.", when: GALLERY },
    { text: "Wrapping the base with felt so it rests safely.", when: GALLERY },
    { text: "Setting your piece out for today's visitors.", when: GALLERY },
    { text: "Updating the wall label right now.", when: GALLERY },
    { text: "One second while I note it on the ledger.", when: GALLERY },
  ],
  "action-sold": [
    {
      text: "A collector just took your piece home. Congratulations!",
      when: GALLERY,
    },
    { text: "Sold! Your payout is ready at the desk.", when: GALLERY },
    { text: "Wonderful news—that vessel found its buyer.", when: GALLERY },
    { text: "The tag is flipped to sold. Well deserved.", when: GALLERY },
    { text: "That one barely stayed on the shelf a day!", when: GALLERY },
    { text: "All settled up. Thank you for showing with us.", when: GALLERY },
    {
      text: "Great sale. Bring another piece whenever you're ready.",
      when: GALLERY,
    },
    { text: "Your craft really spoke to the room.", when: GALLERY },
    { text: "Payout's recorded and ready for you.", when: GALLERY },
    { text: "A clean sale from start to finish. Bravo.", when: GALLERY },
  ],
  "action-nothing-to-sell": [
    {
      text: "You don't have a finished piece to consign right now.",
      when: GALLERY,
    },
    {
      text: "Nothing in hand yet—stop by the studio and throw a vessel.",
      when: GALLERY,
    },
    {
      text: "Our plinths are ready whenever you finish a new pot.",
      when: GALLERY,
    },
    { text: "No pieces waiting to be listed today.", when: GALLERY },
    {
      text: "Come back once the kiln finishes your next piece.",
      when: GALLERY,
    },
    { text: "Nothing ready for the ledger just yet.", when: GALLERY },
    { text: "Empty hands today—we'll save you a shelf spot.", when: GALLERY },
    {
      text: "Bring something fired and glazed when you're ready.",
      when: GALLERY,
    },
    { text: "No unlisted pottery found on your visit.", when: GALLERY },
    {
      text: "Drop by again after your next session at the wheel.",
      when: GALLERY,
    },
  ],
};
