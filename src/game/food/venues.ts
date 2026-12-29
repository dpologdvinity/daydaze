// The food places of Daydaze: about 100 restaurants, cafes and street stalls,
// as pure data. Every name is original, and each menu has real dishes with
// placeholder coin prices (food is free until the wallet lands). A handful of
// venues name an interior room (`room`; two boba and matcha shops share one);
// the rest stand in the city as storefronts (storefronts.ts). Menu lines that
// differ by age tier go through `pick` in buildVenues: 18+ keeps the alcohol,
// 13+ gets a nonalcoholic stand-in and no `alcohol` tag.
import { activeTier, byTier, type ContentTier } from "../core/age.ts";
import type { RoomId } from "../core/roomTypes.ts";
import type { NeighborhoodId } from "../dialogue/types.ts";
import type { Drink } from "../effects/buzz.ts";

/** One menu line. */
export type MenuItem = {
  /** `<venue id>/<slugified name>`, unique across venues. */
  id: string;
  name: string;
  /** Placeholder coins; food is free until the wallet lands. */
  price: number;
  kind: "food" | "drink";
  /** The buzz drink an 18+ alcoholic item counts as; absent for everything else. */
  alcohol?: Drink;
};

/** How a venue is grouped in lists: street stalls, cafes, sit-down restaurants. */
export type FoodGroup = "food-street" | "cafe" | "restaurant";

/** One food place: a storefront in `neighborhood`, optionally with an interior. */
export type FoodVenue = {
  id: string;
  /** Original name shown on the sign. */
  name: string;
  /** A short cuisine label shown under the name. */
  cuisine: string;
  group: FoodGroup;
  /** Where its storefront stands (storefronts.ts falls back to Downtown). */
  neighborhood: NeighborhoodId;
  menu: readonly MenuItem[];
  /** The interior room behind a city door, when the venue has one. */
  room?: RoomId;
};

/** A compact menu row: name, price (placeholder coins), kind (default food),
 * optional alcohol class (an 18+ item only; the 13+ row passes undefined). */
type Entry = readonly [
  name: string,
  price: number,
  kind?: "food" | "drink",
  alcohol?: Drink | undefined,
];

/** Expands compact `Entry` rows into a `FoodVenue`; item ids are
 * `<venue id>/<slugified name>`, so they stay unique across venues. */
