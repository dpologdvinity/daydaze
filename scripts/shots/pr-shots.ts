// Picks which screenshot shots (scripts/shots/screenshots.ts) a pull request should
// attach, from the files it changed. The PR screenshots workflow reads the
// changed files from stdin and gets a space-separated list of shot names:
//
//   GH_REPO=owner/repo bash scripts/pr-files.sh 12 | node --experimental-strip-types scripts/shots/pr-shots.ts
//
// A change to a room's folder shows that room; city, avatar and HUD code
// each show one representative shot. On-demand UI panels, menus and cards
// map to their open shot, falling back to hud-city for unmapped UI.
// Nothing mapped means no screenshots. Optional `--diff-file <unified diff>` lets a change to
// the city layout, spots or dressing pick the doors (`spot=<id>&view=full`) it touched.
// Changed hairstyle GLBs always add their own front/back review shots.
//
// Maintenance: ROOM_SHOT_ALIASES, UI_SHOTS and AREA_SHOTS map changed paths to shot
// names registered in screenshots.ts; a test keeps the names real (pr-shots.test.ts).

import { readFileSync } from "node:fs";

/** Most shots a PR attaches: each one costs minutes on the CPU renderer. */
export const MAX_SHOTS = 6;

/** Room folders and single-file room stems whose shot has a different name. */
const ROOM_SHOT_ALIASES: Readonly<Record<string, string>> = {
  amusementpark: "amusement-park-wide",
  apartmentbuild: "apartment",
  arcadebar: "arcade-bar",
  backroom: "back-room",
  boardwalk: "city-boardwalk",
  cove: "mermaid-cove",
  greenhaze: "green-haze",
  haunted: "haunted-house",
  hauntedhouse: "haunted-house",
  hotel: "hotel-rooftop",
  icerink: "ice-rink",
  kamayan: "kamayan-hall",
  lanoche: "la-noche",
  lasertag: "laser-tag",
  minigolf: "mini-golf",
  ocean: "open-water",
  pottery: "clay-day",
  pulse: "club-pulse",
  range: "driving-range",
  rollerrink: "roller-rink",
  rooftop: "rooftop-bar",
  speedway: "speedway-grid",
  studio: "music-studio",
  studiobuild: "music-studio",
  sugarrush: "sugar-rush",
  surf: "surf-shack",
  sushi: "sushi-bar",
  thrift: "thrift-temple",
  tikibar: "tiki-bar",
  velvet: "velvet-room",
  video: "video-store",
  violethour: "violet-hour-vitrine",
  waterpark: "water-park-wide",
  winebar: "wine-bar",
};

/** Test-only files never change a rendered frame. */
// (the regex also covers the Blender test scripts)
const TEST_FILE =
  /(?:\.test\.(?:ts|tsx|js|mjs)|^art\/doll\/blender\/test_.*\.py)$/;

