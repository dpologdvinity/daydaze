// Throwback Trivia's question bank: 2000s pop culture, music, games and
// the early internet. Handwritten; the first answer is always the right
// one (the game shuffles them). Each question belongs to a theme (themes.ts):
// trivia night draws from the week's theme, the arcade cabinet from them all.

import type { ThemeId } from "./themes.ts";

export type Question = {
  theme: ThemeId;
  q: string;
  answers: readonly [string, string, string, string];
};

export const QUESTIONS: readonly Question[] = [
  {
    theme: "tech",
    q: "Club Penguin opened its igloos to the world in which year?",
    answers: ["2005", "2002", "2008", "2010"],
  },
  {
    theme: "tech",
    q: "Which social network let you rank your friends in a Top 8?",
    answers: ["MySpace", "Friendster", "Bebo", "Hi5"],
  },
  {
    theme: "music",
    q: "Which singer had a hit with “Toxic”?",
    answers: [
      "Britney Spears",
      "Christina Aguilera",
      "Jessica Simpson",
      "Mandy Moore",
    ],
  },
  {
    theme: "tech",
    q: "Away messages and buddy lists belonged to which messenger?",
    answers: ["AIM", "ICQ", "Yahoo! Messenger", "Skype"],
  },
  {
    theme: "tech",
    q: "The first iPhone was unveiled in which year?",
    answers: ["2007", "2005", "2009", "2004"],
  },
  {
    theme: "tech",
    q: "Which site let you adopt virtual pets and explore the land of Neopia?",
    answers: ["Neopets", "Webkinz", "Habbo", "Gaia Online"],
  },
  {
    theme: "music",
    q: "“Hey Ya!” was a hit for which duo?",
    answers: ["OutKast", "The White Stripes", "Black Eyed Peas", "Daft Punk"],
  },
  {
    theme: "tech",
    q: "What language do the Sims speak?",
    answers: ["Simlish", "Sim-speak", "Plumbob", "Simanese"],
  },
  {
    theme: "tech",
    q: "Which flip phone was the one to have in hot pink?",
    answers: ["Motorola Razr", "Nokia 3310", "Sidekick", "BlackBerry Pearl"],
  },
  {
    theme: "screens",
    q: "Which Laguna Beach spin-off followed Lauren Conrad to LA?",
    answers: ["The Hills", "The O.C.", "Newlyweds", "Gossip Girl"],
  },
  {
    theme: "music",
    q: "Which singer released “Crazy in Love” in 2003?",
    answers: ["Beyoncé", "Ciara", "Ashanti", "Kelly Rowland"],
  },
  {
    theme: "tech",
    q: "YouTube was founded in which year?",
    answers: ["2005", "2003", "2007", "2009"],
  },
  {
    theme: "tech",
    q: "Which handheld from 2004 had two screens?",
    answers: ["Nintendo DS", "PSP", "Game Boy Advance", "N-Gage"],
  },
  {
    theme: "screens",
    q: "In Mean Girls, on Wednesdays they wear what?",
    answers: ["Pink", "Black", "Plaid", "Leopard print"],
  },
  {
    theme: "music",
    q: "Which band sang “Mr. Brightside”?",
    answers: ["The Killers", "The Strokes", "Franz Ferdinand", "Keane"],
  },
  {
    theme: "tech",
    q: "Facebook started out at which university?",
    answers: ["Harvard", "Stanford", "Yale", "MIT"],
  },
  {
    theme: "music",
    q: "Who sang “Since U Been Gone”?",
    answers: ["Kelly Clarkson", "Avril Lavigne", "Pink", "Hilary Duff"],
  },
  {
    theme: "screens",
    q: "Which sitcom's friends hung out at Central Perk?",
    answers: ["Friends", "Seinfeld", "How I Met Your Mother", "Will & Grace"],
  },
  {
    theme: "music",
    q: "Who sang “Hips Don't Lie”?",
    answers: ["Shakira", "Jennifer Lopez", "Paulina Rubio", "Nelly Furtado"],
  },
  {
    theme: "tech",
    q: "Microsoft's first games console launched in which year?",
    answers: ["2001", "1998", "2005", "2003"],
  },
  {
    theme: "music",
    q: "Who sang “Umbrella” in 2007?",
    answers: ["Rihanna", "Leona Lewis", "Fergie", "Keri Hilson"],
  },
  {
    theme: "screens",
    q: "The Fellowship of the Ring opened which film trilogy in 2001?",
    answers: ["The Lord of the Rings", "Harry Potter", "Narnia", "The Matrix"],
  },
  {
    theme: "music",
    q: "Who sang “Bad Romance”?",
    answers: ["Lady Gaga", "Katy Perry", "Kesha", "Madonna"],
  },
  {
    theme: "music",
    q: "Who sang “Hollaback Girl”?",
    answers: ["Gwen Stefani", "Fergie", "Pink", "Christina Milian"],
  },
  {
    theme: "screens",
    q: "American Idol first aired in which year?",
    answers: ["2002", "1999", "2005", "2000"],
  },
  {
    theme: "tech",
    q: "Which company made the BlackBerry?",
    answers: ["Research In Motion", "Nokia", "Palm", "Motorola"],
  },
  {
    theme: "music",
    q: "Who sang “Complicated” in 2002?",
    answers: [
      "Avril Lavigne",
      "Michelle Branch",
      "Vanessa Carlton",
      "Hilary Duff",
    ],
  },
  {
    theme: "screens",
    q: "Paris Hilton and Nicole Richie starred in which reality show?",
    answers: ["The Simple Life", "The Hills", "Newlyweds", "Laguna Beach"],
  },
  {
    theme: "tech",
    q: "Which plush toys came with a code for their own online world?",
    answers: ["Webkinz", "Beanie Babies", "Furby", "Bratz"],
  },
  {
    theme: "music",
    q: "Who sang “Hot in Herre” in 2002?",
    answers: ["Nelly", "Usher", "Ludacris", "Chingy"],
  },
  {
    theme: "tech",
    q: "Pokémon Ruby and Sapphire came out on which console?",
    answers: ["Game Boy Advance", "Nintendo DS", "GameCube", "Game Boy Color"],
  },
  {
    theme: "tech",
    q: "Which console came with the motion-sensing Wiimote?",
    answers: ["Wii", "PlayStation 3", "Xbox 360", "GameCube"],
  },
  {
    theme: "music",
    q: "Who sang “Single Ladies (Put a Ring on It)”?",
    answers: ["Beyoncé", "Rihanna", "Ciara", "Alicia Keys"],
  },
  {
    theme: "music",
    q: "Which singer had “Oops!... I Did It Again” in 2000?",
    answers: [
      "Britney Spears",
      "Christina Aguilera",
      "Jessica Simpson",
      "Mandy Moore",
    ],
  },
  {
    theme: "tech",
    q: "Wikipedia launched in which year?",
    answers: ["2001", "1998", "2004", "2006"],
  },
  {
    theme: "screens",
    q: "Which TV teen drama was set in Newport Beach?",
    answers: ["The O.C.", "One Tree Hill", "Gossip Girl", "90210"],
  },
  {
    theme: "screens",
    q: "Which 2001 animated film starred a green ogre and a talking donkey?",
    answers: ["Shrek", "Ice Age", "Monsters, Inc.", "Madagascar"],
  },
  {
    theme: "screens",
    q: "On which channel did Miley Cyrus star as Hannah Montana?",
    answers: ["Disney Channel", "Nickelodeon", "Cartoon Network", "MTV"],
  },
  {
    theme: "screens",
    q: "Lost, about plane crash survivors on an island, aired on which network?",
    answers: ["ABC", "NBC", "CBS", "Fox"],
  },
  {
    theme: "screens",
    q: "Which 2008 film starred Heath Ledger as the Joker?",
    answers: ["The Dark Knight", "Batman Begins", "Iron Man", "Watchmen"],
  },
  {
    theme: "screens",
    q: "Which 2009 film is set on the moon Pandora?",
    answers: ["Avatar", "District 9", "Star Trek", "Coraline"],
  },
  {
    theme: "screens",
    q: "Walter White is the chemistry teacher of which series?",
    answers: ["Breaking Bad", "The Wire", "Dexter", "The Sopranos"],
  },
];
