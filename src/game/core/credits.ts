// Third-party sources shown in the in-game credits screen: audio, 3D models,
// textures, animations and code libraries, each with author, license and link.
// A test checks this table against the asset ledger in docs/assets.md, so add
// an asset to both. Pure data plus `creditsFor`, which hides 18+ entries.
import { allows, type ContentTier } from "./age.ts";
/** One third-party asset credit shown in the in-game credits screen. */
export interface Credit {
  /** The asset's name as its source titles it. */
  readonly title: string;
  /** Creator or organization to credit. */
  readonly author: string;
  /** License name, e.g. "CC0 1.0" or "CC BY 4.0". */
  readonly license: string;
  /** Where the asset came from. */
  readonly url: string;
  /** What it is used for in the game, and any edits made to it. */
  readonly usedFor: string;
  /** Show only at the adult tier (18+ content). */
  readonly adultOnly?: boolean;
}

/** All credits, grouped by section title (Audio, models, textures...). A test
 * checks they match docs/assets.md. Entries with `adultOnly` show only at
 * the adult tier (see `allows` in age.ts). */
export const CREDITS: readonly {
  readonly title: string;
  readonly entries: readonly Credit[];
}[] = [
  {
    title: "Audio",
    entries: [
      {
        title: "tape bandages rip",
        author: "SecureSubset",
        license: "CC0 1.0",
        url: "https://freesound.org/people/SecureSubset/sounds/800275/",
        usedFor:
          "Successful hospital treatment; faded and encoded to mono Opus.",
      },
      {
        title: "Fuel pump",
        author: "Nomracer",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Nomracer/sounds/750486/",
        usedFor:
          "Gas station refueling start click, motor loop and shutoff click; trimmed, normalized and encoded to mono Opus.",
      },
      {
        title: "Cash Register",
        author: "sidequesting",
        license: "CC0 1.0",
        url: "https://freesound.org/people/sidequesting/sounds/542568/",
        usedFor:
          "Successful clothing and accessory purchases; trimmed and faded.",
      },
      {
        title: "buttonswitch.mp3",
        author: "Autobot8299",
        license: "CC0 1.0",
        url: "https://freesound.org/s/833766/",
        usedFor:
          "Vending machine button press; trimmed, faded and encoded to mono Opus.",
      },
      {
        title: "coin-collect.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878612/",
        usedFor:
          "Vending machine payment accepted; trimmed, faded and encoded to mono Opus.",
      },
      {
        title: "bag-drop-hard-surface-1.wav",
        author: "BenjaminNelan",
        license: "CC0 1.0",
        url: "https://freesound.org/people/BenjaminNelan/sounds/584440/",
        usedFor:
          "Vending machine item drop clunk; trimmed, faded and encoded to mono Opus.",
      },
      {
        title: "ui-click-crisp.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878236/",
        usedFor:
          "Vending machine insufficient-funds error click; trimmed, faded and encoded to mono Opus.",
      },
      {
        title: "cash register chching",
        author: "disman",
        license: "CC0 1.0",
        url: "https://freesound.org/people/disman/sounds/728224/",
        usedFor: "18+ pouch: successful purchase.",
        adultOnly: true,
      },
      {
        title: "Twinkle Star Sparkle",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Qvantor/sounds/880768/",
        usedFor: "18+ pouch: first named strain discovery.",
        adultOnly: true,
      },
      {
        title: "Celesta Chime Descending",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Qvantor/sounds/879801/",
        usedFor: "18+ pouch: friend's daily gift accepted.",
        adultOnly: true,
      },
      {
        title:
          "Small lighter - 03.03.2016, omni-directional lavalier microphone 12.wav",
        author: "cabled_mess",
        license: "CC0 1.0",
        url: "https://freesound.org/people/cabled_mess/sounds/339065/",
        usedFor: "18+ weed: lighter flick.",
        adultOnly: true,
      },
      {
        title: "Inhale.wav",
        author: "guitargeorge-2",
        license: "CC0 1.0",
        url: "https://freesound.org/people/guitargeorge-2/sounds/608216/",
        usedFor: "18+ weed: vape puff.",
        adultOnly: true,
      },
      {
        title: "candy wrapper crinkle A.wav",
        author: "volivieri",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/volivieri/sounds/37166/",
        usedFor: "18+ weed: edible wrapper.",
        adultOnly: true,
      },
      {
        title: "PUNCH-BOXING-02.wav",
        author: "newagesoup",
        license: "CC0 1.0",
        url: "https://freesound.org/people/newagesoup/sounds/348243/",
        usedFor: "Boxing and street fight punch impact.",
      },
      {
        title: "Falling body hits the floor",
        author: "courtneyeck",
        license: "CC0 1.0",
        url: "https://freesound.org/people/courtneyeck/sounds/673424/",
        usedFor: "Fight knockdown.",
      },
      {
        title: "Jacket/Cloth Rustle 3",
        author: "brandondelehoy",
        license: "CC0 1.0",
        url: "https://freesound.org/people/brandondelehoy/sounds/494789/",
        usedFor: "Fight moves and dodges.",
      },
      {
        title: "FabricImpact",
        author: "AquaAsh",
        license: "CC0 1.0",
        url: "https://freesound.org/people/AquaAsh/sounds/777621/",
        usedFor: "Fight guard impact.",
      },
      {
        title:
          "CRWDReac_Crowd Gasping In Surprise, Quick 05_ShaneVincent_GSC24_BIN-AmbeoVR.wav",
        author: "ShangusBurger",
        license: "CC0 1.0",
        url: "https://freesound.org/people/ShangusBurger/sounds/763988/",
        usedFor: "Fight bystanders gasp.",
      },
      {
        title: "Boxing Bell/Trip Gong",
        author: "friendlyjoe",
        license: "CC0 1.0",
        url: "https://freesound.org/people/friendlyjoe/sounds/871008/",
        usedFor: "Sparring start and finish bell.",
      },
      {
        title: "Voice_Crowd_Small_Expression_Cheer_Stereo",
        author: "Nox_Sound",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Nox_Sound/sounds/752708/",
        usedFor: "Fight bystanders cheer.",
      },
      {
        title: "SCB005_Rollercoaster.wav",
        author: "tec_studio",
        license: "CC0 1.0",
        url: "https://freesound.org/people/tec_studio/sounds/98181/",
        usedFor:
          "Amusement park coaster track loop. Trimmed, normalized, crossfaded and encoded to mono Opus.",
      },
      {
        title: "587048_antoineromo_living-room-chair",
        author: "AntoineRomo",
        license: "CC0 1.0",
        url: "https://freesound.org/s/587048/",
        usedFor:
          "Placing, hanging, rotating, or setting down apartment furniture. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "587035_antoineromo_kitchen-drawers",
        author: "AntoineRomo",
        license: "CC0 1.0",
        url: "https://freesound.org/s/587035/",
        usedFor:
          "Moving, picking up, or removing apartment furniture. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "797950_dauik_lightswitch-click-01",
        author: "DaUik",
        license: "CC0 1.0",
        url: "https://freesound.org/s/797950/",
        usedFor:
          "Apartment light switches, door lock, guest toggle, look change, and cancel cues. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "587047_antoineromo_fridge",
        author: "AntoineRomo",
        license: "CC0 1.0",
        url: "https://freesound.org/s/587047/",
        usedFor:
          "Taking a snack from the apartment fridge. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "797946_dauik_close-oven",
        author: "DaUik",
        license: "CC0 1.0",
        url: "https://freesound.org/s/797946/",
        usedFor:
          "Taking a meal from the apartment oven. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "Bowlingball_Rolling.wav",
        author: "drewsimko",
        license: "CC0 1.0",
        url: "https://freesound.org/people/drewsimko/sounds/682867/",
        usedFor:
          "Ball rolling down the bowling lane. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "B_2 Bowling ball striking pins.wav",
        author: "Stuart Bowditch / Yarmonics",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Yarmonics/sounds/441856/",
        usedFor: "Bowling pin impact. Trimmed and encoded to mono Opus.",
      },
      {
        title: "878330__qvantor__8-bit-menu-select.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878330/",
        usedFor:
          "Boardwalk Arcade: start game and lock aim. Encoded to mono Opus.",
      },
      {
        title: "878322__qvantor__8-bit-hit.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878322/",
        usedFor:
          "Boardwalk Arcade: launch Skee-Ball roll. Encoded to mono Opus.",
      },
      {
        title: "878307__qvantor__8-bit-coin-pickup.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878307/",
        usedFor: "Boardwalk Arcade: score 10–40 points. Encoded to mono Opus.",
      },
      {
        title: "878309__qvantor__8-bit-coins-collect-triple.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878309/",
        usedFor:
          "Boardwalk Arcade: score 50 or 100 points. Encoded to mono Opus.",
      },
      {
        title: "878325__qvantor__8-bit-error-buzz.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878325/",
        usedFor:
          "Boardwalk Arcade: gutter ball (0 points). Encoded to mono Opus.",
      },
      {
        title: "878321__qvantor__8-bit-level-complete.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878321/",
        usedFor:
          "Boardwalk Arcade: round win (150+ points). Encoded to mono Opus.",
      },
      {
        title: "878327__qvantor__8-bit-game-over.wav",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878327/",
        usedFor:
          "Boardwalk Arcade: round game over (<150 points). Encoded to mono Opus.",
      },
      {
        title: "skate board rolling.wav",
        author: "bruno.auzet",
        license: "CC0 1.0",
        url: "https://freesound.org/s/836284/",
        usedFor:
          "Skateboard rolling loop on the half-pipe. Trimmed, crossfaded, and level-adjusted to mono Opus.",
      },
      {
        title: "skateboard wheels 2.ogg",
        author: "FOSSarts",
        license: "CC0 1.0",
        url: "https://freesound.org/people/FOSSarts/sounds/669932/",
        usedFor:
          "Skate wheel spin on lip launches and skatepark pushes. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "Ollie.wav",
        author: "BlackNeon1234",
        license: "CC0 1.0",
        url: "https://freesound.org/people/BlackNeon1234/sounds/348321/",
        usedFor:
          "Half-pipe landing impact. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "cloth ribbon rustle",
        author: "Vrymaa",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Vrymaa/sounds/734619/",
        usedFor:
          "Quiet fabric rustle when equipping garments, outfits, shoes, swimwear, or jewelry.",
      },
      {
        title: "UI toast notification",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/878254/",
        usedFor:
          "Short confirmation cue when saving a look or outfit in the dressing room.",
      },
      {
        title: "Calm.mp3",
        author: "wi-photos",
        license: "CC0 1.0",
        url: "https://freesound.org/people/wi-photos/sounds/504987/",
        usedFor: "Aquarium background music.",
      },
      {
        title: "Peaceful Piano Loop",
        author: "archtects",
        license: "CC0 1.0",
        url: "https://freesound.org/people/archtects/sounds/577461/",
        usedFor: "Bookshop background music.",
      },
      {
        title: "8-bit Brisk Music Loop.wav",
        author: "EVRetro",
        license: "CC0 1.0",
        url: "https://freesound.org/people/EVRetro/sounds/583613/",
        usedFor: "Boardwalk Arcade background music.",
      },
      {
        title: "85 BPM Lofi Melody Loop.wav",
        author: "holizna",
        license: "CC0 1.0",
        url: "https://freesound.org/people/holizna/sounds/621176/",
        usedFor: "Starlight Galleria background music.",
      },
      {
        title: "Lounge Piano Loop",
        author: "NearTheAtmoshphere",
        license: "CC0 1.0",
        url: "https://freesound.org/people/NearTheAtmoshphere/sounds/704972/",
        usedFor: "Skydeck background music.",
      },
      {
        title: "Synthwave music loop",
        author: "Abstact_Wave",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Abstact_Wave/sounds/750761/",
        usedFor: "Speedway background music.",
      },
      {
        title: "Ambient Lofi Melody Loop 75 BPM",
        author: "holizna",
        license: "CC0 1.0",
        url: "https://freesound.org/people/holizna/sounds/629149/",
        usedFor: "Boba & Matcha background music.",
      },
      {
        title: "Relaxing Lofi Beat",
        author: "Seth_Makes_Sounds",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Seth_Makes_Sounds/sounds/678894/",
        usedFor: "Steam Ladle Ramen background music.",
      },
      {
        title: "Lofi Guitar Drum Loop",
        author: "Seth_Makes_Sounds",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Seth_Makes_Sounds/sounds/679004/",
        usedFor: "Thrift Temple background music.",
      },
      {
        title: "Fuzzy Lofi Synth Song",
        author: "Seth_Makes_Sounds",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Seth_Makes_Sounds/sounds/680134/",
        usedFor: "Apartment background music.",
      },
      {
        title: "Vanilla Lofi Beat",
        author: "Seth_Makes_Sounds",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Seth_Makes_Sounds/sounds/691510/",
        usedFor: "Hospital background music.",
      },
      {
        title: "Lofi Beat Loop Schmoop",
        author: "Seth_Makes_Sounds",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Seth_Makes_Sounds/sounds/722425/",
        usedFor: "Espresso Lab background music.",
      },
      {
        title:
          "Soft Ambient Background with Shimmering Guitar Reverberations in F major",
        author: "bassimat",
        license: "CC0 1.0",
        url: "https://freesound.org/people/bassimat/sounds/878124/",
        usedFor: "Museum background music.",
      },
      {
        title: "Quiet Ruins – Calm Mysterious Ambient Game Music (Loop)",
        author: "caboodle.tools",
        license: "CC0 1.0",
        url: "https://freesound.org/people/caboodle.tools/sounds/883531/",
        usedFor: "Haunted House background music.",
      },
      {
        title: "ElevenLabs-generated sounds",
        author: "ElevenLabs",
        license: "Per ElevenLabs terms for paid plans",
        url: "https://elevenlabs.io/terms-of-use",
        usedFor:
          "Generated for Daydaze: ambience, sound effects and two music beds.",
      },
      {
        title: "Picking up a small item",
        author: "qubodup",
        license: "CC0 1.0",
        url: "https://freesound.org/people/qubodup/sounds/822565/",
        usedFor: "Picking up a permanent city collectible.",
      },
      {
        title: "Item Pickup V1",
        author: "DeltaCode",
        license: "CC0 1.0",
        url: "https://freesound.org/people/DeltaCode/sounds/678384/",
        usedFor: "Confirming a city collectible discovery.",
      },
      {
        title: "XP Gain",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Qvantor/sounds/878620/",
        usedFor: "Museum donation reward.",
      },
      {
        title: "Paper Folding 01",
        author: "Anthousai",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Anthousai/sounds/398896/",
        usedFor: "Folding paper crafts.",
      },
      {
        title: "Plants or Straw, Hay, Dried Cereals",
        author: "Vrymaa",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Vrymaa/sounds/734643/",
        usedFor: "Assembling straw and flower crafts.",
      },
      {
        title: "Tea Pot Set Down",
        author: "TheHiraHira",
        license: "CC0 1.0",
        url: "https://freesound.org/people/TheHiraHira/sounds/460243/",
        usedFor: "Setting down a finished ceramic keepsake.",
      },
      {
        title: "Glass_Clink.aif",
        author: "kbnevel",
        license: "CC0 1.0",
        url: "https://freesound.org/people/kbnevel/sounds/119839/",
        usedFor:
          "Espresso Lab cup clink when garnishing or returning a wrong order. Trimmed and encoded to mono Opus.",
      },
      {
        title: "Tap Water 1",
        author: "OwlStorm",
        license: "CC0 1.0",
        url: "https://freesound.org/people/OwlStorm/sounds/212177/",
        usedFor: "Washing ingredients.",
      },
      {
        title: "Beginner Chopping Vegetables on a Cutting Board",
        author: "megahope",
        license: "CC0 1.0",
        url: "https://freesound.org/people/megahope/sounds/829282/",
        usedFor:
          "Chopping ingredients at home and in the Kamayan Hall cook-off.",
      },
      {
        title: "Mixing",
        author: "artur_mb",
        license: "CC0 1.0",
        url: "https://freesound.org/people/artur_mb/sounds/671469/",
        usedFor: "Mixing ingredients.",
      },
      {
        title: "Sizzling",
        author: "eqavox",
        license: "CC0 1.0",
        url: "https://freesound.org/people/eqavox/sounds/683522/",
        usedFor:
          "Heating food in a pan at home and in the Kamayan Hall cook-off.",
      },
      {
        title: "Plates Set Down",
        author: "davjanus",
        license: "CC0 1.0",
        url: "https://freesound.org/people/davjanus/sounds/420440/",
        usedFor:
          "Plating a meal at home and serving a dish in the Kamayan Hall cook-off.",
      },
      {
        title: "Clicker Training",
        author: "EricsSoundschmiede",
        license: "CC0 1.0",
        url: "https://freesound.org/people/EricsSoundschmiede/sounds/513862/",
        usedFor: "Pet training and show cues.",
      },
      {
        title: "small Applause",
        author: "kywr",
        license: "CC0 1.0",
        url: "https://freesound.org/people/kywr/sounds/241985/",
        usedFor: "Audience applause at the end of a pet show.",
      },
      {
        title: "A dog groaning, moaning, sniffing, panting and grunting",
        author: "felix.blume",
        license: "CC0 1.0",
        url: "https://freesound.org/people/felix.blume/sounds/137981/",
        usedFor:
          "Dog pet interaction responses; trimmed, level-adjusted and encoded to mono Opus.",
      },
      {
        title: "Cat purr.wav",
        author: "rareguy27",
        license: "CC0 1.0",
        url: "https://freesound.org/people/rareguy27/sounds/690620/",
        usedFor:
          "Cat pet treat purr response; trimmed, filtered, level-adjusted and encoded to mono Opus.",
      },
      {
        title: "cat-meow-01.wav",
        author: "templeofhades",
        license: "CC0 1.0",
        url: "https://freesound.org/people/templeofhades/sounds/95516/",
        usedFor:
          "Cat pet interaction meow response; trimmed, level-adjusted and encoded to mono Opus.",
      },
      {
        title: "Water falling on grass.WAV",
        author: "14G_Panska_SosnaM",
        license: "CC0 1.0",
        url: "https://freesound.org/people/14G_Panska_SosnaM/sounds/419407/",
        usedFor: "Watering crops at the farm and community garden.",
      },
      {
        title: "The Rustle of a Bush",
        author: "Montacue",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Montacue/sounds/178615/",
        usedFor: "Picking ripe crops at the farm and community garden.",
      },
      {
        title: "dig.wav",
        author: "zepurple",
        license: "CC0 1.0",
        url: "https://freesound.org/people/zepurple/sounds/540264/",
        usedFor:
          "Planting in the garden, farm and apartment grow station; trimmed and level adjusted.",
      },
      {
        title: "Elm Cir 5_1.3MOISES M WATERING SOIL_3.wav",
        author: "moma18",
        license: "CC0 1.0",
        url: "https://freesound.org/people/moma18/sounds/540008/",
        usedFor:
          "Watering in the garden, farm and apartment grow station; trimmed and faded.",
      },
      {
        title: "cut topiary.wav",
        author: "zepurple",
        license: "CC0 1.0",
        url: "https://freesound.org/people/zepurple/sounds/540265/",
        usedFor:
          "Harvesting in the garden, farm and apartment grow station; trimmed and level adjusted.",
      },
      {
        title: "Item Get",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Qvantor/sounds/878616/",
        usedFor: "Rare harvest reward.",
      },
      {
        title: "Fishing Rod Cast - Swoosh",
        author: "mwchristian95",
        license: "CC0 1.0",
        url: "https://freesound.org/people/mwchristian95/sounds/725426/",
        usedFor: "Casting the fishing rod.",
      },
      {
        title: "Fishing Lure Plop Water - Game SFX (2 or 2)",
        author: "el_boss",
        license: "CC0 1.0",
        url: "https://freesound.org/people/el_boss/sounds/853279/",
        usedFor: "Fishing bobber entering the water.",
      },
      {
        title: "Fishing reel winding",
        author: "1bob",
        license: "CC0 1.0",
        url: "https://freesound.org/people/1bob/sounds/831928/",
        usedFor: "Reeling in the fishing line.",
      },
      {
        title: "Fish Splashing Release 1.wav",
        author: "paulprit",
        license: "CC0 1.0",
        url: "https://freesound.org/people/paulprit/sounds/507094/",
        usedFor: "Splash when a hooked fish is landed.",
      },
      {
        title: "Message Pop",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/879790/",
        usedFor:
          "Plate Rush phone order confirmation. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "Message Received Chime",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/879791/",
        usedFor:
          "Incoming foreground chat message. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "Message Sent Swoosh",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/879792/",
        usedFor:
          "Sending a chat message. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "Notification Ding",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/s/879783/",
        usedFor:
          "New foreground phone or delivery toast. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "Summer Rain on Quiet City Street",
        author: "tarasyoung",
        license: "CC0 1.0",
        url: "https://freesound.org/people/tarasyoung/sounds/399685/",
        usedFor:
          "Looping city rain bed (`city-rain.ogg`). Trimmed, filtered, crossfaded, and level-adjusted to mono Opus.",
      },
      {
        title: "THUNDERSTORM & RAIN",
        author: "SamuelGremaud",
        license: "CC0 1.0",
        url: "https://freesound.org/people/SamuelGremaud/sounds/429189/",
        usedFor:
          "Distant and close storm thunder (`storm-thunder-a.ogg`, `storm-thunder-b.ogg`). Trimmed to mono Opus clips.",
      },
      {
        title: "Sea Waves Against Rocks",
        author: "emainta",
        license: "CC0 1.0",
        url: "https://freesound.org/people/emainta/sounds/648860/",
        usedFor:
          "Beachside surf loop (`surf.ogg`). Trimmed, high-pass filtered, crossfaded, and encoded to mono Opus.",
      },
      {
        title: "Harbor Ambience 1",
        author: "clif_creates",
        license: "CC0 1.0",
        url: "https://freesound.org/people/clif_creates/sounds/254125/",
        usedFor:
          "Starboard Marina harbor loop (`marina-harbor.ogg`). Trimmed, crossfaded, and level-adjusted to mono Opus.",
      },
      {
        title:
          "Calm wind at a marina, rattling at masts and rigging of the yachts.",
        author: "Pfannkuchn",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Pfannkuchn/sounds/360632/",
        usedFor:
          "Starboard Marina rigging loop (`marina-rigging.ogg`). Trimmed, crossfaded, and level-adjusted to mono Opus.",
      },
      {
        title: "Water Splash",
        author: "Sara Lana / felix.blume",
        license: "CC0 1.0",
        url: "https://freesound.org/people/felix.blume/sounds/434978/",
        usedFor: "Diving pool entry. Trimmed and encoded to mono Opus.",
      },
      {
        title: "Big Water Splash",
        author: "qubodup",
        license: "CC0 1.0",
        url: "https://freesound.org/people/qubodup/sounds/442773/",
        usedFor:
          "Open Water deep entry splash. Trimmed, level-adjusted, and encoded to mono Opus.",
      },
      {
        title: "bubbles",
        author: "locontrario23",
        license: "CC0 1.0",
        url: "https://freesound.org/people/locontrario23/sounds/395914/",
        usedFor:
          "Open Water surface swim stroke. Trimmed, faded, and encoded to mono Opus.",
      },
      {
        title: "WaterSplash",
        author: "Ryanz-Official",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Ryanz-Official/sounds/646568/",
        usedFor:
          "Slide and water game splashes. Trimmed and level-adjusted to mono Opus.",
      },
      {
        title: "180916 Water gun squirts.wav",
        author: "TRP",
        license: "CC0 1.0",
        url: "https://freesound.org/people/TRP/sounds/571210/",
        usedFor:
          "Water game jet. Trimmed, filtered, and level-adjusted to mono Opus.",
      },
      {
        title: "gym ambience.wav",
        author: "waweee",
        license: "CC0 1.0",
        url: "https://freesound.org/people/waweee/sounds/370967/",
        usedFor:
          "Gym and boxing-gym ambience loop. Trimmed, crossfaded, and encoded to stereo Opus.",
      },
      {
        title: "Punching bag sound effects",
        author: "qubodup",
        license: "CC0 1.0",
        url: "https://freesound.org/people/qubodup/sounds/53985/",
        usedFor:
          "Gym routine mat landing and stumble thuds. Trimmed, level-adjusted, and encoded to mono Opus.",
      },
      {
        title: "Gem Sparkle",
        author: "Qvantor",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Qvantor/sounds/878614/",
        usedFor: "Rare fish catch reward.",
      },
      {
        title: "Canon Long Beep.wav",
        author: "mugurm",
        license: "CC-BY 3.0",
        url: "https://freesound.org/people/mugurm/sounds/82097/",
        usedFor:
          "The photo booth countdown (level-adjusted camera self-timer recording).",
      },
      {
        title: "camera polaroid spectra shutter mono.wav",
        author: "Soundholder",
        license: "CC-BY 3.0",
        url: "https://freesound.org/people/Soundholder/sounds/425517/",
        usedFor: "The photo booth shutter and instant-print mechanism.",
      },
      {
        title: "Footsteps on Concrete",
        author: "jpkweli",
        license: "CC0 1.0",
        url: "https://freesound.org/people/jpkweli/sounds/154774/",
        usedFor: "Recorded pavement steps; trimmed and level adjusted.",
      },
      {
        title: "Footsteps on tile",
        author: "theshuggie",
        license: "CC0 1.0",
        url: "https://freesound.org/people/theshuggie/sounds/371015/",
        usedFor: "Recorded tile steps; trimmed and level adjusted.",
      },
      {
        title: "Hiking boot footsteps on grass",
        author: "Fission9",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Fission9/sounds/521587/",
        usedFor:
          "Grass and filtered soft-floor steps; trimmed and level adjusted.",
      },
      {
        title: "Footsteps rock dry floor walk run",
        author: "Vrymaa",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Vrymaa/sounds/770084/",
        usedFor: "Recorded gravel steps; trimmed and level adjusted.",
      },
      {
        title: "Footsteps heels on concrete floor walking medium pace",
        author: "ralph.whitehead",
        license: "CC0 1.0",
        url: "https://freesound.org/people/ralph.whitehead/sounds/565705/",
        usedFor: "Recorded heel steps; trimmed and level adjusted.",
      },
      {
        title: "Footsteps on different surfaces",
        author: "congusbongus",
        license: "CC-BY 3.0",
        url: "https://opengameart.org/content/footsteps-on-different-surfaces",
        usedFor: "Wood, metal and water step edits; level adjusted.",
      },
      {
        title: "footstep-wood.wav",
        author: "swuing",
        license: "CC-BY 3.0",
        url: "https://freesound.org/people/swuing/sounds/38876/",
        usedFor: "Original wood recording in the footsteps pack.",
      },
      {
        title: "fboots on aluminum ladder 01",
        author: "Eelke",
        license: "CC-BY 3.0",
        url: "https://freesound.org/people/Eelke/sounds/462598/",
        usedFor: "Original metal recording in the footsteps pack.",
      },
      {
        title: "Water Footsteps",
        author: "EminYILDIRIM",
        license: "CC-BY 3.0",
        url: "https://freesound.org/people/EminYILDIRIM/sounds/608663/",
        usedFor: "Original water recording in the footsteps pack.",
      },
      {
        title: "footstep-concrete.wav",
        author: "swuing",
        license: "CC-BY 3.0",
        url: "https://freesound.org/people/swuing/sounds/38873/",
        usedFor: "Original concrete recording mixed into the water steps.",
      },
      {
        title: "Fantozzi’s footsteps (grass/sand, stone)",
        author: "Fantozzi / qubodup",
        license: "CC0 1.0",
        url: "https://opengameart.org/content/fantozzis-footsteps-grasssand-stone",
        usedFor: "Recorded sand steps; level adjusted.",
      },
      {
        title: "Concrete Footstep 2",
        author: "matth3wc04",
        license: "CC0 1.0",
        url: "https://freesound.org/people/matth3wc04/sounds/690006/",
        usedFor: "Pavement footstep.",
      },
      {
        title: "WoodType_1_Footstep_MensDressShoe",
        author: "monte32",
        license: "CC0 1.0",
        url: "https://freesound.org/people/monte32/sounds/405115/",
        usedFor: "Boardwalk plank footstep (one step cut from it).",
      },
      {
        title: "Steps_Fine_Snow_Or_Sand_Strong_29",
        author: "BlondPanda",
        license: "CC0 1.0",
        url: "https://freesound.org/people/BlondPanda/sounds/778568/",
        usedFor: "Sand footstep.",
      },
      {
        title: "Metal Impact Sounds",
        author: "BMacZero",
        license: "CC0 1.0",
        url: "https://opengameart.org/content/metal-impact-sounds",
        usedFor: "Two low-energy vehicle bumper impacts.",
      },
      {
        title: "Car Crash",
        author: "squareal",
        license: "CC0 1.0",
        url: "https://freesound.org/people/squareal/sounds/237375/",
        usedFor: "Heavy vehicle collision and chase crash.",
      },
      {
        title: "Crash Collision",
        author: "qubodup",
        license: "CC0 1.0",
        url: "https://opengameart.org/content/crash-collision",
        usedFor: "Alternate vehicle collision.",
      },
      {
        title: "31 pings and metal filing sounds",
        author: "bart",
        license: "CC0 1.0",
        url: "https://opengameart.org/content/31-pings-and-metal-filing-sounds",
        usedFor: "Two sideways vehicle scrape sounds (markers 27 and 28).",
      },
      {
        title: "Vehicle_Car_Peugeot_308_Idle_Exterior_Loop_Mono_01",
        author: "Nox_Sound",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Nox_Sound/sounds/522218/",
        usedFor: "Your car's engine loop.",
      },
      {
        title: "truck driving sound",
        author: "joni_ompong",
        license: "CC0 1.0",
        url: "https://freesound.org/people/joni_ompong/sounds/785698/",
        usedFor: "Tire hum while driving (low-passed).",
      },
      {
        title: "school bus truck ext idle engine close shut off",
        author: "kyles",
        license: "CC0 1.0",
        url: "https://freesound.org/people/kyles/sounds/451666/",
        usedFor: "City bus engine loop while riding.",
      },
      {
        title: "bus_door_opening",
        author: "13FPanska_Sychra_Petr",
        license: "CC0 1.0",
        url: "https://freesound.org/people/13FPanska_Sychra_Petr/sounds/379372/",
        usedFor: "City bus doors.",
      },
      {
        title: "27 puertas bus",
        author: "UsuarioLeal",
        license: "CC0 1.0",
        url: "https://freesound.org/people/UsuarioLeal/sounds/446458/",
        usedFor: "City bus door opening.",
      },
      {
        title: "30 cierra puerta bus",
        author: "UsuarioLeal",
        license: "CC0 1.0",
        url: "https://freesound.org/people/UsuarioLeal/sounds/446523/",
        usedFor: "City bus door closing.",
      },
      {
        title: "Bus Air Brake A",
        author: "InspectorJ",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/InspectorJ/sounds/361546/",
        usedFor: "City bus air brake on arrival.",
      },
      {
        title: "busmid.wav",
        author: "Mihacappy",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Mihacappy/sounds/803761/",
        usedFor: "City bus moving engine loop.",
      },
      {
        title: "Stationary Bus Idling",
        author: "hoshisato",
        license: "CC0 1.0",
        url: "https://freesound.org/people/hoshisato/sounds/885090/",
        usedFor: "City bus idle engine loop.",
      },
      {
        title: "Ice Cream Truck - The Entertainer",
        author: "sndadv",
        license: "CC0 1.0",
        url: "https://freesound.org/people/sndadv/sounds/128573/",
        usedFor:
          "Alternate ice cream truck recording from the public-domain Joplin composition, archived on original-assets.",
      },
      {
        title: "urbanmarket2",
        author: "kayaker25",
        license: "CC0 1.0",
        url: "https://freesound.org/people/kayaker25/sounds/849935/",
        usedFor: "Indistinct night market crowd ambience.",
      },
      {
        title: "Frying Pan Sizzle",
        author: "BenjaminNelan",
        license: "CC0 1.0",
        url: "https://freesound.org/people/BenjaminNelan/sounds/353124/",
        usedFor: "Night market food stall sizzle loop.",
      },
      {
        title: "R01-23-Beach Scene",
        author: "craigsmith",
        license: "CC0 1.0",
        url: "https://freesound.org/people/craigsmith/sounds/479528/",
        usedFor: "Boardwalk crowd and gulls.",
      },
      {
        title: "FOODCook_Meat Sizzle High 01_KVV AUDIO_FREE",
        author: "KVV_Audio",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/KVV_Audio/sounds/792921/",
        usedFor:
          "Localized street-food grill ambience. Level-matched and encoded for playback.",
      },
      {
        title: "Steaming Milk (Medium)",
        author: "sokworks",
        license: "CC0 1.0",
        url: "https://freesound.org/people/sokworks/sounds/868480/",
        usedFor:
          "Occasional espresso steam at the street coffee carts. Level-matched and encoded for playback.",
      },
      {
        title: "popcorn_popping_sfx.mp3",
        author: "Jkkarr2020",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Jkkarr2020/sounds/652638/",
        usedFor:
          "Occasional popping corn at the street popcorn carts. Trimmed, level-matched and encoded for playback.",
      },
      {
        title: "icecreamtruck.mp3",
        author: "morgantj",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/morgantj/sounds/60608/",
        usedFor:
          "The moving ice cream truck's distance-faded jingle. Level-matched and encoded for playback.",
      },
      {
        title: "paperbag.wav",
        author: "runaste",
        license: "CC0 1.0",
        url: "https://freesound.org/people/runaste/sounds/680067/",
        usedFor:
          "Paper packaging after successful street-food purchases. Trimmed, level-matched and encoded for playback.",
      },
      {
        title: "Chopping Lettuce on a Cutting Board",
        author: "Colonnades",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Colonnades/sounds/760374/",
        usedFor:
          "Occasional preparation sounds by street grills. Trimmed, level-matched and encoded for playback.",
      },
      {
        title: "Ice in the Glass.wav",
        author: "KenRT",
        license: "CC0 1.0",
        url: "https://freesound.org/people/KenRT/sounds/319992/",
        usedFor:
          "Occasional ice clinks at the street drinks carts. Level-matched and encoded for playback.",
      },
      {
        title: "Pouring water fast into a glass.wav",
        author: "PlayPauseAndRewind",
        license: "CC0 1.0",
        url: "https://freesound.org/people/PlayPauseAndRewind/sounds/120527/",
        usedFor:
          "Occasional drink pouring at the street drinks carts. Trimmed, level-matched and encoded for playback.",
      },
      {
        title: "cash register.wav",
        author: "cognito perceptu",
        license: "CC0 1.0",
        url: "https://freesound.org/people/cognito%20perceptu/sounds/83915/",
        usedFor:
          "Checkout sound after successful street-food purchases. Trimmed, level-matched and encoded for playback.",
      },
      {
        title: "Zebras - Grant's Zebra Braying",
        author: "TheKingOfGeeks360",
        license: "CC0 1.0",
        url: "https://freesound.org/people/TheKingOfGeeks360/sounds/850661/",
        usedFor: "Zoo: zebra call.",
      },
      {
        title: "Bovines - Cattle; Cow Mooing, Take 3",
        author: "TheKingOfGeeks360",
        license: "CC0 1.0",
        url: "https://freesound.org/people/TheKingOfGeeks360/sounds/847404/",
        usedFor: "Zoo farm: cow call.",
      },
      {
        title: "Donkeys - Donkey Bray, Close Perspective",
        author: "TheKingOfGeeks360",
        license: "CC0 1.0",
        url: "https://freesound.org/people/TheKingOfGeeks360/sounds/787564/",
        usedFor: "Zoo farm: donkey call.",
      },
      {
        title: "Penguin Calls & Noises",
        author: "iamaviolin",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/iamaviolin/sounds/463033/",
        usedFor: "Zoo: penguin call (trimmed).",
      },
      {
        title: "Watersplash",
        author: "Sheyvan",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Sheyvan/sounds/469608/",
        usedFor: "Splashes in the water park, dives and volleyball.",
      },
      {
        title: "Ambience, designed, deep, muffled, wavy, underwater",
        author: "Oldome",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Oldome/sounds/862788/",
        usedFor: "Underwater loop while diving.",
      },
      {
        title: "Ambiance_Fountain_Small_Loop_Stereo",
        author: "Nox_Sound",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Nox_Sound/sounds/676173/",
        usedFor: "Fountain and park water loop.",
      },
      {
        title:
          "Small Brook Loopable (field recording walk with daughter - rec 4)",
        author: "gis_sweden",
        license: "CC0 1.0",
        url: "https://freesound.org/people/gis_sweden/sounds/425141/",
        usedFor: "Forest Trail creek loop (mono, recompressed).",
      },
      {
        title: "Birds in the Slovenian Forest (Looped)",
        author: "GammaGool",
        license: "CC0 1.0",
        url: "https://freesound.org/people/GammaGool/sounds/850505/",
        usedFor:
          "Forest Trail birdsong ambience loop. Trimmed, high-passed, crossfaded, and level-adjusted to mono Opus.",
      },
      {
        title: "park_atmosphere",
        author: "sonica33",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/sonica33/sounds/667136/",
        usedFor:
          "City park atmosphere ambience loop. High-passed, crossfaded, and level-adjusted to mono Opus.",
      },
      {
        title: "Door closing and opening",
        author: "shaunhillyard",
        license: "CC0 1.0",
        url: "https://freesound.org/people/shaunhillyard/sounds/830497/",
        usedFor:
          "Room travel open and close cues; trimmed, faded and level adjusted.",
      },
      {
        title: "Car door",
        author: "Ultra-Edward",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Ultra-Edward/sounds/819669/",
        usedFor:
          "Taxi and player-owned vehicle doors; trimmed, faded and level adjusted.",
      },
      {
        title: "Pay Phone",
        author: "iainmccurdy",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/iainmccurdy/sounds/524282/",
        usedFor: "Courier payphone contact (trimmed).",
      },
      {
        title:
          "cardboard box of jars pickup slide and put down on metal cart in warehouse thud clang.flac",
        author: "kyles",
        license: "CC0 1.0",
        url: "https://freesound.org/people/kyles/sounds/451772/",
        usedFor: "Courier street handoff and cargo damage (trimmed).",
      },
      {
        title: "Box_Shatter2.wav",
        author: "PkBiggums",
        license: "CC0 1.0",
        url: "https://freesound.org/people/PkBiggums/sounds/678536/",
        usedFor: "Courier cargo impact (trimmed).",
      },
      {
        title: "rattling box.WAV",
        author: "Joedozer",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Joedozer/sounds/396428/",
        usedFor: "Courier cargo rattle (trimmed).",
      },
      {
        title: "Electronic Timer Beeping 4X",
        author: "Rudmer_Rotteveel",
        license: "CC0 1.0",
        url: "https://freesound.org/people/Rudmer_Rotteveel/sounds/536420/",
        usedFor: "Courier countdown warning (trimmed).",
      },
      {
        title: "Moolah! Counting Out Bills.wav",
        author: "Coral_Island_Studios",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/Coral_Island_Studios/sounds/459546/",
        usedFor: "Courier cash payout (trimmed).",
      },
      {
        title: "Task successful sfx",
        author: "xkeril",
        license: "CC0 1.0",
        url: "https://freesound.org/people/xkeril/sounds/632663/",
        usedFor: "Courier delivery success (trimmed).",
      },
      {
        title: "Game Fail Fanfare",
        author: "el_boss",
        license: "CC0 1.0",
        url: "https://freesound.org/people/el_boss/sounds/677855/",
        usedFor: "Courier contract failure (trimmed).",
      },
      {
        title: "radio click 3.wav",
        author: "ERH",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/erh/sounds/30329/",
        usedFor: "Courier police seizure (trimmed).",
      },
      {
        title: "Sneeze, Single (A & B)",
        author: "InspectorJ",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/InspectorJ/sounds/352177/",
        usedFor: "Cold sneeze one-shots (`sneeze-a.ogg`, `sneeze-b.ogg`).",
      },
      {
        title: "clean sneeze",
        author: "unfa",
        license: "CC0 1.0",
        url: "https://freesound.org/people/unfa/sounds/181220/",
        usedFor: "Cold sneeze one-shot (`sneeze-c.ogg`).",
      },
      {
        title: "sneeze female",
        author: "vanalosswen",
        license: "CC0 1.0",
        url: "https://freesound.org/people/vanalosswen/sounds/580831/",
        usedFor: "Cold sneeze one-shot (`sneeze-f.ogg`).",
      },
      {
        title: "long build up to sneeze 1",
        author: "se2001",
        license: "CC0 1.0",
        url: "https://freesound.org/people/se2001/sounds/463213/",
        usedFor: "Cold sneeze build-up (`sneeze-buildup.ogg`, trimmed).",
      },
      {
        title: "sniffles",
        author: "thunderquads",
        license: "CC0 1.0",
        url: "https://freesound.org/people/thunderquads/sounds/467203/",
        usedFor: "Cold sniffle (`sniffle.ogg`, trimmed).",
      },
      {
        title: "blowing nose 2",
        author: "samuelgremaud",
        license: "CC0 1.0",
        url: "https://freesound.org/people/samuelgremaud/sounds/524830/",
        usedFor: "Tissue nose-blow (`nose-blow.ogg`, trimmed).",
      },
      {
        title: "Cough (3)",
        author: "OwlStorm",
        license: "CC0 1.0",
        url: "https://freesound.org/people/OwlStorm/sounds/151217/",
        usedFor: "Cold mild cough (`cough-mild.ogg`).",
      },
      {
        title: "Short/Strong/Triple Double Cough",
        author: "qubodup",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/qubodup/sounds/743360/",
        usedFor:
          "Cold coughs (`cough-mild-b.ogg`, `cough-severe.ogg`, `cough-severe-b.ogg`).",
      },
      {
        title: "DB COUGH 001",
        author: "sandyrb",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/sandyrb/sounds/41385/",
        usedFor: "Cold wet/severe cough (`cough-wet.ogg`).",
      },
      {
        title: "sneeze",
        author: "jes5ika",
        license: "CC0 1.0",
        url: "https://freesound.org/people/jes5ika/sounds/370761/",
        usedFor: "Cold female sneeze one-shot (`sneeze-f-b.ogg`).",
      },
      {
        title: "Girl Cough",
        author: "thatkellytrna",
        license: "CC0 1.0",
        url: "https://freesound.org/people/thatkellytrna/sounds/425777/",
        usedFor: "Cold female mild cough (`cough-mild-f.ogg`, trimmed).",
      },
      {
        title: "girl_coughing",
        author: "JollySea",
        license: "CC-BY 4.0",
        url: "https://freesound.org/people/JollySea/sounds/30830/",
        usedFor: "Cold female severe cough (`cough-severe-f.ogg`).",
      },
    ],
  },
  {
    title: "3D models",
    entries: [
      {
        title: "Concrete Cat Statue",
        author: "Rico Cilliers, Riley Queen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/concrete_cat_statue",
        usedFor:
          "Cat statues by suburban front doors and Chinatown shopfronts, simplified to about 4,498 triangles (`public/models/city-cute/cat-statue.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "Plastic Crate 01",
        author: "PierreB3D",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/plastic_crate_01",
        usedFor:
          "Crates stacked in back alleys and the Arts District, simplified to about 3,000 triangles (`public/models/city-cute/plastic-crate-01.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "Plastic Crate 03",
        author: "Pacific Penguin",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/plastic_crate_03",
        usedFor:
          "Crates stacked in back alleys and the Arts District, simplified to about 4,074 triangles (`public/models/city-cute/plastic-crate-03.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "Trashbag",
        author: "Benny Weimer",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/trashbag",
        usedFor:
          "Trash bags left by the infill buildings, simplified to about 2,500 triangles (`public/models/city-cute/trash-bag.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "Spray Paint Bottles",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/spray_paint_bottles",
        usedFor:
          "Spray cans by the Arts District walls, simplified to about 2,500 triangles (`public/models/city-cute/spray-paint-bottles.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "Small Lpg Tank",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/small_lpg_tank",
        usedFor:
          "Gas cylinders by the speedway and carnival gates, simplified to about 3,500 triangles (`public/models/city-cute/lpg-tank.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "Bronze Whale Statue",
        author: "Tina",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/bronze_whale_statue",
        usedFor:
          "The whale statue at the galleria, splash gate and aquarium, simplified to about 3,794 triangles (`public/models/city-cute/whale-statue.glb`, src/game/city/street/cuteProps.ts).",
      },
      {
        title: "toast bread",
        author: "timmy",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/15be001f296046aeb1d8908b3fe298a8",
        usedFor: "Home cooking plated practice display (three detail levels).",
      },
      {
        title: "Sage Glazed Dinner Plate - Free CC0 3D Model",
        author: "Horrd",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/5a93416e37804018ba224b355a5edfda",
        usedFor: "Home cooking plated plate display (three detail levels).",
      },
      {
        title: "Caprese salad",
        author: "Marco De Simone",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/1dd949d921744fe08f214b373f93bef1",
        usedFor:
          "Home cooking plated tomato salad display (three detail levels).",
      },
      {
        title: "Carrot soup",
        author: "Fantom Matter",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/96ad3cd8ede34667ba5b4819cc4335f8",
        usedFor:
          "Home cooking plated carrot soup display (three detail levels).",
      },
      {
        title: "Pizza_vegetarian",
        author: "Iar",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/d4fccd84036e4171814f52f35a3208bd",
        usedFor:
          "Home cooking plated pepper flatbread display (three detail levels).",
      },
      {
        title: "Strawberry tart",
        author: "alban",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/90d9f12e0bf54f3d833d9db3ad7614bc",
        usedFor:
          "Home cooking plated strawberry tart display (three detail levels).",
      },
      {
        title: "Padron Peppers",
        author: "hahamaster22",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/4105a5b4ff044283a422b6800fa70065",
        usedFor:
          "Home cooking plated roast vegetables display (three detail levels).",
      },
      {
        title: "Tabouleh Salad",
        author: "burhanxyz",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ade43c458f9b4470b2e9a18f122b463a",
        usedFor:
          "Home cooking plated garden salsa display (three detail levels).",
      },
      {
        title: "Real Aquarium Wood 3D scan",
        author: "grafi",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/real-aquarium-wood-3d-scan-c53807eff7c4427faacfde6c1b581532",
        usedFor: "Freshwater aquarium driftwood, with three detail levels.",
      },
      {
        title: "Baluster vase, from a five-piece garniture",
        author: "The Smithsonian Institution",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/baluster-vase-from-a-five-piece-garniture-76a3f7bf75d049458dfaa48aa342e0b8",
        usedFor: "Ceramic vase for garden bouquets, with three detail levels.",
      },
      {
        title: "Antique Drum Revolving Bookcase Table",
        author: "mana5677",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/antique-drum-revolving-bookcase-table-e0808dd33e19497bad4fd3689c5a42f3",
        usedFor:
          "Thrift restoration project and two apartment finishes, in three detail levels.",
      },
      {
        title: "Free Vintage Instant Film Camera 3d Model",
        author: "mah.in",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/free-vintage-instant-film-camera-3d-model-5de7f395a4d244c4ab20038d7824574d",
        usedFor:
          "Vintage instant camera on the apartment photo shelf, with three detail levels. The Amusement Park photo booth's instant camera (normalized and texture-compressed).",
      },
      {
        title: "Telescope",
        author: "Deadfish Entertainment",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/telescope-69397ac9356e41938bf21c47ee128f07",
        usedFor:
          "The Marquise Rooftop observing station, with three detail levels.",
      },
      {
        title: "(PSX) - Asian Street Food Pack",
        author: "Kasugay𓅂",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/psx-asian-street-food-pack-99abdbe53083457e833c6ebd7b78d847",
        usedFor:
          "Four small food bowls on sidewalk vendor display tables, preserving the full source geometry and textures (art/street/pack_asian_dishes.py).",
      },
      {
        title: "FREE Japanese Bento Box – 3D Food Model",
        author: "Halabalo067",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/free-japanese-bento-box-3d-food-model-519e3aeef157483bb9c4cc1652d6b70d",
        usedFor:
          "Bento boxes on sidewalk vendor display tables, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "Assorted Glazed Donuts for Sweet Cravings",
        author: "Iffah Kashif",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/assorted-glazed-donuts-for-sweet-cravings-8f6352039db84440901ee36014e29cf4",
        usedFor:
          "Plates of donuts on sidewalk vendor display tables, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "Bakery Display Case 3D Model",
        author: "qanitaarif0207",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/bakery-display-case-3d-model-99c1599a256a4c31b71b32acfc7947e0",
        usedFor:
          "Bakery display cases beside city coffee vendors, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "Rustic Vegetable Display Rack 3D Model",
        author: "qanitaarif0207",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/rustic-vegetable-display-rack-3d-model-3518e5fe4c4f4edc9bb6d87dae9a7be1",
        usedFor:
          "Fresh produce displays beside city food vendors, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "Cute Bakery Bread Display Rack 3D Model",
        author: "qanitaarif0207",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cute-bakery-bread-display-rack-3d-model-688b4a928379458499460f6e7c62af8b",
        usedFor:
          "Bread racks beside city bread carts, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "3D Wooden Fruit Crate [Rapid Assets]",
        author: "RapidAssets",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/3d-wooden-fruit-crate-rapid-assets-f75a686caf7540a6a41f6067404ce695",
        usedFor:
          "Fruit-filled crates beside produce racks, simplified from the 1.47M-triangle original, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "Asian Wet Market barbecue street food stall scan",
        author: "Alben Tan",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/asian-wet-market-barbecue-street-food-stall-scan-89ba4f01b0e048a7b60282c9c4f5a74a",
        usedFor:
          "Scanned food spread mounted on sidewalk market display tables, with low distance models (art/street/pack_vendor_market.py).",
      },
      {
        title: "Food Truck",
        author: "bernardokj",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/food-truck-0983ab77ff334b5986ada335507e1f71",
        usedFor:
          "Red open-sided food truck on the city sidewalk, normalized with a lower-detail distance model (art/street/import_food_trucks.py).",
      },
      {
        title: "Panipuri Cart (Indian Appetizers)",
        author: "Bondblender",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/panipuri-cart-indian-appetizers-b037fdaefe0546f6b485c16253e9429a",
        usedFor:
          "Pani puri food tricycle on city sidewalks, with the source texture relinked and close and distance meshes optimized (art/street/import_food_trucks.py).",
      },
      {
        title: "Sushi & ramen Booth",
        author: "Y_r9",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/sushi-ramen-booth-a5f157162371471b86f6fd5fc64e786c",
        usedFor:
          "Five distinct sushi plates extracted from the original booth for city display tables, with a lower-detail distance mesh (art/street/import_sushi_plates.py).",
      },
      {
        title: "Pepperoni Pizza with Loose Slice",
        author: "qanitaarif0207",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/pepperoni-pizza-with-loose-slice-765410b1bc2840009e285048516dc54b",
        usedFor:
          "Pizza on sidewalk tasting tables, with full close geometry and a simplified distance mesh (art/street/import_collection_food.py).",
      },
      {
        title: "Croissant Tray 3D Clay Model",
        author: "qanitaarif0207",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/croissant-tray-3d-clay-model-0960a0f6eaf84515a240cba82256d283",
        usedFor:
          "Croissant tray on sidewalk tasting tables, with full close geometry and a simplified distance mesh (art/street/import_collection_food.py).",
      },
      {
        title: "Vietnamese Red Plastic Stool - Game Ready PBR",
        author: "Saigon Sidewalk Assets",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/vietnamese-red-plastic-stool-game-ready-pbr-f07bfecbffa648c3b61227760901942b",
        usedFor:
          "Red plastic seating beside drinks carts, optimized with full close geometry (art/street/import_vendor_details.py).",
      },
      {
        title: "Cooler Box",
        author: "Guy in a Poncho",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cooler-box-2d02192c6be8434f9bb74de4e8a67ca4",
        usedFor:
          "Open ice coolers beside food vendors, converted with PBR textures and distance geometry (art/street/import_vendor_details.py).",
      },
      {
        title: "Wooden Vegetable Crate",
        author: "Aurel3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/wooden-vegetable-crate-3cd5e9c8e7e4438db89169445afd7ccd",
        usedFor:
          "Deep and shallow wooden crates beside vendors, separated and converted with source textures (art/street/import_vendor_details.py).",
      },
      {
        title: "Street Food Vendor Challenge - Kokorec",
        author: "Berk Gedik",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/street-food-vendor-challenge-kokorec-141db37d07fc4ccba84ab5f38a8181b5",
        usedFor:
          "Turkish grill carts beside city sidewalks. Original close geometry retained and distance model simplified (art/street/pack_street_food_extras.py).",
      },
      {
        title: "STREET SOFT DRINK VIETNAM - xe bán nước Việt Nam",
        author: "minchou19",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/bb36c67963b340168f8d4ab9c194ed5e",
        usedFor:
          "Vietnamese drinks carts along city streets and the boardwalk, optimized (art/street/pack_street_food_extras.py).",
      },
      {
        title: "Simitçi - Street Vendor Car",
        author: "paraverun",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/simitci-street-vendor-car-f1c3d0d283aa4472b411853bab7d8a78",
        usedFor:
          "Small bread carts along city sidewalks and the boardwalk, optimized (art/street/pack_street_food_extras.py).",
      },
      {
        title: "Coffee Cart",
        author: "Outlier Spa",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/coffee-cart-1a97f872c1ac4a83a0132cd749d0b2a8",
        usedFor:
          "Coffee vendor carts with street seating, optimized (art/street/pack_street_food_extras.py).",
      },
      {
        title: "Popcorn Cart_T_1",
        author: "Rosie Vo (rosieov)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/popcorn-cart-t-1-60f3f55a1d214770a1e5a94a2d07936c",
        usedFor:
          "Popcorn carts along the city streets and beach boardwalk, optimized (art/street/pack_street_food_extras.py).",
      },
      {
        title: "Chalkboard_sign_V1",
        author: "clon6767",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/chalkboard-sign-v1-d989e2cf9a0744cb8bcb90c2560bb409",
        usedFor:
          "Two individual wooden menu boards from the source set, split and optimized (art/street/pack_street_food_extras.py).",
      },
      {
        title: "Chalkboard_sign_V2",
        author: "clon6767",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/chalkboard-sign-v2-cfb2f8f5d5a44ba5897302acf142ebf4",
        usedFor:
          "Two individual menu boards from the source set, split and optimized (art/street/pack_street_food_extras.py).",
      },
      {
        title: "New York Hot Dog Cart",
        author: "Outlier Spa",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/new-york-hot-dog-cart-d363905ab6db442789acf06e031e2b21",
        usedFor:
          "City street carts and the orderable hot dog vendor. Rescaled, simplified, soda meshes removed and optimized (art/street/import_street_food.py).",
      },
      {
        title: "Avika Street Food Cart",
        author: "AVIKA",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/avika-street-food-cart-d54005c378fa45c3a06090d65a53fb23",
        usedFor:
          "Striped grill carts on city sidewalks and the boardwalk. Rescaled, simplified and optimized (art/street/import_street_food.py).",
      },
      {
        title: "Hotdog",
        author: "snakadaktal",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/hotdog-21330fcaf3e446118397aadced6fa218",
        usedFor:
          "Parked hot dog vans on city streets. Rescaled, simplified and optimized (art/street/import_street_food.py).",
      },
      {
        title: "Ice Cream Truck",
        author: "Pooi Woon Hoh",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ice-cream-truck-57ba94f1def5409d8588a15d497e1368",
        usedFor:
          "Parked ice cream vans on city streets. Rescaled, simplified and optimized (art/street/import_street_food.py).",
      },
      {
        title: "low poly phone booth",
        author: "creosine",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/low-poly-phone-booth-bab29344fe7b42c69e9d84684c93ba9a",
        usedFor:
          "Marina courier phone, normalized and optimized (scripts/imports/import-courier-phones.sh).",
      },
      {
        title: "Red Telephone Box / Phone Booth - Low Poly",
        author: "wallstreetgoat",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/red-telephone-box-phone-booth-low-poly-992bbbcd15184ce38286734fc9c85de4",
        usedFor:
          "Gallery Row courier phone, normalized and optimized (scripts/imports/import-courier-phones.sh).",
      },
      {
        title: "Cannabis Sativa Plant - Stage 1 🌿",
        author: "Kafeena",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cannabis-sativa-plant-stage-1-e08566610e344b418d387fe5aab41e79",
        usedFor:
          "Green Haze grow wall, normalized and tinted; private apartment grow station plant, scaled by game progress.",
        adultOnly: true,
      },
      {
        title: "canabis bud",
        author: "MrFakatonni",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/canabis-bud-6da4f3bb4c3d464a9139b17acb803ef0",
        usedFor: "Green Haze: glass jar display, normalized and tinted.",
        adultOnly: true,
      },
      {
        title: "Cannabis Joints",
        author: "streetpharmacy",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cannabis-joints-00b86fecb88f4e5aa9a3f492dfae8448",
        usedFor: "Green Haze: glass counter samples, normalized.",
        adultOnly: true,
      },
      {
        title: "Cannabis Sativa plant",
        author: "Zbrojmistrz (Sketchfab)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ea31a5768c06457ea2fd67c3eb3458b8",
        usedFor:
          "Private apartment grow station mature plant, optimized and full-detail variants.",
        adultOnly: true,
      },
      {
        title: "Prescription Pill Bottle",
        author: "3Dexter (Sketchfab)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/b06f10f8b7b64973ba8ecca08e28ee8a",
        usedFor: "Daydaze Hospital prescription bottles.",
      },
      {
        title: "Boxing Ring",
        author: "Metoru (Poly Pizza)",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/vcROuZCYwB",
        usedFor: "Glitter Gloves Boxing ring, normalized and compressed.",
      },
      {
        title: "Boxing Gloves",
        author: "Ginny Sutton (Sketchfab)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/a595b88ddbd346d9b646a10c59a1212c",
        usedFor: "Glitter Gloves Boxing gloves.",
      },
      {
        title: "Boxing Sparring Punching Bag (Low Poly)",
        author: "ARTEL_3D_STUDIO (Sketchfab)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/2b6abd078fb34603bff4e276fec0ac40",
        usedFor: "Glitter Gloves Boxing heavy bags.",
      },
      {
        title: "Hospital Bed, Stylized low poly Bed",
        author: "Poras_Gamer (Sketchfab)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/7b620df120d34bc0b9f4772d5b9c8b3d",
        usedFor: "Daydaze Hospital ward bed.",
      },
      {
        title: "Wisteria Flowers",
        author: "omiyaio",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/wisteria-flowers-44e2546c4d554d4c8dd6b884e0a9b5e0",
        usedFor: "City wisteria, optimized (art/city/pack_garden_assets.py).",
      },
      {
        title: "Pergola Ivy Arch low poly",
        author: "Andre Lages",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/pergola-ivy-arch-low-poly-ab557f112e804c129e5a631761b6394e",
        usedFor:
          "City ivy arch, alpha cutout and optimized (art/city/pack_garden_assets.py).",
      },
      {
        title: "CC0 - Rose Arch",
        author: "plaggy",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cc0-rose-arch-5578bdc83ed743feb5f7c775197f5fbe",
        usedFor: "City rose arch, optimized (art/city/pack_garden_assets.py).",
      },
      {
        title: "Village Window Box - Low Poly Medieval, CC0",
        author: "Avramania",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/village-window-box-low-poly-medieval-cc0-2cb6d5813c704c28b2dc0dc791b49843",
        usedFor:
          "No longer drawn: the city's flower boxes now hold real geraniums (art/nature/real_shrubs.md).",
      },
      {
        title: "Hanging Planter",
        author: "rwmahr",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/hanging-planter-56f4bacf85d546408bca4769306da814",
        usedFor:
          "City hanging planter, optimized (art/city/pack_garden_assets.py).",
      },
      {
        title: "Majestic Victorian Mansion [Rapid Assets]",
        author: "RapidAssets",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/majestic-victorian-mansion-rapid-assets-cdd1a04e6c8b4a14b2681baf3c8fb66a",
        usedFor:
          "Vesper Hotel landmark, normalized and simplified with near and far models; original PBR textures retained (art/city/convert_dream_landmarks.py).",
      },
      {
        title: "FREE Fairytale Gothic Manor House",
        author: "Hamanzz",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/free-fairytale-gothic-manor-house-524cb97cc77541b99e225970efd8abe8",
        usedFor:
          "The arrival avenue's storybook manor, normalized and simplified with near and far models; original PBR textures retained (art/city/convert_dream_landmarks.py).",
      },
      {
        title: "Whimsical Crimson Clocktower",
        author: "Mutasim",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/whimsical-crimson-clocktower-65e765a675eb4b3fab20e29a9c0fd02e",
        usedFor:
          "The arrival avenue's unique clocktower landmark, normalized and simplified with near and far models; original PBR textures retained (art/city/convert_dream_landmarks.py).",
      },
      {
        title: "Greenhouse Victorian",
        author: "Ryoce",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/greenhouse-victorian-e00471c89eec45ae8ddb9b06e3f1966e",
        usedFor:
          "Petal & Stem florist shop landmark, normalized and simplified with near and far models; original PBR textures retained (art/city/convert_dream_landmarks.py).",
      },
      {
        title: "Rotunda",
        author: "emelyarules",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/rotunda-ac22270d58af43b8af4af61e39c9b6c0",
        usedFor:
          "Arcade Square domed rotunda landmark, normalized and simplified with near and far models; original PBR textures retained (art/city/convert_dream_landmarks.py).",
      },
      {
        title: "steampunk Shops",
        author: "jacques_3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/steampunk-shops-86445970625a4ce8a66905322576e7c8",
        usedFor:
          "Pawn & Gadgets oddities shopfront landmark, normalized, joined by material and simplified with near and far models; original PBR textures retained (art/city/convert_dream_landmarks.py).",
      },
      {
        title: "Classic Art Nouveau Window",
        author: "Davide Tirindelli",
        license: "CC0 1.0",
        url: "https://www.blendkit.com/asset-gallery-detail/55abafca-0ae2-431d-83e5-8d1eb71fadb0/",
        usedFor:
          "Curved window framing and decorative ironwork, simplified and fitted to the dream city's conservatory and garden palace (art/city/build_dream_city.py).",
      },
      {
        title: "Medieval Village MegaKit",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/medievalvillagemegakit.html",
        usedFor:
          "Curved tiled roofs, shutters, timber, balconies and vines adapted into the dream city's storybook, heritage and terrace architecture (art/city/build_dream_city.py), and climbing-ivy wall strips (`public/models/garden/ivy*.glb`, `art/city/pack_garden_assets.py`) on city facades and bases.",
      },
      {
        title: "Meshy-generated models and art",
        author: "Meshy",
        license: "Per Meshy terms for paid plans",
        url: "https://www.meshy.ai/terms-of-use",
        usedFor:
          "Generated for Daydaze: Filipino food, museum pieces, mangos, festival props, merch, paintings and posters, Mermaid Cove's coral gate, shell throne, wave fountain and pearl lanterns, and Starboard Marina's boardwalk gateway, sail monument, tide gauge and inshore catch trophy, the Glow Bowl trophy, Sugar Rush's twisted ribbon tree and candy moon (art/sugar-rush/), the Velvet Room's scalloped bar, crescent banquette and moon crown (art/velvet-room/), the amusement park's Starlight Coaster roof crest and queue portal, midway mango comet cart, Kiddie Land star signal and Starship marquee sculpture, the feather bar, star pergola, brass wall sculpture and sunburst fireplace of The Skylark, Jazz Club and Back Room, decor in the Starlight Galleria (a runway arch and halo pedestals), the Vinyl Vault (a sound crown), the Espresso Lab (a roaster) and Sucre (a ribbon counter), the decor of Petal & Stem, Thrift Temple and Rewind Video (botanical fan, clothing rail and laserdisc display), the waterfront (Beachside's conch showers and shell seats on the boardwalk deck, and Lagoon Links' black-pearl shell and copper shell cup), skyline B's towers (Vesper Hotel's leaf canopy and catalpa planters, Skydeck's pavilion and obsidian bloom, City Trust's round coin), Gallery 44's hanging mobile and sculpture, and the decor of Club Pulse, Orbit, The Violet Hour and La Noche (DJ booth, entry portal, light crown, lounge island, orrery pendant, vitrine and stage proscenium), the Haunted House's astronomer's clock and mirror transom (art/haunted-house/), and the trophy displays in Karaoke, the Speedway, the Boardwalk Arcade, Surf Shack, the Skatepark and the Catwalk, and the decor of Little Manila's venues (Kamayan Hall's bamboo proscenium, feast centerpiece and cook-off trophy, the Halo-Halo Haus facade crown and the Purple Pandesal window display), Little Manila's plaza (a capiz luminaire and a mango-leaf bandstand), and the East District streets (a patchwork canopy and a pointed awning on Little Manila's food street, the night market's moon gate and a lantern finial on the Jade Tea House roof), the Pride parade's celestial float towed behind the lead truck on the Beachside boardwalk (art/pride-parade-float/), and skyline A's rooftops and facades (the Arcade Square's botanical finials and celestial bay, the Glass Tower's orrery crown and comet spire, the Museo's moon glass cupola and terrace sundial, the Exchange Block's ziggurat and frieze); the textures of the barong, Filipiniana top, football jersey, track, bomber and varsity jackets, painted onto free closet garments (art/doll/blender/src/meshy/).",
      },
      {
        title: "Animated Flying Fluttering Butterfly Loop",
        author: "LasquetiSpice",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-80f8d9a6dadc411e89ca366cb0cfb0d9",
        usedFor:
          "The park's, Larkspur Forest's and the garden's butterflies: frozen in the open-wing pose, decimated to 160 triangles, flapped in a shader (art/butterfly/build_butterfly.py).",
      },
      {
        title: "90s Retro Vending Machine",
        author: "MadeByYeshe",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/90s-retro-vending-machine-dfd9838c7475422099d8d435d08102fe",
        usedFor:
          "Snack vending machines on the avenue's sidewalks and in Skyline Supply, Player 2 and Boardwalk Arcade (art/vending/build_vending.py).",
      },
      {
        title: "Lowpoly Gas Pump",
        author: "AspectStudios",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/lowpoly-gas-pump-4d0ff15fbc93421bac8a8318968fbe62",
        usedFor:
          "The fuel dispensers under the city gas stations' canopies, trimmed to the cabinet (art/street/trim_gas_pump.mjs), optimized and instanced.",
      },
      {
        title: "Jaguar/Daimler XJ X308 Pack",
        author: "Fishboe",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-50f5cb8779f74b0790b68a709d97447b",
        usedFor:
          "The Dealership's saloon showpiece (the XJ Sport only): decimated, every badge, wordmark and logo removed, shown in-game as the made-up Aurelia Grand Saloon (art/showroom/build_showpieces.py).",
      },
      {
        title: "Future Car",
        author: "3DHaupt",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-hliAt7xc6YU2XjXh5G4lzmQwFmR",
        usedFor:
          "The Dealership's concept-car showpiece: decimated from 131k to 14k triangles, shown in-game as the made-up Comet Zero (art/showroom/build_showpieces.py).",
      },
      {
        title: "Bread pack",
        author: "Pasha",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-ab223d14e487441aa0cff5f5eae63ee8",
        usedFor:
          "Trays of rolls, cookies, donuts and croissants on Purple Pandesal's counter, pies, tarts and cakes in Sucre's pastry case and a baguette tray at Daisy's Bakehouse in the Farmers Market: twelve items cut from the 297k-triangle pack and decimated (art/bread/build_bread.py).",
      },
      {
        title: "Mermaid",
        author: "charliecatling",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-30534d0eff154f73b5afc16f90b4eb4b",
        usedFor:
          "Mermaid Cove mermaids (lounging, swimming, singing), decimated, skeleton cut to its deform bones.",
      },
      {
        title: "Seashell",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/5ovn4mnRejL",
        usedFor:
          "Mermaid Cove's scallop and conch singing shells (art/cove/build_shells.py).",
      },
      {
        title: "Clam",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/8675QcluLQX",
        usedFor:
          "Mermaid Cove's clam singing shell (art/cove/build_shells.py).",
      },
      {
        title: "seashell",
        author: "Dario Demi (D911C)",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/2BU9U8dOkh-",
        usedFor:
          "Mermaid Cove's spiral singing shell (art/cove/build_shells.py).",
      },
      {
        title: "Ultimate Food Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimatefood.html",
        usedFor:
          "Grocery stock, produce and restaurant dishes, Halloween pumpkins, converted and optimized; the farmers market's crates of produce.",
      },
      {
        title: "Christmas Tree",
        author: "Alex Safayan",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/fO1vTvI0QIc",
        usedFor:
          "The Plaza's tree in the winter holidays (art/seasons/build_seasonal.py).",
      },
      {
        title: "red lantern",
        author: "Sophie Kim",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/7PZhxLFiGc2",
        usedFor:
          "Lanterns strung over Chinatown and Koreatown for Lunar New Year.",
      },
      {
        title: "Bat",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/hNO9XvjlKa",
        usedFor: "Paper bats over the avenue doors at Halloween.",
      },
      {
        title: "Junk Food Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/junkfood.html",
        usedFor:
          "Grocery soda cans and restaurant display doughnuts, converted and optimized.",
      },
      {
        title: "Ringed Gas Giant Planet",
        author: "berzerkey",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ringed-gas-giant-planet-b4e21775e84e4cf3890f7796cfab1aca",
        usedFor: "The planet in Orbit 9's window.",
      },
      {
        title: "Billions stars Skybox HDRI panorama",
        author: "Aliaksandr.melas",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/billions-stars-skybox-hdri-panorama-7e3e8f94810b44dd837bacad6c65b5e8",
        usedFor: "The starfield behind the planet in Orbit 9's window.",
      },
      {
        title: "Sushi Restaurant Kit",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/sushirestaurantkit.html",
        usedFor:
          "Sushi and ramen restaurant furnishings, kitchen equipment, dishes and food, converted and optimized.",
      },
      {
        title: "WheelChair",
        author: "Loïc",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/wheelchair-f0ef4adc17ee4929b40e894c608061ea",
        usedFor:
          "The wheelchair a doll rolls in when her walk style is Wheelchair (fitted by art/doll/blender/wheelchair.py).",
      },
      {
        title: "leg prosthesis",
        author: "victorghys",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/leg-prosthesis-59d7e2b28b8b45ec8b179fff0134ceec",
        usedFor:
          "The lower leg of a doll's prosthetic leg (cut and fitted by art/doll/blender/prosthesis.py).",
      },
      {
        title: "Public Transport Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/publictransport.html",
        usedFor:
          "City bus, merged, recolored and simplified for near and far rendering; school bus (public/models/cars/schoolbus.glb and schoolbus-lo.glb), bucketed with a single wheel instance and near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Universal Base Characters",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/universalbasecharacters.html",
        usedFor:
          "Buzz cut, parted cut and their refits as the buzz, shaved-sides and slicked-edges hair, scaled to our head. The Superhero woman and man, clothed with a jersey, pants, shoes and helmet cut from their own skin, are the Paintball and Laser Tag opponents (art/opponents/).",
      },
      {
        title: "Hair Pack (part 1)",
        author: "rendysix",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-41f1709e39e24a3fafdbcd2c2aac72a1",
        usedFor:
          "Hair-card styles side part, mop, pompadour, mohawk and spiky crop, refitted to our heads, the atlas greyed so hair color tints it (art/doll/blender/pack_hair.py).",
      },
      {
        title: "Hair Pack (part 2)",
        author: "rendysix",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-06a783e91c194e12a296402453476824",
        usedFor:
          "Hair-card styles high ponytail and messy shag, refitted to our heads (art/doll/blender/pack_hair.py).",
      },
      {
        title: "Toigo shoes and boots",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor:
          "Ankle boots (two fits), ballet flats (plain, bow and flower), cloth Mary Janes and stiletto booties, fitted and simplified for both doll rigs.",
      },
      {
        title: "Floppy Overknee Shoes and T-Bar",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor:
          "Foldover boots and T-bar shoes, fitted and simplified for both doll rigs.",
      },
      {
        title: "Go-Go Platform and Water Boots",
        author: "scailman",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor:
          "Go-go platforms and rain boots, fitted and simplified for both doll rigs. The rain boots are opaque in Daydaze.",
      },
      {
        title: "Sneakers",
        author: "culturalibre",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes02.html",
        usedFor: "High-top sneakers, fitted and simplified for both doll rigs.",
      },
      {
        title: "Punkduck sneakers (shoes02 pack)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes02.html",
        usedFor:
          "Running shoes, low-top sneakers and tennis shoes, fitted and simplified for both doll rigs.",
      },
      {
        title: "Oxford and Monk Strap Shoes",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes02.html",
        usedFor:
          "Oxfords and monk straps, using the source fits for both doll rigs, with simplified geometry.",
      },
      {
        title: "Mesh eyelashes (eyelashes01 pack)",
        author: "Mindfront",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/eyelashes01.html",
        usedFor:
          "Three strand-mesh lash looks (natural, thick, wispy), upper lashes only, rebuilt at doll scale and fitted to both doll bodies as lashes-<style>.glb; tinted by the mascara color.",
      },
      {
        title: "MakeHuman classic eyelash cards",
        author: "MakeHuman community",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/system_assets.html",
        usedFor:
          "Two textured lash cards (Eyelashes01 and Eyelashes04), fitted to both doll bodies as the classic-card lash looks.",
      },
      {
        title: "Harvey Saddle Shoes",
        author: "callharvey3d",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes02.html",
        usedFor:
          "Two-tone saddle shoes, fitted and simplified for both doll rigs.",
      },
      {
        title: "Elvaerwyn footwear (shoes02 pack)",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes02.html",
        usedFor:
          "Chunky sneakers, gladiator sandals and flip-flops, fitted and simplified for both doll rigs.",
      },
      {
        title: "Biker Boots",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes03.html",
        usedFor:
          "Biker boots, using the source fits for both doll rigs, with simplified geometry.",
      },
      {
        title: "Low-Heeled Boots",
        author: "scailman",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes03.html",
        usedFor: "Block-heel boots, fitted and simplified for both doll rigs.",
      },
      {
        title: "Punkduck boots (shoes03 pack)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes03.html",
        usedFor:
          "Riding boots, winter boots and knee-high boots, fitted and simplified for both doll rigs.",
      },
      {
        title: "Crude Low Socks",
        author: "Joel Palmius",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear04.html",
        usedFor:
          "Crew socks, fitted and simplified for both doll rigs, with a grayscale detail map for tinting.",
      },
      {
        title: "Leg Warmer Socks",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear04.html",
        usedFor:
          "Leg warmers, fitted and simplified for both doll rigs, with a grayscale detail map for tinting.",
      },
      {
        // cspell:ignore Joshi’s
        title: "Uncle Joshi’s Hat",
        author: "grinsegold",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats01.html",
        usedFor:
          "Thorn crown, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Xmas Cap",
        author: "Joel Palmius",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats01.html",
        usedFor:
          "Christmas cap, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bag on Head",
        author: "jujube",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats01.html",
        usedFor:
          "Paper bag costume, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cloche Hat",
        author: "Aethelraed_Unraed",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats01.html",
        usedFor:
          "Cloche, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Newsboy Cap",
        author: "jujube",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats01.html",
        usedFor:
          "Newsboy cap, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Medical mouth protection",
        author: "Joel Palmius",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/masks01.html",
        usedFor:
          "Wearable medical face mask (`face-mask.glb`, `face-mask-m.glb`), fitted to both doll rigs (art/doll/blender/face_mask.py).",
      },
      {
        title: "Leather 037",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Leather037",
        usedFor:
          "The belts' leather grain, as a grey detail map tinted in the closet.",
      },
      {
        title: "Fabric 036",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric036",
        usedFor:
          "The silk scarves' and sash's fine weave, as a grey detail map tinted in the closet. Also the shared satin and silk PBR fabric color, normal and packed surface maps.",
      },
      {
        title: "Fabric 084",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric084",
        usedFor:
          "Shared tintable faux-fur PBR color, normal and packed surface maps for the closet.",
      },
      {
        title: "Fabric 085",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric085",
        usedFor:
          "Shared tintable wool PBR color, normal and packed surface maps for the closet.",
      },
      {
        title: "Fabric 070",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric070",
        usedFor:
          "Shared tintable sports-mesh PBR color, normal and packed surface maps for the closet.",
      },
      {
        title: "Fabric Sequin 001",
        author: "Katsukagi (3DTextures)",
        license: "CC0 1.0",
        url: "https://3dtextures.me/2020/12/02/fabric-sequin-001/",
        usedFor:
          "Shared tintable sequin PBR color, normal and packed roughness/metalness maps for the closet.",
      },
      {
        title: "Fabric 077",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric077",
        usedFor:
          "The closet's Denim fabric (a grey color map and normal map, tinted by the garment's color).",
      },
      {
        title: "Fabric 039",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric039",
        usedFor:
          "The closet's Cotton fabric (a grey color map and normal map, tinted by the garment's color).",
      },
      {
        title: "Fabric 019",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric019",
        usedFor:
          "The closet's Knit fabric (a grey color map and normal map, tinted by the garment's color).",
      },
      {
        title: "Fabric 031",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric031",
        usedFor:
          "The closet's Tweed fabric (a grey color map and normal map, tinted by the garment's color).",
      },
      {
        title: "Fabric 020",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Fabric020",
        usedFor:
          "The closet's Terry fabric (a grey color map and normal map, tinted by the garment's color).",
      },
      {
        title: "Leather 011",
        author: "ambientCG (Lennart Demes)",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Leather011",
        usedFor:
          "The closet's Leather fabric (a grey color map and normal map, tinted by the garment's color).",
      },
      {
        title: "Sling purse",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/equipment03.html",
        usedFor:
          "The shoulder bag: a slouchy purse on a long strap, fitted and simplified for both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Handbag",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/equipment03.html",
        usedFor:
          "The handbag: a structured bag on a shoulder strap, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Shopping bag",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/equipment03.html",
        usedFor:
          "The shopping bag, carried at her side, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Classic Clutch",
        author: "eeelabvisual",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/classic-clutch-88b8350508204b8f844c224ac5d89c37",
        usedFor:
          "The woven clutch, held flat in her right hand: rescaled, its texture made a grayscale detail map for tinting.",
      },
      {
        title: "Tote Bag",
        author: "eeelabvisual",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/tote-bag-fbbb42068b4649139099e213db039531",
        usedFor:
          "The tote, carried by its handles in her right hand: rescaled, handles drawn together, tinted by a grayscale detail map.",
      },
      {
        title: "Purse",
        author: "Jogetsu",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/purse-1e2b45735eb340588a4adecbb4bf5ef0",
        usedFor:
          "The top-handle bag, carried in her right hand: rescaled, its buckles gold, the leather tinted by a grayscale detail map.",
      },
      {
        title: "Woven Handbag",
        author: "eeelabvisual",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/woven-handbag-3c047b3262eb46c8bb07e80fe7a11698",
        usedFor:
          "The bowl bag, carried in her right hand: rescaled, tinted by a grayscale detail map.",
      },
      {
        title: "Grey Purse",
        author: "davidtest123",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/grey-purse-5ef7ef0ccbcb4fbc9f039be050d84bc3",
        usedFor:
          "The hobo bag, carried in her right hand: rescaled and decimated, tinted by a grayscale detail map.",
      },
      {
        title: "Pine- Lotus Handbag (EMP (JHR) 18G)",
        author: "eeelabvisual",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/pine-lotus-handbag-emp-jhr-18g-6bc7060fb3bb49acb77720f7ad76a4d6",
        usedFor:
          "The rattan box bag, carried in her right hand: its crossbody strap removed, tinted by a grayscale detail map.",
      },
      {
        title: "Woven straw basket bag",
        author: "shushilda",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/woven-straw-basket-bag-cf911381863b4cbf951a33abf1d96305",
        usedFor:
          "The straw basket bag, carried in her right hand: decimated, its weave kept in a grayscale detail map for tinting.",
      },
      {
        title: "Briefcase",
        author: "BryanSanchinolo",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/briefcase-2b576e4feafc42cb9064d0e8724dc54e",
        usedFor:
          "The briefcase, carried in the right hand: rescaled, its locks gold, tinted by a grayscale detail map.",
      },
      {
        title: "Sports Bag",
        author: "Zeps3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/sports-bag-4f3da061584a4c51be8cb4a54b7586a2",
        usedFor:
          "The gym duffel, carried by its handles in the right hand: decimated, tinted by a grayscale detail map.",
      },
      {
        title: "Doc Ock Glasses",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Round goggles, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Sagerfrog glasses 02",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Sagerfrog glasses 02, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Sagerfrog glasses 03",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Sagerfrog glasses 03, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Sagerfrog glasses 04",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Sagerfrog glasses 04, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Protective goggles",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses02.html",
        usedFor:
          "Protective goggles, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Goggles",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses02.html",
        usedFor:
          "Goggles, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Round Glasses (leopard)",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Round glasses frames, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Optical glasses",
        author: "kwnet_at",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Square glasses frames, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Sagerfrog's Glasses 01 and TBM Glasses Frames 01",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Cat-eye and wayfarer frames, fitted to both doll rigs, split into frame and lens (the wayfarer given lenses) for tinting.",
      },
      {
        title: "Glasses Library Male",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "Oval glasses frames, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "3D glasses",
        author: "EWS",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses01.html",
        usedFor:
          "The shield frame, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Ladies sunglasses",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses02.html",
        usedFor:
          "Aviator frames, fitted and simplified for both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Glasses modern form and Sport Sunglasses",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/glasses02.html",
        usedFor:
          "Panto and sport wrap frames, fitted to both doll rigs, split into frame and lens for tinting.",
      },
      {
        title: "Slouchy Beanie and Charity Veil",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats03.html",
        usedFor:
          "Beanie and headscarf, fitted and simplified for both doll rigs with grayscale detail maps.",
      },
      {
        title: "Fishing Hat and Patrol Cap",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats03.html",
        usedFor:
          "Bucket hat and patrol cap, fitted and simplified for both doll rigs with grayscale detail maps.",
      },
      {
        title: "Sun Visor",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hats03.html",
        usedFor:
          "Sun visor, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Men's and Women's Loafers",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1711036613/shoes_loafers.mhclo",
        usedFor:
          "Two fits of the loafers, fitted and simplified for both doll rigs.",
      },
      {
        title: "Elvs Peep Toe Slingbacks",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/835643529/slingtex1.png",
        usedFor: "Slingback heels, fitted and simplified for both doll rigs.",
      },
      {
        title: "T-shirt Basic Tucked",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1325045904/t_shirt_basic_tucked.mhclo",
        usedFor:
          "Classic tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Loosed T-shirt",
        author: "reizibarrientos",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1601/1545387284/laced.mhclo",
        usedFor:
          "Lace tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tie dye shirt for females",
        author: "Mayhem281",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2961/798660404/tie_dye_shirt_female.mhclo",
        usedFor:
          "Boat-neck tee, fitted to both doll rigs with a grayscale detail map for tinting; the same cloth repainted by Meshy as the football jersey.",
      },
      {
        title: "Crop Top",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/486007862/Crop_Top.mhclo",
        usedFor:
          "Cropped tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "U.A. gym uniform",
        author: "mobbarley",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6665/215313982/gymuniform.mhclo",
        usedFor:
          "Team tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tank Top 01",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/1006410394/tank_top_01.mhclo",
        usedFor:
          "Racerback tank, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Keyhole Tank Top",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1592163542/tank_keyhole_neck.mhclo",
        usedFor:
          "Giraffe-print tank, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "spaghetti strap tank top",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/827834936/spaghetti_top.mhclo",
        usedFor:
          "Spaghetti-strap tank, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Camisole Top",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/866348581/camisole_top.mhclo",
        usedFor:
          "Camisole, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sleeveless Shirt",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1858632351/sleeveless.mhclo",
        usedFor:
          "Tie-front shirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Retro top",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1129221437/vintagetop.mhclo",
        usedFor:
          "Puff-sleeve top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male Polo Shirt",
        author: "namuhekam",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4402/706596724/Polo_t-shirt.mhclo",
        usedFor:
          "Polo shirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Male shirt untucked bd1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1214712272/mens_shirt_untuck_elvbhp1f.mhclo",
        usedFor:
          "Button-up shirt, fitted to both doll rigs with a grayscale detail map for tinting; the same cloth repainted by Meshy as the barong tagalog.",
      },
      {
        title: "Preppy blouse",
        author: "reizibarrientos",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1601/2039487116/preppyblouse.mhclo",
        usedFor:
          "Gingham blouse, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Ruffle Sleeve Peasant Blouse 1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/55523362/ruffle_sleeve_peasantblouse.mhclo",
        usedFor:
          "Peasant blouse, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "lace up blouse",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1564396968/lace_up_blouse.mhclo",
        usedFor:
          "Lace-up blouse, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "off-shoulder long-sleeve top",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1844000368/offshoulder_top.mhclo",
        usedFor:
          "Cold-shoulder top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Kimona(Country Costume)",
        author: "reizibarrientos",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1601/1781088880/kimona.mhclo",
        usedFor:
          "Kimona blouse, fitted to both doll rigs with a grayscale detail map for tinting; with butterfly sleeves added (art/doll/blender/doll_outfits.py) and repainted by Meshy, the Filipiniana top.",
      },
      {
        title: "Fisherman Sweater",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1275520825/sweater_fisherman.mhclo",
        usedFor:
          "Fisherman sweater, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Knitted Sweater 01",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/1883267030/knitted_sweater_01.mhclo",
        usedFor:
          "Knit sweater, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Knitted Sweater 02",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/1208959878/knitted_sweater_02.mhclo",
        usedFor:
          "Cable-knit sweater, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Old female sweater",
        author: "janexx",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6080/1167749150/Worn_out_sweater.mhclo",
        usedFor:
          "Slouchy sweatshirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Hooded Sweat Jacket1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1008277835/ladieshoodiedown1.mhclo",
        usedFor:
          "Zip hoodie, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Turtle Neck",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/876388974/turtle_neck.mhclo",
        usedFor:
          "Turtleneck, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bodice-style Top",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1648368996/bodice_style_top.mhclo",
        usedFor:
          "Bustier, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Turtleneck Halter Top",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/2002867793/turtleneck_halter.mhclo",
        usedFor:
          "Halter-neck top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Butterfly Halter",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4298/1219161569/butterfly_halter.mhclo",
        usedFor:
          "Butterfly halter, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Handkerchief Top1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/112539469/hankerchieftop_elv1.mhclo",
        usedFor:
          "Handkerchief top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Disco Top 1 Butterfly",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/498641844/elvs_butterflydiscotop1.mhclo",
        usedFor:
          "Sequin butterfly top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Disco Top2",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1848225803/elvs_discotop2.mhclo",
        usedFor:
          "Sequin halter, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Silken Scarf Shirt 2",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1715661073/rhodatop.mhclo",
        usedFor:
          "Satin halter, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sports Bra",
        author: "Slayer227",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/7088/1235536589/Light_Sports_Bra.mhclo",
        usedFor:
          "Sports bra, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "BTH UGA Football Player Top",
        author: "jwoodwor",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/7277/1528351286/UGA_Player_Top.mhclo",
        usedFor:
          "Mock-neck top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bodice Dress with Lace Ruffle Skirt",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/488650181/dress_bodice_ruffle_skirt.mhclo",
        usedFor:
          "Ruffle sundress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Camisole Dress with Full Skirt",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/754988546/dress_camisole_full_skirt.mhclo",
        usedFor:
          "Skater dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cut Outs Dress",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/356717782/dress_cut_outs.mhclo",
        usedFor:
          "Cut-out dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Dress with Tiered Skirt",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1866133041/dresstierskirt.mhclo",
        usedFor:
          "Tiered dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sequind Bodikon Dress",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4298/1789021706/sequend_bodikon.mhclo",
        usedFor:
          "Sequin bodycon, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Shift Dress",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1198588559/dress_shift.mhclo",
        usedFor:
          "Shift dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Strapless Ruffle Top Dress",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1998537584/dress_strapless_ruffle_top.mhclo",
        usedFor:
          "Strapless ruffle dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter Dress with Fluted Skirt",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1355097364/dress_long_fluted_skirt.mhclo",
        usedFor:
          "Halter gown, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Keyhole Neck Dress",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/700741083/dress_keyhole_neck.mhclo",
        usedFor:
          "Keyhole dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Knee-length Halter Dress",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1857475569/dress_knee_halter.mhclo",
        usedFor:
          "Halter dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Midi Halter Dress",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/661335185/dress_midi_halter.mhclo",
        usedFor:
          "Midi halter dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Princess Diaries Gown1",
        author: "reizibarrientos",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1601/1922883067/princessgown.mhclo",
        usedFor:
          "Ballgown, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Flapper Dress 1",
        author: "Aethelraed_Unraed",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/995/207027916/flapper_dress_1.mhclo",
        usedFor:
          "Flapper dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs simple 60s Dress1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/2049069776/elvs_hippydress1.mhclo",
        usedFor:
          "Sixties dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs simple fashion dress2",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1120357738/elv_simple_fashiondressd.mhclo",
        usedFor:
          "High-neck dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Evening gown",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1109998105/eveninggown.mhclo",
        usedFor:
          "Evening gown, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "black cocktail dress",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1608942533/cocktaildress.mhclo",
        usedFor:
          "Cocktail dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tube dress",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1917775270/tubedress.mhclo",
        usedFor:
          "Tube dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Puff Shoulder Dress",
        author: "MistressSaeko",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1092/1173703347/puffdress.mhclo",
        usedFor:
          "Puff-sleeve maxi, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Crochet Baby Doll1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/461127179/babydoll_elvruff1a.mhclo",
        usedFor:
          "Babydoll dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Sporty Tracksuit hoodie dress1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1247765097/elvs_hoodie_dress_sw1.mhclo",
        usedFor:
          "Hoodie dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "halterneck romper",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1909811956/romper.mhclo",
        usedFor:
          "Romper, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Halter style pantsuit1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1376219937/halterpantsuit4.mhclo",
        usedFor:
          "Halter jumpsuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harem Pantsuit",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1224462689/harem_pantsuit.mhclo",
        usedFor:
          "Harem jumpsuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bootcut Jeans",
        author: "vitalemarco",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1894/2114107974/jeans.mhclo",
        usedFor:
          "Bootcut jeans, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cargo Pants",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4298/355634570/cargo_pants.mhclo",
        usedFor:
          "Cargo pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Casual Pants",
        author: "green_tomato",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/7571/2066641808/Casual_Pants.mhclo",
        usedFor:
          "Floral pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Gored Elephant Pants1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/842828716/elvs_gored_elephantpant1.mhclo",
        usedFor:
          "Wide-leg pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F Trousers 01",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/1037745866/f_trousers_01.mhclo",
        usedFor:
          "Slacks, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harem Pants",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/41028514/pants_harem.mhclo",
        usedFor:
          "Harem pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jogging_Pants_2",
        author: "joachip",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/7237/1152725483/Jogging_Pants_2.mhclo",
        usedFor:
          "Joggers, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jean Shorts",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4298/1882157200/jean_shorts.mhclo",
        usedFor:
          "Jean shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Leather Pants",
        author: "MaciekG",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/3269/67950183/leather_pants.mhclo",
        usedFor:
          "Leather pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Wool Pants",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/286296307/pants_wool.mhclo",
        usedFor:
          "Wool pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tight jeans (female)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/2097948445/tightjeans.mhclo",
        usedFor:
          "Mom jeans, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Short jeans (female)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/147489842/shortjeans.mhclo",
        usedFor:
          "Cutoff shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sports Tights 1",
        author: "green_tomato",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/7571/1863076601/Sports_Tights_1.mhclo",
        usedFor:
          "Leggings, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Retro girly shorts1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/347647533/retro_girlyshort1.mhclo",
        usedFor:
          "Retro shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Crude Loose Pants",
        author: "Joel Palmius",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1/crudeloosepants.mhclo",
        usedFor:
          "Pajama pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Basic Hippy Skirt V1",
        author: "Elvaerwyn",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/274702224/hippy_skirt3.mhclo",
        usedFor:
          "Boho skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Black Mini Skirt",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1551069113/blackminiskirt.mhclo",
        usedFor:
          "Mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Gored Midi Skirt",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/2032785433/elvs_gored_midiskirt1.mhclo",
        usedFor:
          "Midi skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Lil Ruffle Skirt1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/767181557/elvs_lil_ruffskirt1.mhclo",
        usedFor:
          "Ruffle skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Pencil Skirt 1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1117649560/elvs_disco_pencilskirt1.mhclo",
        usedFor:
          "Fitted pencil skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Pleated Plaid Miniskirt1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1573272937/pleated_skirtelv1.mhclo",
        usedFor:
          "Tennis skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jeans skirt",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1019099904/jeansskirt.mhclo",
        usedFor:
          "Denim skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Long Full Skirt",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/822388727/skirt_full_long.mhclo",
        usedFor:
          "Full maxi skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Pleated miniskirt",
        author: "MTKnife",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/486/857882111/pleated_miniskirt.mhclo",
        usedFor:
          "Pleated skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Retro polka dot skirt",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/572365163/polkadotskirt.mhclo",
        usedFor:
          "Polka-dot skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tiered Skirt",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1195803132/tier_skirt.mhclo",
        usedFor:
          "Tiered skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tiered Skirt Mini",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/580368082/tier_skirt_mini.mhclo",
        usedFor:
          "Tiered mini, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Skirt with Lace Ruffle",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1419595555/skirt_full_lace_ruffle.mhclo",
        usedFor:
          "Lace ruffle skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sailor-fuku skirt",
        author: "lmsk",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/3941/38322928/sailorskirt.mhclo",
        usedFor:
          "Sailor skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Denim Jacket",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1268182651/denim_jacket.mhclo",
        usedFor:
          "Denim jacket, fitted to both doll rigs with a grayscale detail map for tinting; the same cloth repainted by Meshy as the varsity jacket.",
      },
      {
        title: "Motorcycle Jacket",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/373576589/motorcyclejacket.mhclo",
        usedFor:
          "Moto jacket, fitted to both doll rigs with a grayscale detail map for tinting; the same cloth repainted by Meshy as the track jacket and bomber jacket, and adapted by Daydaze as the exclusive Night runner jacket.",
      },
      {
        title: "EMT Uniform Jacket~Ladies",
        author: "Elvaerwyn and punkduck",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1882689301/rescueteam_jacket_female.mhclo",
        usedFor:
          "Windbreaker, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female Suit",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/93080615/fem_suit.mhclo",
        usedFor:
          "Blazer, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Double-breasted Female Suit",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/1968763531/fem_suit_double_breasted.mhclo",
        usedFor:
          "Double-breasted blazer, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Male Trench Coat1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1210216429/mens_trench_coat_elv1.mhclo",
        usedFor:
          "Trench coat, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs winter puffer jacket ladies1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1638901340/elvs_puffer_jacket_2.mhclo",
        usedFor:
          "Quilted puffer, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F Coat Duffle",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/1400016613/f_coat_duffle.mhclo",
        usedFor:
          "Duffle coat, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Winter coat",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1679758305/coat.mhclo",
        usedFor:
          "Shearling coat, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bolero Jacket",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1968/257123954/bolerojacket.mhclo",
        usedFor:
          "Bolero, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F Cardigan Long Open Front",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/644259243/f_cardigan_long_open_front.mhclo",
        usedFor:
          "Long cardigan, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F Lusekofta",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/183051602/f_lusekofta.mhclo",
        usedFor:
          "Nordic cardigan, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F Kimono",
        author: "Mindfront",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/1838098717/f_kimono.mhclo",
        usedFor:
          "Kimono, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "High Heels Footpose",
        author: "punkduck and Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/targets/2512/heels.target",
        usedFor:
          "Foot, sock and tights pose in slingback heels for both doll rigs.",
      },
      {
        title: "Snapback Cap",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/1254638436/Snapback_Cap.mhclo",
        usedFor:
          "Baseball cap, fitted and simplified for both doll rigs with a grayscale detail map.",
      },
      {
        title: "Pantyhose01",
        author: "kwnet_at",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2539/2102128081/pantyhose01.mhclo",
        usedFor:
          "Tintable sheer tights, fitted and simplified for both doll rigs.",
      },
      {
        title: "Beret and Straw Hat",
        author: "Teh_Bucket and João Paulo",
        license: "CC0 1.0",
        url: "https://opengameart.org/content/hats-clothing-props",
        usedFor:
          "Beret and sun hat, fitted to both rigs with tintable detail maps.",
      },
      {
        title: "Cowboy Hat",
        author: "Grab3D",
        license: "CC0 1.0",
        url: "https://grab3d.com/models/props/cowboy-hat/",
        usedFor: "Cowboy hat, fitted and simplified for both doll rigs.",
      },
      {
        title: "Bob hair (three cuts)",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The Bob with bangs, Curled-under bob and Inverted bob hairstyles, fitted to our heads as MakeHuman proxies, greyed so hair color tints them (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Double MH Braid",
        author: "Elvaerwyn",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The Twin braids hairstyle, fitted to our heads as a MakeHuman proxy with its own braid texture greyed for tinting (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair Bun Brown",
        author: "RehmanPolanski",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The Sleek bun hairstyle, fitted to our heads as a MakeHuman proxy (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Seven hairstyles (hair02 pack)",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair02.html",
        usedFor:
          "Daisy, Katherine, Ashley May, Hazel, Micky Afro, Braided Rows and Maxwell as the Glossy waves, Long and sleek, Shoulder waves, Shoulder-length, Puffs, Cornrows and Quiff hairstyles, fitted to our heads as MakeHuman proxies (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Blunt Bob",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The Blunt bob hairstyle, fitted to our heads as a MakeHuman proxy (art/doll/blender/doll_hair.py).",
      },
      {
        title: "French Braid Variation and Unkempt French Braid",
        author: "Elvaerwyn",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The French braid and Messy French braid hairstyles, fitted to our heads as MakeHuman proxies with their own braid texture greyed for tinting (art/doll/blender/doll_hair.py).",
      },
      {
        title: "BobCut Hair",
        author: "littleright",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The Shaggy bob hairstyle, fitted to our heads as a MakeHuman proxy (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 02 and Hair 05",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair01.html",
        usedFor:
          "The Crew cut and Tousled hairstyles (Hair 05 is after swift502's CC0 model on BlendSwap), fitted to our heads as MakeHuman proxies (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Five hairstyles (hair02 pack)",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair02.html",
        usedFor:
          "Adrienne, Island Princess, That 80s Babe, Grump and Braid Bun as the Side-swept long, Rapunzel, Long waves, Slick back and Braided top knot hairstyles, fitted to our heads as MakeHuman proxies (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 17 and 18 (after miccall)",
        author: "culturalibre, after miccall",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair03.html",
        usedFor:
          "The Layered waves and Fringed lob hairstyles, fitted to our heads as MakeHuman proxies (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 13 (after ucupumar)",
        author: "culturalibre, after ucupumar",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/hair03.html",
        usedFor:
          "The Spiky high pony hairstyle, fitted to our heads as a MakeHuman proxy (art/doll/blender/doll_hair.py); original model by ucupumar on BlendSwap (https://www.blendswap.com/blend/15262, CC-BY).",
      },
      {
        title: "French Bob (Blonde)",
        author: "brkurt",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/34/1705837390/frenchbob.mhclo",
        usedFor:
          "The Italian bob hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "hair1",
        author: "Faydaen",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/5858/495652830/hair1.mhclo",
        usedFor:
          "The Claw-clip updo hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 06",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/2049751512/hair_06.mhclo",
        usedFor:
          "The Bixie hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "mhair02",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1207244947/mhair02.mhclo",
        usedFor:
          "The Ivy League hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Messy Bun",
        author: "Umongus",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6969/1954641260/Messy_Bun.mhclo",
        usedFor:
          "The Messy top bun hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Short Messy Hair",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4298/515252394/short_messy.mhclo",
        usedFor:
          "The Messy fringe hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 07",
        author: "culturalibre",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/489664841/hair_07.mhclo",
        usedFor:
          "The Butterfly cut hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 08",
        author: "culturalibre",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/19858475/hair_08.mhclo",
        usedFor:
          "The French bob hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Hair 09",
        author: "culturalibre",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1479635451/hair_09.mhclo",
        usedFor:
          "The Short curls hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Elvs Short Daisy Hair1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/654624071/elvs_short_daisyh1.mhclo",
        usedFor:
          "The Collarbone lob hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Elvs Keylth hair1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1958843041/elvs_keylth_hair_m1.mhclo",
        usedFor:
          "The Half-up pony hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Afro Hair - Ponytail",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/1537051405/AfroPonytail.mhclo",
        usedFor:
          "The Slick-back pony hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Two Braided Cornrows (Female)",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/1859326135/Two_Braided_Cornrows_Female.obj",
        usedFor:
          "The Two cornrow braids hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Dreads with Taper Fade",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/1617957450/Dreads_with_Fade.mhclo",
        usedFor:
          "The Short locs hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Short Hair B",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/1357272832/Short_Hair_B.mhclo",
        usedFor:
          "The Curtain bangs hairstyle, fitted to our heads as a MakeHuman proxy and grown from the scalp (art/doll/blender/doll_hair.py).",
      },
      {
        title: "Kiri '10 - Low poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/kiri-10-low-poly-model-7fd6e15785fa4aa9bfd6e31eb7c97ba6",
        usedFor:
          "The city's sedan (traffic and the dealership's sedans): interior, steering wheel, plates and badges dropped, underbody thinned, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Ace '11 - Low Poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ace-11-low-poly-model-055ff8a21b8d4d279debca089e2fafcd",
        usedFor:
          "The city's hatchback: interior, steering wheel, plates and badges dropped, underbody thinned, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Urban '10 - Low poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/urban-10-low-poly-model-2866efdfa943484391ef8313768e074d",
        usedFor:
          "The city's SUV: interior, steering wheel, plates and badges dropped, underbody thinned, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Sigil '07 - Low poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/sigil-07-low-poly-model-22abe5284d4c4b55920b8462eb24a8c1",
        usedFor:
          "The city's coupe: interior, steering wheel, plates and badges dropped, underbody thinned, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Illinois '90 Taxi #1 - Low poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/illinois-90-taxi-1-low-poly-model-72d91f4bce814818b3cd1f2de60f8ef2",
        usedFor:
          "The city's taxi: interior, steering wheel, plates and badges dropped, underbody thinned, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Saba V12 '95 - Low poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/saba-v12-95-low-poly-model-3ab977050c334c13b6abb5de078b4957",
        usedFor:
          "The city's sports car: interior, steering wheel, plates, badges and brake calipers dropped, underbody thinned, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Illinois '90 Police cruiser - Low poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/illinois-90-police-cruiser-low-poly-model-dc81625478a744649b210c7f248b0b6a",
        usedFor:
          "The city's cop car: interior, steering wheel, plates, badges and bull bar dropped, underbody thinned, its black-and-white livery read from the paint texture into paint and trim, light bar red and blue, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Shvan '92 Ambulance - Low Poly model",
        author: "Daniel Zhabotinsky",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/shvan-92-ambulance-low-poly-model-2856dd3c61f940909dced9a5c0379484",
        usedFor:
          "The city's ambulance (and the dealership's Atlas Van): interior, steering wheel, plates and badges dropped, underbody thinned, its red stripes read from the paint texture into trim, light bar red and blue, textures replaced by vertex-color buckets (paint, glass, trim, tyre, rim, light), near and low-detail twins (art/cars/import.py).",
      },
      {
        title: "Ultimate House Interior Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimatehomeinterior.html",
        usedFor:
          "Apartment furniture: sofas, beds, tables, kitchen, bath, plants and more, joined into one mesh each; Clay Day stools, glaze table and plants; the Haunted House escape hall's furniture and curtains, the Jail's bunks, desk and toilet, the hospital's furniture, Glow Bowl's lounge couches, plants and bins, and the Skylark's fire-pit loveseats.",
      },
      {
        title: "Furniture Pack (March 2019)",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimatefurniture.html",
        usedFor: "Apartment furniture: armchair, vase and a few small pieces.",
      },
      {
        title: "Furniture Pack (Oct 2017)",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/furniture.html",
        usedFor: "Apartment furniture: bookcase and closet.",
      },
      {
        title: "Television Vintage",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/aSmz6H8aeu",
        usedFor: "Apartment Retro TV.",
      },
      {
        title: "Television",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/9trLeWoBek",
        usedFor: "Apartment flat-screen TV.",
      },
      {
        title: "Car Kit",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://kenney.nl/assets/car-kit",
        usedFor: "The pastel ice-cream truck, merged and simplified.",
      },
      {
        title: "Coaster Kit",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://kenney.nl/assets/coaster-kit",
        usedFor:
          "Amusement Park coaster trains, log flume logs and midway stalls.",
      },
      {
        title: "Cabin cart for Ferris Wheel",
        author: "Enkarra",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cabin-cart-for-ferris-wheel-3fef7c11a7c447acb9e7a5ee98e654b8",
        usedFor: "Amusement Park Ferris wheel gondolas.",
      },
      {
        title: "Carousel Horse",
        author: "Ramón Ruiz",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/carousel-horse-7872323d00cf4654845c8f39d907e57d",
        usedFor: "Amusement Park carousel horses.",
      },
      {
        title: "Bus Stop",
        author: "Zsky",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/OWczicNWhO",
        usedFor:
          "Line 1 bus stops, rescaled with simplified distance models. Avenue bus shelters, decimated.",
      },
      {
        title: "Sci-Fi Essentials Kit",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/scifiessentialskit.html",
        usedFor:
          "Photon Zone cover and lockers in Photon Zone and Player 2, fitted to the existing arena footprints; Orbit 9's chairs, tables, shelves and mugs (art/scifi/orbit.sh); its pistol, cut down, in the Paintball and Laser Tag opponents' hands.",
      },
      {
        title: "Arcade Machine",
        author: "J-Toastie",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/GLDkMhiynM",
        usedFor:
          "Player 2 cabinet bodies, with the original screen removed and materials baked to vertex colors.",
      },
      {
        title: "Young Female Hairless",
        author: "bobby_03",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skins01.html",
        usedFor:
          "Skin color detail and approximate surface relief baked into both avatar face projections, neutralized for selectable skin tones beneath optional makeup.",
      },
      {
        title: "MakeHuman",
        author: "MakeHuman Community",
        license: "CC0 1.0",
        url: "https://github.com/makehumancommunity/makehuman",
        usedFor:
          "Avatar bodies, morph targets, hair and clothing adapted for Daydaze. The closet thumbnails render these garments, and the avatars are baked (art/crowd/) into the club queues, the street's far crowd and cyclists, the arena and Speedway stands and the pit crew.",
      },
      {
        title: "MPFB2 Mixamo-named rig",
        author: "MakeHuman Community",
        license: "CC0 1.0",
        url: "https://github.com/makehumancommunity/mpfb2",
        usedFor:
          "The 52-bone skeleton and skin weights the doll is rigged with, fitted to the shaped body.",
      },
      {
        title: "Downtown City MegaKit",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/downtowncitymegakit.html",
        usedFor:
          "The street decals (crosswalks, STOP and SLOW words, double yellow lines on its weathered paint atlas), sidewalk corner blocks, manholes, storm drains and bollards merged into the city's street dressing, its air conditioner as a wall unit on the buildings' street faces (clutter.ts), and its door frames and leaves, window frames, shop fronts and cornices merged into public/models/city-dream/facade.glb (art/city/facade_bays.py) and hung on the flat-faced dream bodies on the higher tiers (facade.ts); other textures replaced by the city's own.",
      },
      {
        title: "Train Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/modulartrain.html",
        usedFor:
          "The El's train cars (high-speed front and wagon) and the Amusement Park's kiddie train (steam engine, tender and an open passenger wagon), thinned, recolored and baked to vertex colors.",
      },
      {
        title: "Stylized Nature MegaKit",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/stylizednaturemegakit.html",
        usedFor:
          "Farm, Garden and Zoo trees, the city's bushes, grass, flowers, ferns and rocks; optimized with near and far models; Petal & Stem single-flower stems.",
      },
      {
        title: "Ultimate Animated Animals",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimateanimatedanimals.html",
        usedFor:
          "Petting farm at the Zoo (alpaca, donkey, cow) and the adoptable husky and Shiba Inu; horse, deer, fox and wolf built for farms.",
      },
      {
        title: "Ultimate Nature Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimatenature.html",
        usedFor:
          "Forest Trail pines, birches, autumn trees, willows, bushes, grass, flowers, logs, stumps and mossy rocks (one vertex-colored mesh each).",
      },
      {
        title: "Textured Stylized Trees",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/stylizedtree.html",
        usedFor:
          "Forest Trail textured trees, birches and pines with cutout leaves; its old city street trees (public/models/nature/street-tree-*) are no longer drawn.",
      },
      {
        title: "Linden tree",
        author: "Georgeous",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/linden-tree-c0c3aa73cc9945d2a36c01a0d8d6d4bb",
        usedFor:
          "Street tree 1 (real-tree-1): the city's linden. Scaled to 11 m, trunk base at the origin, crown-shaped leaf normals, matte alpha-cut leaves, meshopt and WebP, near and 10% far twin (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Petiolate oak tree",
        author: "Georgeous",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/petiolate-oak-tree-748ebed1c5f244bb8f470c4ad5557431",
        usedFor:
          "Street tree 2 (real-tree-2): the city's oak, scaled to 10 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Elm tree",
        author: "Georgeous",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/elm-tree-859d8f4480dd4b8a8815615d2e4576de",
        usedFor:
          "Street tree 3 (real-tree-3): the city's elm, scaled to 12 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Realistic Tree Models For Games",
        author: "Mega Tree",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/realistic-tree-models-for-games-b27168d5dbee4abe878d46aa045d1ddc",
        usedFor:
          "Street tree 4 (real-tree-4): the city's European beech, scaled to 9 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Poplar tree",
        author: "Georgeous",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/poplar-tree-a5b96e45d2a3477ea46be04573abd72e",
        usedFor:
          "Street tree 5 (real-tree-5): the city's tall columnar tree, scaled to 12 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Maple Tree",
        author: "evolveduk",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/maple-tree-b5e945e7abcc471da6547c04e314774c",
        usedFor:
          "Garden tree 6 (real-tree-6): a maple for Suburbia and the park, scaled to 8 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Ginkgo Tree Spring/Summer",
        author: "PuzzledPapaya",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ginkgo-tree-springsummer-2aa9348064c243f8b1f67ba73707c45e",
        usedFor:
          "Garden tree 7 (real-tree-7): a ginkgo for Suburbia and the park, scaled to 9 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Beech tree",
        author: "evolveduk",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/beech-tree-0983d8933531491f9be71c669e8a907b",
        usedFor:
          "Garden tree 8 (real-tree-8): a beech for Suburbia and the park, scaled to 7.5 m and prepared like the linden (art/nature/normalize_tree.mjs).",
      },
      {
        title: "Privet bush leaf are more detailed and realistic",
        author: "Hobby Inspirer",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/privet-bush-leaf-are-more-detailed-and-realistic-d40ae245204a479299217f52500bfc44",
        usedFor:
          "Clipped boxwood shrub (shrub-boxwood, the park's and front yards' boxwood bush): its two densest levels of detail merged, scaled to 0.8 m and reduced to a near and a far twin (art/nature/prepare_shrub.mjs).",
      },
      {
        title: "Compact Mediterranean Shrub",
        author: "Stuffin3D.com",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/compact-mediterranean-shrub-0be2f8a77d5c4c119e3c0384c4d3ee55",
        usedFor:
          "Loose privet shrub (shrub-privet): scaled to 0.9 m and reduced to a near and a far twin (art/nature/prepare_shrub.mjs); also one of the two plants in the sidewalk planters.",
      },
      {
        title: "Compact Mediterranean Shrub",
        author: "Stuffin3D.com",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/compact-mediterranean-shrub-fd6fc8608c7d4de88e73bca49eac1abf",
        usedFor:
          "Dense laurel shrub (shrub-laurel): scaled to 0.8 m and reduced to a near and a far twin (art/nature/prepare_shrub.mjs).",
      },
      {
        title: "Compact Exotic Mediterranean Shrub",
        author: "Stuffin3D.com",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/compact-exotic-mediterranean-shrub-90e7235c79ce4b3fa0b3bc124f33a1e3",
        usedFor:
          "Low juniper mound (shrub-juniper): scaled to 0.55 m and reduced to a near and a far twin (art/nature/prepare_shrub.mjs).",
      },
      {
        title: "Dwarf Snowflake Mock Orange flowers spring",
        author: "hkhalif",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/dwarf-snowflake-mock-orange-flowers-spring-4e30f856ab5f45049a27885ec344304c",
        usedFor:
          "Flowering shrub (shrub-flowering): scaled to 1.3 m, its leaf and flower cards thinned to a near and a far twin (art/nature/prepare_shrub.mjs).",
      },
      {
        title: "Rose bush",
        author: "RosticOstafi",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/rose-bush-3f97dc47b0fd4b1382f169d2f1d3b309",
        usedFor:
          "Rose bush (shrub-rose) in the park's flower beds and beside shop doors: scaled to 1 m, cards thinned to a near and a far twin (art/nature/prepare_shrub.mjs).",
      },
      {
        title: "Geranium Flowering Plants Free",
        author: "Nicholas-3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/geranium-flowering-plants-free-01fa24aac87f4b62bd51c36c55c297d6",
        usedFor:
          "The geraniums in the window boxes (flower-box): three of its plants, pots removed, set in the Planter Box 01 wood (art/nature/build_planter.mjs).",
      },
      {
        title: "Hedge",
        author: "Ingenuitee",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/hedge-96bfd9a2cb854f239c5b58ead1fb431d",
        usedFor:
          "The street's clipped hedge section (hedge): a 1.7 m piece cut from the long hedge, its base slab dropped (art/nature/crop_hedge.mjs).",
      },
      {
        title: "Ultimate Stylized Nature",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimatestylizednature.html",
        usedFor:
          "The city's two palms (PalmTree_1 and PalmTree_3, `art/nature/build_trees.py`) on Shore Boulevard and the beach, and two maples (MapleTree_1 and MapleTree_2, gray leaf texture turned green) for Suburbia's lawns and the Uptown park.",
      },
      {
        title: "Animated Fish Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/animatedfish.html",
        usedFor:
          "Aquarium shark, manta ray and fish; marina fishing and swimming fish; dolphin and whale ready for the ocean.",
      },
      {
        title: "Cute Fish Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/cutefish.html",
        usedFor:
          "Aquarium reef fish, the Reef Dive logbook's reef fish and marina fishing.",
      },
      {
        title: "Ships",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ships.html",
        usedFor:
          "Marina sailboat, converted and optimized; the offshore fleet (cruise liner, sail ship, Viking boat, lifeboat) recolored to the house palette with lit windows, one draw call each (art/marina/build_fleet.py), at Starboard Marina and off Beachside.",
      },
      {
        title: "Yacht",
        author: "Alex Safayan",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/9znU2c-dTSR",
        usedFor: "Marina yachts, optimized.",
      },
      {
        title: "Crate",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/3OEFd1AWfa",
        usedFor: "Marina dock cargo, optimized.",
      },
      {
        title: "Barrel",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/zjCQP1TAci",
        usedFor: "Marina dock cargo, optimized.",
      },
      {
        title: "Zebra (rigged)",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/iclPBR6SBZ",
        usedFor: "Zoo savanna zebras, with idle, walk and run clips.",
      },
      {
        title: "Wicker Basket",
        author: "Dudzy",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/8f1a56956f5d454fa67c637a707fc9b0",
        usedFor: "Craft studio shelf (three detail levels).",
      },
      {
        title: "Fishing Bobber Red & White",
        author: "cody977",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/bf30a035c30340c3a0e3db1c7788a3a5",
        usedFor: "Animated fishing float (three detail levels).",
      },
      {
        title: "Simple Button",
        author: "Blender3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/c43d7365730c4d15ad20181b31d4d363",
        usedFor:
          "City button keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "Ensign Midget (model 55) — a miniature camera",
        author: "Virtual Museums of Małopolska",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/6b166fb7157f4416b4bd509484c98696",
        usedFor:
          "City miniature keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "I Heart Lightning Charm",
        author: "vivaciousdark",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/b32a5eb14d304a1b9b02eedadbfa49d7",
        usedFor:
          "City charm keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "Wooden cutting board",
        author: "Enkarra",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/90ca8b84767543f8aee1427954df4323",
        usedFor: "Home cooking station (three detail levels).",
      },
      {
        title: "Fossil - photogrammetry",
        author: "scotdiver",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/4690d103c9ac40dbab64cd4a096e135c",
        usedFor:
          "City fossil keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "Колокольчик / Jingle Bell",
        author: "Alex Petuhov",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/2fec2160df7d4951aa7e1deff63528c8",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Stylized Bike",
        author: "Juliette(PurpleFox)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/324270384dde4ca39bcb599b9fb41c8d",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Postcard: Scenes of Toledo graphic, Toledo, Ohio",
        author: "byjp",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/90208ece458d4ad59825b1c36ff4decc",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Copper Coin / Bronze Coin",
        author: "Just Vy",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/6df1a884ad494955ba1299db923d06fb",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Flower Button",
        author: "Paula-Castro",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/afc261b43a364dcfaeb03c9efb7a9c05",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Postcard for a friend",
        author: "Rick Hoppmann",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/36495a654e3b481db2dfb7e8a3b123a4",
        usedFor:
          "Custom sunset postcard print and museum exhibit (three detail levels).",
      },
      {
        title: "Leaf Imprint Fossil",
        author: "Pixel Wave Designs",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/1ba2c73654fe46ebae84403578e8961c",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Crescent Moon (Flat back)",
        author: "Atraxium",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/8a1125c8400045fd904d03ffa7dd769b",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Mother-of-pearl button (AT-GM, STA-01090)",
        author: "Graz Museum",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/0bc3245e6d004c6aa82e091960a82023",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Shell fossil",
        author: "Anna Zuber",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cd1d6c32ebc24ea3a1ca76f3352ab5a6",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "silver coin",
        author: "alex.yefremov",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/936b10e8b09f4fee91e996ac8752871a",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Trifold Star Pendant",
        author: "William Zarek",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/c23e91ab16e0450e8832d7bd4baaa326",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Victorian Street Lamp",
        author: "Luca Giardina",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/d4006d2762ab434cb262d46d69433f1f",
        usedFor:
          "City collectible variants and museum exhibits (three detail levels).",
      },
      {
        title: "Waw-7bcca5 Roman Enamelled Disc Brooch",
        author: "WestMidlandsFLA",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/28ac69c31023476cb568d68b24a35d27",
        usedFor:
          "City pin keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "Papers & Envelopes",
        author: "Michael V",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/303f54d7a6e84aad9af3f341c2fa4ad7",
        usedFor:
          "City postcard keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "Kitchen Cooking Pot",
        author: "Replexx",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/c2acd4b4956c4a04a7bd7402bf918743",
        usedFor: "Home cooking station (three detail levels).",
      },
      {
        title: "Old fishing reel",
        author: "radioape",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ac429a9eefc84591bcd1ed0fed1b07fd",
        usedFor: "Fishing rod reel (three detail levels).",
      },
      {
        title: "Roll of Stamps",
        author: "josephcan232",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cfdbc2a701d1456faad2fa2f42617ffa",
        usedFor:
          "City stamp keepsakes and museum exhibits, including custom garden, festival and travel prints (three detail levels).",
      },
      {
        title: "Old Tea Cup",
        author: "Saba.Lanchava",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/eec2cfa2536d42239b3b3c1ca2021c51",
        usedFor: "Home cooking station (three detail levels).",
      },
      {
        title: "Brass Coins",
        author: "kirubis",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/3f9bc2a0d4c04b548799c5a10ac08be3",
        usedFor:
          "City token keepsakes and museum exhibits (three detail levels).",
      },
      {
        title: "Heirloom Tomato",
        author: "Abby Crawford",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/heirloom-tomato-72f284b2cbfd4a2192e35764195b4ae7",
        usedFor: "Home cooking ingredient display (three detail levels).",
      },
      {
        title: "Gold Trophy",
        author: "Juliana Mills",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/gold-trophy-a0dfdd95d7bf4de0903df5737c85b392",
        usedFor: "Zoo pet show trophy display (three detail levels).",
      },
      {
        title: "Giraffe",
        author: "BlueMesh",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/giraffe-522c042aad9f4348a74c2985ec3f99f9",
        usedFor:
          "Zoo savanna giraffes, with a calm idle clip (swayed along when walking).",
      },
      {
        title: "Twintail",
        author: "summer66",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/199844b5b2d94e0fb75b0a9e11f2a7b4",
        usedFor:
          "The Twin tails hairstyle: the hair alone, refitted to our heads, the tails swung behind the shoulders and combed with our strand texture (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Hair - Double Buns",
        author: "GreedyEngine",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/f77fc793db8c40e09781dccd629b7f1b",
        usedFor:
          "The Space buns hairstyle: the hair without its mannequin, refitted to our heads by the mannequin's head (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Bantu Knot Hairstyle (Game Ready)",
        author: "marvibun",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cb0690a6891d4d528dc1a6b49702dbd3",
        usedFor:
          "The Bantu knots hairstyle, refitted to both bodies with all 86,592 authored triangles and the original tintable base-color and alpha map (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Hijab 1",
        author: "witmerad",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/6e176f7f54e2429d939db26e90d03396",
        usedFor:
          "The closet's hijab, refitted to our heads; the hair color tints the cloth (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Sikh Turban",
        author: "harsh4756",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/30cddcf08c2e4f0fbdc19eb3ced5ed75",
        usedFor:
          "The closet's turban, refitted to our heads; the hair color tints the cloth (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Stylised Pixie Haircut",
        author: "DLM96",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/247375418ba645a3ab98e62737a47e24",
        usedFor:
          "The Pixie hairstyle, refitted to our heads and combed with our strand texture (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Female Hair Ponytail",
        author: "AlexM777",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/bb4d9bb056d34391b5a9aec8210c38c7",
        usedFor:
          "The Low pony hairstyle, refitted to our heads by the head it was made on and combed with our strand texture (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Curly Hair 1 (Beatrice)",
        author: "continuumreed",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/89ed2c07a0d9418d9d6b231bedf2772a",
        usedFor:
          "Shoulder curls on both bodies, retaining all 39,250 authored triangles and original base color and normal maps (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Curly Hair 2 (Angel)",
        author: "continuumreed",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/a0f33a6307934f789cfc6d9e831e5852",
        usedFor:
          "Curly bob on both bodies, retaining all 24,552 authored triangles and original diffuse, normal and occlusion maps (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Pocolov Hair 17",
        author: "pocolov",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/605ea5ffc77845cd8b5ffd32b6ef9e77",
        usedFor:
          "The Mermaid waves hairstyle: hair cards fitted to our heads by the head they were made on, with their own base color (grayed so hair color tints it), alpha and normal map, every triangle kept (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Pocolov Hair 16",
        author: "pocolov",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/9d4f1ac5464f49ba880ee4c8c7f55c15",
        usedFor:
          "The Long layers with wispy bangs hairstyle: hair cards fitted to our heads by the head they were made on, with their own base color (grayed so hair color tints it), alpha and normal map, every triangle kept (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Female hairs",
        author: "miccall",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/female-hairs-0a391b6508a241f4b0b399f403ee4602",
        usedFor:
          "Eight hairstyles (wavy fringe, swept waves, face-framing long, curled half updo, side ponytail, hime cut, high bun and tail, straight with bangs): hair fitted to our heads with full original source sculpts and baked color textures, tintable in-game. High bun and tail uses the shared source head frame to preserve its original silhouette. Wavy fringe uses the shared source head frame and whole-sculpt affine fit to preserve its original wave shape. Face-framing long uses the shared source head frame and intact fringe lock adjustment (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Realistic Brown 3D Hair – Game Ready",
        author: "Cinemorph.org",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/c00848897b7f46da803d20dbc8f19861",
        usedFor:
          "Choppy layers on both bodies, with the complete source hair mesh, original diffuse map and its authored texture rotation.",
      },
      {
        title: "Low poly hair",
        author: "ComfDespL",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/88abf81caf904c0abcfb3f75a3d4d7ca",
        usedFor:
          "Coily crop on both bodies, with full source geometry and the original cutout map at full dimensions. Recolored through the source unlit material.",
      },
      {
        title: "FREE 21 Realtime man Hairstyles collection",
        author: "Vincent Page",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/6a876007572c464da5184eb99af0c5f7",
        usedFor:
          "Fourteen more hairstyles (tousled low ponytail, choppy half-up bun, long ponytail with bangs, bob with blunt bangs, braided tail with bangs, long layers with bangs, rolled low updo, wavy bob with long bangs, bangs and top knot, choppy crop, side-swept curls, side-swept twist tail, center-part waves, long with curled ends) plus the Wolf cut and Low bun: sixteen of its women's cuts, sculpted without hair texture maps. The choppy half-up bun and side-swept curls keep their authored matte material and geometry, fitted on both dolls (art/doll/blender/refit_hair.py).",
      },
      {
        title: "FREE Male Fashion Hair collection 02 lowpoly",
        author: "Vincent Page",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/bd74c3f6166c41778474cbe0485dda1d",
        usedFor:
          "The Man bun, Brushed-up crop, Textured crop, Slick side part, Side-swept fringe, Messy crop, Long slicked back and Tousled flow hairstyles: untextured source sculpts. Tousled flow, Slick side part, Shaggy mullet, Messy quiff, Slicked-back undercut and French crop fade preserve their full source geometry and original materials; earlier styles use the strand image. The Man bun is fitted by its own crown and grown from the scalp. Brushed-up crop and Slick side part use a source reference cap (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Long Wavy Hair",
        author: "_polybit_ (formerly Digital 3D Vision)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/long-wavy-hair-e4be2ec60e3146e79bbf50082b93d440",
        usedFor:
          "Waist-length waves on both doll bodies, with all 81,727 source hair triangles and its full-size original 4K maps, encoded as WebP for the deployment limit.",
      },
      {
        title: "Elegant Ponytail",
        author: "_polybit_ (formerly Digital 3D Vision)",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/elegant-ponytail-b2d820ee1c1640f683c27b376ca21955",
        usedFor:
          "Elegant low ponytail on both doll bodies, with all 308,236 source hair and bow triangles, independently tintable bow and full-size original 4K maps, encoded as WebP for the deployment limit.",
      },
      {
        title: "Victorian Afro hairstyle (Without Uvs)",
        author: "tijerin_art",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/c24fec4d976341c9a709b9be98a69e77",
        usedFor:
          "Victorian Afro on both doll bodies, retaining all 78,836 authored hair triangles, the original untextured finish and source corner normals (art/doll/blender/refit_hair.py).",
      },
      {
        title: "braids",
        author: "teacherap123",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/5f4e4ae2c6bb40aebfaf509c50b72029",
        usedFor:
          "Braids with bows on both doll bodies. The close-up models keep all 7,678 hair and 196 bow triangles and the original normal map. The bow has an independent color (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Male Fashion Hair collection 08 lowpoly haircard",
        author: "Vincent Page",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/a60076ccce524d30867ac88fe994870c",
        usedFor:
          "Five hairstyles from the untextured hair-card collection, split from their mannequins and fitted to both dolls. Braided mohawk and Curly taper keep their original opaque material and all close-up geometry. Long half up, Viking undercut and Slicked flow use a generated strand image (art/doll/blender/split_vp08.py and refit_hair.py).",
      },
      {
        title: "Cornrow Braids Hairstyle",
        author: "OCBacon",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/c8052613e7894027a272e5af04ca8da4",
        usedFor:
          "Beaded cornrows, both dolls, all 11,758 authored triangles and original base-color/normal maps; gold hardware retains the original material (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Poly Bantu Wig",
        author: "JamalBenjamin",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/69f888d378f0461e8552cdc24620296d",
        usedFor:
          "Bantu knot wig, both bodies, all 39,097 hair triangles with original base-color and metallic-roughness maps; the separate mannequin is excluded (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Black Short Hairs Fuzzy v2",
        author: "MotionStudioArts",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/b95196254b5e4cd19597eefbda48fffd",
        usedFor:
          "The Fuzzy coils hairstyle, replacing generated Coils on both bodies with all 241,266 authored triangles and original diffuse, normal, and specular maps (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Brown Kink Hairs 08",
        author: "MotionStudioArts",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/0a77bd1b218249f6a423e877a4d7fc90",
        usedFor:
          "Kinky Puff on both bodies, preserving all 181,544 source triangles and original diffuse, normal and specular maps (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Small Brown Curly Hairs 05",
        author: "MotionStudioArts",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/5d92e7bd3b4f4b08ac7f27a057e0bae0",
        usedFor:
          "MotionStudioArts' model is fitted to both bodies as Spiral curls. The close-up fits retain all 77,242 source triangles and the original diffuse, normal and specular maps (art/doll/blender/refit_hair.py).",
      },
      {
        title: "12 Real-time woman Hairstyles collection 09",
        author: "Vincent Page",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/a2464050ef6f447dbff9ecde1fdb36ca",
        usedFor:
          "Five hairstyles (long with temple braids, layered flip with curls, braided crown curls, ringlets with side bangs, bubble pigtails): five of its twelve cuts, hair sculpted without a texture, cut out of the scene's merged hair mesh head by head, fitted to our heads by its own crown, combed with the strand image and grown from the scalp, the near models at the sculpt's full triangle count (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Hairstyle-Two-Girlish-Pigtails",
        author: "Joanne Chew",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/hairstyle-two-girlish-pigtails-8e62c7345c6d479485863166a8816493",
        usedFor:
          "The Braided pigtails hairstyle, refitted to our heads from the original hair with its source color and alpha (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Braided Tied-back Short Hair",
        author: "createaccess",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/braided-tied-back-short-hair-c63a74cf3b3246d2a56911353a535df8",
        usedFor:
          "The Braided tie-back hairstyle: braids sculpted back from the hairline into two short plaited tails, untextured, fitted to our heads by its own crown, lifted off the skin, combed with the strand image and grown from the scalp, the near models at the sculpt's full triangle count (art/doll/blender/refit_hair.py).",
      },
      {
        title: "FREE Male Fashion Hair collection 01 lowpoly",
        author: "Vincent Page",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/2735370f6f764078a18f5d80651050a2",
        usedFor:
          "Fourteen men's hairstyles (faux hawk, shaggy mop, wavy side part, middle-part flow, bowl cut, center-part curtains, slicked-back half tail, swept side part, skin fade crop, undercut swoop, quiff with fade, textured crop fade, tousled fringe, curly top): every cut of the collection, hair sculpted without a texture, cut out of the one mesh it shares with its fourteen sculpted heads, fitted to our heads by that sculpted head, combed with the strand image and grown from the scalp, the near models at the sculpt's full triangle count (art/doll/blender/refit_hair.py).",
      },
      {
        title: "Elephant",
        author: "Rukh3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/elephant-4ae161372d6a4219a87340339d1ffe03",
        usedFor: "Zoo elephants, with idle, walk, run and eat clips.",
      },
      {
        title: "Baby Lion",
        author: "kenchoo",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/baby-lion-c9599625dc474262aab754d7b63841f5",
        usedFor:
          "Zoo lions, with a calm idle clip (swayed along when walking).",
      },
      {
        title: "Realistic Animated Bear 3D Model",
        author: "WildMesh 3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/realistic-animated-bear-3d-model-bffc3c87d2d148ff8533e1cc8a11c9f1",
        usedFor:
          "Zoo woods bear, with idle, walk, run, graze, sit and sleep clips (kept 9 of 81, textures shrunk).",
      },
      {
        title: "Realistic Animated Elk 3D Model",
        author: "WildMesh 3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/realistic-animated-elk-3d-model-787834f9caa2474d9f1814b807c072d7",
        usedFor:
          "Zoo woods elk, with idle, walk, run, graze, sit and sleep clips (kept 8 of 53, textures shrunk).",
      },
      {
        title: "Tiger",
        author: "Blender Artist",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/tiger-67bbedd727a047869ef7c7b608445484",
        usedFor:
          "Zoo big cats' tigers, with rest, walk, run, eat and howl clips.",
      },
      {
        title: "Labrador Dog",
        author: "kenchoo",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/labrador-dog-1f56cfbab07e4fe49b5d9e521c82073a",
        usedFor:
          "Adoptable pet Labrador, decimated to 8k triangles, with a calm idle clip (swayed along when walking).",
      },
      {
        title: "Blue Whale - Textured",
        author: "Bohdan Lvov",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/blue-whale-textured-d24d19021c724c3a9134eebcb76b0e0f",
        usedFor: "Seaside Swim: the blue whale cruising far offshore.",
      },
      {
        title: "Realistic Animated Doe 3D Model",
        author: "WildMesh 3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/realistic-animated-doe-3d-model-b6172618aa304473a4cf7b9246c0a218",
        usedFor: "Uptown park wildlife: the doe on the west lawn (high tier).",
      },
      {
        title: "African penguin (Spheniscus demersus) Low poly",
        author: "Major",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/african-penguin-spheniscus-demersus-low-poly-9e59070815fe451d93398e2ebdb9bb92",
        usedFor: "Zoo penguin pool, with idle, walk, sit and sleep clips.",
      },
      {
        title: "Flamingo",
        author: "Хмара Сергей",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/5hUIvLVFqet",
        usedFor: "Zoo flamingo pond (static mesh, swayed by the client).",
      },
      {
        title: "Cat",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/qKICY6xla2",
        usedFor: "Adoptable pet cat, with idle, walk, run and eat clips.",
      },
      {
        title: "Bunny",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/irZjWFARyl",
        usedFor: "Adoptable pet rabbit, with idle, walk and run clips.",
      },
      {
        title: "Nature Kit",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://kenney.nl/assets/nature-kit",
        usedFor:
          "Zoo fence panels and rocks; dirt crop rows at Sunny Acres Farm.",
      },
      {
        title: "Modular Streets Pack (March 2018)",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/modularstreets.html",
        usedFor:
          "Street lamp and stop and no-parking signs (Streetlight_Single, Sign_Stop, Sign_NoParking); lantern made see-through.",
      },
      {
        title: "Fire Hydrant",
        author: "Poly Haven",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/fire_hydrant",
        usedFor:
          "Sidewalk hydrants, painted version without the chain, 0.75 m tall, simplified to about 1,500 triangles (art/street/build_real_shrubs.py).",
      },
      {
        title: "Trashcan",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/XSwahu252t",
        usedFor: "Sidewalk bins, normalized to 0.95 m tall (739 triangles).",
      },
      {
        title: "Cash Register 01",
        author: "Joe Seabuhr",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/CashRegister_01",
        usedFor:
          "Registers on the counters of Point and Eat Kitchen, Purple Pandesal Bakery and Halo-Halo Haus, simplified with 512 px textures.",
      },
      {
        title: "Plastic Monobloc Chair 01",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/plastic_monobloc_chair_01",
        usedFor:
          "Table chairs in Point and Eat Kitchen, Jade Whisk Matcha and Purple Pandesal Bakery, simplified and tinted per room.",
      },
      {
        title: "Pot Enamel 01",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/pot_enamel_01",
        usedFor:
          "Stock pots on Point and Eat Kitchen's back shelf, simplified.",
      },
      {
        title: "Wet Floor Sign 01",
        author: "Fran Calvente",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/WetFloorSign_01",
        usedFor: "The caution sign by Point and Eat Kitchen's door.",
      },
      {
        title: "Metal Stool 01",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/metal_stool_01",
        usedFor: "Window-bar stools at Jade Whisk Matcha, simplified.",
      },
      {
        title: "Modern Ceiling Lamp 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/modern_ceiling_lamp_01",
        usedFor: "Pendant lamps over Jade Whisk Matcha's seats, simplified.",
      },
      {
        title: "Potted Plant 04",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/potted_plant_04",
        usedFor: "Small plants at Jade Whisk Matcha and Halo-Halo Haus.",
      },
      {
        title: "Carrot Cake",
        author: "Greg Zaal, James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/carrot_cake",
        usedFor:
          "A cake on the counter at Purple Pandesal Bakery, heavily simplified.",
      },
      {
        title: "Wooden Display Shelves 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_display_shelves_01",
        usedFor: "Bread racks behind Purple Pandesal Bakery's counter.",
      },
      {
        title: "Wicker Basket 01",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wicker_basket_01",
        usedFor: "Bread baskets at Purple Pandesal Bakery, simplified.",
      },
      {
        title: "Wooden Bucket 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_bucket_01",
        usedFor:
          "Empty buckets and a bucket on a stool at Petal & Stem, simplified.",
      },
      {
        title: "Ceramic Vase 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/ceramic_vase_01",
        usedFor: "Vases on the back shelf at Petal & Stem, simplified.",
      },
      {
        title: "Mid Century Lounge Chair",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/mid_century_lounge_chair",
        usedFor:
          "The reading chairs by the fireplace at Dog-Ear Books, simplified.",
      },
      {
        title: "Boombox",
        author: "Thomas Paul Mouilleron",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/boombox",
        usedFor: "The boombox on the back shelf at Vinyl Vault, simplified.",
      },
      {
        title: "Cassette Player",
        author: "Oday Abuzaeed",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/cassette_player",
        usedFor:
          "The cassette deck in the listening booth at Vinyl Vault, simplified.",
      },
      {
        title: "Vintage Radio Transceiver",
        author: "Mateusz Sadek",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/vintage_radio_transceiver",
        usedFor: "The radio on the back shelf at Vinyl Vault, simplified.",
      },
      {
        title: "Wooden Crate 02",
        author: "James Ray Cock, Jurita Burger",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_crate_02",
        usedFor:
          "Crates of unpriced records in the corners of Vinyl Vault, simplified.",
      },
      {
        title: "Television 01",
        author: "Gabriel Radić",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Television_01",
        usedFor:
          "The counter TV rolling color bars at Rewind Video, simplified.",
      },
      {
        title: "Wall Clock",
        author: "PierreB3D",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wall_clock",
        usedFor:
          "The wall clock over the new-releases wall at Rewind Video, simplified.",
      },
      {
        title: "Sofa 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Sofa_01",
        usedFor: "The sofas in the furniture row at Thrift Temple, simplified.",
      },
      {
        title: "Vintage Cabinet 01",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/vintage_cabinet_01",
        usedFor:
          "The cabinets in the furniture row at Thrift Temple and the vintage cabinet restoration project, simplified.",
      },
      {
        title: "Vintage Suitcase",
        author: "Maximilian Schuster",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/vintage_suitcase",
        usedFor:
          "Stacked suitcases in the furniture row at Thrift Temple, simplified.",
      },
      {
        title: "Rockingchair 01",
        author: "Jorge Camacho",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Rockingchair_01",
        usedFor:
          "The rocking chair in the furniture row at Thrift Temple, simplified.",
      },
      {
        title: "Ocean Buoy",
        author: "Mateusz Sadek",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/ocean_buoy",
        usedFor:
          "Buoys hung under the roof at Swell Surf Co., simplified. Channel buoys off the Marina and the Seaside Swim, simplified.",
      },
      {
        title: "Lifebuoy",
        author: "Hank Kaamura",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/lifebuoy",
        usedFor: "The life ring on the wall at Swell Surf Co., simplified.",
      },
      {
        title: "Lambis Shell",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/lambis_shell",
        usedFor:
          "Shells on the counter at Swell Surf Co., simplified. Shells on the Mermaid Cove's sand and the reef floor, simplified.",
      },
      {
        title: "Lateral Sea Marker",
        author: "Kuutti Siitonen, James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/lateral_sea_marker",
        usedFor: "The channel marker at the Marina's entrance, simplified.",
      },
      {
        title: "Old Tyre",
        author: "MP",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/old_tyre",
        usedFor: "Dock fenders at the Marina, simplified.",
      },
      {
        title: "Wooden Crate 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_crate_01",
        usedFor:
          "Dock boxes at the Marina, simplified. Crates of rental skates on the counter at the Starlite Roller Disco, simplified.",
      },
      {
        title: "Coast Rocks 05",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/coast_rocks_05",
        usedFor:
          "Rocks on the Mermaid Cove's shore and the reef's sand, simplified.",
      },
      {
        title: "Rock Moss Set 01",
        author: "Kless Gyzen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rock_moss_set_01",
        usedFor: "The Mermaid Cove's mossy sea-cave mouth, simplified.",
      },
      {
        title: "Treasure Chest",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/treasure_chest",
        usedFor: "The Mermaid Cove's treasure chest, simplified.",
      },
      {
        title: "Barber Shop Chair 01",
        author: "Fernando Quinn",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/BarberShopChair_01",
        usedFor: "The styling chairs at The Blowout Bar, simplified.",
      },
      {
        title: "Marble Bust 01",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/marble_bust_01",
        usedFor: "The bust on its plinth at Gallery 44, simplified.",
      },
      {
        title: "Sungka Board",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/sungka_board",
        usedFor:
          "The sungka board in the wall case at Museo ng Little Manila, simplified.",
      },
      {
        title: "Carved Wooden Plate",
        author: "Jan Martens",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/carved_wooden_plate",
        usedFor:
          "Carved plates in the wall cases at Museo ng Little Manila, simplified.",
      },
      {
        title: "Brass Diya Lantern",
        author: "Bhargav Kubal",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brass_diya_lantern",
        usedFor:
          "Brass lanterns in the wall cases at Museo ng Little Manila, simplified.",
      },
      {
        title: "Painted Wooden Bench",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/painted_wooden_bench",
        usedFor: "Benches round the ice at the Park Ice Rink.",
      },
      {
        title: "Plastic Crate 02",
        author: "Fabi_G",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/plastic_crate_02",
        usedFor:
          "Equipment crates against the east wall at Flip City Gymnastics, simplified.",
      },
      {
        title: "Garden Gnome",
        author: "Bhargav Kubal",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/garden_gnome",
        usedFor: "Gnomes on the course at Lagoon Links, simplified.",
      },
      {
        title: "Rubber Duck Toy",
        author: "Plat251",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rubber_duck_toy",
        usedFor:
          "Rubber ducks on the bench and the hut at Lagoon Links, simplified.",
      },
      {
        title: "Planter Pot Clay",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/planter_pot_clay",
        usedFor: "Clay planters on the wall shelf at Clay Day, simplified.",
      },
      {
        title: "Wicker Basket 02",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wicker_basket_02",
        usedFor: "Pasalubong baskets on Halo-Halo Haus's shelves, simplified.",
      },
      {
        title: "Vintage Electric Kettle",
        author: "SV Garip",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/vintage_electric_kettle",
        usedFor:
          "Gooseneck kettles on the pour-over bar at Espresso Lab, simplified (art/food/fetch_wave3_models.mjs).",
      },
      {
        title: "Metal Stool 03",
        author: "Flo Tasser",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/metal_stool_03",
        usedFor: "Window-bar stools at Espresso Lab, simplified.",
      },
      {
        title: "Hanging Industrial Lamp",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/hanging_industrial_lamp",
        usedFor: "Pendants over the cafe tables at Espresso Lab, simplified.",
      },
      {
        title: "Wooden Cutting Board",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_cutting_board",
        usedFor:
          "The carving board at Lechon and Kamayan Hall's lechon station, simplified.",
      },
      {
        title: "Brass Pan 01",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brass_pan_01",
        usedFor: "Pans on the rail in Lune's open kitchen, simplified.",
      },
      {
        title: "Wooden Bowl 01",
        author: "Oliver Harries",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_bowl_01",
        usedFor:
          "Sawsawan bowls along the boodle table at Lechon and Kamayan Hall, simplified.",
      },
      {
        title: "Bananas",
        author: "Alexander Shulha",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/bananas",
        usedFor:
          "A hand of bananas at each end of the boodle table at Lechon and Kamayan Hall, simplified.",
      },
      {
        title: "Bar Chair Round 01",
        author: "Dairon Sanchez",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/bar_chair_round_01",
        usedFor:
          "Table chairs at Halo-Halo Haus, simplified; counter stools at Belt Sushi Yard and Bistro Rue Vert, decimated.",
      },
      {
        title: "Painted Wooden Chair 01",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/painted_wooden_chair_01",
        usedFor:
          "Table chairs at Belt Sushi Yard, Bistro Rue Vert and Sucre, simplified and tinted per room.",
      },
      {
        title: "Wooden Stool 01",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_stool_01",
        usedFor:
          "Counter stools and table seats at Steam Ladle Ramen, decimated and tinted.",
      },
      {
        title: "Standing Chalkboard 01",
        author: "ParzivalCG",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/standing_chalkboard_01",
        usedFor: "The sidewalk board by Bistro Rue Vert's door, simplified.",
      },
      {
        title: "Ornate Mirror 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/ornate_mirror_01",
        usedFor: "Gilt wall mirrors at Bistro Rue Vert, decimated.",
      },
      {
        title: "Wine Bottles 01",
        author: "Rico Cilliers, Jurita Burger",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wine_bottles_01",
        usedFor:
          "Wine bottles on Bistro Rue Vert's back-bar shelves, shown only behind ADULT_OK, decimated.",
        adultOnly: true,
      },
      {
        title: "Chandelier 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Chandelier_01",
        usedFor: "Brass chandeliers in Bistro Rue Vert, decimated.",
      },
      {
        title: "Chandelier 02",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Chandelier_02",
        usedFor:
          "Crystal chandelier over the Velvet Room, decimated (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Chandelier 03",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Chandelier_03",
        usedFor:
          "Chandelier over the tables at La Noche, decimated (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Arm Chair 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/ArmChair_01",
        usedFor:
          "Wingback chairs in the Violet Hour's reading nook, tinted plum (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Classic Console 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/ClassicConsole_01",
        usedFor:
          "The console table under the Violet Hour's east mirror (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Brass Vase 02",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brass_vase_02",
        usedFor:
          "The vase on the Violet Hour's console (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Caged Hanging Light",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/caged_hanging_light",
        usedFor:
          "Caged pendants over La Noche's bar (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Throw Pillows 01",
        author: "Serhii Khromov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/throw_pillows_01",
        usedFor:
          "Pillows on La Noche's banquettes (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Vintage Telephone Wall Clock",
        author: "Adrian C",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/vintage_telephone_wall_clock",
        usedFor:
          "Rotary telephone on the Back Room's wall (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Wine Barrel 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wine_barrel_01",
        usedFor:
          "Barrel tables and stacked casks at Cellar 214, barrels in the Back Room (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Cheese Box 01",
        author: "Gabriel Radić",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/CheeseBox_01",
        usedFor:
          "The cheese on Cellar 214's bar (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Wooden Lantern 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_lantern_01",
        usedFor:
          "Floor lanterns at the Coconut Grove (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Round Wooden Table 01",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/round_wooden_table_01",
        usedFor:
          "Two-top tables at the Midnight Horn (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Brass Goblets",
        author: "Tina",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brass_goblets",
        usedFor:
          "Goblets on the Coconut Grove's bar (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Dining Chair 02",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/dining_chair_02",
        usedFor:
          "Chairs at the Midnight Horn's tables (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Outdoor Table Chair Set 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/outdoor_table_chair_set_01",
        usedFor:
          "The cafe table and chairs on the Skylark's deck (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Wooden Picnic Table",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wooden_picnic_table",
        usedFor:
          "The picnic table on the Skylark's deck (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Planter Box 03",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/planter_box_03",
        usedFor:
          "Planters along the Skylark's rails (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Industrial Pipe Lamp",
        author: "Mateusz Sadek",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/industrial_pipe_lamp",
        usedFor:
          "Work lamps over the Bassline warehouse floor (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Modular Chainlink Fence",
        author: "James Ray Cock, Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/modular_chainlink_fence",
        usedFor:
          "The barrier either side of Bassline's DJ container (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Rollershutter Door",
        author: "MP",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rollershutter_door",
        usedFor:
          "The roll-up door in Bassline's east wall (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Portable Generator",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/portable_generator",
        usedFor:
          "The generator in Bassline's corner (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Potted Plant 01",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/potted_plant_01",
        usedFor:
          "Potted plants on the Marquise Rooftop (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Wheelchair 01",
        author: "Garreth Dean",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wheelchair_01",
        usedFor:
          "The wheelchair by the Hospital's wall (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Medical Box",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/medical_box",
        usedFor:
          "The first-aid box on the Hospital's wall (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Vintage Crutches 01",
        author: "James Ray Cock",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/vintage_crutches_01",
        usedFor:
          "The crutches leaning in the Hospital (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Fire Alarm",
        author: "Slinc",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/fire_alarm",
        usedFor:
          "The fire alarm pull station in the Hospital and Jail corridors (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Clipboard",
        author: "ProgrammerOnCoffee",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/clipboard",
        usedFor:
          "The clipboards on the Hospital and Jail desks (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Security Camera 01",
        author: "Alexander Otterbeck, Yann Kervran",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/security_camera_01",
        usedFor:
          "The ceiling cameras in the Jail (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Industrial Caged Sconce",
        author: "Ulan Cabanilla",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/industrial_caged_sconce",
        usedFor:
          "The caged wall lights in the Jail (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Korean Public Payphone 01",
        author: "UM JOORIN",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/korean_public_payphone_01",
        usedFor:
          "The payphone in the Jail's day room (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Tool Cart",
        author: "Savva Zakharov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/tool_cart",
        usedFor:
          "The supply cart in the Hospital and the Studio (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Gothic Cabinet 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/GothicCabinet_01",
        usedFor:
          "The cabinet in the Haunted House (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Gothic Commode 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/GothicCommode_01",
        usedFor:
          "The commode in the Haunted House (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Gothic Bed 01",
        author: "Kirill Sannikov",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/GothicBed_01",
        usedFor:
          "The four-poster bed in the Haunted House (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Gothic Statue",
        author: "Benny Weimer",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/gothic_statue",
        usedFor:
          "The statue in the Haunted House (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Dead Tree Trunk",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/dead_tree_trunk",
        usedFor:
          "The dead tree by the Haunted House porch (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Lantern 01",
        author: "Rajil Jose Macatangay",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Lantern_01",
        usedFor:
          "The lanterns in the Haunted House (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Exterior Aircon Unit",
        author: "Monsta3D",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/exterior_aircon_unit",
        usedFor:
          "The window air conditioner in the apartment (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Desk Lamp Arm 01",
        author: "Yann Kervran, Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/desk_lamp_arm_01",
        usedFor:
          "The desk lamps in the apartment and the Studio (art/nightlife/fetch_models.mjs).",
      },
      {
        title: "Ukulele 01",
        author: "Joseph Burgan",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/Ukulele_01",
        usedFor:
          "The ukulele on the apartment's wall (art/nightlife/fetch_models.mjs).",
      },

      {
        title: "Croissant",
        author: "Greg Zaal, Dario Barresi",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/croissant",
        usedFor: "Croissants in Sucre's pastry case, simplified.",
      },
      {
        title: "Strawberry Chocolate Cake",
        author: "Kuutti Siitonen",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/strawberry_chocolate_cake",
        usedFor: "Layer cakes in Sucre's pastry case, heavily simplified.",
      },
      {
        title: "Brass Vase 03",
        author: "Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brass_vase_03",
        usedFor:
          "Flower vases on Sucre's consoles and pastry case, simplified.",
      },
      {
        title: "Tea Set 01",
        author: "James Ray Cock, Rico Cilliers, Jurita Burger",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/tea_set_01",
        usedFor: "Tea sets on Sucre's tables, decimated.",
      },
      {
        title: "Bench",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/jLxjFxFRpw",
        usedFor:
          "Park-green benches on sidewalks and in the park, bleached gray on Beachside's deck. The community garden bench.",
      },
      {
        title: "Mailbox",
        author: "CreativeTrio",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/2olZ0G8iur",
        usedFor: "Sidewalk mailboxes, decimated.",
      },
      {
        title: "Parking Meter",
        author: "Zsky",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/SIePMtqLF8",
        usedFor: "Curbside parking meters, decimated.",
      },
      {
        title: "Bike Rack",
        author: "J-Toastie",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/DzsJ2LPVKZ",
        usedFor: "Sidewalk bike racks, decimated.",
      },
      {
        title: "Palm Tree",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/A6cKJYFsIb",
        usedFor: "Street and beach palms, decimated.",
      },
      {
        title: "Planter Box 01",
        author: "Poly Haven",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/planter_box_01",
        usedFor:
          "Sidewalk planter boxes, planted with the boxwood and privet shrubs and the wood of the window boxes (art/nature/build_planter.mjs).",
      },
      {
        title: "Coral Reef Set 1",
        author: "MiniPoly",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/74GL45Fvdh",
        usedFor:
          "Reef dive: coral heads, instanced; sets joined and compressed (art/ocean).",
      },
      {
        title: "Coral Reef Sets 2 to 6",
        author: "MiniPoly",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/bundle/Coral-Reef-Kit-ghN8EmbYa6",
        usedFor: "Reef dive: coral, branching coral and anemones, instanced.",
      },
      {
        title: "Coral Grouper",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/Q2GNw9TRzF",
        usedFor: "Reef dive: the grouper, one vertex-colored skinned mesh.",
      },
      {
        title: "Ship Wreck",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/4qia78IBmZ",
        usedFor: "Reef dive: the wreck to explore.",
      },
      {
        title: "Anchor",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/ejWQny9Gcz",
        usedFor: "Reef dive: the anchor by the wreck.",
      },
      {
        title: "Seaweed",
        author: "Mohabins",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/oYxUdpyc4u",
        usedFor: "Reef dive: kelp stands.",
      },
      {
        title: "Crab",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/1O5Q4pE8X6e",
        usedFor: "Crabs scuttling on Seaside Swim's sand and the reef floor.",
      },
      {
        title: "Turtle",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/fklSEvGm1Q8",
        usedFor: "Reef dive: the sea turtle.",
      },
      {
        title: "Seagull and Flying seagull",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/0WRzrtCIIRp",
        usedFor: "Gulls perched on Seaside Swim's sand and wheeling overhead.",
      },
      {
        title: "Rock Large",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/54jZKTAt5p",
        usedFor:
          "Reef dive: flat boulders and arch lintels; the rocks the Mermaid Cove mermaids lounge on.",
      },
      {
        title: "Rock Large (pillar)",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/d2VWOdthtR",
        usedFor: "Reef dive: rock pillars and arch legs.",
      },
      {
        title: "Rock Medium",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/s1OJ3bBzqc",
        usedFor: "Reef dive: mossy boulders; Mermaid Cove's lagoon boulders.",
      },
      {
        title: "Mountain Group",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/a52gSEEq8X",
        usedFor: "Reef dive: rock spires.",
      },
      {
        title: "Coral",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/4KUXdtDdgHR",
        usedFor: "Reef dive: branching coral.",
      },
      {
        title: "Anemone",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/1FMGb52XdD-",
        usedFor: "Reef dive: sea fans.",
      },
      {
        title: "Jellyfish",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/dA5osnS0Rzj",
        usedFor: "Reef dive: drifting jellyfish.",
      },
      {
        title: "Traffic Light",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/57rxXzowK8w",
        usedFor:
          "Signal heads at the avenue crossings; head copied to four faces, lenses redrawn lit.",
      },
      {
        title: "Metro Card Machine",
        author: "johhny3D",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/metro-card-machine-e4cc90575285419faa3c7ce852a59873",
        usedFor:
          "Bus stop fare kiosks, normalized and relabeled for Daydaze; full and distant models.",
      },
      {
        title: "train ticket vending machine",
        author: "neosearch",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/train-ticket-vending-machine-bd7a03a15df947f6bd40bb89da218e77",
        usedFor:
          "Bus stop ticket terminals, normalized and recolored; full and distant models.",
      },
      {
        title: "Newspaper Box With Mat",
        author: "neverfollow81",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/newspaper-box-with-mat-e4dd34bb4e384dee82d80889fa3742b9",
        usedFor: "Sidewalk newspaper boxes, decimated.",
      },
      {
        title: "Telephone pole",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/4Lp7FdQqR6i",
        usedFor:
          "Utility poles along the avenue sidewalks, carrying the power and phone lines (one material, decimated).",
      },
      {
        title: "Trash Bags",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/eitNk4I4R1",
        usedFor: "Heaps of trash bags on the avenue sidewalks, decimated.",
      },
      {
        title: "Air Conditioner",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/amFuyE3IF6",
        usedFor:
          "Window air conditioners on the buildings' street faces, decimated.",
      },
      {
        title: "Fire Escape",
        author: "sumitmangela",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/fire-escape-ed221f23b98f4b8fb9cfd2c47d80234b",
        usedFor:
          "Fire escapes stacked up the buildings' street faces, decimated and mirrored for the zigzag.",
      },
      {
        title: "Fountain",
        author: "Isa Lousberg",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/WHc7dwttlk",
        usedFor: "The park's fountain, decimated.",
      },
      {
        title: "Gazebo",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/b_p530Qy_-t",
        usedFor: "The park's bandstand.",
      },
      {
        title: "Rowboat",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/dt1yhb5AYXD",
        usedFor: "The boat on the park pond.",
      },
      {
        title: "Duck",
        author: "jeremy",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/2KHEgw1ztVI",
        usedFor: "Ducks on the park pond.",
      },
      {
        title: "Picnic Table",
        author: "J-Toastie",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/GQieALI2C4",
        usedFor: "Picnic tables in the park.",
      },
      {
        title: "Picnic Basket",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/aWBGhxXig8y",
        usedFor: "Baskets on the park's picnic blankets.",
      },
      {
        title: "Round Rug",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/ZYBzMHnSbM",
        usedFor: "Picnic blankets on the park lawn.",
      },
      {
        title: "Nature Crops Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/ultimatecrops.html",
        usedFor:
          "Crops at Sunny Acres Farm (carrots, tomatoes, corn, wheat growth stages).",
      },
      {
        title: "Pig",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/bundle/Farm-Animal-Pack-1kUvRTPLzT",
        usedFor:
          "Sunny Acres Farm pigs, with an idle clip (swayed along when walking).",
      },
      {
        title: "Sheep",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/bundle/Farm-Animal-Pack-1kUvRTPLzT",
        usedFor:
          "Sunny Acres Farm sheep, with an idle clip (swayed along when walking).",
      },
      {
        title: "Chicken - rigged",
        author: "Maf'j Alvarez",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/chicken-rigged-6e3b93c078114c52bfe4cfa08b9843eb",
        usedFor:
          "Sunny Acres Farm chickens, with idle, walk, peck and sit clips.",
      },
      {
        title: "Seth Becker Foliage - Carrot",
        author: "sbecker2048",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/70ce290a382f413fbc60ceb3fb4ffce2",
        usedFor:
          "Mature carrot plants at Sunny Acres Farm (three detail levels).",
      },
      {
        title: "Tomato Plant",
        author: "zvanstone",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/e0b559690e384fc0a9f3a05913f609c4",
        usedFor:
          "Mature tomato plants at Sunny Acres Farm (three detail levels).",
      },
      {
        title: "Maize Corn Plant",
        author: "gilles.schaeck",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/5fd3b104d8104519b061469c365d4974",
        usedFor:
          "Mature corn plants at Sunny Acres Farm (three detail levels).",
      },
      {
        title: "Wheat",
        author: "DittyDos",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/16dfae0b9c3d46f5a0c33a8bf4831248",
        usedFor:
          "Mature wheat plants at Sunny Acres Farm (three detail levels).",
      },
      {
        title: "Fruit and vegetable basket",
        author: "Katydid",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/fruit-and-vegetable-basket-426cae0261f14f518210bd9253d48f80",
        usedFor:
          "Harvest basket by Sunny Acres Farm's produce stand, decimated and textures reduced.",
      },
      {
        title: "Farm Buildings Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/bundle/Farm-Buildings-Bundle-ppbnhEfNEt",
        usedFor:
          "Barn, silo, wooden fences, hay bales, and market stand at Sunny Acres Farm; also the dog park's fence and the farmers market's stalls.",
      },
      {
        title: "Tractor",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/5TGoA5N14c5",
        usedFor: "Farm tractor at Sunny Acres Farm.",
      },
      {
        title: "Scarecrow",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/7qFs_DjjuVp",
        usedFor: "Scarecrow watching over the crop field at Sunny Acres Farm.",
      },
      {
        title: "Tunnels",
        author: "Kay Lousberg",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/E1Rrk1NKt0",
        usedFor: "Dog park: the agility tunnel.",
      },
      {
        title: "Ramp",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/cS1JQReXZs",
        usedFor: "Dog park: the agility ramp.",
      },
      {
        title: "Seesaw",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/8Ha-8ms-TJb",
        usedFor: "Dog park: the agility seesaw.",
      },
      {
        title: "Doggy Water Bowl",
        author: "Jarlan Perez",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/6oVp6iDhgSk",
        usedFor: "Dog park: the water bowl.",
      },
      {
        title: "Tennis ball",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/0aPpwgcBbk1",
        usedFor: "Dog park: the fetch ball.",
      },
      {
        title: "Cartoon Open Air Stage",
        author: "mednios",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/cartoon-open-air-stage-0fb769bb8c344f11b6dd2147d03c9a34",
        usedFor: "Uptown park's band shell (art/park/build_bandshell.py).",
      },
      {
        title: "Fruit Crate",
        author: "BlenderVoyage",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/aXulVWHOeV",
        usedFor: "Farmers market produce crates.",
      },
      {
        title: "Chair",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/iMNqRzPwwe",
        usedFor: "Folding chairs on the band shell's lawn.",
      },
      {
        title: "Trumpet",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/dKjB2Gm4-rj",
        usedFor: "Park band's trumpets.",
      },
      {
        title: "Saxophone",
        author: "jeremy",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/6A2UAKdCNy7",
        usedFor: "Park band's saxophone.",
      },
      {
        title: "Drum",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/c3RNKJflc4O",
        usedFor: "Park band's drum.",
      },
      {
        title: "Music stand",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/3zlFGH_TJ8h",
        usedFor: "Park band's music stands.",
      },
      {
        title: "Storage Shed",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/JrFL3mLOKg",
        usedFor: "Tool shed in the Suburbia community garden.",
      },
      {
        title: "Watering Can",
        author: "CreativeTrio",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/b2R90QehIt",
        usedFor:
          "Watering can prop and watering animation in the community garden.",
      },
      {
        title: "Picket Fence",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/U7g0Wxpt63",
        usedFor: "The continuous picket fence around the community garden.",
      },
      {
        title: "Shovel",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/oNBQSf87ZJ",
        usedFor: "Tool rack by the community garden shed.",
      },
      {
        title: "Hand Rake",
        author: "CreativeTrio",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/svzOLCZ74s",
        usedFor: "Tool rack by the community garden shed.",
      },
      {
        title: "Anthurium Botany 01",
        author: "Poly Haven",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/anthurium_botany_01",
        usedFor:
          "No longer drawn: the street hedges and planter bushes now use the realistic shrubs (art/nature/real_shrubs.md).",
      },
      {
        title: "Racing Kit",
        author: "Kenney",
        license: "CC0 1.0",
        url: "https://kenney.nl/assets/racing-kit",
        usedFor:
          "Grandstand, pit garages, barriers, overhead flag gantry, and billboards for the Speedway oval.",
      },
      {
        title: "Realistic Car Pack",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/cars.html",
        usedFor:
          "NASCAR stock cars (models 1-4) with canvas liveries for the Speedway oval.",
      },
      {
        title: "Red/White Beach Umbrella",
        author: "S. Paul Michael",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/2li3sdSkmCI",
        usedFor: "Beach umbrellas on Beachside's sand, decimated.",
      },
      {
        title: "Blue/White Beach Umbrella",
        author: "S. Paul Michael",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/1BLLDjRdxoa",
        usedFor: "Beach umbrellas on Beachside's sand, decimated.",
      },
      {
        title: "Lifeguard Tower",
        author: "Daniel Doran",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/eTXK45QuLQT",
        usedFor: "Lifeguard stands on the beach, decimated.",
      },
      {
        title: "Let's go to the beach! - Beach themed diorama",
        author: "Jef Belmans",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/none-b8784396e5f6424e88b036949164a473",
        usedFor:
          "The Water Park deck's and the hotel rooftop's sun beds, beach umbrellas (recolored in three palettes) and the deck's towels, cut out and straightened (art/beach/build_diorama.py); textures dropped for vertex colors.",
      },
      {
        title: "Orange Chaise Lounge Chair",
        author: "S. Paul Michael",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/8ir-Gw1ZObm",
        usedFor: "Lounge chairs under the beach umbrellas.",
      },
      {
        title: "Fence",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/e02PFKKhbr",
        usedFor: "The boardwalk's rail and the dune fence.",
      },
      {
        title: "Market Stand",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/DGIM5HGISb",
        usedFor: "A kiosk on the boardwalk deck.",
      },
      {
        title: "Street Vendor Cart",
        author: "Alan Zimmerman",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/f_LuAcP2_Yh",
        usedFor: "A vendor cart on the boardwalk deck.",
      },
      {
        title: "Carnival Booth",
        author: "sirkitree",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/4NizXJZsuO2",
        usedFor: "A striped booth on the boardwalk deck.",
      },
      {
        title: "Bicycle",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/19VoUuA2pcN",
        usedFor: "Bicycles for the boardwalk cyclists, decimated.",
      },
      {
        title: "Pickup Truck",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/qn4grQgHm8",
        usedFor: "The floats of the Pride parade.",
      },
      {
        title: "Popcorn Cart",
        author: "Don Carson",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/1T9untmohmj",
        usedFor: "Food carts on the boardwalk deck.",
      },
      {
        title: "Hot dogs! Get your hot dogs!",
        author: "Anonymous",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/8n7WTYXqb2n",
        usedFor:
          "Boardwalk carts and the instanced downtown and park street-food carts.",
      },
      {
        title: "Ice Cream",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/iZiAPq7Sne",
        usedFor:
          "The giant cone on the ice cream shop's roof and the street ice-cream truck.",
      },
      {
        title: "Animated Ferris Wheel",
        author: "Arif",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/HknNtngih0",
        usedFor: "The turning Ferris wheel at the boardwalk's fairground end.",
      },
      {
        title: "Merry go 'round",
        author: "sirkitree",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/8BliGG-e55g",
        usedFor: "The carousel on the boardwalk deck.",
      },
      {
        title: "Towel",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/19oMd_9kHDT",
        usedFor: "Beach towels on the sand.",
      },
      {
        title: "Sand castle",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/5iuHHfVoaza",
        usedFor: "Sand castles on the beach.",
      },
      {
        title: "Dumpster",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/PKsbolkZSr",
        usedFor: "The block yards' alley dumpsters (art/yards/build_yards.py).",
      },
      {
        title: "Metal Fence",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/qWKhREFj7H",
        usedFor:
          "The block yards' chain fences around alleys and courts, one 3 m panel instanced.",
      },
      {
        title: "Wood Fence 2",
        author: "CircuitZ",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/hRx8dQKVCA",
        usedFor:
          "The block yards' wood fences around gardens and Suburbia's backyards.",
      },
      {
        title: "Trash Bag",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://poly.pizza/m/jYrMKg2Q7C",
        usedFor: "Trash bags beside the alley dumpsters, decimated.",
      },
      {
        title: "Basketball court",
        author: "Poly by Google",
        license: "CC-BY 3.0",
        url: "https://poly.pizza/m/85FpUr2fHkH",
        usedFor:
          "The block yards' basketball courts (hoops and lines), texture shrunk.",
      },
      {
        title: "Elvs Camisole1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/437631909/minibowcamisole.mhclo",
        usedFor:
          "Bow camisole, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Satin Underware Top",
        author: "Cortu",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4298/1801356131/satin_underware_top.mhclo",
        usedFor:
          "Satin bralette, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female top 01",
        author: "wolgade",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/14/646629210/f_top_01.mhclo",
        usedFor:
          "Fitted top, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "High Neck Crop Top",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1800290204/highneckcroptop.mhclo",
        usedFor:
          "High-neck crop top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sleeveless Crop Top",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/483074910/sleevelesscroptop.mhclo",
        usedFor:
          "Sleeveless crop top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Lara Tank1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1329014359/elvs_lara_top1.mhclo",
        usedFor:
          "Fitted tank, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Ladies Tank1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1007470266/ladiestank1elv.mhclo",
        usedFor:
          "Classic tank, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tank Top 02",
        author: "Mindfront",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1422/977079949/tank_top_02.mhclo",
        usedFor:
          "Ribbed tank, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "V Neck Top",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1038214090/vnecktop.mhclo",
        usedFor:
          "V-neck top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Bandeau swimwear top1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1409138478/elv_bandeu_gathered_top1.mhclo",
        usedFor:
          "Gathered bandeau, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Top 01",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/1399910435/top_01.mhclo",
        usedFor:
          "Basic top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cutoff T-shirt",
        author: "MistressSaeko",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1092/1879220854/cutofft.mhclo",
        usedFor:
          "Cutoff tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "T Shirt",
        author: "WojackOWL",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/8124/926438684/T_Shirt.mhclo",
        usedFor:
          "Plain tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Maria Top",
        author: "sonicteam998",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/240/1660845206/mariatop.mhclo",
        usedFor:
          "Maria top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tight Pants",
        author: "naim_abbassi",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/3984/340079787/pants.mhclo",
        usedFor:
          "Tight pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Costume Leggings",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/263063682/costume_leggings.mhclo",
        usedFor:
          "Costume leggings, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "simple Pants",
        author: "vitalemarco",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1894/2128170585/simple_pants.mhclo",
        usedFor:
          "Simple pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Motorcycle Pants",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/677282993/motorcyclepants.mhclo",
        usedFor:
          "Moto pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Lara Shorts1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/106928191/elvs_lara_shorts1.mhclo",
        usedFor:
          "Fitted shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Simple Shorts",
        author: "KuraiWolf",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/3371/740958976/grey_shorts.mhclo",
        usedFor:
          "Lounge shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini Skirt 01",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/365146340/mini_skirt_01.mhclo",
        usedFor:
          "Mini skirt, straight, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini Skirt 02",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/1361184476/mini_skirt_02.mhclo",
        usedFor:
          "Mini skirt, flared, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini Skirt 03",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/494800185/mini_skirt_03.mhclo",
        usedFor:
          "Mini skirt, short, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Low mini-skirt",
        author: "MTKnife",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/486/462810758/low_mini_skirt.mhclo",
        usedFor:
          "Low mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Disco Mini skirt1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/34392445/elvs_disco_mini1.mhclo",
        usedFor:
          "Disco mini, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Ladies Asymmetrical Skirt",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/236247815/asym_skirt3.mhclo",
        usedFor:
          "Asymmetrical skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Kiki skirt",
        author: "green_tomato",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/7571/102470158/Kiki_skirt.mhclo",
        usedFor:
          "Kiki skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Simple Female Bodysuit",
        author: "Freehunter",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/674/976189289/female_skinsuit_01.mhclo",
        usedFor:
          "Skinsuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bodysuit mk3",
        author: "TioMegamanX",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/3712/265418677/bodysuit_mk3.mhclo",
        usedFor:
          "Classic bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "female strapless bodysuit",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/366979824/straplessbodysuit.mhclo",
        usedFor:
          "Strapless bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Short Bodysuit (Female)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/1232516737/shortbodysuit.mhclo",
        usedFor:
          "Short bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "MC-BodySuit-2021",
        author: "MatCreator",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6487/1252073677/MC-BodySuit-2021.mhclo",
        usedFor:
          "Catsuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Water polo swimsuit 1",
        author: "duarteemerich",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1891/1172516608/watterpoloswimsuit.mhclo",
        usedFor:
          "Water polo swimsuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "tennis dress",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1665/349907720/tennisdress.mhclo",
        usedFor:
          "Tennis dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Dress Mini 01",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/1166298251/dress_mini.mhclo",
        usedFor:
          "Mini dress, scoop, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Dress Mini 02",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/38151311/dress_mini_02.mhclo",
        usedFor:
          "Mini dress, fitted, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Dress Mini 03",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/114/1887486448/dress_mini_03.mhclo",
        usedFor:
          "Mini dress, flared, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs simple fashion dress1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1852983607/elv_simple_fashiondress1a.mhclo",
        usedFor:
          "Fashion dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Mini Halter dress1",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1650682407/elvs_mini_halterdress.mhclo",
        usedFor:
          "Mini halter dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Elvs Ladies Leather Jacket",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2512/1902698254/elvs_leatherjacket.mhclo",
        usedFor:
          "Leather jacket, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "hooded_cardigan",
        author: "RadicalToast",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2045/2053108029/hooded_cardigan.mhclo",
        usedFor:
          "Hooded cardigan, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Blouse",
        author: "williamb",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1481/1066074883/rolled_neck_blouse.mhclo",
        usedFor:
          "Short-sleeve blouse, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harvey_Female_scrubtop2",
        author: "callharvey3d",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1256/151948988/harvey_fscrubtop2.mhclo",
        usedFor:
          "Scrub top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Short-Tail Camo Tee",
        author: "DredNicolson",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1652/1434968082/short_tail_camo_tee.mhclo",
        usedFor:
          "Camo tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Striped Shirt",
        author: "EWS",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2834/630017220/striped_shirt.mhclo",
        usedFor:
          "Striped long sleeve, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "heart_shirt",
        author: "JALdMIC",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6992/385948471/heart_shirt.mhclo",
        usedFor:
          "Heart crop top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "peppert_innerclothV2",
        author: "JALdMIC",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6992/826897415/peppert_innercloth.mhclo",
        usedFor:
          "Fitted long sleeve, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Asymmetric Tunic and Sash",
        author: "DredNicolson",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1652/1207698672/asymmetric_tunic_and_sash.mhclo",
        usedFor:
          "Sash tunic, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini skirt 01 (frankyaye)",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts01.html",
        usedFor:
          "Mini skirt 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini skirt 02 (frankyaye)",
        author: "frankyaye",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts01.html",
        usedFor:
          "Mini skirt 02, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Long full skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts01.html",
        usedFor:
          "Long full skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Skirt with lace ruffle (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts01.html",
        usedFor:
          "Skirt with lace ruffle, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tiered mini skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts01.html",
        usedFor:
          "Tiered mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tiered skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts01.html",
        usedFor:
          "Tiered skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harvey pskirt01 (callharvey3d)",
        author: "callharvey3d",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Harvey pskirt01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Asymmetrical skirt (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Asymmetrical skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Disco mini skirt (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Disco mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Gored midi skirt (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Gored midi skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Pencil skirt (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Pencil skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Pleated plaid mini skirt (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Pleated plaid mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Low mini skirt (mtknife)",
        author: "MTKnife",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Low mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Pleated mini skirt (mtknife)",
        author: "MTKnife",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Pleated mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Black mini skirt (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Black mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jeans skirt (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Jeans skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Retro polka dot skirt (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Retro polka dot skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Skirt native american fashion (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Skirt native american fashion, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini denin skirt (scsouza)",
        author: "scsouza",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/skirts02.html",
        usedFor:
          "Mini denin skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cargo pants (cortu)",
        author: "cortu",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants01.html",
        usedFor:
          "Cargo pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jeans shorts (cortu)",
        author: "cortu",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants01.html",
        usedFor:
          "Jeans shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harem pants (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants01.html",
        usedFor:
          "Harem pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Wool pants (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants01.html",
        usedFor:
          "Wool pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Disco pants double ruffles (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Disco pants double ruffles, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Disco pants single ruffles (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Disco pants single ruffles, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Disco pants skinny (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Disco pants skinny, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Gored elephant pants (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Gored elephant pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jeans bootcut (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Jeans bootcut, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jeans straight leg (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Jeans straight leg, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male trouser (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Male trouser, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male trouser with chain (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Male trouser with chain, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female trousers 1 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Female trousers 1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male trousers 1 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Male trousers 1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male trousers 2 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Male trousers 2, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female tight jeans (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Female tight jeans, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male classic jeans (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants02.html",
        usedFor:
          "Male classic jeans, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male swim shorts1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Male swim shorts1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male trouser short 1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Male trouser short 1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male trouser short 2 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Male trouser short 2, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Retro girly shorts1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Retro girly shorts1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male swimming trunks 01 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Male swimming trunks 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male swimming trunks 02 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Male swimming trunks 02, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male swimming trunks 03 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Male swimming trunks 03, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female short jeans (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/pants03.html",
        usedFor:
          "Female short jeans, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Crude t shirt male (elvs)",
        author: "Makehuman edited by Elvaerwyn",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Crude t shirt male, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Crude t shirt female (joepal)",
        author: "Joel Palmius",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Crude t shirt female, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male polo shirt (namuhekam)",
        author: "Namuhekam",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Male polo shirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tube top funky colors (skalldyrssuppe)",
        author: "OddoJ",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Tube top funky colors, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Basic tucked t shirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Basic tucked t shirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bodice style top (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Bodice style top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Camisole top (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Camisole top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Fisherman sweater (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Fisherman sweater, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Keyhole tank top (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Keyhole tank top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Turtleneck halter top (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts01.html",
        usedFor:
          "Turtleneck halter top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hooded sweat jacket1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Hooded sweat jacket1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male boho top1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Male boho top1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male shirt tie tucked1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Male shirt tie tucked1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male shirt untucked bd1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Male shirt untucked bd1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Striped shirt (ews)",
        author: "EWS",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Striped shirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Old female sweater (janexx)",
        author: "janexx",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Old female sweater, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cardigan long open front (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Cardigan long open front, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Knitted sweater 01 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Knitted sweater 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Knitted sweater 02 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Knitted sweater 02, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Lusekofta (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Lusekofta, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Lace up blouse (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Lace up blouse, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Off shoulder long sleeve top (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts02.html",
        usedFor:
          "Off shoulder long sleeve top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Asymmetric tunic and sash (drednicolson)",
        author: "DredNicolson",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Asymmetric tunic and sash, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Short tail camo tee (drednicolson)",
        author: "DredNicolson",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Short tail camo tee, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Disco top2 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Disco top2, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Disco top 1 butterfly (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Disco top 1 butterfly, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Ladies tank1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Ladies tank1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male athletic tank1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Male athletic tank1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male muscle shirt1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Male muscle shirt1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male tankshirt1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Male tankshirt1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Ruffle sleeve peasant blouse 1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Ruffle sleeve peasant blouse 1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tank top 01 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Tank top 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "High neck crop top (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "High neck crop top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Retro top (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Retro top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sleeveless crop top (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Sleeveless crop top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sleeveless shirt (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Sleeveless shirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Spaghetti strap tank top (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Spaghetti strap tank top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tube top (punkduck)",
        author: "punkduck",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "Tube top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "V neck top (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shirts03.html",
        usedFor:
          "V neck top, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Flapper dress (aethelraed)",
        author: "AEthelraed_Unraed",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Flapper dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Kimono (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Kimono, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bodice dress with lace ruffle skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Bodice dress with lace ruffle skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Camisole dress with full skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Camisole dress with full skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Cut out dress (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Cut out dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Dress with tiered skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Dress with tiered skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress knee length (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Halter dress knee length, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress midi (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Halter dress midi, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress with fluted skirt (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Halter dress with fluted skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Keyhole neck dress (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Keyhole neck dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Shift dress (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Shift dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Strapless ruffle top dress (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Strapless ruffle top dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mycenaean tunic (wdg)",
        author: "WDG",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress01.html",
        usedFor:
          "Mycenaean tunic, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Crochet baby doll (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Crochet baby doll, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Double handkerchief halter dress (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Double handkerchief halter dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Fashion stylized qipoa (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Fashion stylized qipoa, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Frilled party dress (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Frilled party dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Fringe hippy dress (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Fringe hippy dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Fringe leather dress (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Fringe leather dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Fringe off shoulder dress (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Fringe off shoulder dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress1 (elvs)",
        author: "elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress2 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress2, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress3 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress3, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress4 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress4, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress5 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress5, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress6 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress6, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress7 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress7, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Goddess dress8 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Goddess dress8, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress knee length (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Halter dress knee length, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress long (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Halter dress long, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress mini (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Halter dress mini, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Halter dress tiered (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Halter dress tiered, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Ladies apron (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Ladies apron, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sarong cover up (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Sarong cover up, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Simple 60s dress (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Simple 60s dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Simple fashion dress 1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Simple fashion dress 1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Simple fashion dress 2 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress02.html",
        usedFor:
          "Simple fashion dress 2, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Ballet dress the swan (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Ballet dress the swan, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 01 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 02 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 02, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 03 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 03, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 04 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 04, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 05 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 05, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 06 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 06, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 07 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 07, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 08 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 08, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 09 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 09, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 10 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 10, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "F dress 11 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "F dress 11, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Black cocktail dress (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Black cocktail dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Evening gown (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Evening gown, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Figure skating dress (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Figure skating dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Medieval dress (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Medieval dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Middle length qipao (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Middle length qipao, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Tube dress (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Tube dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Winter coat (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/dress03.html",
        usedFor:
          "Winter coat, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "At pantyhose01 (kwnet)",
        author: "kwnet",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "At pantyhose01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "105 armsleeve02 (marco)",
        author: "FGH",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "105 armsleeve02, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "105 stocking01 (marco)",
        author: "FGH",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "105 stocking01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "105 stocking02 (marco)",
        author: "FGH",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "105 stocking02, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Strappy lace thong (punkduck)",
        author: "punkduck",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Strappy lace thong, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Armsleeves black fishnet large (v0rt3x)",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Armsleeves black fishnet large, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Armsleeves black fishnet medium (v0rt3x)",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Armsleeves black fishnet medium, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Armsleeves black fishnet small (v0rt3x)",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Armsleeves black fishnet small, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Armsleeves white fishnet large (v0rt3x)",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Armsleeves white fishnet large, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Armsleeves white fishnet medium (v0rt3x)",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Armsleeves white fishnet medium, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Armsleeves white fishnet small (v0rt3x)",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Armsleeves white fishnet small, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Stockings black fishnet large (v0rt3x)",
        author: "V0rt3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Stockings black fishnet large, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Stockings black fishnet medium (v0rt3x)",
        author: "V0rt3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Stockings black fishnet medium, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Stockings black fishnet small (v0rt3x)",
        author: "V0rt3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Stockings black fishnet small, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Stockings white fishnet large (v0rt3x)",
        author: "V0rt3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Stockings white fishnet large, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Stockings white fishnet medium (v0rt3x)",
        author: "V0rt3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Stockings white fishnet medium, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Stockings white fishnet small (v0rt3x)",
        author: "V0rt3X",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Stockings white fishnet small, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female panties 01 (wolgade)",
        author: "wolgade",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Female panties 01, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Female top 01 (wolgade)",
        author: "wolgade",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear01.html",
        usedFor:
          "Female top 01, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bow bottom panty (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bow bottom panty, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bow front bra (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bow front bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Crude bootyshorts (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Crude bootyshorts, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Lace panty (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Lace panty, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Stockings (jaldmic)",
        author: "JALdMIC",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Stockings, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Bikini 01 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bikini 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Babydoll (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Babydoll, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bandeau bikini bra (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bandeau bikini bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bandeau bikini slip (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bandeau bikini slip, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bandeau bra (punkduck)",
        author: "punkduck",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bandeau bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bikini02 bra (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bikini02 bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bikini02 slip (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Bikini02 slip, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Brazilian bikini bra (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Brazilian bikini bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Brazilian bikini slip (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Brazilian bikini slip, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "French lingerie bra (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "French lingerie bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "French lingerie mini briefs (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "French lingerie mini briefs, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "French lingerie stockings (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "French lingerie stockings, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "French lingerie suspender belt (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "French lingerie suspender belt, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "French lingerie thong (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "French lingerie thong, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Frill bikini bottom (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Frill bikini bottom, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Frill bikini top (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Frill bikini top, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Sport bra (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Sport bra, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Sport briefs (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "Sport briefs, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "String 2 (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "String 2, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "String 4 (punkduck)",
        author: "punkduck",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "String 4, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "String 5 (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear02.html",
        usedFor:
          "String 5, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "All tied up bikini (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "All tied up bikini, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Bandeau swimwear top 1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Bandeau swimwear top 1, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Camisole1 (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Camisole1, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Swimwear micro shorts (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Swimwear micro shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Vintage swimwear1 50s strapless (elvs)",
        author: "Elvaerwyn",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Vintage swimwear1 50s strapless, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Plain bra (joepal)",
        author: "joepal",
        license: "CC-BY",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Plain bra, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "F one piece swimsuit 01 (mindfront)",
        author: "Mindfront (Sweden)",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "F one piece swimsuit 01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Female strapless bodysuit (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Female strapless bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Halterneck romper (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Halterneck romper, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "One piece bikini01 (punkduck)",
        author: "punkduck",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "One piece bikini01, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Shapewear (punkduck)",
        author: "punkduck",
        license: "CC-BY 3.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear03.html",
        usedFor:
          "Shapewear, fitted to both doll rigs with a grayscale detail map for tinting.",
        adultOnly: true,
      },
      {
        title: "Crude high socks (joepal)",
        author: "Joel Palmius",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear04.html",
        usedFor:
          "Crude high socks, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Lace frill socks (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/underwear04.html",
        usedFor:
          "Lace frill socks, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero heroine gloves 1 (culturalibre)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Hero heroine gloves 1, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero heroine gloves 2 (culturalibre)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Hero heroine gloves 2, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero heroine gloves 3 (culturalibre)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Hero heroine gloves 3, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero heroine gloves 4 (culturalibre)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Hero heroine gloves 4, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero heroine gloves 5 (culturalibre)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Hero heroine gloves 5, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mma fighting gloves (learning)",
        author: "learning",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Mma fighting gloves, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Gloves long (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Gloves long, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Gloves medium (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Gloves medium, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Gloves short (toigo)",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/gloves01.html",
        usedFor:
          "Gloves short, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero boots 1",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Hero boots 1, fitted and simplified for both doll rigs.",
      },
      {
        title: "Hero boots 2",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Hero boots 2, fitted and simplified for both doll rigs.",
      },
      {
        title: "Hero boots 3",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Hero boots 3, fitted and simplified for both doll rigs.",
      },
      {
        title: "Hero boots 4",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Hero boots 4, fitted and simplified for both doll rigs.",
      },
      {
        title: "Hero boots 5",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Hero boots 5, fitted and simplified for both doll rigs.",
      },
      {
        title: "Heroine boots 1",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Heroine boots 1, fitted and simplified for both doll rigs.",
      },
      {
        title: "Heroine boots 2",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Heroine boots 2, fitted and simplified for both doll rigs.",
      },
      {
        title: "Heroine boots 3",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Heroine boots 3, fitted and simplified for both doll rigs.",
      },
      {
        title: "Heroine boots 4",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Heroine boots 4, fitted and simplified for both doll rigs.",
      },
      {
        title: "Male boots",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Male boots, fitted and simplified for both doll rigs.",
      },
      {
        title: "Pirate boots",
        author: "RicoCilliers/Grinsegold",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Pirate boots, fitted and simplified for both doll rigs.",
      },
      {
        title: "Toigo flats",
        author: "MRT",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/shoes01.html",
        usedFor: "Toigo flats, fitted and simplified for both doll rigs.",
      },
      {
        title: "Forehead gem (MakeHuman)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Forehead gem, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Lightning earrings (MakeHuman)",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Lightning earrings, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Wide hoop earrings (MakeHuman)",
        author: "EWS",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Wide hoop earrings, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Imported industrial bar (MakeHuman)",
        author: "EWS",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Imported industrial bar, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Septum ring (MakeHuman)",
        author: "EWS",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor: "Septum ring, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Slim ring (MakeHuman)",
        author: "joachip",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor: "Slim ring, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Chain collar (MakeHuman)",
        author: "learning",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Chain collar, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Lace choker (MakeHuman)",
        author: "punkduck",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor: "Lace choker, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Diamond ring and wedding band (MakeHuman)",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Diamond ring and wedding band, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Imported pearl studs (MakeHuman)",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Imported pearl studs, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Imported pearl necklace (MakeHuman)",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Imported pearl necklace, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Wedding band (MakeHuman)",
        author: "MargaretToigo",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Wedding band, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Diamond ring (MakeHuman)",
        author: "wolgade",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/jewelry01.html",
        usedFor:
          "Diamond ring, refitted to both doll rigs as tintable jewelry.",
      },
      {
        title: "Corset raw",
        author: "grinsegold",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1168/1436944515/corset_raw.mhclo",
        usedFor:
          "Laced corset, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Steampunk/Goth Jacket",
        author: "o4saken",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/726/1338789747/steampunk.001.mhclo",
        usedFor:
          "Peplum jacket, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "peppert_jacketV2",
        author: "JALdMIC",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6992/123059348/peppert_jacket.mhclo",
        usedFor:
          "Waistcoat, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harvey_Female_scrubbottoms2",
        author: "callharvey3d",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1256/2112661333/harvey_fscrubbottoms2.mhclo",
        usedFor:
          "Scrub pants, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Jammers Swimsuit 3",
        author: "blindsaypatten",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/2095/1513268107/jammers3.mhclo",
        usedFor:
          "Swim jammers, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Mini Denin Skirt",
        author: "scsouza",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1334/196631161/skirt_mini.mhclo",
        usedFor:
          "Denim mini, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Harvey_PSkirt01",
        author: "callharvey3d",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1256/19248489/harvey_pskirt01.mhclo",
        usedFor:
          "Plaid mini, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "peppert_skirt",
        author: "JALdMIC",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6992/1161217958/peppert_skirt.mhclo",
        usedFor:
          "Brown mini skirt, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "SR Bikini Bottom 01 (fused cloth and skin)",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6454/762741412/sr_bikini_bottom_01.mhclo",
        usedFor:
          "Bikini bottom, shorts, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Skimpy Leotard",
        author: "Umongus",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6969/268168067/thong_leotard.mhclo",
        usedFor:
          "Leotard, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Swimsuit female rescue",
        author: "gschabau",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1498/2112112055/swimsuit_rescue.mhclo",
        usedFor:
          "Lifeguard swimsuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Wrestling suit",
        author: "learning",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/39/1438803629/wrestling_suit.mhclo",
        usedFor:
          "Wrestling singlet, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Working_suit",
        author: "Marco_105",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/942/847010670/working_suit.mhclo",
        usedFor:
          "Coveralls, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "SR Santa Dress 01 Christmas XMAS",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/6454/1189327367/sr_santa_dress01.mhclo",
        usedFor:
          "Santa dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Vestit vintage",
        author: "jpujolar",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/5736/1668021041/Vestit_vintage.mhclo",
        usedFor:
          "Sweater dress, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Heroine suit 1",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/190702016/heroine_suit_1.mhclo",
        usedFor:
          "Long-sleeve bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Heroine suit 2",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/2028914843/heroine_suit_2.mhclo",
        usedFor:
          "Square-neck bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Heroine suit 5",
        author: "culturalibre",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1977123243/heroine_suit_5.mhclo",
        usedFor:
          "Short-sleeve bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Heroine suit 6",
        author: "culturalibre",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1364426220/heroine_suit_6.mhclo",
        usedFor:
          "Gloved bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero suit 1",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1449278983/hero_suit_1.mhclo",
        usedFor:
          "High-neck bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero suit 2",
        author: "culturalibre",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1911142020/hero_suit_2.mhclo",
        usedFor:
          "Cap-sleeve bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Hero suit 4",
        author: "culturalibre",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/1693657198/hero_suit_4.mhclo",
        usedFor:
          "Crew-neck bodysuit, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "CL male sport suit",
        author: "culturalibre",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/4881/2129253196/cl_male_sport_suit.mhclo",
        usedFor:
          "Tee and shorts set, fitted to both doll rigs with a grayscale detail map for tinting.",
      },
      {
        title: "Male pajamas 01",
        author: "jpujolar",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/5736/937454473/Male_pajamas2.mhclo",
        usedFor:
          "Pajama set and separate pajama top, fitted to both doll rigs.",
      },
      {
        title: "Pink Fuzzy Bathrobe with Pink Clogs",
        author: "brkurt (Zinc Chameleon)",
        license: "CC-BY",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/34/longrider1_249b.mhclo",
        usedFor:
          "Bathrobe fitted to both doll rigs, with the bundled clogs removed and a grayscale detail map for tinting.",
      },
      {
        title: "Square Truss Straight Segment 21",
        author: "akerStudio",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/f43719b6267645a587a9d3959b5f2d2b",
        usedFor:
          "Catwalk lighting rig: overhead truss over the runway (simplified to about 1.9k triangles, instanced).",
      },
      {
        title: "STAGE LIGHTS",
        author: "Maxime GUINARD",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/373fdaaa7fd94665b421c3a344cfbff5",
        usedFor: "Catwalk stage lights hung from the overhead truss.",
      },
      {
        title: "Glamour Vanity",
        author: "Stuffin3D.com",
        license: "CC0 1.0",
        url: "https://sketchfab.com/3d-models/799a2d934d40437386f7619d55f3698a",
        usedFor:
          "Catwalk backstage vanity stations (simplified, with bulbs added in the scene).",
      },
      {
        title: "Rolling garment rail",
        author: "Horrd",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/10f8b7382551429c98dd2b97c9f1b4cf",
        usedFor: "Catwalk backstage garment rails (simplified).",
      },
      {
        title: "CC0 - Shirt On Hanger",
        author: "plaggy",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/846d8f285fcb426498033ae67aee2d10",
        usedFor:
          "Shirts hung on the Catwalk garment rails, tinted per instance.",
      },
      {
        title: "Arno_Blush_Velvet_Sofa_HP",
        author: "Vitor.GomesPT",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/ef3832963ab24d129ec88fd4cac4818f",
        usedFor: "Catwalk back-row seating (simplified).",
      },
      {
        title: "Chandelier",
        author: "Mikhail Kadilnikov",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/7058eec02b434b9e8f3ffe3ec0f93083",
        usedFor: "Catwalk chandeliers (shade recolored gold in the scene).",
      },
      {
        title: "cinema camera with simple tripod",
        author: "SILVER KEY",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/1268b1dafe1c4aafb25e0d6be044da0b",
        usedFor:
          "Catwalk press cameras on tripods (materials merged into a palette).",
      },
      {
        title: "Mannequin (1900s): M size",
        author: "Aleksei Moskvin",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/edce03ca9ee8410b8e0485504597389b",
        usedFor: "Catwalk backstage dress form.",
      },
      {
        title: "1900 dress form",
        author: "Aleksei Moskvin",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/6353b94707ae4e799509364efb4480c1",
        usedFor: "Catwalk backstage dress form (simplified).",
      },
      {
        title: "Mannequin Female",
        author: "SketchPunk",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/5e9898a1ac2048d89fbcdfdb55f8c6b0",
        usedFor: "Catwalk lobby mannequins (baked static, simplified).",
      },
      {
        title: "March bouquet 2017",
        author: "SCADL & Co",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/71541f1c55ea47c19eadc49a1fea90bc",
        usedFor: "Catwalk lobby flower tables (simplified).",
      },
      {
        title: "Stand mirror",
        author: "Jones Studio",
        license: "CC-BY 4.0",
        url: "https://sketchfab.com/3d-models/908260e1319b47f5a9ffa60d4a9544f4",
        usedFor: "Catwalk lobby standing mirror.",
      },
    ],
  },
  {
    title: "Textures",
    entries: [
      {
        title: "Fishnet textile",
        author: "V0rT3X",
        license: "CC0 1.0",
        url: "https://files.makehumancommunity.org/sites/default/files/clothes/1340/103687227/stockings_fishnet_medium.png",
        usedFor:
          "Plain netting extracted from the source texture for the full-length fishnet tights, with the original stocking trim cropped off.",
      },
      {
        title: "Anti Skid Tiles",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/anti_skid_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Asphalt 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/asphalt_02",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Bitumen",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/bitumen",
        usedFor: "Tar-paper rooftops across the city (box-mapped).",
      },
      {
        title: "Tarred Gravel",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/tarred_gravel",
        usedFor: "Gravel rooftops across the city (box-mapped).",
      },
      {
        title: "Brown Floor Tiles",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brown_floor_tiles",
        usedFor: "Quarry tile floor of Point and Eat Kitchen.",
      },
      {
        title: "Tiles 133A",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Tiles133A",
        usedFor: "White tile floor of Purple Pandesal Bakery.",
      },
      {
        title: "Tiles 036",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Tiles036",
        usedFor:
          "Tiled splash and counter front at Jade Whisk Matcha and Point and Eat Kitchen's wainscot.",
      },
      {
        title: "Terrazzo 002",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Terrazzo002",
        usedFor: "Terrazzo floor and counters of Halo-Halo Haus.",
      },
      {
        title: "Wicker 010A",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Wicker010A",
        usedFor: "Rattan wainscot and counter front of Halo-Halo Haus.",
      },
      {
        title: "Wood 096",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Wood096",
        usedFor: "Pale pine floor and window bar of Jade Whisk Matcha.",
      },
      {
        title: "Tiles 071",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Tiles071",
        usedFor:
          "White hexagon tile floor of Sucre and the white field of Bistro Rue Vert's floor.",
      },
      {
        title: "Tiles 072",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Tiles072",
        usedFor:
          "Black rosettes of Bistro Rue Vert's hexagon floor (art/food/compose-hex-floor.ts).",
      },
      {
        title: "Marble 014",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Marble014",
        usedFor:
          "White veined marble of Sucre's pastry case, counters and tables.",
      },
      {
        title: "Dark Wood",
        author: "Dario Barresi, Dimitrios Savva, Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/dark_wood",
        usedFor: "Mahogany plinth under Bistro Rue Vert's bar and back bar.",
      },
      {
        title: "Steel dumpster",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/dumpster.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Parked box truck",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/box-truck.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Siamese standpipe",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/standpipe.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Sidewalk cellar doors",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/cellar-doors.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "NYC newsstand",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/newsstand.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "NYC subway entrance",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/subway-entrance.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "NYC sidewalk shed",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/sidewalk-shed.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Cobra-head street light",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/cobra-light.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Mast-arm traffic signal",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/mast-signal.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "NYC wire litter basket",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/litter-basket.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Bus shelter",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/bus-shelter.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Rooftop water tank",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/water-tank.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Hot dog cart",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/hotdog-cart.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Window air conditioner",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/window-ac.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Fire escape landing and stair",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/fire-escape.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Rooftop HVAC unit",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/rooftop-hvac.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Rooftop satellite dish cluster",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/satellite-dishes.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Halal food cart",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/halal-cart.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Sidewalk fruit stand",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/fruit-stand.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Row of newspaper boxes",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/newspaper-boxes.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Street vendor table",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/vendor-table.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Bus stop sign pole",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/bus-stop-sign.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Con Ed style steam vent stack",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/steam-stack.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Curbside pile of garbage bags",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/trash-bags.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Blue postal collection mailbox",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/usps-mailbox.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Sidewalk Wi-Fi kiosk pillar",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/wifi-kiosk.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Bike-share docking station",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/bike-dock.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Orange traffic drum",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/traffic-drum.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Concrete jersey barrier",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/jersey-barrier.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Red fire hydrant (unused: the Poly Haven scan is drawn)",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/hydrant.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Inverted-U bike rack",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/bike-rack.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Beach lifeguard stand",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/lifeguard-stand.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Food truck",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/food-truck.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Delivery e-bike",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/delivery-ebike.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "City pigeon",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/pigeon.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Suburban mailbox on a post",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/post-mailbox.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Driveway basketball hoop",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/basketball-hoop.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Beach umbrella with two chairs",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/beach-umbrella.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Vintage street fire alarm box",
        author: "Meshy AI (text-to-3D, meshy-t2.5)",
        license: "Meshy generated asset (owner's account)",
        url: "https://www.meshy.ai",
        usedFor:
          "public/models/meshy/street/fire-alarm-box.glb, the real city's street props (MeshyStreet.tsx).",
      },
      {
        title: "Red Brick 03",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/red_brick_03",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Brown Brick 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brown_brick_02",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Yellow Brick",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/yellow_brick",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Painted Brick",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/painted_brick",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "White Bricks",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/white_bricks",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Dark Brick Wall",
        author: "Dario Barresi, Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/dark_brick_wall",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Brick Wall 005",
        author: "Dario Barresi, Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brick_wall_005",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Worn Brick Wall",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/worn_brick_wall",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Factory Brick",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/factory_brick",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Large Sandstone Blocks",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/large_sandstone_blocks",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Sandstone Blocks 05",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/sandstone_blocks_05",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "White Sandstone Blocks 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/white_sandstone_blocks_02",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "White Stucco",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/white_stucco",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Yellow Plaster",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/yellow_plaster",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Grey Plaster 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/grey_plaster_02",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Blue Plaster Wall",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/blue_plaster_wall",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Concrete Panels",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/concrete_panels",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Precast Concrete Wall",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/precast_concrete_wall",
        usedFor:
          "Real-city building walls, sampled from a texture array by world position (realFacade.ts).",
      },
      {
        title: "Weathered Plank Siding",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/weathered_plank_siding",
        usedFor: "Beach-block and house siding (realFacade.ts).",
      },
      {
        title: "White Planks Clean",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/white_planks_clean",
        usedFor: "Beach-block and house siding (realFacade.ts).",
      },
      {
        title: "Grey Roof 01",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/grey_roof_01",
        usedFor: "Suburban gable roofs (realFacade.ts).",
      },
      {
        title: "Roof Slates 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/roof_slates_02",
        usedFor: "Suburban gable roofs (realFacade.ts).",
      },
      {
        title: "Road Damaged",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/road_damaged",
        usedFor: "Fetched for the real-city roads; not used yet.",
      },
      {
        title: "Clean Asphalt",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/clean_asphalt",
        usedFor: "Fetched for the real-city roads; not used yet.",
      },
      {
        title: "Asphalt 04",
        author: "Jenelle van Heerden, Sergej Majboroda",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/asphalt_04",
        usedFor: "Fetched for the real-city roads; not used yet.",
      },
      {
        title: "Cracked Concrete",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/cracked_concrete",
        usedFor: "Fetched for the real-city roads; not used yet.",
      },
      {
        title: "Concrete Pavement 02",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/concrete_pavement_02",
        usedFor: "The city's sidewalk slabs (sidewalkLook.ts).",
      },
      {
        title: "Pavement 05",
        author: "Jan Burghardt",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/pavement_05",
        usedFor: "Fetched for the real-city roads; not used yet.",
      },
      {
        title: "Bamboo Wall",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/bamboo_wall",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Beige Wall 001",
        author: "Dimitrios Savva, Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/beige_wall_001",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Brick Wall 02",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brick_wall_02",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Brick Wall 13",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brick_wall_13",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Brown Leather",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brown_leather",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Brushed Concrete",
        author: "Dario Barresi, Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/brushed_concrete",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Worn Asphalt",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/worn_asphalt",
        usedFor: "Cracked asphalt patches on city roads on the Realistic tier.",
      },
      {
        title: "Graffiti Set 001",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=GraffitiSet001",
        usedFor:
          "Painted wall decals across alley and side walls on the Realistic tier.",
      },
      {
        title: "Asphalt Damage Set 001",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=AsphaltDamageSet001",
        usedFor:
          "Cracks and damaged asphalt patches on city streets and sidewalks on the Realistic tier.",
      },
      {
        title: "Leaking 019C",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Leaking019C",
        usedFor:
          "Vertical water-runoff streaks and grime on city facades and concrete on the Realistic tier.",
      },
      {
        title: "Patinated city copper",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Metal058B",
        usedFor:
          "Shared color, normal and packed roughness/metalness maps for dream architecture roofs and metalwork; converted to 512px WebP.",
      },
      {
        title: "Carpet",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Carpet015",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Carpet red",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Carpet006",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Checkered Pavement Tiles",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/checkered_pavement_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Chrome",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Metal049A",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Clay Roof Tiles",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/clay_roof_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Coast Sand 01",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/coast_sand_01",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Cobblestone Floor 04",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/cobblestone_floor_04",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Concrete Pavement",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/concrete_pavement",
        usedFor:
          "The city's sidewalks and plaza paving, lifted to light warm concrete.",
      },
      {
        title: "Concrete Wall 008",
        author: "Dario Barresi, Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/concrete_wall_008",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Corrugated Iron",
        author: "Jenelle van Heerden, Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/corrugated_iron",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Dark Wooden Planks",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/dark_wooden_planks",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Denim Fabric",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/denim_fabric",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Fabric Leather 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/fabric_leather_02",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Fabric Pattern 05",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/fabric_pattern_05",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Floor Tiles 06",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/floor_tiles_06",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Garage Floor",
        author: "Jenelle van Heerden",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/garage_floor",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Gold",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Metal034",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Granite Tile",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/granite_tile",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Herringbone Parquet",
        author: "Jenelle van Heerden, Sergej Majboroda",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/herringbone_parquet",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Laminate Floor 02",
        author: "Dario Barresi, Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/laminate_floor_02",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Leafy Grass",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/leafy_grass",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Grass 004",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Grass004",
        usedFor:
          "The mown lawns of Uptown's park and the suburbs' front lawns.",
      },
      {
        title: "Forest Ground 04",
        author: "Rob Tuytel, Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/forest_ground_04",
        usedFor: "The forest trail's floor.",
      },
      {
        title: "Stony Dirt Path",
        author: "eye-candy.xyz",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/stony_dirt_path",
        usedFor: "The forest trail's packed dirt.",
      },
      {
        title: "Gravel Ground 01",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/gravel_ground_01",
        usedFor: "The farm's gravel yard.",
      },
      {
        title: "Wood Chips",
        author: "eye-candy.xyz",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wood_chips",
        usedFor: "The community garden's mulch paths.",
      },
      {
        title: "Granite Tile 03",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/granite_tile_03",
        usedFor: "The plaza's granite paving.",
      },
      {
        title: "Damp Sand",
        author: "eye-candy.xyz",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/damp_sand",
        usedFor: "The Seaside Swim's wet sand at the waterline.",
      },
      {
        title: "Coast Sand 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/coast_sand_02",
        usedFor: "The reef's seabed sand.",
      },
      {
        title: "Leather White",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/leather_white",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Long White Tiles",
        author: "Jenelle van Heerden, Sergej Majboroda",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/long_white_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Marble 01",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/marble_01",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Marble Mosaic Tiles",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/marble_mosaic_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Marble Tiles",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/marble_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Metal Plate",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/metal_plate",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Oak Wood Planks",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/oak_wood_planks",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Painted Metal Shutter",
        author: "Dario Barresi, Rico Cilliers, Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/painted_metal_shutter",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Painted Plaster Wall",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/painted_plaster_wall",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Palm Bark",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/palm_bark",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Park Sand",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/park_sand",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Patterned Paving",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/patterned_paving",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Plastic",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Plastic010",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Quatrefoil Jacquard Fabric",
        author: "colormass, Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/quatrefoil_jacquard_fabric",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Red Sandstone Pavement",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/red_sandstone_pavement",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Rock Face",
        author: "Greg Zaal, Dario Barresi",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rock_face",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Rounded Square Tiled Wall",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rounded_square_tiled_wall",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Rubber Tiles",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rubber_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Rusty Metal",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/rusty_metal",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Slate Floor",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/slate_floor",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Sparse Grass",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/sparse_grass",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Square Tiled Wall",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/square_tiled_wall",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Square Tiles",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/square_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Stone Tile Wall",
        author: "Charlotte Baglioni",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/stone_tile_wall",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Terrazzo Tiles",
        author: "Amal Kumar",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/terrazzo_tiles",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Velour Velvet",
        author: "colormass, Rico Cilliers",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/velour_velvet",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Wallpaper",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Wallpaper001A",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "White Plaster 02",
        author: "Rob Tuytel",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/white_plaster_02",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Wood Floor Deck",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wood_floor_deck",
        usedFor: "The boardwalk's weathered deck planks.",
      },
      {
        title: "Wood Floor",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wood_floor",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Wood Plank Wall",
        author: "Dimitrios Savva",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wood_plank_wall",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Wood veneer",
        author: "ambientCG",
        license: "CC0 1.0",
        url: "https://ambientcg.com/view?id=Wood049",
        usedFor: "Surface textures for the city, venues and furnishings.",
      },
      {
        title: "Aft Lounge HDRI",
        author: "Greg Zaal",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/aft_lounge",
        usedFor:
          "Environment lighting and reflections on the high quality tier.",
      },
      {
        title: "Anniversary Lounge HDRI",
        author: "Greg Zaal",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/anniversary_lounge",
        usedFor:
          "Environment lighting and reflections on the high quality tier.",
      },
      {
        title: "Cobblestone Street Night HDRI",
        author: "Greg Zaal, Jenelle van Heerden",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/cobblestone_street_night",
        usedFor:
          "Environment lighting and reflections on the high quality tier.",
      },
      {
        title: "Wide Street 01 HDRI",
        author: "Sergej Majboroda",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/wide_street_01",
        usedFor: "Daytime city glass reflections on the Realistic tier.",
      },
      {
        title: "Kloofendal 48d Partly Cloudy (Pure Sky) HDRI",
        author: "Greg Zaal, Jarod Guest",
        license: "CC0 1.0",
        url: "https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky",
        usedFor:
          "Environment lighting and reflections on the high quality tier.",
      },
      {
        title: "Benjamin Pollocks Toy Shop interior 1",
        author: "Jack1956",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Benjamin_Pollocks_Toy_Shop_interior_1.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Dash Coffee at Gate 1 Dasma - Interior - West end 2",
        author: "UndueMarmot",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Dash_Coffee_at_Gate_1_Dasma_-_Interior_-_West_end_2.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Dash Coffee at Gate 1 Dasma café counter — 15 May 2025",
        author: "UndueMarmot",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Dash_Coffee_at_Gate_1_Dasma_caf%C3%A9_counter_%E2%80%94_15_May_2025.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title:
          "HK SKD TKO Po Lam Tsui Lam Estate Square Shopping Mall shop ParknShop Supermarket interior July 2025 R12S",
        author: "TONGAU DADSAM",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:HK_SKD_TKO_Po_Lam_Tsui_Lam_Estate_Square_Shopping_Mall_shop_ParknShop_Supermarket_interior_July_2025_R12S.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Interior of Eliseevsky shop (Saint Petersburg) December 2019",
        author: "Liilia Moroz",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Interior_of_Eliseevsky_shop_(Saint_Petersburg)_December_2019.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Interior of Wilcon Depot shop in Bacoor, Cavite — 25 Feb 2023",
        author: "UndueMarmot",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Interior_of_Wilcon_Depot_shop_in_Bacoor,_Cavite_%E2%80%94_25_Feb_2023.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Interior of a Polish shop in London",
        author: "Wikociewie",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Interior_of_a_Polish_shop_in_London.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Neutral Free Shop interior",
        author: "Mx. Granger",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Neutral_Free_Shop_interior.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Shop interior - Chinatown, San Francisco, CA - DSC02363",
        author: "Daderot",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Shop_interior_-_Chinatown,_San_Francisco,_CA_-_DSC02363.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "Shop interior - Chinatown, San Francisco, CA - DSC02365",
        author: "Daderot",
        license: "CC0 1.0",
        url: "https://commons.wikimedia.org/wiki/File:Shop_interior_-_Chinatown,_San_Francisco,_CA_-_DSC02365.jpg",
        usedFor:
          "One of the ten photographed shop interiors in public/textures/shop-interiors.jpg, seen through the real city's storefront glass (RealBuildings.tsx).",
      },
      {
        title: "MakeHuman system eye materials",
        author: "MakeHuman community",
        license: "CC0 1.0",
        url: "https://www.makehumancommunity.org",
        usedFor:
          "Brown, Light brown, Blue-green, Blue, Deep blue, Green, Grey, Ice, Light blue: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "bobby_03 MakeHuman eye materials",
        author: "bobby_03",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials01.html",
        usedFor:
          "Amber, Clear blue, Steel grey, Hazel, Sea breeze: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "Mindfront MakeHuman eye materials",
        author: "Mindfront",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials01.html",
        usedFor:
          "Dark brown: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "Nyloseth MakeHuman eye materials",
        author: "Nyloseth",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials01.html",
        usedFor:
          "Sapphire: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "spamrakuen MakeHuman eye materials",
        author: "spamrakuen",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials01.html",
        usedFor:
          "Anime navy, Anime blue, Anime red: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "WojackOWL MakeHuman eye materials",
        author: "WojackOWL",
        license: "CC0 1.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials01.html",
        usedFor:
          "Toon blue, Toon brown, Toon green: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "callharvey3d MakeHuman eye materials",
        author: "callharvey3d",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials03.html",
        usedFor:
          "Soft hazel, Soft blue: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "culturalibre MakeHuman eye materials",
        author: "culturalibre",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials03.html",
        usedFor:
          "Snake, Target: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "Elvaerwyn MakeHuman eye materials",
        author: "Elvaerwyn",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials03.html",
        usedFor:
          "Cartoon anime, Hippy cat, Bionic red, Blurple, Cat yellow rainbow, Devilian, Earth and moon, Fruitcake, Fuchsia rainbow, Midnight rainbow, Rainbow, Holiday, Sapphire rainbow, Sunspot, Z fashion: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
      {
        title: "MTKnife MakeHuman eye materials",
        author: "MTKnife",
        license: "CC-BY 4.0",
        url: "https://static.makehumancommunity.org/assets/assetpacks/system_eye_materials03.html",
        usedFor:
          "Violet: the iris patterns of the same names, cropped and resampled into our eyeball layout and tinted toward the chosen eye color (scripts/assets/mh-irises.mjs, public/models/doll/textures/iris).",
      },
    ],
  },
  {
    title: "Animations",
    entries: [
      {
        title: "Meshy motion",
        author: "Meshy",
        license: "Meshy paid-plan terms",
        url: "https://www.meshy.ai/",
        usedFor: "Nose-wipe motion retargeted to the doll skeleton.",
      },
      {
        title: "MotionSmith sneeze motion",
        author: "Cosindra MotionSmith library",
        license:
          "Cosindra Library License (free commercial use, no attribution required)",
        url: "https://cosindra.ai/motionsmith/motions/sneeze",
        usedFor:
          "Sneeze motion retargeted to the doll skeleton (`MotionSmith_sneeze_take3.fbx`).",
      },
      {
        title: "MotionSmith standing surrender motion",
        author: "Cosindra MotionSmith library",
        license:
          "Cosindra Library License (free commercial use, no attribution required)",
        url: "https://cosindra.ai/motionsmith/motions/surrender-standing",
        usedFor:
          "Caught-robber `hands-up` emote retargeted to the doll skeleton (`Cosindra_surrender_standing_take3.fbx`, frames 21–42).",
      },
      {
        title: "Cosindra shivering idle motion",
        author: "Cosindra MotionSmith library",
        license:
          "Cosindra Library License (free commercial use, no attribution required)",
        url: "https://cosindra.ai/motionsmith/motions/idle-cold",
        usedFor:
          "Shivering idle motion retargeted to the doll skeleton (`Cosindra_idle_cold_take2.fbx`).",
      },
      {
        title: "Mixamo animations",
        author: "Adobe",
        license: "Mixamo terms",
        url: "https://www.mixamo.com/",
        usedFor:
          "Retargeted character walks, idles, dances, gestures, talking, sitting and unarmed boxing; the crowd people's baked poses.",
      },
      {
        title: "Universal Animation Library 1 and 2 (Standard)",
        author: "Quaternius",
        license: "CC0 1.0",
        url: "https://quaternius.com/packs/universalanimationlibrary.html",
        usedFor:
          "Walk, jog and sprint loops, idles (phone, folded arms), sitting enter/exit, farm planting, watering and harvesting, tree chopping, carrying, pushing, throwing, climbing, sliding. Retargeted onto the doll's skeleton by `mocap.py` (a UE-to-Mixamo bone-name map). Its own skeleton is the Base Characters', so the opponents play the pistol aim, shot and reload, jog, crouch, hit and death clips as they are. No credit required.",
      },
      {
        title: "CMU motion capture",
        author: "CMU Graphics Lab",
        license: "CMU terms: free to copy, modify and redistribute",
        url: "http://mocap.cs.cmu.edu/",
        usedFor:
          "Retargeted walks and dances, using BVH conversions from una-dinosauria/cmu-mocap.",
      },
    ],
  },
  {
    title: "Code libraries",
    entries: [
      {
        title: "three.js",
        author: "three.js authors",
        license: "MIT",
        url: "https://github.com/mrdoob/three.js",
        usedFor: "3D rendering and animation.",
      },
      {
        title: "React Three Fiber",
        author: "Poimandres contributors",
        license: "MIT",
        url: "https://github.com/pmndrs/react-three-fiber",
        usedFor: "React renderer for three.js.",
      },
      {
        title: "drei",
        author: "Poimandres contributors",
        license: "MIT",
        url: "https://github.com/pmndrs/drei",
        usedFor: "Scene helpers and model loading.",
      },
      {
        title: "React Three Postprocessing",
        author: "Poimandres contributors",
        license: "MIT",
        url: "https://github.com/pmndrs/react-postprocessing",
        usedFor: "Postprocessing effects.",
      },
      {
        title: "React",
        author: "Meta Platforms, Inc. and affiliates",
        license: "MIT",
        url: "https://github.com/facebook/react",
        usedFor: "Game interface and UI rendering.",
      },
      {
        title: "Inter (variable)",
        author: "Rasmus Andersson",
        license: "SIL OFL 1.1",
        url: "https://github.com/rsms/inter",
        usedFor:
          "Interface text (public/fonts/InterVariable.woff2, from release v4.1, Latin subset).",
      },
      {
        title: "Instrument Serif",
        author: "Instrument",
        license: "SIL OFL 1.1",
        url: "https://github.com/Instrument/instrument-serif",
        usedFor:
          "Display type for venue names and panel titles (regular and italic woff2 in public/fonts).",
      },
    ],
  },
];

/**
 * Credits for assets available at `tier`. Adult-only entries are all 18+
 * substance or lingerie content, so the `drugs` feature is the gate: below the
 * adult tier they are filtered out, keeping the credits screen in step with
 * what a teen player can see.
 */
export function creditsFor(tier: ContentTier): typeof CREDITS {
  if (allows(tier, "drugs")) return CREDITS;
  return CREDITS.map((group) => ({
    ...group,
    entries: group.entries.filter((entry) => !entry.adultOnly),
  }));
}