function venue(
  id: string,
  name: string,
  cuisine: string,
  group: FoodGroup,
  neighborhood: NeighborhoodId,
  menu: readonly Entry[],
  room?: RoomId,
): FoodVenue {
  return {
    id,
    name,
    cuisine,
    group,
    neighborhood,
    menu: menu.map(([itemName, price, kind = "food", alcohol]) => ({
      id: `${id}/${itemName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      name: itemName,
      price,
      kind,
      ...(alcohol ? { alcohol } : {}),
    })),
    ...(room ? { room } : {}),
  };
}

// Neighborhood ids shared by the venue rows below.
const DOWNTOWN = "downtown";
const NIGHTLIFE = "nightlife-row";
const MANILA = "little-manila";
const CHINATOWN = "chinatown-koreatown";
const ARTS = "arts-district";
const SUBURBIA = "suburbia";
const BEACHSIDE = "beachside";
const UPTOWN = "uptown";
const FAIRGROUND = "fairground";

/** Builds every venue for a content tier (food street stalls first, then
 * restaurants, then cafes, which also fixes storefront order); `pick` chooses the 18+ or 13+ text
 * where a menu line differs by tier. */
function buildVenues(tier: ContentTier): readonly FoodVenue[] {
  const pick = <T>(adult: T, teen: T): T => byTier(adult, teen, tier);
  const FOOD_STREET: readonly FoodVenue[] = [
    venue(
      "kain-tayo-turo-turo",
      "Point and Eat Kitchen",
      "Filipino turo-turo",
      "food-street",
      MANILA,
      [
        ["Adobo rice bowl", 8],
        ["Sinigang bowl", 9],
        ["Pancit canton plate", 7],
        ["Lumpia, four pieces", 5],
        ["Calamansi juice", 3, "drink"],
      ],
      "filipino-joint",
    ),
    venue(
      "carinderia-lola-ising",
      "Carinderia Lola Ising",
      "Filipino carinderia",
      "food-street",
      MANILA,
      [
        ["Tinola bowl", 7],
        ["Pinakbet with rice", 7],
        ["Lumpiang sariwa", 5],
        ["Sago at gulaman", 3, "drink"],
      ],
    ),
    venue(
      "crispy-crown",
      "Crispy Crown",
      "Fried chicken and sweet spaghetti",
      "food-street",
      DOWNTOWN,
      [
        ["Crown fried chicken, one piece", 6],
        ["Crown bucket of six", 24],
        ["Sweet sugar spaghetti", 7],
        ["Peach mango pie", 4],
        ["Strawberry soda float", 4, "drink"],
      ],
    ),
    venue(
      "purple-pandesal",
      "Purple Pandesal Bakery",
      "Ube bakery",
      "food-street",
      MANILA,
      [
        ["Ube cheese pandesal", 4],
        ["Ube crinkle cookies", 3],
        ["Ube ice cream scoop", 5],
        ["Ube latte", 5, "drink"],
      ],
      "ube-bakery",
    ),
    venue(
      "jade-whisk-matcha",
      "Jade Whisk Matcha",
      "Matcha bar",
      "food-street",
      CHINATOWN,
      [
        ["Iced matcha latte", 5, "drink"],
        ["Matcha cream cheese toast", 6],
        ["Matcha roll cake slice", 6],
        ["Hojicha float", 6, "drink"],
      ],
      "boba-matcha",
    ),
    venue(
      "pearl-ledger-boba",
      "Pearl Ledger Boba",
      "Boba tea shop",
      "food-street",
      CHINATOWN,
      [
        ["Brown sugar pearl milk tea", 5, "drink"],
        ["Taro milk tea", 5, "drink"],
        ["Lychee jelly tea", 5, "drink"],
        ["Crispy boba fries", 6],
      ],
      "boba-matcha",
    ),
    venue(
      "gogi-garden",
      "Gogi Garden Grill",
      "Korean BBQ",
      "food-street",
      CHINATOWN,
      [
        ["Marinated short rib, grilled", 16],
        ["Pork belly at the table", 12],
        ["Kimchi fried rice", 7],
        ["Barley tea", 2, "drink"],
      ],
    ),
    venue(
      "steam-ladle-ramen",
      "Steam Ladle Ramen",
      "Ramen counter",
      "food-street",
      DOWNTOWN,
      [
        ["Tonkotsu ramen", 11],
        ["Miso ramen with corn", 10],
        ["Gyoza, six", 6],
        ["Ginger soda", 3, "drink"],
      ],
      "ramen-shop",
    ),
    venue(
      "belt-sushi-yard",
      "Belt Sushi Yard",
      "Sushi conveyor",
      "food-street",
      NIGHTLIFE,
      [
        ["Salmon nigiri pair", 6],
        ["Tuna roll", 7],
        ["Edamame bowl", 4],
        ["Green tea, hot", 2, "drink"],
      ],
      "sushi-bar",
    ),
    venue(
      "corner-taco-truck",
      "Corner Taco Truck",
      "Taco truck",
      "food-street",
      NIGHTLIFE,
      [
        ["Al pastor taco", 3],
        ["Birria taco", 4],
        ["Elote cup", 4],
        ["Horchata", 3, "drink"],
      ],
    ),
    venue(
      "slice-window-thirteen",
      "Slice Window Thirteen",
      "Pizza by the slice",
      "food-street",
      NIGHTLIFE,
      [
        ["Cheese slice", 4],
        ["Pepperoni slice", 5],
        ["Garlic knots, four", 4],
        ["Lemon soda", 3, "drink"],
      ],
    ),
    venue(
      "jade-lantern-teahouse",
      "Jade Lantern Teahouse",
      "Dim sum teahouse",
      "food-street",
      CHINATOWN,
      [
        ["Shrimp dumplings, three", 6],
        ["Pork siu mai, four", 5],
        ["Egg tarts, two", 4],
        ["Jasmine tea pot", 3, "drink"],
      ],
    ),
    venue("pho-harbor", "Pho Harbor Bowls", "Pho shop", "food-street", ARTS, [
      ["Beef pho", 10],
      ["Chicken pho", 9],
      ["Spring rolls, two", 4],
      ["Iced coffee with milk", 3, "drink"],
    ]),
    venue(
      "night-market-thai",
      "Night Market Thai Stall",
      "Thai street food",
      "food-street",
      NIGHTLIFE,
      [
        ["Pad see ew", 8],
        ["Green curry rice", 9],
        ["Mango sticky rice", 5],
        ["Thai iced tea", 3, "drink"],
      ],
    ),
    venue("crepe-caravan", "Crepe Caravan", "Crêperie", "food-street", ARTS, [
      ["Ham and cheese galette", 7],
      ["Nutella crêpe", 5],
      ["Lemon sugar crêpe", 4],
      [
        pick("Cider, sparkling", "Sparkling apple juice"),
        4,
        "drink",
        pick("beer", undefined),
      ],
    ]),
    venue(
      "hole-story-bagels",
      "Hole Story Bagels",
      "Bagel deli",
      "food-street",
      ARTS,
      [
        ["Everything bagel with lox", 8],
        ["Plain bagel with cream cheese", 4],
        ["Pastrami sandwich", 9],
        ["Cold brew", 4, "drink"],
      ],
    ),
    venue(
      "all-night-diner",
      "All Night Diner",
      "24-hour diner",
      "food-street",
      DOWNTOWN,
      [
        ["Pancake stack", 6],
        ["Patty melt", 8],
        ["Hash browns", 3],
        ["Strawberry milkshake", 5, "drink"],
      ],
    ),
    venue(
      "glaze-lab-donuts",
      "Glaze Lab Donuts",
      "Donut shop",
      "food-street",
      SUBURBIA,
      [
        ["Maple glazed donut", 3],
        ["Sprinkle ring", 2],
        ["Passion fruit cruller", 4],
        ["Chai latte", 4, "drink"],
      ],
    ),
    venue(
      "gelato-pushcart",
      "Gelato Pushcart",
      "Gelato cart",
      "food-street",
      BEACHSIDE,
      [
        ["Pistachio gelato cup", 5],
        ["Stracciatella cone", 4],
        ["Sorbet trio", 5],
        ["Affogato", 5, "drink"],
      ],
    ),
    venue(
      "halal-night-cart",
      "Halal Night Cart",
      "Late-night halal cart",
      "food-street",
      DOWNTOWN,
      [
        ["Chicken over rice", 8],
        ["Lamb gyro wrap", 7],
        ["Falafel plate", 6],
        ["Mint lemonade", 3, "drink"],
      ],
    ),
    venue(
      "yunnan-mushroom-pot",
      "Yunnan Mushroom Pot",
      "Mushroom hot pot",
      "food-street",
      UPTOWN,
      [
        ["Wild mushroom broth for one", 14],
        ["Tofu and greens platter", 8],
        ["Sliced beef for the pot", 9],
        ["Mushroom tea", 3, "drink"],
      ],
    ),
  ];

  const RESTAURANTS: readonly FoodVenue[] = [
    venue(
      "lechon-kamayan-hall",
      "Lechon and Kamayan Hall",
      "Lechon and boodle fight",
      "restaurant",
      MANILA,
      [
        ["Lechon belly platter", 18],
        ["Boodle fight tray for two", 22],
        ["Garlic rice, big bowl", 4],
        ["Sago gulaman", 3, "drink"],
      ],
      "kamayan-hall",
    ),
    venue(
      "skewer-yard-manila",
      "Skewer Yard",
      "Filipino BBQ skewers",
      "restaurant",
      MANILA,
      [
        ["Isaw skewers, three", 4],
        ["Chicken inasal stick", 4],
        ["Pork barbecue stick", 4],
        ["Coconut water", 3, "drink"],
      ],
    ),
    venue(
      "silog-sunrise",
      "Silog Sunrise",
      "Silog breakfast",
      "restaurant",
      MANILA,
      [
        ["Tapsilog plate", 8],
        ["Longsilog plate", 7],
        ["Sunny egg and garlic rice", 5],
        ["Hot chocolate", 3, "drink"],
      ],
    ),
    venue(
      "sinigang-and-co",
      "Sinigang & Co.",
      "Filipino home cooking",
      "restaurant",
      MANILA,
      [
        ["Pork sinigang", 11],
        ["Chicken adobo", 10],
        ["Kare-kare", 13],
        ["Garlic rice", 2],
        ["Sago't gulaman", 3, "drink"],
      ],
    ),
    venue(
      "pancit-palace",
      "Pancit Palace",
      "Filipino noodle house",
      "restaurant",
      MANILA,
      [
        ["Pancit canton", 8],
        ["Pancit palabok", 9],
        ["Lumpia shanghai", 6],
        ["Calamansi juice", 3, "drink"],
      ],
    ),
    venue(
      "bicol-express-grill",
      "Bicol Express Grill",
      "Bicolano grill",
      "restaurant",
      MANILA,
      [
        ["Bicol express", 10],
        ["Laing", 8],
        ["Inihaw na liempo", 11],
        ["Buko juice", 3, "drink"],
      ],
    ),
    venue(
      "sisig-sizzle",
      "Sisig Sizzle",
      "Kapampangan sizzling plates",
      "restaurant",
      MANILA,
      [
        ["Pork sisig", 10],
        ["Tofu sisig", 9],
        ["Chicken inasal", 10],
        ["Calamansi soda", 3, "drink"],
      ],
    ),
    venue(
      "kapihan-barako",
      "Kapihan Barako",
      "Kapeng barako cafe",
      "cafe",
      MANILA,
      [
        ["Kapeng barako", 4, "drink"],
        ["Spanish latte", 5, "drink"],
        ["Ensaymada", 4],
        ["Pandesal with kesong puti", 4],
      ],
    ),
    venue(
      "halo-halo-haus",
      "Halo-Halo Haus",
      "Filipino dessert cafe",
      "cafe",
      MANILA,
      [
        ["Halo-halo", 6],
        ["Ube halaya", 4],
        ["Leche flan", 4],
        ["Buko pandan", 4],
        ["Mais con yelo", 5],
      ],
      "halo-halo-cafe",
    ),
    venue(
      "merienda-corner",
      "Merienda Corner",
      "Filipino street snacks",
      "food-street",
      MANILA,
      [
        ["Turon", 3],
        ["Banana cue", 3],
        ["Puto and kutsinta", 3],
        ["Taho", 3, "drink"],
      ],
    ),
    venue(
      "saffron-lane-curry",
      "Saffron Lane Curry House",
      "Indian curry",
      "restaurant",
      DOWNTOWN,
      [
        ["Butter chicken bowl", 10],
        ["Chana masala", 8],
        ["Garlic naan", 3],
        ["Mango lassi", 4, "drink"],
      ],
    ),
    venue(
      "dosa-counter",
      "Dosa Counter",
      "South Indian dosa",
      "restaurant",
      ARTS,
      [
        ["Masala dosa", 8],
        ["Idli, three", 5],
        ["Filter coffee", 3, "drink"],
        ["Coconut chutney cup", 2],
      ],
    ),
    venue(
      "momo-stand",
      "Himalaya Momo Stand",
      "Momo dumplings",
      "restaurant",
      ARTS,
      [
        ["Steamed chicken momo", 6],
        ["Spicy buff momo", 6],
        ["Tomato achar", 2],
        ["Butter tea", 3, "drink"],
      ],
    ),
    venue(
      "hand-pull-noodle",
      "Hand-Pulled Noodle Shop",
      "Hand-pulled noodles",
      "restaurant",
      CHINATOWN,
      [
        ["Beef noodle soup", 10],
        ["Cumin lamb noodles", 9],
        ["Cold sesame noodles", 6],
        ["Soy milk", 2, "drink"],
      ],
    ),
    venue(
      "ember-sichuan-pot",
      "Ember Sichuan Hot Pot",
      "Sichuan hot pot",
      "restaurant",
      CHINATOWN,
      [
        ["Mala broth for one", 15],
        ["Lotus root platter", 6],
        ["Shrimp paste balls", 7],
        ["Plum soda", 3, "drink"],
      ],
    ),
    venue(
      "golden-duck-house",
      "Golden Duck House",
      "Peking duck",
      "restaurant",
      CHINATOWN,
      [
        ["Half roast duck", 24],
        ["Duck pancakes, six", 8],
        ["Duck soup", 6],
        ["Jasmine tea pot", 3, "drink"],
      ],
    ),
    venue(
      "izakaya-tamashi",
      pick("Izakaya Tamashi", "Tamashi Kitchen"),
      pick("Japanese izakaya", "Japanese small plates"),
      "restaurant",
      NIGHTLIFE,
      [
        ["Chicken karaage", 7],
        ["Agedashi tofu", 6],
        ["Seaweed salad", 5],
        [
          pick("Sake flight", "Tea flight"),
          6,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
    ),
    venue(
      "yakitori-ember",
      "Yakitori Ember",
      "Yakitori bar",
      "restaurant",
      NIGHTLIFE,
      [
        ["Chicken thigh skewers, two", 5],
        ["Chicken meatball skewer", 4],
        ["Shishito peppers", 4],
        [
          pick("Yuzu sour", "Yuzu soda"),
          5,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
    ),
    venue(
      "griddle-okonomi",
      "Okonomi Griddle",
      "Okonomiyaki",
      "restaurant",
      NIGHTLIFE,
      [
        ["Pork okonomiyaki", 9],
        ["Squid and cabbage pancake", 9],
        ["Yakisoba", 7],
        ["Melon soda", 3, "drink"],
      ],
    ),
    venue(
      "seoul-fried-pub",
      pick("Seoul Fried Chicken Pub", "Seoul Fried Chicken House"),
      "Korean fried chicken",
      "restaurant",
      NIGHTLIFE,
      [
        ["Soy garlic fried chicken", 13],
        ["Spicy sweet chicken", 13],
        ["Pickled radish", 2],
        [
          pick("Makgeolli", "Sweet rice punch"),
          6,
          "drink",
          pick("beer", undefined),
        ],
      ],
    ),
    venue(
      "rice-cake-stall",
      "Tteok Street Stall",
      "Tteokbokki",
      "restaurant",
      CHINATOWN,
      [
        ["Spicy rice cakes", 6],
        ["Cheese rice cakes", 7],
        ["Fish cake skewer", 3],
        ["Barley tea", 2, "drink"],
      ],
    ),
    venue(
      "aloha-poke-plates",
      "Aloha Poke and Plates",
      "Poke and plate lunch",
      "restaurant",
      BEACHSIDE,
      [
        ["Ahi poke bowl", 9],
        ["Kalua pork plate lunch", 8],
        ["Mac salad scoop", 3],
        ["Pineapple juice", 3, "drink"],
      ],
    ),
    venue("taqueria-sol", "Taqueria Sol", "Taqueria", "restaurant", NIGHTLIFE, [
      ["Carnitas tacos, three", 7],
      ["Fish tacos, two", 6],
      ["Street corn", 3],
      ["Agua fresca", 3, "drink"],
    ]),
    venue(
      "tex-mex-cantina",
      pick("Cactus Cantina", "Cactus Kitchen"),
      pick("Tex-Mex cantina", "Tex-Mex kitchen"),
      "restaurant",
      NIGHTLIFE,
      [
        ["Chili con queso", 6],
        ["Cheese enchiladas", 9],
        ["Chips and salsa", 4],
        [
          pick("Frozen margarita", "Frozen limeade"),
          6,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
    ),
    venue(
      "ceviche-costa",
      "Ceviche Costa",
      "Peruvian ceviche",
      "restaurant",
      BEACHSIDE,
      [
        ["Classic ceviche", 11],
        ["Leche de tigre shot", 4, "drink"],
        ["Sweet potato and corn", 4],
        ["Chicha morada", 3, "drink"],
      ],
    ),
    venue(
      "churrasco-house",
      "Churrasco House",
      "Brazilian churrascaria",
      "restaurant",
      DOWNTOWN,
      [
        ["Picanha cut, carved", 20],
        ["Garlic sausage skewer", 8],
        ["Cheese bread basket", 5],
        ["Guarana soda", 3, "drink"],
      ],
    ),
    venue(
      "pampa-grill",
      "Pampa Grill",
      "Argentinian grill",
      "restaurant",
      DOWNTOWN,
      [
        ["Asado ribs", 18],
        ["Chimichurri steak", 17],
        ["Provoleta cheese", 7],
        [
          pick("Malbec, glass", "Grape juice, glass"),
          7,
          "drink",
          pick("beer", undefined),
        ],
      ],
    ),
    venue(
      "havana-sandwich-counter",
      "Havana Sandwich Counter",
      "Cuban sandwich counter",
      "restaurant",
      ARTS,
      [
        ["Pressed roast pork sandwich", 8],
        ["Ham and swiss pressed sandwich", 7],
        ["Plantain chips", 3],
        ["Guava soda", 3, "drink"],
      ],
    ),
    venue(
      "lechonera-boricua",
      "Lechonera Boricua",
      "Puerto Rican lechonera",
      "restaurant",
      MANILA,
      [
        ["Roast pork plate", 10],
        ["Pork and rice pincho", 6],
        ["Tostones", 4],
        ["Coquito", 5, "drink"],
      ],
    ),
    venue(
      "jerk-shack-harbour",
      "Jerk Shack Harbour",
      "Caribbean jerk",
      "restaurant",
      BEACHSIDE,
      [
        ["Jerk chicken plate", 10],
        ["Jerk tofu plate", 9],
        ["Rice and peas", 3],
        ["Ginger beer", 3, "drink"],
      ],
    ),
    venue(
      "patty-palace",
      "Patty Palace",
      "Jamaican patty shop",
      "restaurant",
      SUBURBIA,
      [
        ["Beef patty", 3],
        ["Chicken patty", 3],
        ["Coco bread", 2],
        ["Sorrel drink", 3, "drink"],
      ],
    ),
    venue(
      "soul-kitchen-south",
      "Sweet Magnolia Kitchen",
      "Southern soul food",
      "restaurant",
      SUBURBIA,
      [
        ["Fried catfish platter", 11],
        ["Mac and cheese scoop", 5],
        ["Collard greens", 4],
        ["Peach sweet tea", 3, "drink"],
      ],
    ),
    venue(
      "crawfish-boil-shack",
      "Bayou Crawfish Boil",
      "Cajun crawfish boil",
      "restaurant",
      BEACHSIDE,
      [
        ["Crawfish boil, one pound", 14],
        ["Corn on the cob", 3],
        ["Andouille sausage", 5],
        ["Lemonade", 3, "drink"],
      ],
    ),
    venue(
      "texas-smokehouse",
      "Lone Star Smokehouse",
      "Texas BBQ",
      "restaurant",
      SUBURBIA,
      [
        ["Brisket plate", 14],
        ["Pork ribs, half rack", 12],
        ["Jalapeno cornbread", 4],
        ["Root beer", 3, "drink"],
      ],
    ),
    venue(
      "steakhouse-fifth",
      "Fifth Avenue Chophouse",
      "New York steakhouse",
      "restaurant",
      UPTOWN,
      [
        ["Strip steak", 28],
        ["Creamed spinach", 7],
        ["Baked potato", 5],
        [
          pick("Old fashioned", "Smoked orange soda"),
          9,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
    ),
    venue(
      "burger-barn",
      "Burger Barn",
      "Burger joint",
      "restaurant",
      SUBURBIA,
      [
        ["Double cheeseburger", 9],
        ["Shoestring fries", 4],
        ["Onion rings", 5],
        ["Chocolate shake", 5, "drink"],
      ],
    ),
    venue(
      "hot-dog-stand",
      "Ballpark Hot Dog Stand",
      "Hot dog stand",
      "restaurant",
      FAIRGROUND,
      [
        ["Chili cheese dog", 5],
        ["Plain dog with mustard", 3],
        ["Pretzel bites", 4],
        ["Cream soda", 3, "drink"],
      ],
    ),
    venue(
      "chippy-harbour",
      "Harbour Chippy",
      "Fish and chips",
      "restaurant",
      BEACHSIDE,
      [
        ["Battered cod and chips", 9],
        ["Mushy peas cup", 3],
        ["Scallop bites", 6],
        ["Cloudy lemonade", 3, "drink"],
      ],
    ),
    venue(
      "trattoria-bella",
      "Trattoria Bella Strada",
      "Italian trattoria",
      "restaurant",
      UPTOWN,
      [
        ["Tagliatelle al ragu", 13],
        ["Burrata and tomato", 9],
        ["Focaccia basket", 4],
        [
          pick("House red, glass", "Sparkling grape juice, glass"),
          6,
          "drink",
          pick("beer", undefined),
        ],
      ],
    ),
    venue(
      "pizzeria-forno",
      "Pizzeria Forno Nove",
      "Neapolitan pizzeria",
      "restaurant",
      UPTOWN,
      [
        ["Margherita pie", 11],
        ["Diavola pie", 13],
        ["Fried dough bites", 5],
        ["Sparkling water", 2, "drink"],
      ],
    ),
    venue(
      "pasta-bar-spool",
      "Spool Pasta Bar",
      "Pasta bar",
      "restaurant",
      ARTS,
      [
        ["Build-your-own fettuccine", 10],
        ["Baked penne tray", 9],
        ["Garlic bread", 4],
        ["Italian soda", 3, "drink"],
      ],
    ),
    venue(
      "tapas-rojo",
      "Tapas Rojo",
      "Spanish tapas",
      "restaurant",
      NIGHTLIFE,
      [
        ["Patatas bravas", 6],
        ["Gambas al ajillo", 10],
        ["Jamon board", 12],
        [
          pick("Sangria jug", "Fruit punch jug"),
          9,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
    ),
    venue(
      "gyro-corner",
      "Gyro Corner",
      "Greek gyro shop",
      "restaurant",
      DOWNTOWN,
      [
        ["Chicken gyro", 7],
        ["Lamb gyro", 8],
        ["Lemon potatoes", 4],
        ["Frappe", 4, "drink"],
      ],
    ),
    venue(
      "kebab-grill-night",
      "Kebab Grill Night",
      "Turkish kebab grill",
      "restaurant",
      DOWNTOWN,
      [
        ["Adana kebab plate", 11],
        ["Chicken shish plate", 10],
        ["Turkish flatbread", 3],
        ["Ayran", 2, "drink"],
      ],
    ),
    venue(
      "mezze-cedar",
      "Cedar Mezze House",
      "Lebanese mezze",
      "restaurant",
      UPTOWN,
      [
        ["Hummus and bread", 5],
        ["Shawarma plate", 10],
        ["Fattoush salad", 6],
        ["Mint tea pot", 3, "drink"],
      ],
    ),
    venue(
      "injera-highlands",
      "Highlands Injera Kitchen",
      "Ethiopian injera",
      "restaurant",
      ARTS,
      [
        ["Vegetable combo on injera", 9],
        ["Lentil stew", 7],
        ["Spiced beef tibs", 11],
        ["Buna coffee", 3, "drink"],
      ],
    ),
    venue(
      "jollof-house",
      "Jollof House",
      "Nigerian jollof",
      "restaurant",
      SUBURBIA,
      [
        ["Party jollof with plantain", 9],
        ["Suya skewers", 6],
        ["Puff puff, four", 3],
        ["Zobo", 3, "drink"],
      ],
    ),
    venue(
      "tagine-medina",
      "Medina Tagine House",
      "Moroccan tagine",
      "restaurant",
      UPTOWN,
      [
        ["Lamb tagine", 14],
        ["Chicken with preserved lemon", 12],
        ["Msemen flatbread", 4],
        ["Orange blossom water", 3, "drink"],
      ],
    ),
    venue(
      "bistro-rue",
      "Bistro Rue Vert",
      "French bistro",
      "restaurant",
      UPTOWN,
      [
        ["Steak frites", 16],
        ["Onion soup", 7],
        ["Croque monsieur", 8],
        [
          pick("Kir royale", "Cassis soda"),
          7,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
      "bistro",
    ),
    venue(
      "fondue-chalet",
      "Fondue Chalet",
      "Fondue chalet",
      "restaurant",
      FAIRGROUND,
      [
        ["Cheese fondue for two", 14],
        ["Chocolate fondue for two", 12],
        ["Bread and pickle basket", 4],
        [pick("Hot spiced cider", "Hot apple punch"), 4, "drink"],
      ],
    ),
    venue(
      "bierhaus-kraft",
      pick("Bierhaus Kraft", "Haus Kraft"),
      pick("German beer hall", "German hall"),
      "restaurant",
      FAIRGROUND,
      [
        ["Soft pretzel with mustard", 5],
        ["Schnitzel plate", 12],
        ["Sausage platter", 10],
        [
          pick("Lager stein", "Malt soda stein"),
          5,
          "drink",
          pick("beer", undefined),
        ],
      ],
    ),
    venue(
      "meatball-cafeteria",
      "Meatball Cafeteria",
      "Swedish meatball cafeteria",
      "restaurant",
      SUBURBIA,
      [
        ["Meatballs with lingonberry", 9],
        ["Dill potatoes", 4],
        ["Cinnamon bun", 3],
        ["Lingonberry juice", 3, "drink"],
      ],
    ),
    venue(
      "green-bowl-vegan",
      "Green Bowl Vegan",
      "Vegan bowls",
      "restaurant",
      ARTS,
      [
        ["Tofu grain bowl", 9],
        ["Jackfruit tacos", 8],
        ["Cashew cheese plate", 6],
        ["Cold-pressed green juice", 4, "drink"],
      ],
    ),
    venue(
      "salad-spot-leaf",
      "Leaf and Salt Salads",
      "Salad spot",
      "restaurant",
      DOWNTOWN,
      [
        ["Harvest salad", 8],
        ["Chicken caesar", 9],
        ["Grain and herb salad", 7],
        ["Sparkling lemon tonic", 3, "drink"],
      ],
    ),
    venue(
      "oyster-bar-tide",
      "Tide Oyster Bar",
      "Oyster and seafood bar",
      "restaurant",
      BEACHSIDE,
      [
        ["Half dozen oysters", 12],
        ["Seafood tower for two", 30],
        ["Lobster roll", 15],
        [
          pick("Dry martini", "Cucumber sparkler"),
          9,
          "drink",
          pick("cocktail", undefined),
        ],
      ],
    ),
    venue(
      "omakase-ten-seats",
      "Ten Seats Omakase",
      "Rooftop omakase",
      "restaurant",
      UPTOWN,
      [
        ["Chef's selection, five courses", 40],
        ["Seasonal sashimi plate", 22],
        ["Miso soup", 4],
        [
          pick("Sake pour", "Hot barley tea"),
          8,
          "drink",
          pick("shot", undefined),
        ],
      ],
    ),
    venue(
      "tasting-room-lune",
      "Lune Tasting Room",
      "Tasting-menu date restaurant",
      "restaurant",
      UPTOWN,
      [
        ["Seven-course tasting menu", 45],
        [
          pick("Wine pairing", "Juice pairing"),
          20,
          "drink",
          pick("cocktail", undefined),
        ],
        ["Bread and butter course", 5],
        ["Dessert trio", 9],
      ],
      "lune",
    ),
    venue(
      "drive-in-skate-diner",
      "Skate-Up Drive-In Diner",
      "Drive-in diner with skating servers",
      "restaurant",
      SUBURBIA,
      [
        ["Double burger combo", 10],
        ["Chili fries", 5],
        ["Banana split", 6],
        ["Chocolate malt", 5, "drink"],
      ],
      "skate-diner",
    ),
  ];

  const CAFES: readonly FoodVenue[] = [
    venue(
      "page-turner-bookshop",
      "The Page Turner Bookshop Cafe",
      "Bookshop cafe",
      "cafe",
      ARTS,
      [
        ["Chai and scone", 5],
        ["Lemon bars", 4],
        ["Cardamom latte", 5, "drink"],
        ["Reading nook soup", 7],
      ],
    ),
    venue(
      "whisker-cat-cafe",
      "Whisker Lounge Cat Cafe",
      "Cat cafe",
      "cafe",
      ARTS,
      [
        ["Kitten cupcake", 4],
        ["Cat-shaped sugar cookie", 3],
        ["Honey milk", 3, "drink"],
        ["Tuna melt", 7],
      ],
    ),
    venue("waggle-dog-cafe", "Waggle Dog Cafe", "Dog cafe", "cafe", BEACHSIDE, [
      ["Pup-cup", 2],
      ["Peanut butter bagel", 4],
      ["Puppy latte, no coffee", 3, "drink"],
      ["Turkey wrap", 7],
    ]),
    venue(
      "fern-and-fig-plants",
      "Fern and Fig Plant Cafe",
      "Plant cafe",
      "cafe",
      UPTOWN,
      [
        ["Avocado toast", 7],
        ["Green smoothie", 5, "drink"],
        ["Fig and goat cheese tart", 6],
        ["Herbal sparkler", 4, "drink"],
      ],
    ),
    venue(
      "dial-up-internet-cafe",
      "Dial-Up Internet Cafe",
      "Y2K internet cafe",
      "cafe",
      DOWNTOWN,
      [
        ["Blue raspberry slush", 4, "drink"],
        ["Cheese puff bowl", 4],
        ["Flip-phone sundae", 6],
        ["Dial tone cold brew", 4, "drink"],
      ],
    ),
    venue(
      "dice-and-brew",
      "Dice and Brew Board Cafe",
      "Board-game cafe",
      "cafe",
      ARTS,
      [
        ["Loaded nachos", 8],
        ["Pot of house tea", 3, "drink"],
        ["Sliders, three", 7],
        ["Sticky toffee bar", 4],
      ],
    ),
    venue("espresso-yard", "Espresso Yard", "Espresso bar", "cafe", DOWNTOWN, [
      ["Double espresso", 3, "drink"],
      ["Flat white", 4, "drink"],
      ["Almond croissant", 5],
      ["Cortado", 3, "drink"],
    ]),
    venue(
      "maison-pastel-patisserie",
      "Maison Pastel Patisserie",
      "Parisian patisserie",
      "cafe",
      UPTOWN,
      [
        ["Pain au chocolat", 4],
        ["Raspberry macaron", 3],
        ["Ispahan slice", 7],
        ["Hot chocolate, dark", 4, "drink"],
      ],
    ),
    venue(
      "kissaten-harbour-light",
      "Harbour Light Kissaten",
      "Japanese kissaten",
      "cafe",
      CHINATOWN,
      [
        ["Siphon coffee", 5, "drink"],
        ["Egg sandwich", 6],
        ["Cheesecake slice", 5],
        ["Cream soda", 3, "drink"],
      ],
    ),
    venue(
      "bingsu-snow-room",
      "Snow Room Bingsu Cafe",
      "Korean bingsu cafe",
      "cafe",
      CHINATOWN,
      [
        ["Strawberry milk bingsu", 8],
        ["Injeolmi bingsu", 8],
        ["Choco banana bingsu", 9],
        ["Citron tea", 4, "drink"],
      ],
    ),
    venue(
      "cha-chaan-yuen",
      "Cha Chaan Yuen",
      "Cha chaan teng",
      "cafe",
      CHINATOWN,
      [
        ["Pineapple bun with butter", 4],
        ["Milk tea, hot", 3, "drink"],
        ["Macaroni soup with ham", 7],
        ["Silk stocking tea", 3, "drink"],
      ],
    ),
    venue(
      "night-market-tea-row",
      "Night Market Tea Row",
      "Taiwanese night-market row",
      "cafe",
      CHINATOWN,
      [
        ["Oyster omelette", 7],
        ["Pepper bun", 4],
        ["Ginger brown sugar tea", 4, "drink"],
        ["Stinky tofu cup", 5],
      ],
    ),
    venue(
      "ca-phe-sidewalk-stand",
      "Sidewalk Ca Phe Stand",
      "Vietnamese ca phe stand",
      "cafe",
      ARTS,
      [
        ["Iced coffee with condensed milk", 4, "drink"],
        ["Egg coffee", 5, "drink"],
        ["Banh mi, half", 5],
        ["Coconut jelly", 3],
      ],
    ),
    venue(
      "baklava-coffee-house",
      "Baklava and Coffee House",
      "Turkish coffee and baklava",
      "cafe",
      FAIRGROUND,
      [
        ["Turkish coffee, sweet", 4, "drink"],
        ["Pistachio baklava, two", 5],
        ["Lokum box", 4],
        ["Rose lemonade", 3, "drink"],
      ],
    ),
    venue(
      "mint-tea-medina-lounge",
      "Medina Mint Tea Lounge",
      "Moroccan mint-tea lounge",
      "cafe",
      UPTOWN,
      [
        ["Fresh mint tea pot", 4, "drink"],
        ["Almond cookies", 4],
        ["Honey crepe", 6],
        ["Orange juice", 3, "drink"],
      ],
    ),
    venue(
      "tea-and-scones-albion",
      "Albion Afternoon Tea",
      "British afternoon tea",
      "cafe",
      UPTOWN,
      [
        ["Full afternoon tea for two", 16],
        ["Cucumber sandwiches", 6],
        ["Clotted cream scone", 4],
        ["Earl gray pot", 4, "drink"],
      ],
    ),
    venue(
      "juice-jam-bar",
      "Juice Jam Bar",
      "Juice and smoothie bar",
      "cafe",
      BEACHSIDE,
      [
        ["Mango carrot juice", 5, "drink"],
        ["Berry protein smoothie", 6, "drink"],
        ["Acai bowl, small", 7],
        ["Ginger shot", 3, "drink"],
      ],
    ),
    venue(
      "acai-shack-shore",
      "Acai Shack Shore",
      "Acai shack",
      "cafe",
      BEACHSIDE,
      [
        ["Acai bowl with granola", 7],
        ["Acai cup with banana", 6],
        ["Guarana fizz", 3, "drink"],
        ["Coconut water", 3, "drink"],
      ],
    ),
    venue(
      "pastel-dessert-parlor",
      "Pastel Dessert Parlor",
      "Pastel dessert parlor",
      "cafe",
      ARTS,
      [
        ["Cloud cake with sprinkles", 6],
        ["Honeydew pudding", 5],
        ["Strawberry cloud float", 5, "drink"],
        ["Lavender pudding cup", 5],
      ],
    ),
    venue(
      "cereal-bar-crunch",
      "Crunch Cereal Bar",
      "Cereal bar",
      "cafe",
      SUBURBIA,
      [
        ["Build-a-bowl cereal", 5],
        ["Marshmallow milk", 3, "drink"],
        ["Cereal milk shot", 3, "drink"],
        ["Cereal cookie", 3],
      ],
    ),
    venue(
      "waffle-stand-sugarcone",
      "Sugar Cone Waffle Stand",
      "Crepe and waffle stand",
      "cafe",
      SUBURBIA,
      [
        ["Liege waffle with pearl sugar", 5],
        ["Waffle sandwich with ham", 6],
        ["Hot cocoa", 3, "drink"],
        ["Whipped cream crepe", 5],
      ],
    ),
    venue(
      "churro-cart-cinnamon",
      "Cinnamon Churro Cart",
      "Churro cart",
      "cafe",
      FAIRGROUND,
      [
        ["Churros with chocolate", 4],
        ["Cinnamon sugar churros, three", 4],
        ["Horchata cup", 3, "drink"],
        ["Dulce de leche dip", 4],
      ],
    ),
    venue(
      "cupcake-kitchen-sprinkle",
      "Sprinkle Cupcake Kitchen",
      "Cupcake bakery",
      "cafe",
      SUBURBIA,
      [
        ["Vanilla cupcake", 4],
        ["Salted caramel cupcake", 5],
        ["Red velvet cupcake", 5],
        ["Milk tea cupcake", 5],
      ],
    ),
    venue(
      "cookie-dough-dreams",
      "Cookie Dough Dreams",
      "Cookie dough shop",
      "cafe",
      SUBURBIA,
      [
        ["Raw cookie dough cup", 5],
        ["Chocolate chip dough scoop", 4],
        ["Cookie dough milkshake", 6, "drink"],
        ["Warm sugar cookie", 3],
      ],
    ),
    venue(
      "mochi-donut-hut",
      "Mochi Donut Hut",
      "Mochi donut shop",
      "cafe",
      CHINATOWN,
      [
        ["Mochi donut, matcha", 4],
        ["Mochi donut, black sesame", 4],
        ["Mochi donut, strawberry", 4],
        ["Roasted barley tea", 3, "drink"],
      ],
    ),
    venue(
      "pick-and-mix-candy-shop",
      "Pick and Mix Candy Shop",
      "Pick-and-mix candy store",
      "cafe",
      FAIRGROUND,
      [
        ["Candy scoop, one pound", 6],
        ["Sour gummy bag", 4],
        ["Rock candy stick", 3],
        ["Fizzy cola cup", 3, "drink"],
      ],
    ),
    venue(
      "chocolate-hearth",
      "Chocolate Hearth",
      "Chocolate shop",
      "cafe",
      UPTOWN,
      [
        ["Hot chocolate, spiced", 5, "drink"],
        ["Truffle box, six", 9],
        ["Chocolate fondue cup", 6],
        ["Bonbon of the day", 4],
      ],
    ),
    venue(
      "all-hours-corner-store",
      "All Hours Corner Store",
      "24-hour convenience store",
      "cafe",
      DOWNTOWN,
      [
        ["Hot dog roller", 3],
        ["Instant noodle cup", 3],
        ["Energy drink", 4, "drink"],
        ["Iced tea bottle", 3, "drink"],
      ],
    ),
  ];

  return [...FOOD_STREET, ...RESTAURANTS, ...CAFES];
}

/** Every venue as `tier` sees it: 18+ keeps the bars' alcohol, 13+ serves mocktails and soft drinks. */
export const foodVenuesFor = buildVenues;

/** Every venue for the tier active in this session. */
export const FOOD_VENUES: readonly FoodVenue[] = buildVenues(activeTier());

// Id lookup for `venueById`, built once at load.
const VENUE_INDEX = new Map(FOOD_VENUES.map((v) => [v.id, v] as const));

/** The venue with this id, or undefined. */
export function venueById(id: string): FoodVenue | undefined {
  return VENUE_INDEX.get(id);
}

/** Finds a menu item by its id and the venue that serves it (undefined when
 * no venue does). */
export function menuItemById(
  id: string,
): { venue: FoodVenue; item: MenuItem } | undefined {
  for (const venue of FOOD_VENUES) {
    const item = venue.menu.find((m) => m.id === id);
    if (item) return { venue, item };
  }
  return undefined;
}
