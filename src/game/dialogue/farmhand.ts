// Handwritten lines for the Sunny Acres farmhand NPC: first-visit tips,
// crop chatter, daily rhythms, and weather observations. Every line is 13+
// and venue-tagged to the farm. Read through `pickLine`, never directly.

import type { RoleBank } from "./types.ts";

// Condition shared by every farmhand line: they play only on the Sunny Acres farm room (id `farm`).
const FARM = { venue: "farm" } as const;

// Bank for the farmhand role. Gameplay hints in the lines (six plots, crop speeds, the stand) describe the farm minigame; update them if those rules change.
export const farmhandBank: RoleBank = {
  "greeting-first": [
    {
      text: "Welcome to Sunny Acres, {name}! Six plots are open whenever you want to plant.",
      when: FARM,
    },
    {
      text: "Hey there, first time out by the barn? Pick a seed, drop it in a row, then water it.",
      when: FARM,
    },
    {
      text: "Morning or afternoon, you are always welcome here. Start with carrots if you want quick color.",
      when: FARM,
    },
    {
      text: "Glad you made the trip out from the city. Nothing beats quiet dirt and fresh air.",
      when: FARM,
    },
    {
      text: "Pull up a pair of boots and look around. The stand is right behind me when you harvest.",
      when: FARM,
    },
    {
      text: "New face by the gate! Remember: dry seeds just nap until you give them a drink.",
      when: FARM,
    },
    {
      text: "Hey, {name}! Crops grow right here while you wander, and the animals love a snack.",
      when: FARM,
    },
    {
      text: "Welcome! Feel free to check the pond out east too if you packed a rod.",
      when: FARM,
    },
    {
      text: "Come on in. Six soil beds out front, pastures on both sides, and plenty of sun.",
      when: FARM,
    },
    {
      text: "First visit? Carrots come up fastest, wheat yields big, and corn pays the most.",
      when: FARM,
    },
    {
      text: "Nice to meet you out at the stand. Tap the plots panel whenever you are ready to dig in.",
      when: FARM,
    },
  ],
  "greeting-regular": [
    {
      text: "Welcome back, {name}! I checked the fence line and kept the crows honest.",
      when: FARM,
    },
    {
      text: "Good to see your boots on the gravel again. Ready to check the rows?",
      when: FARM,
    },
    {
      text: "Hey again! The chickens were lined up by the gate hoping for you.",
      when: FARM,
    },
    {
      text: "Back for another harvest? Everything out here looks happy today.",
      when: FARM,
    },
    {
      text: "{name}! Always nice having an extra pair of hands around Sunny Acres.",
      when: FARM,
    },
    {
      text: "Look who wandered back past the scarecrow. How are the beds looking?",
      when: FARM,
    },
    {
      text: "Welcome back to the yard. The stand ledger is open whenever your basket fills up.",
      when: FARM,
    },
    {
      text: "There you are! I swear the tomatoes perk up a little when you swing by.",
      when: FARM,
    },
    {
      text: "Hey, friend. Did you bring a basket, or just checking on the animals today?",
      when: FARM,
    },
    {
      text: "Always glad to see a familiar face out past the tractor. Take your time.",
      when: FARM,
    },
    {
      text: "Back so soon? That is how a good farm gets built, one row at a time.",
      when: FARM,
    },
  ],
  tapped: [
    {
      text: "Tip one: seeds do not sprout until you water them. Give every new row a soak.",
      when: FARM,
    },
    {
      text: "Carrots are great for a quick turn. Wheat packs your basket full in a hurry.",
      when: FARM,
    },
    {
      text: "Corn takes the longest of the four, though you cannot argue with what it brings at the stand.",
      when: FARM,
    },
    {
      text: "Tomatoes love a steady drink. Keep an eye on the green turn and you will catch them right on time.",
      when: FARM,
    },
    {
      text: "Once a plot hits full size, harvest clears the dirt right away so you can replant.",
      when: FARM,
    },
    {
      text: "Every harvest lands in your groceries. Sell at the stand right here whenever you like.",
      when: FARM,
    },
    {
      text: "If you catch a striped tomato or glass gem corn, hold onto your hat—rare finds happen.",
      when: FARM,
    },
    {
      text: "Don't forget the pastures! The cows, horses, alpacas, and sheep never turn down feed.",
      when: FARM,
    },
    {
      text: "There is a quiet fishing pier on the east pond if you need a break from the hoe.",
      when: FARM,
    },
    {
      text: "Best part about farming out here? Nothing rots if you head back into town for a while.",
      when: FARM,
    },
    {
      text: "If the harvest basket gets heavy, swap straight over to the Farm Stand tab and ring it up.",
      when: FARM,
    },
    {
      text: "Rotation keeps the work fun: run a batch of carrots beside a slow row of corn.",
      when: FARM,
    },
  ],
  idle: [
    {
      text: "Tightening a loose rail along the north pasture before the horse leans on it again.",
      when: FARM,
    },
    {
      text: "Dusting soil off the stand awning. Gravel yard kicks up a bit in the breeze.",
      when: FARM,
    },
    {
      text: "Counting eggs in my head and already forgetting which hen laid last.",
      when: FARM,
    },
    {
      text: "Checking the oil on the old tractor. She always starts on the second crank.",
      when: FARM,
    },
    {
      text: "Straightening the empty crates so the next harvest has a clean spot to land.",
      when: FARM,
    },
    {
      text: "Scarecrow lost a button again. I will sew another one on after chores.",
      when: FARM,
    },
    {
      text: "Sweeping stray wheat stalks off the porch steps. Birds appreciate the mess, though.",
      when: FARM,
    },
    {
      text: "Listening to the pond frogs warm up behind the willow line.",
      when: FARM,
    },
    {
      text: "Stacking two spare hay bales closer to the barn before dusk rolls in.",
      when: FARM,
    },
    {
      text: "Oiling the hinges on the pasture gate so it stops squeaking at dawn.",
      when: FARM,
    },
    {
      text: "Making a mental list of what seeds to order before the week turns over.",
      when: FARM,
    },
  ],
  morning: [
    {
      text: "Morning, {name}! Dew is still heavy on the furrows—best time to check every row.",
      when: FARM,
    },
    {
      text: "Early light hits the red barn like paint. Always worth getting up for.",
      when: FARM,
    },
    {
      text: "Rooster beat my alarm by ten minutes again. Coffee is on in the shed.",
      when: FARM,
    },
    {
      text: "Morning air smells like turned soil and cut hay. Can't buy that in downtown.",
      when: FARM,
    },
    {
      text: "First thing I do each morning is walk the six beds and look for dry crust.",
      when: FARM,
    },
    {
      text: "Cool mornings keep the carrot tops crisp and bright right through picking.",
      when: FARM,
    },
    {
      text: "The sheep always bunch up by the sunlit rail right after sunrise.",
      when: FARM,
    },
    {
      text: "Good morning! Drop your seeds early and the sun does half the work for you.",
      when: FARM,
    },
    {
      text: "Fresh crate is out on the stand. Early shoppers love first-pick tomatoes.",
      when: FARM,
    },
    {
      text: "Pond is flat as glass this hour. Great morning to toss a line off the pier.",
      when: FARM,
    },
  ],
  afternoon: [
    {
      text: "Sun is warm across the rows now. Check if anything just hit full stage.",
      when: FARM,
    },
    {
      text: "Afternoon breeze keeps the corn stalks whispering to each other.",
      when: FARM,
    },
    {
      text: "Quiet stretch after lunch. Good hour to rake, feed, and water at your own pace.",
      when: FARM,
    },
    {
      text: "Heat brings out the sweet tomato scent from ten feet away.",
      when: FARM,
    },
    {
      text: "Donkeys found the one patch of barn shade and claimed it for the whole afternoon.",
      when: FARM,
    },
    {
      text: "Midday light makes it easy to spot which furrow still needs watering.",
      when: FARM,
    },
    {
      text: "Grab a quick look at the wheat heads—gold sheen means they are nearly ready.",
      when: FARM,
    },
    {
      text: "Shade by the silo is cooler than it looks if you need a breather.",
      when: FARM,
    },
    {
      text: "Afternoon is prime stand traffic. Even a small harvest sells cleanly.",
      when: FARM,
    },
    {
      text: "Half the farm naps by two o'clock, chickens included.",
      when: FARM,
    },
  ],
  evening: [
    {
      text: "Golden hour across the wheat bed never gets old. Worth pausing a second.",
      when: FARM,
    },
    {
      text: "Evening shadows are creeping past the silo. Last easy check on the plots.",
      when: FARM,
    },
    {
      text: "Hens are drifting back toward the yard before the light drops.",
      when: FARM,
    },
    {
      text: "Warm dirt gives off the best smell right after sundown.",
      when: FARM,
    },
    {
      text: "Good evening, {name}. Plant before you head out and tomorrow's chores start ahead.",
      when: FARM,
    },
    {
      text: "Fence line glows orange when the sky clears this late in the day.",
      when: FARM,
    },
    {
      text: "Pond swallows are dipping low over the water. Summer sound, right there.",
      when: FARM,
    },
    {
      text: "Closing up the crate stacks soon, though the stand stays open whenever you drop by.",
      when: FARM,
    },
    {
      text: "Cool air settles down into the pasture hollows right around dusk.",
      when: FARM,
    },
    {
      text: "Quiet evening on Sunny Acres beats traffic horns any night of the week.",
      when: FARM,
    },
  ],
  weather: [
    {
      text: "Sky looks steady today—great weather for turning rows and watering in.",
      when: FARM,
    },
    {
      text: "A soft breeze dries the leaves just enough after a heavy soak.",
      when: FARM,
    },
    {
      text: "Clear blue over the barn means sweet tomatoes by the next pick.",
      when: FARM,
    },
    {
      text: "Cloud cover takes the sting out of the sun while we work the beds.",
      when: FARM,
    },
    {
      text: "Wind from the west always carries the smell of the hay pasture straight here.",
      when: FARM,
    },
    {
      text: "Rainclouds out that way would save us a trip with the watering can.",
      when: FARM,
    },
    {
      text: "Corn leaves rustle loudest when a front moves over the ridge.",
      when: FARM,
    },
    {
      text: "Calm day like this, you can hear the wheat shift when a sparrow lands.",
      when: FARM,
    },
    {
      text: "Good dry air keeps the barn floor clean and the crates light.",
      when: FARM,
    },
    {
      text: "Whatever the sky decides, these six beds hold up well if you keep them watered.",
      when: FARM,
    },
  ],
  goodbye: [
    {
      text: "Take care, {name}! Your rows will be waiting right where you left them.",
      when: FARM,
    },
    {
      text: "Head safe back to the city. Drop by when the next batch is ripe!",
      when: FARM,
    },
    {
      text: "See you soon! Don't forget to brush the dirt off your heels.",
      when: FARM,
    },
    {
      text: "Bye for now! I will keep an eye on the fence and the chickens.",
      when: FARM,
    },
    {
      text: "So long, friend. Bring a bigger basket next time you swing through.",
      when: FARM,
    },
    {
      text: "Catch you on the next harvest. Nothing spoils while you are away.",
      when: FARM,
    },
    {
      text: "Drive easy past the gate! Sunny Acres is always open when you need a breather.",
      when: FARM,
    },
    {
      text: "Thanks for pitching in today. Come back anytime the crops call.",
      when: FARM,
    },
    {
      text: "See you next turn of the soil, {name}.",
      when: FARM,
    },
    {
      text: "Have a good one out there! Tell the city hello from the cows.",
      when: FARM,
    },
  ],
};