/** Convert PascalCase room component filename stem to kebab-case. */
function toKebab(stem: string): string {
  return stem.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/**
 * File-level map for UI components, menus, panels, cards and stores under
 * src/client/ui/. Maps filenames or relative paths to their open-state shots.
 */
export const UI_SHOTS: Readonly<Record<string, readonly string[]>> = {
  "ActionDock.tsx": ["hud-el-more", "hud-mobile"],
  "ApartmentPanel.tsx": [
    "apartment-photos",
    "apartment-grow",
    "apartment-grow-close",
    "apartment-grow-high",
    "apartment",
    "apartment-cooking-high",
    "apartment-cooking-low",
  ],
  "RecipeRecords.tsx": ["apartment-cooking-high"],
  "CardTable.tsx": ["card-table"],
  "kit/Card.tsx": ["prize-card"],
  "ChatBar.tsx": ["hud-mobile-chat", "hud-venue-nav"],
  "CityEventPopup.tsx": [
    "city-street-performer",
    "city-traveling-merchant",
    "city-popup-party",
    "city-heist-run",
    "city-flashmob",
    "city-storm",
    "city-blackout",
  ],
  "CityMap.tsx": ["city-map"],
  "cityMapRequest.ts": ["city-map"],
  "Collections.tsx": ["collections", "fish-journal"],
  "CropMasteryList.tsx": ["farm-mastery", "garden-mastery"],
  "CraftRecords.tsx": ["clay-day-crafting"],
  "CityFindJournal.tsx": ["city-find-low"],
  "CreditsPanel.tsx": ["credits"],
  "DancePicker.tsx": ["dance-picker"],
  "DeliveryApp.tsx": ["plate-rush-app"],
  "Dressing.tsx": ["closet-mirror", "closet-wardrobe"],
  "EventCalendar.tsx": ["event-calendar"],
  "FoodHud.tsx": ["hungry-hud"],
  "FurnitureShelf.tsx": ["thrift-closed", "thrift-temple"],
  "RestorationPanel.tsx": [
    "thrift-temple",
    "apartment",
    "antique-appraisal",
    "antique-workshop-display",
  ],
  "MoodSwitch.tsx": ["hud-venue-nav", "hud-mobile-dance"],
  "GameMenu.tsx": [
    "menu-ladders",
    "city-menu",
    "hud-menu-settings",
    "hud-mobile-menu",
  ],
  "GraphicsPanel.tsx": ["graphics-menu"],
  "JailHud.tsx": ["jail"],
  "ColdHud.tsx": ["hospital"],
  "SneezeArgHud.tsx": ["hospital"],
  "InjuryHud.tsx": ["hospital"],
  "Minigames.tsx": ["minigame-from-world"],
  "VenueGames.tsx": [
    "hud-venue-nav",
    "minigame-from-world",
    "photo-booth-exterior",
  ],
  "PhotoBoothPanel.tsx": ["photo-booth-print"],
  "MirrorPanel.tsx": [
    "closet-mirror",
    "closet-makeup-find",
    "closet-jewelry",
    "closet-hair-pieces",
    "closet-glasses",
    "closet-hair-tiles",
  ],
  "BrowPicker.tsx": ["closet-mirror"],
  "SavedLooks.tsx": ["closet-mirror"],
  "Onboarding.tsx": ["onboarding", "onboarding-looks", "onboarding-night"],
  "FirstNight.tsx": [
    "onboarding-night",
    "first-night-plan-phone",
    "first-night-arrival",
  ],
  "LookChip.tsx": ["onboarding-looks"],
  "JewelryCounter.tsx": ["jewelry-counter"],
  "PiercingPanel.tsx": ["piercing", "jewelry-counter"],
  "PrizeCard.tsx": ["prize-card"],
  "prizeDesk.ts": ["prize-card"],
  "Progression.tsx": ["menu-ladders", "rank-up"],
  "ProgressionMenu.tsx": ["menu-ladders"],
  "ShopPanel.tsx": ["shop-panel"],
  "shopRequest.ts": ["shop-panel"],
  "ShopliftPanel.tsx": ["shoplift-panel"],
  "Streak.tsx": ["streak-panel"],
  "StreakPanel.tsx": ["streak-panel"],
  "WardrobePicker.tsx": [
    "closet-wardrobe",
    "closet-bags",
    "closet-belts-scarves",
    "closet-carried-bags",
  ],
  "VenueCard.tsx": ["hud-city", "hud-mobile-card"],
  "venueCard.ts": ["hud-mobile-card"],
  "WeeklyBoards.tsx": ["weekly-board"],
  "npcDesk.ts": ["npc-returning"],
  "shiftDesk.ts": ["barista-pay-slip"],
};

/**
 * UI components that are part of the base HUD, wrappers, or primitives,
 * and deliberately do not have their own open-panel screenshot shot.
 */
export const UI_ALLOWLIST: ReadonlySet<string> = new Set([
  "ArrestSequence.tsx",
  "Button.tsx",
  "Chip.tsx",
  "Count.tsx",
  "DebugPanel.tsx",
  "LoadingVeil.tsx",
  "Overlay.tsx",
  "Panel.tsx",
  "PrideTicker.tsx",
  "ReloadBoundary.tsx",
  "RoomPanels.tsx",
  "Sheet.tsx",
  "UpdatePrompt.tsx",
  "WantedHud.tsx",
  "controls.tsx",
  "icons.tsx",
]);

/** Folders outside rooms/ that each show one representative shot. */
const AREA_SHOTS: readonly (readonly [RegExp, string | readonly string[]])[] = [
  [
    /^src\/client\/rooms\/home\/antiques\//,
    ["antique-appraisal", "antique-workshop-display"],
  ],
  [
    /^src\/game\/hobbies\/antique(?:Catalog|Workshop)\.ts$/,
    ["antique-appraisal", "antique-workshop-display"],
  ],
  [
    /^src\/client\/rooms\/activities\/museum\/(?:Donation|donation|useMuseum)/,
    ["museum-donations"],
  ],
  [
    /^src\/client\/city\/events\/(?:CityFind|cityFind|useCityFind)/,
    [
      "city-find-low",
      "city-find-ultra",
      "city-find-bicycle-low",
      "city-find-bicycle-ultra",
    ],
  ],
  [
    /^src\/client\/rooms\/home\/crafting\//,
    ["clay-day", "clay-day-crafting", "clay-day-keepsakes"],
  ],
  [
    /^(src\/client\/rooms\/activities\/BoxingGym\.tsx|src\/client\/fight\/|src\/game\/fight\/|public\/models\/boxing\/)/,
    ["boxing-gym", "boxing-gym-door", "boxing-sparring"],
  ],
  [/^public\/models\/hospital\//, "hospital"],
  [
    /^src\/client\/rooms\/home\/Apartment(?:Photos)?\.tsx$/,
    ["apartment-photos", "apartment"],
  ],
  [/^src\/client\/rooms\/home\/aquascape\//, ["apartment-aquarium"]],
  [
    /^(public\/models\/fair\/instant-camera\.glb|src\/client\/rooms\/water\/amusementpark\/PhotoBooth\.tsx)$/,
    "photo-booth-exterior",
  ],
  [
    /^(src\/client\/net\/photoBooth\.ts|src\/client\/ui\/styles\/photoBooth\.css)$/,
    "photo-booth-print",
  ],
  // Glow Bowl is a single file, not a folder, so rooms/ matching misses it
  [
    /^(src\/client\/rooms\/activities\/Bowling\.tsx|public\/models\/meshy\/glow-bowl\/)/,
    ["bowling", "bowling-trophy"],
  ],
  // the trophy displays are single room files: show both the room and the trophy
  [
    /^(src\/client\/rooms\/nightlife\/Karaoke\.tsx|public\/models\/meshy\/karaoke\/)/,
    ["karaoke", "karaoke-trophy"],
  ],
  [
    /^(src\/client\/rooms\/activities\/Speedway\.tsx|src\/game\/speedway\/layout\.ts|public\/models\/meshy\/the-speedway\/)/,
    ["speedway-grid", "speedway-trophy"],
  ],
  [
    /^(src\/client\/rooms\/water\/BoardwalkArcade\.tsx|src\/game\/boardwalkArcade\.ts|public\/models\/meshy\/boardwalk-arcade\/)/,
    ["boardwalk-arcade", "boardwalk-arcade-trophy"],
  ],
  [
    /^(src\/client\/rooms\/water\/SurfShack\.tsx|src\/game\/surfShack\.ts|public\/models\/meshy\/surf-shack\/)/,
    ["surf-shack", "surf-shack-trophy"],
  ],
  [
    /^(src\/client\/rooms\/activities\/Skatepark\.tsx|src\/game\/skatepark\.ts|public\/models\/meshy\/skatepark\/)/,
    ["skatepark", "skatepark-trophy"],
  ],
  [
    /^(src\/client\/rooms\/activities\/Catwalk\.tsx|src\/game\/catwalk\.ts|public\/models\/meshy\/the-catwalk\/)/,
    ["catwalk", "catwalk-trophy"],
  ],
  // Little Manila's decor: Kamayan Hall, the bakery's window display and the
  // Halo-Halo Haus crown on its facade
  [
    /^(src\/client\/rooms\/activities\/KamayanHall\.tsx|src\/game\/kamayanHall\.ts|public\/models\/meshy\/kamayan-hall\/)/,
    ["kamayan-proscenium", "kamayan-centerpiece", "kamayan-cookoff-trophy"],
  ],
  [
    /^(src\/client\/rooms\/shops\/food\/UbeBakery\.tsx|src\/game\/ubeBakery(\.test)?\.ts|public\/models\/meshy\/purple-pandesal-bakery\/)/,
    ["purple-pandesal-ube", "ube-bakery-window-display"],
  ],
  [
    /^(src\/client\/city\/buildings\/FacadeCrowns\.tsx|src\/(client|game)\/city\/buildings\/facadeCrowns(\.test)?\.ts|public\/models\/meshy\/halo-halo-haus\/)/,
    "halo-halo-haus-crown",
  ],
  // the East District streets' decor: the food street's canopy and awning
  [
    /^(src\/client\/city\/street\/MeshyDecor\.tsx|src\/game\/city\/street\/meshyDecor(\.test)?\.ts|public\/models\/meshy\/little-manila-market-street\/)/,
    [
      "little-manila-market-street",
      "little-manila-market-sidewalk",
      "night-market-gate",
      "east-district-finial",
      "arcade-square-skyline",
      "glass-tower-skyline",
      "museum-skyline",
      "museum-sundial",
      "exchange-block-skyline",
    ],
  ],
  [
    /^public\/models\/meshy\/east-district-gate\//,
    ["night-market-gate", "night-market-gate-sidewalk"],
  ],
  [
    /^public\/models\/meshy\/east-district-roofline\//,
    ["east-district-finial", "east-district-finial-far"],
  ],
  // skyline A: the accents on the Arcade Square, Glass Tower, Museo and Exchange Block
  [
    /^public\/models\/meshy\/arcade-square\//,
    ["arcade-square-skyline", "arcade-square-bay"],
  ],
  [
    /^public\/models\/meshy\/glass-tower\//,
    ["glass-tower-skyline", "glass-tower-skyline-far"],
  ],
  [
    /^public\/models\/meshy\/museum\/(moon|terrace)/,
    ["museum-skyline", "museum-sundial"],
  ],
  [
    /^public\/models\/meshy\/exchange-block\//,
    ["exchange-block-skyline", "exchange-block-frieze"],
  ],
  // skyline B: the Vesper Hotel's canopy and roof planters and the Skydeck's
  // roof pavilion
  [
    /^(src\/game\/city\/street\/meshyDecor(SkylineB)?(\.test)?\.ts|public\/models\/meshy\/(vesper-hotel|skydeck)\/)/,
    [
      "vesper-hotel-canopy",
      "vesper-hotel-roof",
      "skydeck-roof",
      "skydeck-roof-dusk",
    ],
  ],
  [
    /^src\/client\/rooms\/shared\/TrophyPlinth\.tsx$/,
    ["speedway-trophy", "catwalk-trophy"],
  ],
  [
    /^src\/(client\/city\/events\/PopUpEvents\.tsx|game\/city\/events\/(popups|popupMerchant)\.ts)$/,
    ["city-street-performer", "city-traveling-merchant", "city-popup-party"],
  ],
  [
    /^src\/client\/city\/events\/CrowdEvents\.tsx$/,
    ["city-flashmob", "city-celebrity"],
  ],
  [
    /^src\/(client\/city\/events\/GridEvents\.tsx|game\/city\/(?:weather\/storm|events\/blackout)\.ts)$/,
    ["city-storm", "city-blackout"],
  ],
  [/^src\/client\/city\/weather\/Rain\.tsx$/, "city-boardwalk-rain"],
  [/^src\/client\/city\/weather\/wetSurface\.ts$/, "city-neon-rain"],
  [
    /^(?:src\/client\/city\/events\/CourierMarkers\.tsx|public\/models\/courier\/classic-phone\.glb)$/,
    "courier-gallery-phone",
  ],
  [/^public\/models\/courier\/modern-phone\.glb$/, "courier-marina-phone"],
  [
    /^public\/models\/courier\/modern-phone-ultra\.glb$/,
    "courier-marina-phone-ultra",
  ],
  // spot placement, regulation poles, dressing and street props
  [
    /^src\/(game\/city\/(?:(?:spots|layout)|buildings\/clutter|street\/(?:poles|regulationPoles|streetPieces|dressing|furniture))(\.test)?\.ts|client\/city\/street\/(CityFurniture|RegulationSigns)\.tsx)$/,
    [
      "spot-patisserie",
      "spot-pulse",
      "spot-velvet-room",
      "spot-aquarium",
      "spot-arcade-square",
    ],
  ],
  // walk-in venue rules and what the HUD and audio show inside one
  [
    /^src\/(game\/city\/buildings\/walkIns|client\/(RoomAudio|ui\/hud\/Overlay))\.tsx?$/,
    ["city-walk-in-karaoke", "hud-city"],
  ],
  [
    /^src\/client\/city\/buildings\/(realFacade|RealBuildings)\.tsx?$/,
    ["city-day", "storefront-skylark", "storefront-galleria"],
  ],
  [
    /^src\/(client\/city\/crowd\/Pedestrians\.tsx|game\/city\/crowd\/(pedestrians|chatGroups)(\.test)?\.ts)$/,
    ["city-day", "city-boardwalk-crowd"],
  ],
  [
    /^src\/(client\/city\/crowd\/SquareLife\.tsx|game\/venueFolk(\.test)?\.ts)$/,
    "city-plaza-npc-bench",
  ],
  [
    /^(?:src\/client\/city\/park\/(?:FieldGames|fieldGames)|src\/game\/city\/park\/parkGames\.ts$)/,
    [
      "park-games-menu",
      "park-games-memory",
      "park-games-chase",
      "park-games-dash",
      "park-games-hunt",
      "park-games-stoplight",
    ],
  ],
  [/^src\/(client|game)\/(city|world)\//, "city-day"],
  // the closet's wardrobe pickers and the rules behind them
  [/^src\/game\/closet/, "closet-find"],
  [/^src\/game\/wardrobe/, "closet-wardrobe"],
  // the Green Haze couches the doll sits on (game/venues/nightlife/greenHaze.ts)
  [/^src\/game\/greenHaze\.ts$/, "green-haze-couch-sit"],
  [/^public\/models\/green-haze\//, ["green-haze-stock", "green-haze"]],
  [
    /^src\/client\/rooms\/nightlife\/GreenHaze\.tsx$/,
    ["green-haze", "green-haze-stock"],
  ],
  [
    /^src\/client\/rooms\/water\/MermaidCove\.tsx$|^public\/models\/meshy\/cove\//,
    ["mermaid-cove", "mermaid-cove-beach"],
  ],
  // the Velvet Room's Meshy bar, banquette and moon crown
  [
    /^src\/client\/rooms\/nightlife\/(VelvetRoom\.tsx|velvet\/)|^src\/game\/velvetRoom|^public\/models\/meshy\/velvet-room\//,
    [
      "velvet-room",
      "velvet-room-bar",
      "velvet-room-crown",
      "velvet-room-banquette",
    ],
  ],
  // the nightlife A clubs' Meshy decor (art/nightlife-a/README.md)
  [
    /^public\/models\/meshy\/(?:club-pulse|orbit|violet-hour|la-noche)\//,
    [
      "club-pulse-entry",
      "club-pulse-booth",
      "orbit-lounge",
      "violet-hour-vitrine",
      "la-noche-stage",
    ],
  ],
  [
    /^src\/client\/rooms\/activities\/Gallery\.tsx$|^src\/game\/gallery\.ts$|^public\/models\/meshy\/gallery-44\//,
    ["gallery", "gallery-mobile", "gallery-fold"],
  ],
  [
    /^src\/client\/rooms\/water\/Marina\.tsx$|^src\/game\/marina\.ts$|^public\/models\/meshy\/starboard-marina\//,
    ["marina", "marina-gateway", "marina-monument", "marina-dock-decor"],
  ],
  [/^src\/client\/vending\//, "vending-menu"],
  // the amusement park's Meshy decor (game/venues/water/amusementParkDecor.ts)
  [
    /^src\/client\/rooms\/water\/amusementpark\/MeshyDecor\.tsx$|^src\/game\/amusementParkDecor\.ts$|^public\/models\/meshy\/(starlight-coaster|fairground-midway|kiddie-land|starship-ride)\//,
    [
      "starlight-station",
      "starlight-queue",
      "midway-cart",
      "kiddie-signal",
      "starship-sculpture",
    ],
  ],
  // Sugar Rush's ribbon tree and candy moon
  [
    /^public\/models\/meshy\/sugar-rush\//,
    ["sugar-rush", "sugar-rush-moon", "sugar-rush-tree"],
  ],
  // The Haunted House's clock and mirror transom
  [
    /^public\/models\/meshy\/haunted-house\//,
    ["haunted-house", "haunted-clock", "haunted-transom"],
  ],
  // The Skylark's feather bar and star pergola
  [
    /^src\/client\/rooms\/nightlife\/(RooftopBar\.tsx|rooftop\/)|^src\/game\/rooftop\.ts$|^public\/models\/meshy\/the-skylark\//,
    ["rooftop-bar", "skylark-feather-bar", "skylark-star-pergola"],
  ],
  // The Midnight Horn's brass wall sculpture behind the band
  [
    /^src\/client\/rooms\/nightlife\/(JazzClub\.tsx|jazz\/)|^src\/game\/jazzClub\.ts$|^public\/models\/meshy\/jazz-club\//,
    ["jazz-club", "jazz-club-stage", "jazz-club-seated"],
  ],
  // The Back Room's sunburst fireplace in the west lounge
  [
    /^src\/client\/rooms\/nightlife\/(BackRoom\.tsx|backroom\/)|^src\/game\/backRoom\.ts$|^public\/models\/meshy\/back-room\//,
    ["back-room", "back-room-fireplace", "back-room-lounge"],
  ],
  // the Starlight Galleria's Meshy runway arch and halo pedestals
  [
    /^src\/client\/rooms\/activities\/galleria\/Npcs\.tsx$|^src\/game\/galleria\.test\.ts$/,
    "galleria",
  ],
  [
    /^src\/client\/rooms\/activities\/(Galleria\.tsx|galleria\/)|^src\/game\/galleria\.ts$|^public\/models\/meshy\/starlight-galleria\//,
    "galleria-arch",
  ],
  // the Vinyl Vault's Meshy sound crown
  [
    /^src\/client\/rooms\/shops\/(VinylVault\.tsx|vinyl\/)|^src\/game\/vinylVault\.ts$|^public\/models\/meshy\/vinyl-vault\//,
    "vinyl-vault-crown",
  ],
  // the Espresso Lab's Meshy roaster
  [
    /^src\/client\/rooms\/shops\/(EspressoLab\.tsx|espresso\/)|^src\/game\/espressoLab\.ts$|^public\/models\/meshy\/espresso-lab\//,
    "espresso-lab-roaster",
  ],
  // Sucre's Meshy ribbon counter, the face of the pastry case
  [
    /^src\/client\/rooms\/shops\/(Patisserie\.tsx|patisserie\/)|^src\/game\/patisserie\.ts$|^public\/models\/meshy\/sucre-patisserie\//,
    ["patisserie", "patisserie-case"],
  ],
  // arts and shops B's Meshy decor (art/arts-b/README.md)
  [
    /^(src\/client\/rooms\/shops\/florist\/MeshyDecor\.tsx|src\/game\/floristShop\.ts|public\/models\/meshy\/petal-stem\/)/,
    ["florist", "florist-fan"],
  ],
  [
    /^(src\/client\/rooms\/shops\/thrift\/MeshyDecor\.tsx|src\/game\/thriftTemple\.ts|public\/models\/meshy\/thrift-temple\/)/,
    ["thrift-temple", "thrift-temple-rail"],
  ],
  [
    /^(src\/client\/rooms\/shops\/video\/MeshyDecor\.tsx|src\/game\/videoStore\.ts|public\/models\/meshy\/rewind-video\/)/,
    ["video-store", "video-store-moon"],
  ],
  // Beachside's Meshy decor on the boardwalk deck (art/waterfront/README.md)
  [
    /^(src\/client\/city\/street\/MeshyStreet\.tsx|src\/game\/city\/buildings\/(beachsideDecor|boardwalk)(\.test)?\.ts|public\/models\/meshy\/beachside\/)/,
    ["beachside-conch-shower", "beachside-shell-seat", "beachside-deck-wide"],
  ],
  // Lagoon Links' Meshy decor (art/waterfront/README.md)
  [
    /^(src\/client\/rooms\/water\/MiniGolf\.tsx|src\/game\/lagoonLinks(\.test)?\.ts|public\/models\/meshy\/lagoon-links\/)/,
    ["lagoon-links-pearl", "lagoon-links-shell-cup"],
  ],
  // the hunger and thirst HUD
  [/^src\/(game\/food\/needs|client\/food\/)/, "hungry-hud"],
  [
    /^public\/models\/doll\/bottom-straight-jeans(?:-m)?(?:-lo)?\.glb$/,
    ["doll-straight-jeans-boots", "doll-straight-jeans-boots-pose"],
  ],
  // doll Blender build scripts mapped to the asset category they build
  [
    /^art\/doll\/blender\/(?:refit_hair|pack_hair|doll_hair|hair_.*|strands|ribbons|braid_strip|source_strip|pin_community)\.py$|^art\/doll\/blender\/fetch_hair\.sh$/,
    [
      "hair-women-1",
      "hair-women-1-back",
      "hair-men-1",
      "hair-men-1-back",
      "closet-hair-tiles",
    ],
  ],
  [
    /^art\/doll\/blender\/jewelry.*\.py$/,
    ["jewelry-sets", "jewelry-sets-men", "jewelry-necks", "jewelry-ears"],
  ],
  [
    /^art\/doll\/blender\/eyewear\.py$/,
    ["glasses-1", "glasses-2", "glasses-men", "closet-glasses"],
  ],
  [
    /^art\/doll\/blender\/fitted_hats\.py$/,
    ["doll-headwear", "doll-brimmed-hats"],
  ],
  [
    /^art\/doll\/blender\/carried\.py$/,
    ["doll-bags", "doll-bags-men", "doll-carried-1", "doll-carried-men"],
  ],
  [
    /^art\/doll\/blender\/(?:fetch_)?footwear\.py$/,
    [
      "doll-footwear-walk",
      "doll-footwear-men",
      "doll-straight-jeans-boots",
      "doll-straight-jeans-boots-pose",
    ],
  ],
  [
    /^art\/doll\/blender\/(?:mocap.*|walk_.*|anim_strip)\.py$/,
    [
      "walk-feminine-short",
      "walk-swagger-short",
      "doll-wear-dance",
      "move-start",
    ],
  ],
  [
    /^art\/doll\/blender\/(?:skin_detail|fetch_skin|skin_check)\.py$/,
    ["doll-face", "doll-face-3q", "doll-face-men", "doll-face-deep"],
  ],
  [
    /^art\/doll\/blender\/(?:garments|doll_outfits|pack_fishnet)\.py$/,
    [
      "doll-wear-mix",
      "doll-wear-men",
      "doll-straight-jeans-boots",
      "doll-tights",
    ],
  ],
  // doll bodies and core rig/body build scripts affect fit across all outfits
  [
    /^(?:public\/models\/doll\/body(?:-m)?(?:-lo)?\.glb|art\/doll\/blender\/(?:build_doll|proxies|prosthesis|wheelchair)\.py)$/,
    [
      "doll-straight-jeans-boots",
      "jewelry-sets-men",
      "doll-wear-men",
      "doll-wear-mix",
    ],
  ],
  // hair anchors and category-specific doll GLBs
  [
    /^public\/models\/doll\/hair-anchors\.json$/,
    [
      "hair-women-1",
      "hair-men-1",
      "hair-close-women-back",
      "hair-close-men-back",
    ],
  ],
  [
    /^public\/models\/doll\/hair-.+-m(?:-lo)?\.glb$/,
    ["hair-men-1", "hair-men-1-back", "hair-close-men-back"],
  ],
  [
    /^public\/models\/doll\/hair-.+\.glb$/,
    ["hair-women-1", "hair-women-1-back", "hair-close-women-back"],
  ],
  [
    /^public\/models\/doll\/jewelry-.+-m(?:-lo)?\.glb$/,
    ["jewelry-sets-men", "jewelry-ears-men", "jewelry-necks-men"],
  ],
  [
    /^public\/models\/doll\/jewelry-.+\.glb$/,
    ["jewelry-sets", "jewelry-ears", "jewelry-necks"],
  ],
  [
    /^public\/models\/doll\/glasses-.+-m(?:-lo)?\.glb$/,
    ["glasses-men", "closet-glasses"],
  ],
  [
    /^public\/models\/doll\/glasses-.+\.glb$/,
    ["glasses-1", "glasses-2", "closet-glasses"],
  ],
  [
    /^public\/models\/doll\/hat-.+\.glb$/,
    ["doll-headwear", "doll-brimmed-hats"],
  ],
  [
    /^public\/models\/doll\/bag-.+-m(?:-lo)?\.glb$/,
    ["doll-bags-men", "doll-carried-men"],
  ],
  [
    /^public\/models\/doll\/bag-.+\.glb$/,
    ["doll-bags", "doll-bags-back", "doll-carried-1"],
  ],
  [
    /^public\/models\/doll\/(?:belt|scarf)-.+-m(?:-lo)?\.glb$/,
    "doll-belts-scarves-men",
  ],
  [/^public\/models\/doll\/belt-.+\.glb$/, ["doll-belts-1", "doll-belts-2"]],
  [/^public\/models\/doll\/scarf-.+\.glb$/, "doll-scarves"],
  [/^public\/models\/doll\/legwear-.+\.glb$/, "doll-tights"],
  [/^public\/models\/doll\/shoes-.+-m(?:-lo)?\.glb$/, "doll-footwear-men"],
  [
    /^public\/models\/doll\/shoes-.+\.glb$/,
    ["doll-footwear-walk", "doll-footwear-sit"],
  ],
  [/^public\/models\/doll\/top-.+-m(?:-lo)?\.glb$/, "doll-tops-men"],
  [/^public\/models\/doll\/bottom-.+-m(?:-lo)?\.glb$/, "doll-bottoms-men"],
  [/^public\/models\/doll\/outer-.+-m(?:-lo)?\.glb$/, "doll-outer-men"],
  [
    /^public\/models\/doll\/outer-.+\.glb$/,
    ["doll-outer-dance", "doll-outer-sit"],
  ],
  [
    /^public\/models\/doll\/dress-.+\.glb$/,
    ["doll-dresses-pose", "doll-dresses-sit"],
  ],
  [
    /^public\/models\/doll\/anims-.+\.glb$/,
    ["walk-feminine-short", "walk-swagger-short", "doll-wear-dance"],
  ],
  [/^public\/models\/doll\/swim-.+\.glb$/, "water-park-swimsuit"],
  // men's doll garments, shoes and accessories (-m or -m-lo)
  [/^public\/models\/doll\/.+-m(?:-lo)?\.glb$/, "doll-wear-men"],
  // women's doll garments, shoes and accessories
  [/^public\/models\/doll\/.+\.glb$/, "doll-wear-mix"],
  // closet thumbnails
  [/^public\/closet\/hair-.+\.webp$/, "closet-hair-tiles"],
  [/^public\/closet\/.+\.webp$/, "closet-wardrobe"],
  // avatar face, studio, pose and geometry code
  [/^src\/client\/avatar\/lab\//, "character-lab"],
  [
    /^src\/client\/avatar\/(?:faceTexture\.ts|appearance(?:\.json|(?:Cases|Edits|Settings)\.ts))$/,
    ["doll-face", "doll-face-3q", "doll-face-men", "plaza-face"],
  ],
  [
    /^src\/client\/avatar\/DressingStudio\.tsx$/,
    ["closet-mirror", "closet-wardrobe"],
  ],
  [
    /^src\/client\/avatar\/(?:pose|danceClock|pairClock)\.ts$/,
    ["doll-wear-pose", "dance-pulse"],
  ],
  [
    /^src\/client\/avatar\/(?:dollParts|dollGeometry|toon)\.ts$/,
    ["doll-wear-mix", "doll-wear-men", "plaza-face"],
  ],
  [/^src\/client\/avatar\//, "plaza"],
  // the karaoke songbook's genre shelves
  [/^src\/game\/karaoke\/book\//, "karaoke-songbook-genres"],
  // the game menu's Careers group
  [/^src\/game\/careers/, "careers-menu"],
  // progression rules
  [/^src\/game\/progression\//, ["menu-ladders", "rank-up"]],
  // streak rules
  [/^src\/game\/streak/, "streak-panel"],
  // collections rules
  [/^src\/game\/collections/, "collections"],
  // shop rules
  [/^src\/game\/shop/, "shop-panel"],
  // trivia night's themes, double final, teams and scoreboard
  [
    /^src\/(minigames\/trivia|game\/triviaTeams|client\/net\/triviaNight)/,
    ["trivia-night-round", "trivia-night-final", "trivia-night-scoreboard"],
  ],
  // game-show night's host, pad and Buzzer & Wheel
  [
    /^src\/(minigames\/gameShow|game\/gameShow|client\/rooms\/shared\/GameShowHost)/,
    [
      "game-show-night-hotel-rooftop",
      "game-show-night-round",
      "game-show-night-payout",
    ],
  ],
  // prizes
  [/^src\/game\/prizes/, "prize-card"],
  // online friends and account panels
  [/^src\/client\/net\/(AccountPanel|FriendsPanel|friends)/, "friends-panel"],
  // invite panels for party, card duel, race, ride, emote and cook-off
  [/^src\/client\/net\/PartyPanel/, "party-invite"],
  [/^src\/client\/net\/DuelPanel/, "duel-invite"],
  [/^src\/client\/net\/RacePanel/, "race-invite"],
  [/^src\/client\/net\/RidePanel/, "ride-invite"],
  [/^src\/client\/net\/TogetherPanel/, "together-invite"],
  [/^src\/client\/net\/CookOffInvite/, "cook-off-invite"],
  [/^src\/client\/net\/(PeerCard|peerCard)/, "peer-card"],
  // the dispensary menu and the pouch
  [/^src\/client\/inventory\/(Pouch|WeedShop)Panel/, "weed-shop-panel"],
  // the weekly boards in the game menu and the server calls that feed them
  [/^src\/net\/client\/progressSync/, "weekly-board"],
  // UI stylesheets map to the surfaces they style
  [
    /^src\/client\/ui\/styles\/closet\.css$/,
    ["closet-mirror", "closet-wardrobe"],
  ],
  [
    /^src\/client\/ui\/styles\/dressing\.css$/,
    ["closet-wardrobe", "closet-mirror"],
  ],
  [/^src\/client\/ui\/styles\/menu\.css$/, ["city-menu", "hud-menu-settings"]],
  [/^src\/client\/ui\/styles\/dock\.css$/, ["hud-el-more", "hud-mobile"]],
  [
    /^src\/client\/ui\/styles\/games\.css$/,
    ["minigame-from-world", "card-table"],
  ],
  [
    /^src\/client\/ui\/styles\/hud\.css$/,
    ["hud-city", "hud-room", "hud-mobile"],
  ],
  // shared panel styles (peer card, friends panel, HUD panels)
  [
    /^src\/client\/ui\/styles\/panels\.css$/,
    ["peer-card", "friends-panel", "hud-city"],
  ],
  [
    /^src\/client\/ui\/styles\/(?:base|kit|motion)\.css$/,
    ["hud-city", "city-menu", "closet-mirror"],
  ],
  // previously uncovered model, texture, room-folder and client visual paths
  [
    /^public\/models\/doll\/textures\/doll-(?:face|skin-detail|skin-surface)(?:-m)?\.png$/,
    ["doll-face", "doll-face-3q", "doll-face-men", "doll-face-deep"],
  ],
  [
    /^public\/models\/cars\//,
    ["cars-lineup", "cars-lineup-mods", "dealership"],
  ],
  [/^public\/models\/speedway\//, ["speedway-grid", "speedway-bumper"]],
  [
    /^public\/models\/(?:transit|el)\//,
    ["transit-bus-stop", "el-manila-stairs", "hud-el"],
  ],
  [
    /^public\/models\/animals\//,
    ["zoo", "zoo-savanna", "zoo-elephants", "park-deer"],
  ],
  [/^public\/models\/zoo\/pet-trophy/, ["zoo-trophy-high", "zoo-trophy-low"]],
  [
    /^src\/client\/(?:rooms\/activities\/zoo\/PetShowPanel|rooms\/activities\/zoo\/PetPanel|ui\/panels\/PetTrainingRecord)\.tsx$/,
    ["zoo-pet-show"],
  ],
  [/^public\/models\/zoo\//, ["zoo", "zoo-bigcats", "zoo-woods"]],
  [
    /^public\/models\/food\/cooking-dish-/,
    ["apartment-plated-low", "apartment-plated-ultra"],
  ],
  [
    /^public\/models\/food\/cooking-tomato/,
    ["apartment-cooking-high", "apartment-cooking-low"],
  ],
  [
    /^src\/client\/rooms\/home\/homeCooking\//,
    ["apartment-cooking-high", "apartment-cooking-low"],
  ],
  [
    /^public\/models\/home-grow\/cannabis-mature-hq\.glb$/,
    ["apartment-grow-high", "apartment-grow-close"],
  ],
  [
    /^public\/models\/home-grow\/cannabis-young\.glb$/,
    ["apartment-grow-close", "apartment-grow"],
  ],
  [
    /^public\/models\/home-grow\//,
    ["apartment-grow", "apartment-grow-close", "apartment-grow-high"],
  ],
  [
    /^src\/client\/rooms\/home\/apartmentbuild\/(?:Grow|growClock)/,
    ["apartment-grow", "apartment-grow-close", "apartment-grow-high"],
  ],
  [
    /^public\/models\/home\//,
    ["apartment", "apartment-furnished", "apartment-lit"],
  ],
  [
    /^public\/models\/nightlife\//,
    ["club-pulse", "velvet-room", "rooftop-bar"],
  ],
  [
    /^public\/models\/garden\//,
    ["garden", "garden-square-day", "garden-hotel-day"],
  ],
  [/^public\/models\/forest\//, ["forest", "forest-path", "forest-creek"]],
  [/^public\/models\/park\//, ["city-park", "park-wide", "city-park-pond"]],
  [/^public\/models\/beach(?:side)?\//, ["city-beach", "beachside-deck-wide"]],
  [
    /^public\/models\/(?:water|ocean|cove)\//,
    ["open-water", "reef-dive", "mermaid-cove"],
  ],
  [
    /^public\/models\/farm\/harvest-basket/,
    ["farm-harvest-basket", "farm-harvest-basket-low"],
  ],
  [
    /^public\/models\/farm\/(?:carrot|tomato|corn|wheat)-ripe-/,
    ["farm-ripe-crops-low", "farm-ripe-crops-ultra"],
  ],
  [/^public\/models\/farm\//, ["farm", "farm-fence", "farmers-market"]],
  [/^public\/models\/fair\//, ["amusement-park-wide", "midway-cart"]],
  [/^public\/models\/bakery\//, ["patisserie", "ube-bakery-counter"]],
  [/^public\/models\/florist\//, ["florist", "florist-fan"]],
  [/^public\/models\/(?:marina|ships)\//, ["marina", "marina-fleet", "yacht"]],
  [
    /^public\/models\/(?:crowd|opponents)\//,
    ["crowd-queue", "city-sidewalk", "city-flashmob"],
  ],
  [
    /^public\/models\/butterfly\//,
    ["butterflies-garden", "butterflies-meadow"],
  ],
  [
    /^public\/models\/showroom\//,
    ["dealership", "dealership-saloon", "dealership-concept"],
  ],
  [
    /^public\/models\/meshy\/street\/fruit-stand(?:-lo)?\.glb$/,
    ["fruit-stand-detail", "fruit-stand-detail-high"],
  ],
  [/^public\/models\/street\/fare-kiosk(?:-lo)?\.glb$/, "transit-kiosk-close"],
  [
    /^public\/models\/street\/ticket-terminal(?:-lo)?\.glb$/,
    "transit-terminal-close",
  ],
  [
    /^public\/models\/(?:street|vendors|props|suburbia|yards|city-dream|nature|seasons|shops|food)\//,
    ["city-day", "city-sidewalk", "market", "park-wide"],
  ],
  [
    /^public\/models\/meshy\/street\/ny-hotdog-cart-lo\.glb$/,
    ["street-food-cart", "street-food-cart-high"],
  ],
  [
    /^public\/models\/meshy\/street\/ny-hotdog-cart\.glb$/,
    ["street-food-hotdog", "street-food-hotdog-high"],
  ],
  [
    /^public\/models\/meshy\/street\/avika-grill(?:-lo)?\.glb$/,
    ["street-food-grill", "street-food-grill-high"],
  ],
  [
    /^public\/models\/meshy\/street\/sketchfab-food-truck(?:-lo)?\.glb$/,
    ["street-food-truck", "street-food-truck-high"],
  ],
  [
    /^public\/models\/meshy\/street\/vendor-sushi-plates(?:-lo)?\.glb$/,
    ["street-food-sushi", "street-food-sushi-high"],
  ],
  [
    /^public\/models\/meshy\/street\/panipuri-cart(?:-lo)?\.glb$/,
    ["street-food-panipuri", "street-food-panipuri-high"],
  ],
  [
    /^public\/models\/meshy\/street\/hotdog-van(?:-lo)?\.glb$/,
    ["street-food-hotdog-van", "street-food-hotdog-van-high"],
  ],
  [
    /^public\/models\/meshy\/street\/icecream-van(?:-lo)?\.glb$/,
    ["street-food-icecream-van", "street-food-icecream-van-high"],
  ],
  [
    /^public\/models\/meshy\/street\/coffee-cart(?:-lo)?\.glb$/,
    ["street-food-coffee", "street-food-coffee-high"],
  ],
  [
    /^public\/models\/meshy\/street\/simit-cart(?:-lo)?\.glb$/,
    ["street-food-simit", "street-food-simit-high"],
  ],
  [
    /^public\/models\/meshy\/street\/kokorec-cart(?:-lo)?\.glb$/,
    ["street-food-kokorec", "street-food-kokorec-high"],
  ],
  [
    /^public\/models\/meshy\/street\/vietnam-drinks-cart(?:-lo)?\.glb$/,
    ["street-food-vietnam", "street-food-vietnam-high"],
  ],
  [
    /^public\/models\/meshy\/street\/vendor-(?:stool|cooler|produce-crate|shallow-crate)(?:-lo)?\.glb$/,
    ["street-food-vendor-details", "street-food-vendor-details-high"],
  ],
  [
    /^public\/models\/meshy\/street\/vendor-(?:vegetable-rack|fruit-crate|market-scan)(?:-lo)?\.glb$/,
    ["street-food-produce-display", "street-food-produce-display-high"],
  ],
  [
    /^public\/models\/meshy\/street\/vendor-(?:market-table|bento|donuts|bakery-case|asian-dishes)(?:-lo)?\.glb$/,
    ["street-food-market-dishes", "street-food-market-dishes-high"],
  ],
  [
    /^public\/models\/meshy\/street\/vendor-bread-rack(?:-lo)?\.glb$/,
    ["street-food-bread-rack", "street-food-bread-rack-high"],
  ],
  [
    /^public\/models\/meshy\/street\/popcorn-vendor(?:-lo)?\.glb$/,
    ["street-food-popcorn", "street-food-popcorn-high"],
  ],
  [
    /^public\/models\/meshy\/street\/menu-board-1-a\.glb$/,
    ["street-food-coffee", "street-food-coffee-high"],
  ],
  [
    /^public\/models\/meshy\/street\/menu-board-1-b\.glb$/,
    ["street-food-vietnam", "street-food-vietnam-high"],
  ],
  [
    /^public\/models\/meshy\/street\/menu-board-2-a\.glb$/,
    ["street-food-kokorec", "street-food-kokorec-high"],
  ],
  [
    /^public\/models\/meshy\/street\/menu-board-2-b\.glb$/,
    ["street-food-popcorn", "street-food-popcorn-high"],
  ],
  [
    /^public\/models\/meshy\/street\//,
    ["little-manila-market-street", "city-sidewalk", "city-day"],
  ],
  [
    /^public\/models\/meshy\/food\//,
    ["little-manila-market-street", "ramen-shop", "bistro"],
  ],
  [/^public\/models\/meshy\/culture\//, ["museum", "kamayan-hall"]],
  [
    /^public\/models\/meshy\/fiesta\//,
    ["city-parade-float", "little-manila-market-street"],
  ],
  [
    /^public\/models\/meshy\/pride-parade-float\//,
    ["city-parade-float", "city-parade-towed-float"],
  ],
  [
    /^public\/models\/meshy\/museum\//,
    ["museum", "museum-skyline", "museum-sundial"],
  ],
  [
    /^public\/models\/meshy\/(?:mango|brand)\//,
    ["city-day", "storefront-skylark"],
  ],
  [
    /^src\/client\/rooms\/shops\/food\//,
    ["bistro", "ramen-shop", "sushi-bar", "patisserie"],
  ],
  [/^src\/client\/effects\//, ["city-night", "city-neon-rain", "club-pulse"]],
  [/^src\/client\/creatures\//, ["reef-dive", "zoo", "butterflies-garden"]],
  [/^src\/client\/inventory\//, "weed-shop-panel"],
  [/^src\/client\/net\//, ["friends-panel", "peer-card"]],
  [/^src\/client\/styles\.css$/, ["hud-city", "city-menu", "closet-mirror"]],
  [/^public\/models\/doll\/fishnet-mask\.webp$/, "doll-tights"],
  [
    /^public\/models\/space-(?:planet|stars)\.glb$/,
    ["city-night", "city-horizon-night"],
  ],
  [
    /^src\/client\/rooms\/home\/HomeUses\.tsx$|^src\/client\/rooms\/home\/homeUses\.ts$/,
    "apartment-furnished",
  ],
  [
    /^src\/client\/rooms\/nightlife\/Night(?:Decor|Signature)\.tsx$/,
    ["club-pulse", "velvet-room"],
  ],
  [/^src\/client\/rooms\/activities\/StarDome\.tsx$/, "dome"],
  [
    /^src\/client\/rooms\/real\//,
    ["rooftop-bar", "storefront-skylark", "city-day"],
  ],
  [/^src\/client\/ui\//, "hud-city"],
  [
    /^src\/(game\/shifts|client\/rooms\/shared\/(Order|order))/,
    "barista-pay-slip",
  ],
  // shared room helpers mapped by what they visually affect
  [
    /^src\/client\/rooms\/shared\/(?:Bottles|Cocktail|BarStools)\.tsx$/,
    ["rooftop-bar", "velvet-room"],
  ],
  [/^src\/client\/rooms\/shared\/Dishes\.tsx$/, ["bistro", "ramen-shop"]],
  [
    /^src\/client\/rooms\/shared\/(?:LedFloor|Beams|Neon|Sparkles)\.tsx$|^src\/client\/rooms\/shared\/(?:blacklight|nightSprites)\.ts$/,
    ["club-pulse", "velvet-room"],
  ],
  [
    /^src\/client\/rooms\/shared\/Fishing\.tsx$|^src\/client\/rooms\/shared\/(?:seaWater|beachProps)\.ts$|^src\/client\/rooms\/shared\/Palm\.tsx$/,
    ["open-water", "city-beach", "marina-fishing-props"],
  ],
  [
    /^src\/client\/rooms\/shared\/(?:Jumbotron|Stands)\.tsx$/,
    ["stadium", "courtside"],
  ],
  [
    /^src\/client\/rooms\/shared\/TriviaHost\.tsx$/,
    ["trivia-night-round", "trivia-night-scoreboard"],
  ],
  [
    /^src\/client\/rooms\/shared\/VendingMachines\.tsx$/,
    ["vending-menu", "vending-street-day"],
  ],
  [
    /^src\/client\/rooms\/shared\/(?:ImagePiece\.tsx|artTexture\.ts)$/,
    ["gallery", "museum"],
  ],
  [
    /^src\/client\/rooms\/shared\/VenueFolk\.tsx$/,
    ["back-room", "zoo", "surf-shack"],
  ],
  [
    /^src\/client\/rooms\/shared\/(?:TalkingNpc|VenueChats|VenueFolk|VenuePeople|ChatGroup|CrowdFigure)\.tsx$|^src\/client\/rooms\/shared\/useCrowdMove\.ts$/,
    ["crowd-queue", "npc-returning", "city-walk-in-karaoke"],
  ],
  [
    /^src\/client\/rooms\/shared\/(?:DaySky|RoomSky|HdriLight)\.tsx$|^src\/client\/rooms\/shared\/interiorFill\.ts$/,
    ["window-sky-apartment-noon", "window-sky-kamayan-night", "city-day"],
  ],
  [/^src\/client\/rooms\/shared\/RealTrees\.tsx$/, ["city-park", "forest"]],
  [
    /^src\/client\/rooms\/shared\/game3d\/workClip\.ts$/,
    ["garden", "farm", "apartment-grow"],
  ],
  [
    /^src\/client\/rooms\/shared\/game3d\//,
    ["minigame-from-world", "bowling", "arcade-bar"],
  ],
  [
    /^src\/client\/rooms\/shared\//,
    ["club-pulse", "city-walk-in-karaoke", "hud-city"],
  ],
];

/** Helpers in screenshots.ts that build shot objects from a name argument: `knownShots` scans their calls. */
const SHOT_HELPERS = [
  "actionStrip",
  "firefightStrip",
  "growShot",
  "homeShot",
  "inviteShot",
  "jeepneyRoll",
  "lineupShot",
  "petShot",
  "seatStrip",
  "trafficClose",
  "walkStrip",
  "wheelSheet",
  "streetFoodShot",
] as const;

/** Shot names defined in scripts/shots/screenshots.ts. */
export function knownShots(source: string): string[] {
  const shots = new Set<string>();

  // Literal property declarations: name: "..."
  for (const m of source.matchAll(/\bname:\s*"([a-z0-9-]+)"/g)) {
    if (m[1]) shots.add(m[1]);
  }

  // Helper calls: helper("...")
  const helperPattern = new RegExp(
    `\\b(?:${SHOT_HELPERS.join("|")})\\s*\\(\\s*"([a-z0-9-]+)"`,
    "g",
  );
  for (const m of source.matchAll(helperPattern)) {
    if (m[1]) shots.add(m[1]);
  }

  // Tuple tables mapped to helpers: [["react-flinch", ...], ...].map(([name, ...]) => ...)
  const arrayMapPattern =
    /\[\s*((?:\[\s*"[a-z0-9-]+"[^\]]*\]\s*,\s*)+)\](?:\s*as\s+const)?\s*\)\.map\(\s*(?:async\s*)?\(\s*\[\s*name/g;
  for (const match of source.matchAll(arrayMapPattern)) {
    const block = match[1] ?? "";
    for (const item of block.matchAll(/\[\s*"([a-z0-9-]+)"/g)) {
      if (item[1]) shots.add(item[1]);
    }
  }

  // A list mapped into a templated name: (["a", "b"] as const).map((x) => ({ name: `pre-${x}` ...
  const templatePattern =
    /\(\s*\[([^\]]*)\](?:\s*as\s+const)?\s*\)\.map\(\s*\(?\s*(\w+)\s*\)?\s*=>\s*\(\{\s*name:\s*`([a-z0-9-]*)\$\{(\w+)\}([a-z0-9-]*)`/g;
  for (const m of source.matchAll(templatePattern)) {
    if (m[2] !== m[4]) continue;
    for (const item of (m[1] ?? "").matchAll(/"([a-z0-9-]+)"/g)) {
      shots.add(`${m[3] ?? ""}${item[1] ?? ""}${m[5] ?? ""}`);
    }
  }

  // Emote actionStrip mapped template: emote-${... ? "whisper" : "laugh"}
  if (source.includes('`emote-${emote === "Whisper" ? "whisper" : "laugh"}`')) {
    shots.add("emote-whisper");
    shots.add("emote-laugh");
  }

  return [...shots];
}

/** Resolve a single-file room component stem to its shot name, if known. */
function roomFileShot(
  stem: string,
  known: readonly string[],
): string | undefined {
  const compact = stem.toLowerCase();
  const kebab = toKebab(stem);
  const aliased = ROOM_SHOT_ALIASES[compact] ?? ROOM_SHOT_ALIASES[kebab];
  if (aliased) return aliased;
  if (known.includes(kebab)) return kebab;
  if (known.includes(compact)) return compact;
  return undefined;
}

/** Room folders under src/client/rooms/ that group venues by kind rather than name one room. */
const ROOM_DOMAINS = new Set([
  "shops",
  "nightlife",
  "activities",
  "water",
  "home",
  "civic",
]);

/** Every shot `pickShots` can attach: main's tour shoots these too, so a merged
 * PR's gallery finds a same-named "before" image. `roomEntries` are folder
 * names or single-file component names (`Aquarium.tsx`) under src/client/rooms/.
 */
export function pickableShots(
  known: readonly string[],
  roomEntries: readonly string[],
): string[] {
  const names = new Set<string>([
    ...Object.values(UI_SHOTS).flat(),
    ...AREA_SHOTS.flatMap(([, v]) => (typeof v === "string" ? [v] : v)),
  ]);
  for (const entry of roomEntries) {
    if (entry.endsWith(".tsx")) {
      const stem = entry.slice(0, -4);
      const shot = roomFileShot(stem, known);
      if (shot) names.add(shot);
    } else {
      names.add(ROOM_SHOT_ALIASES[entry] ?? entry);
    }
  }
  return known.filter((k) => names.has(k));
}

/**
 * Extract changed building IDs from a unified git diff of city layout/spot/dressing
 * files, returning `spot=<id>&view=full` query tokens for matching doors.
 */
export function pickSpotsFromDiff(
  diffText: string,
  knownSpotIds: readonly string[],
): string[] {
  const spotSet = new Set(knownSpotIds);
  const found: string[] = [];
  const seen = new Set<string>();
  let inCityFile = false;

  for (const line of diffText.split(/\r?\n/)) {
    if (line.startsWith("diff --git ")) {
      inCityFile =
        /b\/src\/game\/city\/(?:layout|spots|buildings\/clutter|street\/(?:dressing|poles|regulationPoles|streetPieces|furniture))\.ts$/.test(
          line,
        );
      continue;
    }
    if (!inCityFile || !/^[+-][^+-]/.test(line)) continue;
    for (const m of line.matchAll(/["']([a-z0-9]+(?:-[a-z0-9]+)+)["']/g)) {
      const id = m[1];
      if (!id || seen.has(id) || !spotSet.has(id)) continue;
      seen.add(id);
      found.push(`spot=${id}&view=full`);
    }
  }
  return found.slice(0, MAX_SHOTS);
}

/** Camera framing (x=0, y, z distance, target y) for targeted doll item close-ups. */
const DOLL_ITEM_FRAMING: Readonly<
  Record<string, { y: number; dist: number; targetY: number }>
> = {
  hair: { y: 1.5, dist: 1.25, targetY: 1.45 },
  hat: { y: 1.55, dist: 1.3, targetY: 1.5 },
  scarf: { y: 1.35, dist: 1.5, targetY: 1.3 },
  top: { y: 1.15, dist: 2.1, targetY: 1.1 },
  outer: { y: 1.15, dist: 2.1, targetY: 1.1 },
  belt: { y: 0.95, dist: 1.9, targetY: 0.95 },
  bag: { y: 1.0, dist: 2.3, targetY: 0.95 },
  bottom: { y: 0.65, dist: 2.3, targetY: 0.6 },
  legwear: { y: 0.65, dist: 2.3, targetY: 0.6 },
  glove: { y: 1.0, dist: 2.1, targetY: 1.0 },
  shoes: { y: 0.45, dist: 1.8, targetY: 0.3 },
  dress: { y: 0.95, dist: 2.8, targetY: 0.9 },
  swim: { y: 0.95, dist: 2.8, targetY: 0.9 },
};

/** A doll garment GLB: category, id, optional `-m` (men's body) and `-hi` (high-density) suffixes. */
const DOLL_ITEM_FILE =
  /^public\/models\/doll\/(hair|hat|scarf|top|outer|belt|bag|bottom|legwear|glove|shoes|dress|swim)-([a-z0-9-]+?)(-m)?(-hi)?\.glb$/;

/** Build front and back lineup close-up tokens for one specific doll asset GLB. */
export function dollAssetShots(file: string): string[] | null {
  // The courier reward has its own fitted outfit on both bodies, so capture it
  // with the matching top and pants instead of the generic garment lineups.
  if (
    /^public\/models\/doll\/outer-courier-jacket(?:-m)?(?:-lo)?\.glb$/.test(
      file,
    )
  )
    return [
      file.includes("courier-jacket-m")
        ? "courier-jacket-men"
        : "courier-jacket",
    ];
  // Low-detail twins do not yet have a dedicated lineup selector; fall back to AREA_SHOTS.
  if (file.endsWith("-lo.glb") || file.endsWith("/hair-pieces.glb"))
    return null;
  // Keep dedicated boots-fit regression shots for straight-jeans.
  if (
    /^public\/models\/doll\/bottom-straight-jeans(?:-m)?(?:-lo)?\.glb$/.test(
      file,
    )
  ) {
    return null;
  }
  const match = DOLL_ITEM_FILE.exec(file);
  if (!match) return null;
  const [, category = "", id = "", menFlag, detail] = match;
  const framing = DOLL_ITEM_FRAMING[category];
  if (!framing || !id) return null;
  const men = menFlag === "-m";
  const lift = men ? 0.08 : 0;
  const camY = (framing.y + lift).toFixed(2);
  const tgtY = (framing.targetY + lift).toFixed(2);
  const suffix = `${men ? "-m" : ""}${detail ?? ""}`;
  const menQuery = men ? "&men=1" : "";
  const quality = detail ? "&quality=ultra" : "";
  // The lab resolves the model to a complete, valid gallery outfit so a
  // standalone hat or top does not silently fall back to the default doll.
  const make = (side: "front" | "back", z: number) =>
    `name=item-${category}-${id}${suffix}-${side}&lineup=1&asset=${category}-${id}${menQuery}${quality}&adult=1&studio=1&cam=0,${camY},${z}&target=0,${tgtY},0`;
  return [make("front", framing.dist), make("back", -framing.dist)];
}

/** The shots to attach for these changed files, selected round-robin, deduplicated and capped. */
export function pickShots(
  files: readonly string[],
  known: readonly string[],
): string[] {
  const perFile: string[][] = [];

  for (const raw of files) {
    const file = raw.trim();
    if (!file || TEST_FILE.test(file)) continue;
    const list: string[] = [];
    const addShots = (shotOrShots: string | readonly string[] | undefined) => {
      if (!shotOrShots) return;
      const items =
        typeof shotOrShots === "string" ? [shotOrShots] : shotOrShots;
      for (const s of items) {
        if ((s.includes("=") || known.includes(s)) && !list.includes(s))
          list.push(s);
      }
    };

    const uiMatch = /^src\/client\/ui\/(.+)$/.exec(file);
    if (uiMatch?.[1]) {
      const rel = uiMatch[1];
      const base = rel.split("/").pop() ?? "";
      const shots = UI_SHOTS[rel] ?? UI_SHOTS[base];
      if (shots) {
        addShots(shots);
        if (list.length) perFile.push(list);
        continue;
      }
    }
    const itemShots = dollAssetShots(file);
    if (itemShots) {
      addShots(itemShots);
      // Keep pose-specific clipping shots (walk/sit/men) alongside targeted shoe views.
      if (/^public\/models\/doll\/shoes-/.test(file)) {
        const poseMatch = AREA_SHOTS.find(([re]) => re.test(file))?.[1];
        addShots(poseMatch);
      }
      if (list.length) perFile.push(list);
      continue;
    }
    const domainDir =
      /^src\/client\/rooms\/(?:shops|nightlife|activities|water|home|civic)\/([^/]+)\//.exec(
        file,
      )?.[1];
    const rootDir = /^src\/client\/rooms\/([^/]+)\//.exec(file)?.[1];
    const dir =
      domainDir ??
      (rootDir && !ROOM_DOMAINS.has(rootDir) ? rootDir : undefined);
    const roomFile =
      /^src\/client\/rooms\/(?:(?:shops|nightlife|activities|water|home|civic)\/)?([A-Z][^/]+)\.tsx$/.exec(
        file,
      )?.[1];
    // area patterns first: rooms/shared holds code no single room owns
    const match = AREA_SHOTS.find(([re]) => re.test(file))?.[1];
    if (match) {
      addShots(match);
    } else if (dir) {
      addShots(ROOM_SHOT_ALIASES[dir] ?? dir);
    } else if (roomFile) {
      addShots(roomFileShot(roomFile, known));
    }
    if (list.length) perFile.push(list);
  }

  // Round-robin across files so one file with many mapped shots does not crowd out another
  const picked = new Set<string>();
  const maxLen = perFile.reduce((m, list) => Math.max(m, list.length), 0);
  for (let i = 0; i < maxLen && picked.size < MAX_SHOTS; i++) {
    for (const list of perFile) {
      const shot = list[i];
      if (shot) picked.add(shot);
      if (picked.size >= MAX_SHOTS) break;
    }
  }
  return [...picked];
}

/** Every changed hairstyle gets its own front/back comparison on both bodies.
 * The distant twins are captured separately at a real far camera distance. */
function hairReviewShots(files: readonly string[]): string[] {
  const tokens = new Set<string>();
  for (const file of files) {
    const match =
      /^public\/models\/doll\/hair-([a-z0-9-]+?)(-m)?(-lo)?\.glb$/.exec(
        file.trim(),
      );
    if (!match?.[1]) continue;
    const id = match[1];
    const lod = match[3] ? "far" : "near";
    tokens.add(
      `name=hair-${id}-${lod}-both-bodies&lineup=1&shot=hairs&styles=${id}&colors=original&review=1&lod=${lod}&studio=1&w=1920&h=1080`,
    );
  }
  return [...tokens];
}

/** Select shots from the CLI's path list and optional unified diff. */
export function shotsForInput(input: string, diffPath?: string): string[] {
  const files = input.split(input.includes("\0") ? "\0" : "\n");
  const known = knownShots(
    readFileSync("scripts/shots/screenshots.ts", "utf8"),
  );
  const picked = pickShots(files, known);
  const hair = hairReviewShots(files);
  if (diffPath) {
    try {
      const diffText = readFileSync(diffPath, "utf8");
      const layoutSrc = readFileSync("src/game/city/layout.ts", "utf8");
      const spotIds = [
        ...new Set(
          [...layoutSrc.matchAll(/\bid:\s*"([a-z0-9-]+)"/g)].map(
            (m) => m[1] ?? "",
          ),
        ),
      ].filter(Boolean);
      const diffSpots = pickSpotsFromDiff(diffText, spotIds);
      if (diffSpots.length) {
        return [
          ...new Set([
            ...[...new Set([...diffSpots, ...picked])].slice(0, MAX_SHOTS),
            ...hair,
          ]),
        ];
      }
    } catch {
      // fall back to file-based selection
    }
  }
  return [...new Set([...picked, ...hair])];
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const diffIdx = args.indexOf("--diff-file");
  const diffPath = diffIdx !== -1 ? args[diffIdx + 1] : undefined;
  console.log(shotsForInput(readFileSync(0, "utf8"), diffPath).join(" "));
}
