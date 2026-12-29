// Game-show night's clue bank: handwritten prompts for Buzzer & Wheel. Each has
// three clues, hardest first (the player buzzes in after seeing one, two or
// all three), and four answers; the first answer is always the right one (the
// engine shuffles them). No real brands, nothing age-restricted. Pure data.

/** The prompt categories (shown on each card). */
export const CLUE_CATEGORIES = [
  "science",
  "geography",
  "food",
  "animals",
  "words",
] as const;
/** One of CLUE_CATEGORIES. */
export type ClueCategory = (typeof CLUE_CATEGORIES)[number];

/** One handwritten prompt, before the engine shuffles its answers. */
export type Clue = {
  category: ClueCategory;
  /** Three clues, from the hardest to the giveaway. */
  clues: readonly [string, string, string];
  /** The right answer first, then three wrong ones. */
  answers: readonly [string, string, string, string];
};

/** The bank. gameShow.ts draws eight distinct prompts per show (ROUNDS), so
 * keep at least that many. */
export const CLUES: readonly Clue[] = [
  {
    category: "science",
    clues: [
      "I am the closest star to you right now.",
      "I take about eight minutes to send you my light.",
      "I rise in the east and set in the west.",
    ],
    answers: ["The Sun", "Sirius", "The North Star", "Mars"],
  },
  {
    category: "science",
    clues: [
      "My symbol is Au, from a Latin word.",
      "I am soft, I do not rust and pirates loved me.",
      "I am the yellow metal in a trophy's shine.",
    ],
    answers: ["Gold", "Silver", "Copper", "Iron"],
  },
  {
    category: "science",
    clues: [
      "I am the hardest natural material known.",
      "I am made of carbon, squeezed deep underground.",
      "I am a rock-star's best friend, and a ring's centerpiece.",
    ],
    answers: ["Diamond", "Quartz", "Granite", "Pearl"],
  },
  {
    category: "science",
    clues: [
      "I cover about seventy percent of the Earth's surface.",
      "My formula is H2O.",
      "I fall from clouds as rain.",
    ],
    answers: ["Water", "Salt", "Sand", "Oxygen"],
  },
  {
    category: "science",
    clues: [
      "I orbit a planet and I am pulled by it.",
      "I cause the tides, and I change shape every month.",
      "I glow at night because I reflect the sun.",
    ],
    answers: ["The Moon", "A comet", "An asteroid", "A satellite dish"],
  },
  {
    category: "science",
    clues: [
      "I am the organ that pumps blood through all your veins.",
      "I beat roughly a hundred thousand times a day.",
      "I go thump-thump in your chest.",
    ],
    answers: ["The heart", "The liver", "The lung", "The kidney"],
  },
  {
    category: "science",
    clues: [
      "I am the gas plants take in, and they give back oxygen.",
      "My formula is CO2.",
      "I make soda fizz and I am what you breathe out.",
    ],
    answers: ["Carbon dioxide", "Nitrogen", "Helium", "Hydrogen"],
  },
  {
    category: "geography",
    clues: [
      "I am a country shaped a little like a boot.",
      "My capital is Rome and my islands include Sicily.",
      "I am famous for pizza and a leaning tower.",
    ],
    answers: ["Italy", "Greece", "Portugal", "Spain"],
  },
  {
    category: "geography",
    clues: [
      "I am the longest river in the world by most counts, flowing north.",
      "I cross Egypt on my way to the sea.",
      "Pyramids sit not far from my banks.",
    ],
    answers: ["The Nile", "The Amazon", "The Danube", "The Mississippi"],
  },
  {
    category: "geography",
    clues: [
      "I am the largest hot desert on Earth.",
      "I stretch across the whole north of Africa.",
      "Camels and sand dunes are my business.",
    ],
    answers: ["The Sahara", "The Gobi", "The Mojave", "The Outback"],
  },
  {
    category: "geography",
    clues: [
      "I am the highest mountain range on Earth.",
      "Mount Everest is one of my peaks.",
      "I run along Nepal and Tibet.",
    ],
    answers: ["The Himalayas", "The Alps", "The Andes", "The Rockies"],
  },
  {
    category: "geography",
    clues: [
      "I am an island country with more than seven thousand islands.",
      "My capital is Manila.",
      "I am in Southeast Asia and famous for halo-halo.",
    ],
    answers: ["The Philippines", "Iceland", "Ireland", "Cuba"],
  },
  {
    category: "geography",
    clues: [
      "I am the largest ocean on the planet.",
      "I touch Asia and the Americas.",
      "My name means calm, although I am not always.",
    ],
    answers: ["The Pacific", "The Atlantic", "The Indian", "The Arctic"],
  },
  {
    category: "geography",
    clues: [
      "I am a city built on more than a hundred small islands joined by bridges.",
      "My streets are canals and my taxis are boats.",
      "Gondolas float through me in Italy.",
    ],
    answers: ["Venice", "Naples", "Amsterdam", "Bruges"],
  },
  {
    category: "geography",
    clues: [
      "I am the coldest, southernmost continent.",
      "No one lives here permanently, only researchers.",
      "Penguins waddle across me.",
    ],
    answers: ["Antarctica", "Greenland", "Australia", "Iceland"],
  },
  {
    category: "food",
    clues: [
      "I am a flatbread from Mexico, pressed and warmed on a griddle.",
      "You fold me around meat, beans or cheese.",
      "I am the shell of a taco.",
    ],
    answers: ["A tortilla", "A crepe", "A pita", "A bagel"],
  },
  {
    category: "food",
    clues: [
      "I am a fermented soybean paste.",
      "My salty broth starts many a Japanese breakfast.",
      "I am the soup that comes with sushi.",
    ],
    answers: ["Miso", "Ramen", "Tofu", "Wasabi"],
  },
  {
    category: "food",
    clues: [
      "I am made of just three things to start: flour, water and a lot of patience.",
      "I rise, I am baked and I am sliced for sandwiches.",
      "I am the loaf next to the butter.",
    ],
    answers: ["Bread", "Rice", "Pasta", "Pastry"],
  },
  {
    category: "food",
    clues: [
      "I am a Filipino dessert of shaved ice, sweet beans and milk.",
      "My name means mix-mix.",
      "I am served in a tall glass with ube ice cream on top.",
    ],
    answers: ["Halo-halo", "Leche flan", "Bibingka", "Turon"],
  },
  {
    category: "food",
    clues: [
      "I am the world's most traded spice by volume, a dried berry.",
      "I am ground and sit in a shaker on every table.",
      "I am black, and I go with salt.",
    ],
    answers: ["Black pepper", "Cinnamon", "Paprika", "Saffron"],
  },
  {
    category: "food",
    clues: [
      "I am a French pastry with crisp, flaky layers, shaped like a crescent.",
      "I am a classic breakfast with coffee.",
      "My name sounds like 'quasi-on'.",
    ],
    answers: ["A croissant", "A baguette", "A brioche", "An eclair"],
  },
  {
    category: "food",
    clues: [
      "I am a fruit with a rough, spiky skin and a smell some people cannot stand.",
      "I am popular in Southeast Asia.",
      "I am called the king of fruits, and some hotels ban me.",
    ],
    answers: ["Durian", "Mango", "Papaya", "Lychee"],
  },
  {
    category: "animals",
    clues: [
      "I am the tallest animal on land.",
      "I live on the African savanna.",
      "I have a very long neck and a purple tongue.",
    ],
    answers: ["A giraffe", "An elephant", "A zebra", "A camel"],
  },
  {
    category: "animals",
    clues: [
      "I am a mammal that flies.",
      "I use echoes to find my dinner in the dark.",
      "I hang upside down in caves.",
    ],
    answers: ["A bat", "A swallow", "An owl", "A moth"],
  },
  {
    category: "animals",
    clues: [
      "I am the largest animal ever to have lived.",
      "I am a mammal, and I breathe through a blowhole.",
      "I am a big blue creature of the sea.",
    ],
    answers: [
      "The blue whale",
      "The great white shark",
      "The giant squid",
      "The walrus",
    ],
  },
  {
    category: "animals",
    clues: [
      "I carry my home on my back.",
      "I am slow, and I leave a shiny trail.",
      "I am a garden pest with a spiral shell.",
    ],
    answers: ["A snail", "A beetle", "A cricket", "A frog"],
  },
  {
    category: "animals",
    clues: [
      "I am a bird that cannot fly but runs very fast.",
      "I am the largest living bird.",
      "I stick my head in the sand, or so they say.",
    ],
    answers: ["An ostrich", "A penguin", "A peacock", "A flamingo"],
  },
  {
    category: "animals",
    clues: [
      "I am an insect that makes a sweet, golden food.",
      "I live in a hive with a queen.",
      "I buzz, and I sting only once.",
    ],
    answers: ["A honeybee", "A wasp", "A hornet", "A firefly"],
  },
  {
    category: "animals",
    clues: [
      "I am a big cat with stripes.",
      "I am the largest of all the big cats.",
      "I am orange with black stripes and I live in Asia.",
    ],
    answers: ["A tiger", "A lion", "A leopard", "A cheetah"],
  },
  {
    category: "words",
    clues: [
      "I am the word for a group of crows.",
      "I sound dark and mysterious.",
      "I am a murder, strangely enough.",
    ],
    answers: ["A murder", "A flock", "A parade", "A colony"],
  },
  {
    category: "words",
    clues: [
      "I am a word that reads the same backward as forward.",
      "'Level' and 'radar' are my family.",
      "I am the name for a word like 'mom'.",
    ],
    answers: ["A palindrome", "An anagram", "A homonym", "An acronym"],
  },
  {
    category: "words",
    clues: [
      "I am a word that means the opposite of another word.",
      "'Hot' and 'cold' are an example of me.",
      "I am the reverse of a synonym.",
    ],
    answers: ["An antonym", "A prefix", "A metaphor", "A verb"],
  },
  {
    category: "words",
    clues: [
      "I am a figure of speech comparing two things using 'like' or 'as'.",
      "'Brave as a lion' is one of me.",
      "My cousin the metaphor leaves out the 'like'.",
    ],
    answers: ["A simile", "A rhyme", "A pun", "An idiom"],
  },
  {
    category: "words",
    clues: [
      "I am a punctuation mark that shows possession or a missing letter.",
      "I live in 'don't' and in 'Maya's'.",
      "I look like a floating comma.",
    ],
    answers: ["An apostrophe", "A colon", "A hyphen", "An ellipsis"],
  },
  {
    category: "words",
    clues: [
      "I am the language with the most native speakers in the world.",
      "I am written with characters, not letters.",
      "I am spoken in Beijing.",
    ],
    answers: ["Mandarin", "English", "Spanish", "Hindi"],
  },
];
