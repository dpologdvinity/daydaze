# Room reference pack (2026-12-12)

Status: done (reference pack, shipped with PR #768). It is a reference, not a task list; use it for any new or reworked room.

One block per venue so a build agent can work without searching again. Every photo link was fetched on 2026-12-12 and returned HTTP 200. Photos are for looking, not for copying: Commons licenses vary per file. Some photos come from another city and are noted. Units are meters, color temperatures are Kelvin, `PH` is Poly Haven (CC0), `aCG` is ambientCG (CC0). Model names are Poly Haven asset IDs (`polyhaven.com/a/<name>`) unless marked. Every name below was checked against the Poly Haven and ambientCG catalogs.

## Ten rules that make interiors read as photoreal

1. **Albedo range.** Keep linear albedo between 0.03 (black rubber, dark wood) and 0.85 (fresh white paint). Typical: concrete 0.3, brick 0.25, oak 0.2, asphalt 0.05.
2. **No pure white or pure black.** Paint "white" at sRGB 225 to 235, "black" at sRGB 25 to 35. Tone map with AgX and let highlights roll off.
3. **Fake bounce light.** Add one dim, warm fill near the floor and tint it from the biggest nearby colored surface. Bake or paint ambient occlusion (AO) into corners.
4. **Practical lights at real temperatures.** Bars and lounges 2200 to 2700. Boutiques and cafes 2700 to 3000. Offices, hospitals, thrift and corner stores 4000 to 5000 (fluorescent, slightly green). Daylight through windows 5600 to 6500. Place light sources on visible fixtures. Stay at four real lights; fake the rest with emissive meshes and additive light-pool decals.
5. **Contact shadows.** Every object gets a dark AO decal or blob under it. Add a dark gap and a baseboard where wall meets floor.
6. **Clutter density.** Fill three layers: floor, counter or table, wall. Aim for 30 to 60 small instanced props per 20 square meters. Empty surfaces read as video game.
7. **Scale from humans.** Doll 1.75. Door 2.03 by 0.91. Bar top 1.07, kitchen counter 0.91, table 0.75, seat 0.45, stair riser 0.18. Home ceiling 2.4 to 2.7, shop or bar 3 to 4, club or gallery 4 to 6. Test with a doll beside each fixture.
8. **Readable signage.** At least five text items per venue: exterior sign, menu or price board, hours on the door, exit sign, a "wet floor" or house rules sign. NYC restaurants hang a letter-grade card in the window.
9. **Wear and grime.** Scuff paths along traffic lines, dirt at edges and corners, varied roughness, tape and stickers. Polish only where real rooms are polished.
10. **Exterior through glass.** Windows and doors show a bright street, sky or HDRI at 5600+ against a 2700 interior. Add light shafts and reversed lettering on the glass.

## Reuse across many rooms

**Poly Haven models.**

- Seating: `bar_chair_round_01`, `metal_stool_01`, `metal_stool_02`, `metal_stool_03`, `wooden_stool_01`, `folding_wooden_stool`, `painted_wooden_chair_01`, `dining_chair_02`, `plastic_monobloc_chair_01`, `modern_arm_chair_01`, `mid_century_lounge_chair`, `Sofa_01`, `sofa_02`, `sofa_03`, `Ottoman_01`, `BarberShopChair_01`, `outdoor_table_chair_set_01`.
- Tables: `dining_table`, `round_wooden_table_01`, `WoodenTable_01`, `small_wooden_table_01`, `coffee_table_round_01`, `modern_coffee_table_01`, `side_table_01`, `industrial_coffee_table`, `wooden_picnic_table`, `metal_office_desk`.
- Storage: `Shelf_01`, `steel_frame_shelves_01`, `wooden_display_shelves_01`, `wooden_bookshelf_worn`, `painted_wooden_shelves`, `drawer_cabinet`, `vintage_cabinet_01`, `worn_metal_rack`, `plastic_crate_01`, `wooden_crate_01`.
- Lamps: `hanging_industrial_lamp`, `industrial_pipe_lamp`, `caged_hanging_light`, `industrial_wall_sconce`, `modern_ceiling_lamp_01`, `desk_lamp_arm_01`, `Chandelier_01`, `mounted_fluorescent_lights`, `lightbulb_led`, `ceiling_fan`, `street_lamp_01`.
- Plants: `potted_plant_01`, `potted_plant_02`, `potted_plant_04`, `calathea_orbifolia_01`, `pachira_aquatica_01`, `fern_02`, `planter_box_01`, `planter_pot_clay`.
- Kitchen and food: `electric_stove`, `vintage_microwave`, `vintage_electric_kettle`, `pot_enamel_01`, `brass_pan_01`, `wooden_cutting_board`, `tea_set_01`, `CashRegister_01`, `croissant`, `hamburger_buns`, `carrot_cake`, `wine_bottles_01`, `bananas`.
- Decor and signage: `ornate_mirror_01`, `fancy_picture_frame_01`, `hanging_picture_frame_01`, `wall_clock`, `decorative_book_set_01`, `throw_pillows_01`, `brass_vase_01`, `ceramic_vase_01`, `standing_chalkboard_01`, `WetFloorSign_01`, `fire_alarm`, `security_camera_01`, `metal_trash_can`, `Television_01`, `boombox`.
- Building bits: `rollershutter_door`, `modular_fire_escape`, `exterior_aircon_unit`, `modular_urban_apartments_facade`.

**Gaps.** Poly Haven has no bathroom fixtures, bar counters, booths, escalators or arcade cabinets. Sketchfab CC0 with downloads was searched for bar, sushi, pinball, arcade, bowling, turntable, espresso and hospital bed and returned nothing usable, so build those as boxes in Blender. Kenney (CC0, stylized) fills only gaps: [Furniture Kit](https://kenney.nl/assets/furniture-kit), [Food Kit](https://kenney.nl/assets/food-kit), [Retro Urban Kit](https://kenney.nl/assets/retro-urban-kit).

**Poly Haven textures.** Floors: `herringbone_parquet`, `diagonal_parquet`, `wood_floor`, `plank_flooring_02`, `terrazzo_tiles`, `interior_tiles`, `floor_tiles_02`, `concrete_floor_worn_001`, `smooth_concrete_floor`, `checkered_pavement_tiles`, `marble_01`. Walls: `beige_wall_001`, `plastered_wall_04`, `white_plaster_02`, `painted_brick`, `brick_wall_001`, `factory_brick`, `yellow_plaster`. Ceiling: `ceiling_interior`. Cloth: `velour_velvet`, `brown_leather`, `leather_red_02`, `dirty_carpet`.

**ambientCG families.** `Tiles` (036 subway, 074 marble, 133A clean white, 139 beige), `WoodFloor` (051, 064, 070), `Wood` (049, 051, 066), `Planks`, `Carpet` (001 to 016), `Terrazzo`, `PaintedPlaster`, `Plaster`, `Concrete`, `Bricks`, `Marble`, `Metal`, `Rubber`, `Leather`, `Wicker`, `Cork`, `Ice`, `Tatami`, `Wallpaper`, `Ground`, `Grass`, `Gravel`. All appear at `ambientcg.com/a/<ID>`.

## Venues

### velvet-room: The Velvet Room (lounge bar)

- **Analog:** East Village dive-lounge, a Midtown hotel bar. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Holiday_Cocktail_Lounge_(51042721266).jpg>) [2](<https://commons.wikimedia.org/wiki/File:Interior_of_Old_King_Cole_Bar_-_St._Regis_Hotel_-_Midtown_-_Manhattan_-_New_York_City_-_USA_(24737072610).jpg>)
- **Traits:** Plan 5 by 14 shotgun, bar along one wall. Ceiling 3.0. Floor scuffed dark oak, walls oxblood over paneling. Light 2200 candles and amber bulbs behind the bottles, one neon. Tufted banquette, 0.6 tables, three-tier bottle wall. Hand-lettered menu, "cash only".
- **Assets:** `bar_chair_round_01`, `Chandelier_02`, `wine_bottles_01`, `brass_goblets`, `ornate_mirror_01`; `velour_velvet`, `dark_wooden_planks`, aCG `Wood051`.

### pulse: Pulse (dance club)

- **Analog:** Brooklyn or Jersey warehouse-style club. **Refs:** [1](https://commons.wikimedia.org/wiki/File:The_Den_Nightclub_Somerset_New_Jersey_Dance_Floor.jpg) [2](https://commons.wikimedia.org/wiki/File:XS_Nightclub_Las_Vegas_Interior_Lamps.jpg) [3](https://commons.wikimedia.org/wiki/File:Pure_Nightclub_Las_Vegas_Dance_Floor.jpg)
- **Traits:** Plan 12 by 20, dance floor 8 by 10, DJ booth raised 1.2 on the short wall. Ceiling 5, black, truss at 4.2. Floor black-painted concrete, walls black acoustic. Light: moving heads, haze beams, LED bar-back in magenta and cyan, no white. Speaker stacks, barricade rail, banquettes, coat-check window. Neon logo.
- **Assets:** `caged_hanging_light`, `flood_lights`, `metal_stool_02`; `concrete_floor_painted`, aCG `Concrete036`, `ceiling_interior`.

### violet-hour: The Violet Hour (cocktail club)

- **Analog:** Speakeasy-style cocktail room, Manhattan hotel bar. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Interior_of_UT47_Kitchen_&_Bar,_New_York_City,_May_2025.jpg) [2](<https://commons.wikimedia.org/wiki/File:The_Knickerbocker_Bar_&_Grill,_Manhattan,_New_York_City._(4027847992).jpg>)
- **Traits:** Plan 6 by 10 with a 0.7 deep marble bar. Ceiling 3.4 with tin or plaster molding. Floor herringbone, walls violet lacquer and mirror. Light 2400 sconces and one chandelier, candle on every table. Wingback chairs, leather menus, big ice, crystal glassware. No exterior sign, a brass plaque only.
- **Assets:** `Chandelier_01`, `ArmChair_01`, `ClassicConsole_01`, `brass_vase_02`; `herringbone_parquet`, aCG `Marble012`, `Leather022`.

### plaza: Daydaze Plaza (city square)

- **Analog:** Herald Square or Bryant Park, Manhattan. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Herald_Square_td_(2022-11-13)_011_-_Pedestrian_Plaza.jpg>) [2](<https://commons.wikimedia.org/wiki/File:Times_Square,_Manhattan,_New_York_(7237736496).jpg>) [3](https://commons.wikimedia.org/wiki/File:Bryant_Park_jeh.JPG)
- **Traits:** Plan 60 by 40 open paving. Granite or brick pavers with thermoplastic paint stripes. Bollards at 0.9, planters, movable green bistro chairs, Citi-style bike rack. Light 5600 day, street lamps at night. Surrounding facades 20+ high, food carts, subway stair with globe lamps. Wayfinding signs, bus ads.
- **Assets:** `street_lamp_01`, `CoffeeCart_01`, `fire_hydrant`, `modular_street_seating`, `planter_box_02`, `water_manhole_cover`; `concrete_pavers`, `granite_tile_03`.

### amusement-park: Amusement park

- **Analog:** Coney Island: Luna Park, Wonder Wheel. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Wonder_Wheel,_Coney_Island_(June_2016).jpg>) [2](<https://commons.wikimedia.org/wiki/File:The_Midway,_Coney_Island,_Night_View,_From_the_Wonder_Wheel_(3897789133).jpg>)
- **Traits:** Midway 8 wide, game booths 3 by 3, Wonder Wheel 46 high. Ground asphalt with painted stripes and gum. Light: thousands of exposed 2700 bulbs on rides and arches, plus a 6500 sky. Prize walls of plush, cotton candy cart, queue rails. Painted lettering, cash-only ticket booths, height-limit boards.
- **Assets:** `modular_electricity_poles`, `street_lamp_02`, `metal_trash_can`, `concrete_road_barrier`; `asphalt_floor`, aCG `Asphalt031`.

### water-park: Water park

- **Analog:** Six Flags Hurricane Harbor NJ style park. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Water_slide_and_pool.jpg) [2](https://commons.wikimedia.org/wiki/File:Streitberg_Freibad_water_slide_7023685.jpg)
- **Traits:** Slide towers 12 to 20 high, lazy river 3 wide and 0.9 deep, wave pool 30 by 15. Pool tile light turquoise, deck textured concrete in warm gray. Light 6500 sun, strong water caustics. Lounge chairs, umbrellas, cabanas, lifeguard chairs 2 high, wristband gates. Painted depth markers, "walk, don't run" signs.
- **Assets:** `lifebuoy`, `life_jacket`, `rubber_duck_toy`, `outdoor_table_chair_set_01`; aCG `Tiles132A`, `Concrete034`, `anti_slip_concrete`.

### speedway: Speedway (go-kart track)

- **Analog:** Outdoor kart track on the Jersey Shore. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Go-kart_course.jpg) [2](https://commons.wikimedia.org/wiki/File:ZIC_Kart_track.jpg)
- **Traits:** Track 6 to 8 wide, 400 long loop, pit lane 4 wide, kart 1.8 by 1.1. Asphalt, red-white curbs, tire walls two high, concrete barriers. Light 6500 sun, floodlights 12 high at night. Start gantry, flag stand, helmet racks, kart queue. Painted sponsor banners, speed-limit signs.
- **Assets:** `old_tyre`, `concrete_road_barrier_02`, `flood_lights`, `rusted_wheel_rim_01`; `asphalt_pit_lane`, `asphalt_02`.

### filipino-joint: Point and Eat Kitchen (turo-turo)

- **Analog:** Woodside, Queens or Jersey City turo-turo counter. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Carinderia_Cebu_City_004.jpg) [2](https://commons.wikimedia.org/wiki/File:Roosevelt_Av_Woodside_08_-_Jollibee.jpg) [3](https://commons.wikimedia.org/wiki/File:Filipino_barbecue_restaurant_2023.jpg)
- **Traits:** Plan 5 by 12, 5 m steam-table counter with 0.45 high sneeze guard. Ceiling 2.7 drop tiles on a 0.6 grid. Floor beige quarry tile, walls warm yellow with a mural. Light 4000 troffers plus orange heat lamps. Rice cookers, foam to-go boxes, laminate four-tops. Price board "2 choices", Tagalog and English, grade card A.
- **Assets:** `CashRegister_01`, `plastic_monobloc_chair_01`, `pot_enamel_01`, `mounted_fluorescent_lights`, `standing_chalkboard_01`; `brown_floor_tiles`, `ceiling_interior`.

### boba-matcha: Matcha and boba cafe

- **Analog:** Flushing or Jersey City bubble tea shop. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Chatime_outlet.jpg) [2](https://commons.wikimedia.org/wiki/File:GreenGroveBubbleTeaHouse.JPG) [3](https://commons.wikimedia.org/wiki/File:Mixue_store_in_New_York_City_June_2026.jpg)
- **Traits:** Plan 4 by 8, order counter across the back with sealing machine and tablet kiosk. Ceiling 2.8. Floor pale wood-look tile, walls white with one pastel accent. Light 3500 LED strips and a neon sign. Cup wall, tapioca pot, tall stools at a 0.4 window bar. Photo-wall menu with drink photos.
- **Assets:** `metal_stool_01`, `modern_ceiling_lamp_01`, `potted_plant_02`, `wooden_cutting_board`; aCG `Tiles036`, `Wood096`, `Plaster002`.

### ube-bakery: Filipino bakery

- **Analog:** Queens panaderia, Red Ribbon style counters. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Red_ribbon_butter_mamon.jpg) [2](https://commons.wikimedia.org/wiki/File:Bakery_Fair_2023_Philippines.jpg) [3](https://commons.wikimedia.org/wiki/File:Pinoy_Pandesal.jpg)
- **Traits:** Plan 5 by 9, glass case 3 long along the side, racks of pandesal and ensaymada behind. Ceiling 2.7. Floor white tile, walls cream with purple ube accent. Light 3500 with warm case lights. Tongs and trays, cake boxes, plastic-bag stacks, bakery paper. Hand-lettered price tags, birthday cake order board.
- **Assets:** `croissant`, `carrot_cake`, `wooden_display_shelves_01`, `CashRegister_01`, `wicker_basket_01`; aCG `Tiles133A`, `Plaster003`.

### kamayan-hall: Lechon and kamayan hall

- **Analog:** Party hall in Jersey City or Daly City style, boodle-fight tables. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Boodle_fight_(kamayan)_01.jpg>) [2](<https://commons.wikimedia.org/wiki/File:Boodle_Fight_(Baler,_Aurora).jpg>) [3](https://commons.wikimedia.org/wiki/File:Lechon_Baboy_sa_Sugbo_Mercado.jpg)
- **Traits:** Plan 10 by 16, two long tables 1.0 by 6 with banana leaves, a lechon station 2 by 1 near the door. Ceiling 3.2 with drop tiles and paper lanterns. Floor vinyl, walls cream with capiz and Philippine flag. Light 3000 plus fluorescent spill. Banquet chairs, karaoke rig, foil trays. "Pasalubong" and price signs.
- **Assets:** `wooden_bowl_01`, `bananas`, `brass_diya_lantern`, `wooden_lantern_01`, `plastic_monobloc_chair_01`; `wood_planks`, aCG `Tiles139`.

### halo-halo-cafe: Halo-halo cafe

- **Analog:** Queens dessert cafe near Roosevelt Avenue. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:A_glass_of_Halo-Halo_(shaved_or_crushed_ice_dessert_in_the_Philippines).jpg>) [2](https://commons.wikimedia.org/wiki/File:Halo-Halo.jpg)
- **Traits:** Plan 5 by 9, ice-shaving counter at the back. Ceiling 2.8. Floor terrazzo or wood-look, walls pastel with a tropical mural. Light 3200 pendants and a pink neon. Tall glasses, ube and leche flan toppings in tubs, bright menu photos, rattan chairs. Hand-painted "halo-halo" sign.
- **Assets:** `wicker_basket_02`, `bar_chair_round_01`, `potted_plant_04`, `tea_set_01`; `terrazzo_tiles`, aCG `Wicker010A`.

### ramen-shop: Ramen shop

- **Analog:** East Village ramen counter (Ippudo, Ichiran style). **Refs:** [1](https://commons.wikimedia.org/wiki/File:Hakata_Ramen_shop_inside_by_EverJean_in_Fukuoka.jpg) [2](https://commons.wikimedia.org/wiki/File:HAKATA_SANKI_Shop_interior.jpg) [3](<https://commons.wikimedia.org/wiki/File:Red_counter_(4894001657).jpg>)
- **Traits:** Plan 4 by 10, 8 to 12 counter seats on a 0.45 wide counter facing an open kitchen. Ceiling 2.7, dark wood. Floor concrete, walls dark wood with paper menus. Light 2700 pendants, steam haze over pots. Noren curtains, ticket vending machine, glass cups, chopstick boxes. Red lanterns, hand-painted menu boards.
- **Assets:** `hanging_industrial_lamp`, `wooden_stool_02`, `pot_enamel_01`, `wooden_spoon`; `dark_wood`, aCG `Concrete048`.

### sushi-bar: Conveyor-belt sushi

- **Analog:** Kaiten-zushi in Midtown or Fort Lee. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Kaiten-zushi.jpg) [2](<https://commons.wikimedia.org/wiki/File:Osaka_kaiten_sushi_in_Namba_(15487215222).jpg>) [3](https://commons.wikimedia.org/wiki/File:Conveyor_belt_sushi_at_Mashiro_Sushi.jpg)
- **Traits:** Plan 7 by 14, belt loop 24 long, 0.2 wide at 0.9 high, counter 0.4 deep. Ceiling 3. Floor gray tile, walls white and wood slat. Light 4000 LED flush plus warm pendants over the belt. Colored plates by price, tea tap, sauce bottles, towel boxes. Price-color legend, specials card.
- **Assets:** `bar_chair_round_01`, `wooden_bowl_02`, `mounted_fluorescent_lights`, `tea_set_01`; `floor_tiles_06`, aCG `Wood095`.

### bistro: French bistro

- **Analog:** SoHo or West Village brasserie. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Brasserie_Lipp,_151_boulevard_Saint-Germain,_Paris_6e.jpg) [2](<https://commons.wikimedia.org/wiki/File:Bistro_Remedios_Interior,_May_2025_(1).jpg>)
- **Traits:** Plan 7 by 15, zinc bar 6 long, banquette along one wall under mirrors. Ceiling 3.8 pressed tin. Floor black-and-white hexagon tile, walls oxblood and cream wainscot. Light 2400 globe sconces. Bentwood chairs, marble-top tables 0.6, chalkboard specials, linen. Gold window lettering, awning.
- **Assets:** `WoodenChair_01`, `standing_chalkboard_01`, `wine_bottles_01`, `ornate_mirror_01`; `checkered_pavement_tiles`, aCG `Marble012`.

### lune: Tasting room

- **Analog:** Chef's counter tasting room, Greenwich Village. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Thana_fine_dining_interior_dining.png) [2](https://commons.wikimedia.org/wiki/File:Thana_fine_dining_interior_-_open_kitchen.jpg)
- **Traits:** Plan 6 by 10, 12-seat counter 0.9 high wrapping an open kitchen. Ceiling 3.2. Floor honed concrete or oak, walls plaster in warm gray. Light 2400 spots on each place setting, dim ambient. Ceramic plates, linen napkins, one flower. No menu board; a small door plaque.
- **Assets:** `ceramic_vase_01`, `desk_lamp_arm_01`, `wooden_stool_01`, `brass_pan_01`; `white_plaster_02`, aCG `Concrete034`, `WoodFloor070`.

### salon: Blowout bar

- **Analog:** Flatiron blow-dry bar (Drybar style). **Refs:** [1](https://commons.wikimedia.org/wiki/File:Hair_Salon_Stations.jpg) [2](<https://commons.wikimedia.org/wiki/File:Inside_the_Hair_Salon_(5577833869).jpg>) [3](https://commons.wikimedia.org/wiki/File:Hair_salon_-_Arlington,_MA.jpg)
- **Traits:** Plan 5 by 12, six chairs facing mirrors with 1.2 tall LED-backed glass. Ceiling 3. Floor gray tile, walls pale yellow and white. Light 4000 shadowless plus ring lights. Dryers on hooks, round brushes, towel stacks, product shelf. Wall price menu, "blowouts" in script.
- **Assets:** `BarberShopChair_01`, `ornate_mirror_01`, `Shelf_01`, `wall_clock`; `floor_tiles_08`, aCG `PaintedPlaster017`.

### video-store: Video store

- **Analog:** Last independent NYC video store (Kim's, Scarecrow style). **Refs:** [1](https://commons.wikimedia.org/wiki/File:Scarecrow_Video_movie_rental_store_interior.jpg) [2](https://commons.wikimedia.org/wiki/File:Rogers_Video_store_interior.jpg) [3](https://commons.wikimedia.org/wiki/File:In_the_video_rental_store,_Maple_Street,_New_Orleans,_October_1988.jpg)
- **Traits:** Plan 6 by 14, shelves 1.8 high with spines facing out, wall-hung covers above. Ceiling 2.8 painted black. Floor stained carpet, walls film posters. Light 4000 fluorescent, black-light poster. Staff-picks table, checkout desk, cases in plastic. Hand-lettered genre dividers.
- **Assets:** `Shelf_01`, `steel_frame_shelves_02`, `Television_01`, `CashRegister_01`; `dirty_carpet`, aCG `Carpet004`.

### farm: Farm

- **Analog:** Hudson Valley or South Jersey farm stand. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Springdalefarms.JPG) [2](https://commons.wikimedia.org/wiki/File:Highland_Park_Farmer's_market_August_5.jpg) [3](https://commons.wikimedia.org/wiki/File:Lapsley_Farm_Stand.jpg)
- **Traits:** Plan 30 by 40 yard, stand 3 by 5 under a 2.5 high roof. Gravel yard, painted barn red, split-rail fence 1.2. Light 5600 sun, low golden hour. Crates of corn and tomatoes, scale, honor box, tractor. Chalkboard prices, hand-painted "Fresh Eggs".
- **Assets:** `wooden_crate_01`, `wicker_basket_01`, `food_apple_01`, `watering_can_metal_01`, `hand_truck`; `gravel_ground_01`, aCG `Grass004`, `Planks021`.

### forest: Forest trail

- **Analog:** Appalachian Trail through northern New Jersey. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Appalachian_National_Scenic_Trail_(Vermont)_(04d564e3-b8d5-4940-9fa3-a063b7234a83).jpg>) [2](https://commons.wikimedia.org/wiki/File:Appalachian_Cove_forest_on_Baxter_Creek_Trail_in_Great_Smoky_Mountains_National_Park.jpg)
- **Traits:** Trail 0.6 wide, canopy 18 high, oaks and hemlocks, rock outcrops. Dirt with roots and leaves. Light 5600 filtered with shafts and 1000 m fog. White 5 by 15 cm paint blazes on trees, wooden bridge, boulder steps. Trailhead map signboard.
- **Assets:** `pine_tree_01`, `tree_stump_01`, `rock_moss_set_01`, `fern_02`, `bark_debris_01`; `forest_floor`, `forest_leaves_02`, aCG `Bark012`.

### yacht: Yacht party

- **Analog:** Chartered yacht on the Hudson. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Luxury_Motor_Yacht_Sequel_P_(5967930378).jpg>) [2](https://commons.wikimedia.org/wiki/File:Interior_design_of_39M_motor_yacht,_designed_by_Guido_de_Groot.jpg)
- **Traits:** Plan 8 by 25 deck, beam 7. Teak deck planks 0.05 wide, rail 1.0, interior headroom 2.2. Cream sofa lounge, glass bar. Light 3000 LEDs under rail, city skyline at dusk. Ice buckets, bolster pillows, speaker, deck lights. Boat name on stern.
- **Assets:** `lifebuoy`, `sofa_02`, `ocean_buoy`, `throw_pillows_01`; `wood_floor_deck`, aCG `Wood066`.

### garden: Community garden

- **Analog:** Lower East Side or Astoria community garden. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Oasis_Community_Garden_in_New_York_City_01.jpg) [2](https://commons.wikimedia.org/wiki/File:Two_Coves_Community_Garden,_Astoria,_New_York,_2025.jpg) [3](https://commons.wikimedia.org/wiki/File:Moore_Jackson_Community_Garden,_Woodside,_New_York,_2025.jpg)
- **Traits:** Plan 20 by 30 lot between two brick walls. Raised beds 1.2 by 2.4, chain-link fence 2.0, compost bins. Mulch and grass paths. Light 5600 filtered through a fruit tree. Rain barrels, tomato cages, string lights, painted mural on the party wall. "Garden hours" board.
- **Assets:** `planter_box_01`, `modular_chainlink_fence`, `garden_hose_wall_mounted_01`, `watering_can_metal_01`, `seeding_tray_01`; `wood_chips`, aCG `Grass001`, `Bricks097`.

### back-room: Speakeasy

- **Analog:** East Village phone-booth-entry bar. **Refs:** [1](https://commons.wikimedia.org/wiki/File:The_Mind_Palace_Bar_Interior.jpg) [2](https://commons.wikimedia.org/wiki/File:Bourne_and_Hollingsworth,_Fitzrovia,_W1.jpg)
- **Traits:** Plan 4 by 9, entered through a phone booth or fridge door. Ceiling 2.6 with exposed brick. Tile floor, brick and paneled walls. Light 2200 bare bulbs, almost black, candles on tables. Leather booths, taxidermy, bottle shelves, a rotary phone. No sign outside, a reservation chalkboard inside.
- **Assets:** `vintage_telephone_wall_clock`, `bar_chair_round_01`, `Shelf_01`, `wooden_barrels_01`; `brick_wall_003`, aCG `Bricks097`, `Leather014`.

### wine-bar: Wine bar

- **Analog:** West Village wine bar. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Parkside_Wine_Bar_-_November_2023_-_Sarah_Stierch_06.jpg) [2](https://commons.wikimedia.org/wiki/File:Luisa's_Restaurant_Wine_Bar_Since_1959_-_March_2023_-_Sarah_Stierch_01.jpg)
- **Traits:** Plan 5 by 12, 5 long bar, wall racks floor to ceiling. Ceiling 3.4. Floor black-and-white tile, walls whitewashed brick. Light 2400 glass globe pendants. Stemware hung above the bar, cheese board, bottle rows. Chalkboard by-the-glass list.
- **Assets:** `wine_bottles_01`, `wine_barrel_01`, `CheeseBox_01`, `bar_chair_round_01`; `whitewashed_brick`, aCG `Tiles052`.

### drive-in: Drive-in

- **Analog:** Jersey or upstate drive-in with a single screen. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Drive-In_Movie_Theater_Screen.jpg) [2](https://commons.wikimedia.org/wiki/File:Lakewood_Drive-In_Theater,_Lakewood,_California.jpg) [3](<https://commons.wikimedia.org/wiki/File:Midway_drive-in_movie_theater_screen,_Sterling,_IL_(8233330033).jpg>)
- **Traits:** Screen 20 wide by 10 high, lot 80 by 100 in raked rows. Gravel ramps, concession block 8 by 12. Light 6500 dusk, projector beam from a booth in the center. Car slots 2.5 wide, speaker posts, marquee with letters. Neon snack-bar sign.
- **Assets:** `projector_screen`, `street_lamp_02`, `filmstrip_projector_8mm`, `flood_lights`; aCG `Gravel023`, `Asphalt031`.

### boardwalk-arcade: Boardwalk arcade

- **Analog:** Seaside Heights or Asbury Park arcade. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Pizza_Boardwalk,_Seaside_Heights,_New_Jersey_LCCN2017711836.tif) [2](https://commons.wikimedia.org/wiki/File:Thrasher's_French_Fries_sign,_Boardwalk,_Seaside_Park,_New_Jersey_LCCN2017712287.tif) [3](<https://commons.wikimedia.org/wiki/File:Barnacle_Bill's_Miniature_Golf_(Ortley_Beach,_New_Jersey)_P002.jpg>)
- **Traits:** Plan 8 by 25 open front, boardwalk planks 0.14 wide running across. Ceiling 3.5 dark. Carpet patterned dark. Light flashing bulbs and cabinet glow. Skee-ball lanes 0.5 by 3.2, claw machines, prize counter, change machine. Neon "ARCADE", token-price signs.
- **Assets:** `modular_wooden_pier`, `CashRegister_01`, `street_lamp_02`; `weathered_planks`, aCG `Carpet006`.

### surf-shack: Surf shack

- **Analog:** Ron Jon or Long Beach Island surf shop. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Ron_Jon_Surf_Shop,_Ship_Bottom,_NJ,_Dec._2024.jpg) [2](https://commons.wikimedia.org/wiki/File:Cocoa_Beach_Florida_December_1991_-_Ron_Jon_Surf_Shop_01.jpg)
- **Traits:** Plan 6 by 10, board racks 2.4 high, wetsuit wall. Ceiling 3 with fishnet. Plank floor, corrugated tin and photo-covered walls. Light 4000 fluorescent plus 2700 string lights, sunlit door. Wax bins, flip-flops, rash guards, stickers on everything. Hand-painted rate boards, "no bare feet" sign.
- **Assets:** `lifebuoy`, `lambis_shell`, `wooden_crate_02`, `ocean_buoy`; `weathered_planks`, `corrugated_iron`.

### pottery: Paint-your-own pottery

- **Analog:** Brooklyn paint-your-own studio. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Okopod_-_Pottery_Studio.jpg) [2](<https://commons.wikimedia.org/wiki/File:Ceramics_studio,_Epworth_Studios,_Liskeard,_Cornwall_-_September_2026_(1).jpg>)
- **Traits:** Plan 6 by 10, bisque on open shelves, four painting tables 0.9 by 1.8. Ceiling 3. Floor sealed concrete, walls white with shelves. Light 3500 bright. Brush cups, paint swatch boards, kiln in the back, drip-trays. Price per piece board.
- **Assets:** `ceramic_vase_02`, `planter_pot_clay`, `painted_wooden_shelves`, `wooden_stool_02`; aCG `Concrete016`, `Plaster004`.

### gallery: Art gallery

- **Analog:** West Chelsea white-cube gallery. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Interior_of_Christchurch_Art_Gallery,_New_Zealand_02.jpg) [2](https://commons.wikimedia.org/wiki/File:Interior_of_Christchurch_Art_Gallery,_New_Zealand_01.jpg)
- **Traits:** Plan 8 by 20, ceiling 5 with skylight or track. Sealed concrete or bleached oak floor, walls matte white paint. Light 3000 track spots with wall wash. Plinths 1.0, benches, one desk with a laptop. Small vinyl wall text.
- **Assets:** `marble_bust_01`, `fancy_picture_frame_01`, `modern_coffee_table_01`, `bronze_ray_statue`; aCG `Concrete048`, `PaintedPlaster001`.

### patisserie: Patisserie

- **Analog:** Upper East Side French bakery. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Croissant_D'Or_Patisserie_-_Pastry_case_-_New_Orleans_2019.jpg) [2](https://commons.wikimedia.org/wiki/File:MaplePatisserieCaseNOLANew.JPG)
- **Traits:** Plan 5 by 9, 4 long glass case 1.2 tall with pastel macarons. Ceiling 3.2. Floor hex tile, walls cream and gold. Light 3000 warm case lights. Cake stands, ribbon boxes, brass rails. Script window lettering.
- **Assets:** `croissant`, `strawberry_chocolate_cake`, `CashRegister_01`, `brass_vase_03`, `tea_set_01`; aCG `Marble014`, `Tiles078`.

### florist: Florist

- **Analog:** Manhattan flower shop with a walk-in cooler. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Interior_of_Hanaichi_Flower_Shop.jpg) [2](https://commons.wikimedia.org/wiki/File:WFM_Bayhill_Flower_Shop.jpg)
- **Traits:** Plan 4 by 8, buckets on the floor, cooler with glass doors at the back. Ceiling 3. Floor wet concrete, walls whitewashed. Light 4000 plus window daylight. Wrapping counter with paper rolls, ribbon, vases. Chalkboard price list.
- **Assets:** `ceramic_vase_03`, `potted_plant_01`, `wooden_bucket_01`, `planter_pot_clay`, `flower_gazania`; aCG `Concrete016`.

### bookshop: Bookshop

- **Analog:** Brooklyn independent shop in the Greenlight mold. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Greenlight_Bookstore_interior_2026.jpg) [2](https://commons.wikimedia.org/wiki/File:Books_&_Books,_independent_bookstore_in_Coral_Gables,_FL_01.jpg)
- **Traits:** Plan 6 by 14, front table island, shelf walls 2.1 high, aisles 1.0. Ceiling 3.2, deep green paint. Floor wide-plank oak. Light 2800 pendants plus storefront daylight. Staff-pick shelf-talkers in marker, rolling ladder, reading armchair, shop cat, totes. Window display, event poster, "Open" sign.
- **Assets:** `wooden_bookshelf_worn`, `book_encyclopedia_set_01`, `decorative_book_set_01`, `wooden_ladder`, `ArmChair_01`; `wood_floor`, aCG `Wood049`.

### hotel-rooftop: Hotel rooftop

- **Analog:** Midtown or Williamsburg hotel pool deck. Photos are New Orleans and Greenville pools plus a New York rooftop. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Poinsett_Hotel_-_Rooftop_swimming_pool.jpg) [2](https://commons.wikimedia.org/wiki/File:Le_Pavillon_Hotel,_New_Orleans_rooftop_pool.jpg) [3](<https://commons.wikimedia.org/wiki/File:Rooftop_bars_are_awesome_(New_York)_(27976295655).jpg>)
- **Traits:** Plan 12 by 25, pool 4 by 12 and 1.2 deep, glass rail 1.1, pergola bar at 2.7. Teak deck, pale-blue pool tile, brick parapet. Light 5600 day, 2400 festoon strings at dusk, 4000 underwater glow. White loungers, cabanas, towel stacks, potted palms, fire table. Script hotel name on the bar, "no diving" sign.
- **Assets:** `outdoor_table_chair_set_01`, `planter_box_03`, `potted_plant_01`, `lifebuoy`; `wood_floor_deck`, aCG `Tiles132A`.

### espresso-lab: Third-wave coffee

- **Analog:** Williamsburg or Lower East Side specialty roaster. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Rumour_Espresso_Bar,_Armagh_-_geograph.org.uk_-_4035305.jpg) [2](https://commons.wikimedia.org/wiki/File:Pellegrini's_Espresso_Bar_Malaspina_Memorial.JPG)
- **Traits:** Plan 5 by 10, 4 m bar with a three-group machine at 1.1. Ceiling 3.2, exposed ducts painted white. Terrazzo floor, white subway tile, plywood shelves. Light 3000 globe pendants over the bar plus daylight. Retail bags, scales, gooseneck kettles, grinders, pastry case, laptop workers. Slate menu in grams, a QR code.
- **Assets:** `CoffeeCart_01`, `vintage_electric_kettle`, `metal_stool_03`, `hanging_industrial_lamp`, `wooden_cutting_board`; `terrazzo_tiles`, aCG `Tiles036`, `Wood095`.

### thrift-temple: Thrift store

- **Analog:** Buffalo Exchange on Bedford, or a Goodwill in New Jersey. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Clothing_racks_in_second_hand_shop,_Prague.jpg) [2](https://commons.wikimedia.org/wiki/File:Inside_the_second_hand_shop,_clothing_racks.jpg) [3](https://commons.wikimedia.org/wiki/File:Knick_knacks_in_Dutch_thrift_store.jpg)
- **Traits:** Plan 15 by 25, round and straight racks at 1.5 in color-sorted rows, aisles 1.2. Ceiling 2.7 stained drop tiles. Scuffed beige linoleum, cream walls with sale-color stripes. Light 4200 fluorescent, slightly green. Shoe wall, furniture row, housewares shelves, dressing-room curtains, size dividers. Colored-tag sale board, "no returns" sign.
- **Assets:** `worn_metal_rack`, `steel_frame_shelves_01`, `vintage_suitcase`, `Sofa_01`, `vintage_cabinet_01`; `ceiling_interior`, aCG `Tiles141`.

### tiki-bar: Tiki bar

- **Analog:** Smuggler's Cove or Trader Vic's style, built in a Manhattan basement. Photos are from other cities. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Smuggler's_Cove_bar.jpg) [2](https://commons.wikimedia.org/wiki/File:Trader_vics_london.JPG) [3](https://commons.wikimedia.org/wiki/File:DLH-TraderSamEnchantedTikiBar.jpg)
- **Traits:** Plan 6 by 12, 5 m bar clad in bamboo and rattan. Ceiling 2.4 under thatch and fishnet. Dark stained plank floor, bamboo and tapa-cloth walls. Light 2200 red and amber, glass-float lanterns, nearly dark. Carved masks, blowfish lamps, mugs on shelves, peacock chairs. Carved bar sign, menu on bamboo.
- **Assets:** `wicker_basket_01`, `Barrel_01`, `brass_goblets`, `wooden_lantern_01`, `ocean_buoy`; `bamboo_wall`, `thatch_roof_angled`, aCG `Wicker007A`.

### vinyl-vault: Record store

- **Analog:** East Village or Greenpoint record shop. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Used_Record_Shop,_New_Orleans,_May_2012.jpg) [2](https://commons.wikimedia.org/wiki/File:Sonic_Boom_record_store_interior,_Toronto_2026.jpg) [3](https://commons.wikimedia.org/wiki/File:Record_store_day_2014.JPG)
- **Traits:** Plan 5 by 12, crate bins 0.9 high holding 0.31 square sleeves, wall racks to 2.2. Ceiling 2.8 painted black. Worn dark linoleum, flyer-covered walls. Light 3500 track spots on wall displays. Listening turntable with headphones, staff picks, price stickers, dust. Hand-lettered genre dividers, "no bags" sign.
- **Assets:** `Shelf_01`, `boombox`, `wooden_crate_02`, `cassette_player`, `Television_01`; aCG `Wood066`, `Carpet004`.

### jazz-club: Jazz club

- **Analog:** Greenwich Village basement clubs such as the 55 Bar. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Arun_Luthra_55_Bar_New_York_City_2017.jpg) [2](https://commons.wikimedia.org/wiki/File:Ulikhanyan_Jazz_Club_%E2%80%93_interior_and_stage.jpg)
- **Traits:** Plan 6 by 14, stage 3 by 2 raised 0.3 against the back wall. Ceiling 2.7 black with exposed pipe. Scuffed wood floor, brick walls with photos. Light 2200 amber stage spots and candles, nothing over 3000. Round 0.6 tables, bentwood chairs, upright piano, bass, drum kit. Handwritten set-times board, cover-charge sign.
- **Assets:** `round_wooden_table_01`, `bar_chair_round_01`, `Chandelier_03`, `vintage_radio_transceiver`; `brick_wall_13`, `old_wood_floor`.

### dealership: Car dealership

- **Analog:** Route 17 or Brooklyn auto-row showroom. Photos are older or Asian showrooms. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Fordthorne_Showroom.jpg) [2](https://commons.wikimedia.org/wiki/File:HK_Wan_Chai_56_Gloucester_Road_BEA_Harbour_View_Centre_shop_Jaguar_showroom_interior_white_car_Nov-2012.JPG)
- **Traits:** Plan 15 by 30 glass-fronted, cars 4.7 by 1.9 spaced 2.5 apart. Ceiling 5 with white baffles. Polished porcelain tile floor, white walls with one brand-color wall. Light 4500 LED troffers plus a spot rail. Sales desks, plastic chairs, key cabinet, balloons, banners, coffee station. Price stickers in windows, brand logo.
- **Assets:** `metal_office_desk`, `Television_01`, `plastic_monobloc_chair_01`, `Camera_01`; aCG `Tiles107`, `Concrete048`.

### zoo: Zoo

- **Analog:** Bronx Zoo. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Stavenn_Bronx_Zoo_00.jpg) [2](https://commons.wikimedia.org/wiki/File:Bronx_Zoo_Asia_Gate_entrance_August_2026.jpg) [3](https://commons.wikimedia.org/wiki/File:Path,_Dublin_Zoo_-_geograph.org.uk_-_3799978.jpg)
- **Traits:** Paths 3.5 wide looping past exhibits, moats 3 deep, fence 2.4, glass viewing windows 3 by 6. Open sky. Asphalt and paver paths, rockwork enclosures. Light 5600 with deep tree shade. Benches, trash cans, food kiosks, strollers, map posts. Brown-and-cream fact signs, directional arrows.
- **Assets:** `modular_chainlink_fence`, `painted_wooden_bench`, `metal_trash_can`, `coast_rocks_01`, `shrub_02`; aCG `Asphalt031`, `Grass005`.

### music-studio: Recording loft

- **Analog:** Bushwick loft studio. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Recording-studio_control-room.jpg) [2](https://commons.wikimedia.org/wiki/File:Rock_Factory_Recording_Studio_control_room.jpg) [3](https://commons.wikimedia.org/wiki/File:FAME_Recording_Studios_-_Studio_A_control_room_with_board.jpg)
- **Traits:** Control room 5 by 6 with a 2.4 wide console desk, live room 6 by 8 behind double glass. Ceiling 3.4 with fabric panels. Wood floor under rugs, diffuser and foam walls. Light 2700 lamps, a red recording light over the door. Monitors at ear height 1.2, amp stacks, cable snakes, mic stands, guitar wall. Gear labeled in tape.
- **Assets:** `desk_lamp_arm_01`, `Ukulele_01`, `vintage_radio_transceiver`, `mid_century_lounge_chair`, `boombox`; aCG `Carpet012`, `WoodFloor051`.

### paintball: Paintball

- **Analog:** Outdoor speedball field in New Jersey. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Paintball_Graveyard.jpg) [2](https://commons.wikimedia.org/wiki/File:Inflatable_paintball_bunkers.jpg)
- **Traits:** Field 30 by 50, inflatable bunkers 1.2 to 1.8 in mirrored rows, netting 5 high all round. Sand or short grass ground, tire and barrel obstacles. Light 6500 sun. Air-fill station, goggle bins, gear racks, staging benches. Rules board, team-color flags, splatter on everything.
- **Assets:** `old_tyre`, `wooden_crate_01`, `wooden_barrels_01`, `plastic_crate_02`, `modular_chainlink_fence`; `playground_sand`, aCG `Grass008`.

### market: Supply store

- **Analog:** Queens or Brooklyn bodega. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Upstate_bodega_in_Downtown_Troy.jpg) [2](https://commons.wikimedia.org/wiki/File:Mexican_corner_store_in_Schenectady,_New_York.jpg) [3](https://commons.wikimedia.org/wiki/File:Grocery_Store_Aisle,_vermont.jpg)
- **Traits:** Plan 5 by 15, aisles 0.9, deli counter at the back. Ceiling 2.7 drop tiles. Scuffed VCT floor, yellow-painted walls. Light 4500 fluorescents plus a 6000 cooler wall. Packed shelves, lotto display, cat on the counter, coffee station, newspaper rack, no real brand names. "Deli Grocery" awning, sandwich board, grade card.
- **Assets:** `steel_frame_shelves_03`, `CashRegister_01`, `cardboard_box_01`, `plastic_crate_03`, `long_life_food`; aCG `Tiles141`.

### orbit: Space bar and arcade

- **Analog:** Barcade-style arcade bar in Brooklyn or Jersey City with a space theme. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Haynes_Retro_Arcade_(36778191971).png>) [2](https://commons.wikimedia.org/wiki/File:Visible_Pinball_III_-_Pacific_Pinball_Museum.jpg)
- **Traits:** Plan 8 by 16, bar on one side, cabinets 0.7 by 0.8 by 1.8 on the other. Ceiling 3 black with pinhole stars. Space-print carpet, navy walls. Light 6500 blue and violet LED strips, cabinet glow, a ringed-planet neon. Pinball, chrome stools, rocket props. Neon planet signs, coin-price board.
- **Assets:** `vintage_spacecraft_instrument`, `moon_rock_01`, `gaming_console`, `Television_01`, `bar_chair_round_01`; `moon_01`, aCG `Carpet006`.

### laser-tag: Laser tag

- **Analog:** Indoor laser tag arena. Photos are from a convention. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Star_Wars_Celebration_V_-_laser_tag_arena_(4940404173).jpg>) [2](<https://commons.wikimedia.org/wiki/File:Star_Wars_Celebration_V_-_laser_tag_battle_arena_(4944263670).jpg>)
- **Traits:** Arena 20 by 30 with a two-level ramp. Ceiling 6 painted black. Black rubber floor, UV-reactive murals. Light 365 nm blacklight, fog, colored LED strips, glowing targets. Barriers 1.4 high, vest racks, briefing bench. Score screens, safety rules sign.
- **Assets:** `concrete_road_barrier`, `plastic_crate_01`, `flood_lights`, `Television_01`; `concrete_floor_painted`, aCG `Rubber001`.

### green-haze: Dispensary (18+)

- **Analog:** Licensed New York dispensary. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Interior_of_a_cannibis_dispensary_in_Queen_Creek,_Arizona.jpg)
- **Traits:** Plan 6 by 12 with an ID vestibule, check-in desk, 1.07 counters. Ceiling 3 white. Polished concrete floor, warm white and wood-slat walls. Light 3500 LED with accent glow. Locked glass cases, jars, menu screens, plants, budtender stations. Required warning signs and age placard. Behind `ADULT_OK`.
- **Assets:** `potted_plant_02`, `CashRegister_01`, `wooden_display_shelves_01`, `Television_01`; aCG `Concrete048`, `Wood096`.

### piercing: Tattoo and piercing

- **Analog:** Lower East Side tattoo and piercing studio. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Medusa_Shop_Tattoo_Parlour_-_Ceiling.jpg) [2](https://commons.wikimedia.org/wiki/File:Zoe_in_Tattoo_Parlor_Magazine_Street_New_Orleans.jpg)
- **Traits:** Plan 5 by 12, three stations with client beds and stools. Ceiling 2.8 black. Checker linoleum floor, dark red walls covered in framed flash art. Light 5000 task lamps over stations, red glow elsewhere. Jewelry cases, sterilizer, plastic-wrapped gear, portfolio binders. Neon "Open", price and age notices.
- **Assets:** `BarberShopChair_01`, `ornate_mirror_01`, `fancy_picture_frame_02`, `vintage_cabinet_01`; aCG `Tiles052`, `Leather026`.

### museum: Little Manila museum

- **Analog:** Filipino American heritage museum in Woodside. One photo is the Escolta hall in Manila. **Refs:** [1](https://commons.wikimedia.org/wiki/File:09248jfEscolta_Museum_Exhibit_Hall_Edificio_Calvo_Binondo,_Manilafvf_37.jpg) [2](https://commons.wikimedia.org/wiki/File:Museum_of_Chinese_in_America_New_York_July_2013_001.jpg) [3](<https://commons.wikimedia.org/wiki/File:Michigan_History_Museum_July_2018_23_(Union_Hall).jpg>)
- **Traits:** Hall 10 by 16, 3 wide wall bays, vitrines 1.0. Ceiling 4, black grid. Oak floor, off-white walls with one Philippine-blue accent. Light 3000 track plus case LEDs. Barong, banig mats, sungka board, jeepney model, capiz lamps. Bilingual wall text at 1.5, donor wall.
- **Assets:** `sungka_board`, `carved_wooden_plate`, `brass_diya_lantern`, `wooden_display_shelves_01`, `standing_picture_frame_01`; `wood_floor`, aCG `PaintedPlaster017`.

### skate-diner: Roller-skate diner

- **Analog:** A Jersey diner crossed with a rink. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Interior_of_Lafayette_Coney_Island,_Detroit.jpg) [2](https://commons.wikimedia.org/wiki/File:Salem_Oak_Diner_Interior_01.jpg) [3](https://commons.wikimedia.org/wiki/File:Belle's_Diner,_French_Market_Place,_New_Orleans,_24_May_2016_-_Counter_stools.jpg)
- **Traits:** Plan 8 by 18, 12 m counter with 12 stools (seat 0.65), booths along the windows. Ceiling 3 stainless panels. Black-white checker floor, red and chrome walls. Light 3000 neon tube plus pendants. Jukebox, milkshake mixers, pie case, skates on hooks. Menu board, specials sign.
- **Assets:** `bar_chair_round_01`, `CashRegister_01`, `boombox`, `wall_clock`, `hamburger_buns`; `checkered_pavement_tiles`, `leather_red_02`.

### apartment: Player apartment

- **Analog:** Prewar one-bedroom in Brooklyn or Queens. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Folding_wall_in_an_apartment_in_New_York_City_2018.jpg) [2](<https://commons.wikimedia.org/wiki/File:Brooklyn_Heights_-_Bookshelves_at_My_Apartment_(4605536002).jpg>) [3](https://commons.wikimedia.org/wiki/File:Studio_apartment_in_Finland.jpg)
- **Traits:** Living room 3.6 by 5, galley kitchen 2 by 3, bedroom 3 by 3.5. Ceiling 2.7 with crown molding. Herringbone oak floor, plaster walls, radiator under the window, fire escape outside. Light 2700 lamps plus daylight. Sofa, rug, books, window AC, string lights. Mailbox labels, intercom.
- **Assets:** `Sofa_01`, `CoffeeTable_01`, `Television_01`, `modular_fire_escape`, `exterior_aircon_unit`, `throw_pillows_01`; `herringbone_parquet`, `beige_wall_001`.

### aquarium: Aquarium

- **Analog:** New York Aquarium on Coney Island. Photos are other aquariums. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Aquarium_Tunnels,_Kelly_Tarlton_Aquarium.jpg) [2](https://commons.wikimedia.org/wiki/File:Two_Oceans_Aquarium_-_shark_tunnel.jpg)
- **Traits:** Tunnel 2.5 wide and 2.5 high under a 6 by 4 tank, wall tanks with 3 by 2 acrylic windows. Ceiling black. Dark rubber floor, dark graphic walls. Light 7000 blue from tanks only, caustics on the floor. Rails, benches, fish-ID screens. Species plaques, "no flash" sign.
- **Assets:** `lambis_shell`, `coast_rocks_02`, `bronze_shark_statue`, `metal_stool_02`; aCG `Concrete030`, `Rubber002`.

### ice-rink: Ice rink

- **Analog:** Wollman Rink, Central Park, with skyline. One photo is a Russian indoor rink. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Central_Park_Wollman_Rink.jpg) [2](https://commons.wikimedia.org/wiki/File:Wollman_Rink_in_Central_Park_by_night.jpg) [3](https://commons.wikimedia.org/wiki/File:Elektrostal._Indoor_practice_ice_rink_named_after_A.Ionov._img-01.jpg)
- **Traits:** Rink 61 by 26, boards 1.07 with glass above, open sky. Ice white-blue with scrapes and shavings, rubber mats on the deck. Light 5600 day, 4000 floods at night. Skate-rental counter, benches, cocoa stand, Zamboni door. Rink rules and hours sign.
- **Assets:** `flood_lights`, `painted_wooden_bench`, `street_lamp_01`, `metal_trash_can`; aCG `Ice001`, `Rubber004`.

### gridiron: Football field

- **Analog:** High school or college field in New Jersey. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Fitton_Field,_Holy_Cross_football_stadium,_Worcester_MA.jpg) [2](https://commons.wikimedia.org/wiki/File:Sun_Devil_Stadium_in_Tempe_Arizona.jpg)
- **Traits:** Field 109.7 by 48.8 with 9.1 end zones, lines every 4.57, goalpost crossbar 3.05 high and 5.6 wide. Turf with a running track around it. Light 5600 day, 4000 floods 25 high at night. Aluminum bleachers, team benches, scoreboard, press box. Team banners, yard numbers.
- **Assets:** `american_football`, `flood_lights`, `dirty_football`; `running_track`, aCG `Grass004`.

### driving-range: Driving range

- **Analog:** Chelsea Piers or a Jersey range. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Sky_Range_elevated_golf_driving_range.jpg) [2](https://commons.wikimedia.org/wiki/File:Driving_range_at_Rockwood_Golf_Park.jpg)
- **Traits:** Bays 3 wide, range 200 long, nets 30 high on poles. Mats and turf, flags at 50, 100 and 150. Light 5600 day, floods at night. Ball dispensers, club racks, benches, ball pyramids. Yardage signs, rate board.
- **Assets:** `metal_trash_can`, `plastic_crate_01`, `flood_lights`, `wooden_bucket_01`; aCG `Grass005`, `Rubber003`.

### mermaid-cove: Mermaid cove

- **Analog:** Blue Grotto sea cave, fantasy tuned. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Blue_Grotto_Capri_Inside.jpg) [2](https://commons.wikimedia.org/wiki/File:Blue_Grotto_IMG_0217.JPG)
- **Traits:** Cave 20 wide and 8 high, a 3 wide arch to the sea. Wet rock walls, sand and shallow-water floor. Light turquoise 6500 from below with caustics, pink pearl glow. Shells, nets, pearls, stalactites, a throne. No signs, only carved glyphs.
- **Assets:** `coast_rocks_03`, `lambis_shell`, `treasure_chest`, `rock_moss_set_01`; `coral_fort_wall_01`, `low_tide_rocks`.

### open-water: Seaside swim

- **Analog:** Asbury Park or Stone Harbor beach. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Beaches_on_the_New_Jersey_shore_in_Stone_Harbor,_New_Jersey.tif) [2](https://commons.wikimedia.org/wiki/File:On_a_beach,_Asbury_Park,_New_Jersey.jpg) [3](https://commons.wikimedia.org/wiki/File:Asbury_Park_July_10_Early_Morning_14.jpg)
- **Traits:** Beach 60 wide, dunes 3 high behind snow fence, surf zone with foam and a sandbar. Open sky. Wet and dry sand, shell wrack, wood-plank beach entry. Light 6500 sun with glare off the water. Lifeguard stand 3 high, flags, umbrellas, towels, buoys. Beach-tag, rip-current and rules signs.
- **Assets:** `lifebuoy`, `ocean_buoy`, `coast_rocks_01`, `life_jacket`; `coast_sand_01`, `damp_sand`.

### reef-dive: Reef dive

- **Analog:** Tropical coral reef. Photos are soft-coral close-ups. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Soft_coral_at_Sickle_Reef_PA240088.jpg) [2](https://commons.wikimedia.org/wiki/File:Sunburst_soft_coral_at_Sickle_Reef_PA240081.jpg)
- **Traits:** Depth 10, reef 30 wide, coral heads 1 to 2 high. Surface visible as a bright ceiling at 10. Sand and rock floor, coral and sponge walls. Light 5600 blue shafts through 40 m visibility fog. Fish schools, rope, buoy line, anchor. A dive flag and a depth marker only.
- **Assets:** `lambis_shell`, `coast_rocks_05`, `ocean_buoy`; `coral_ground_02`, `coast_sand_02`.

### courtside: Tennis club

- **Analog:** Queens clay-court club. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Clay_Courts._The_Weald_Tennis_Club_-_geograph.org.uk_-_5126244.jpg) [2](https://commons.wikimedia.org/wiki/File:Tennis_courts_at_Scarborough_Sports_Club_-_geograph.org.uk_-_96389.jpg)
- **Traits:** Court 23.77 by 10.97 inside a 36.6 by 18.3 apron, net 0.914 center. Open sky. Red clay with 5 cm white lines, dark-green windscreen fence 3.6, clubhouse porch. Light 5600 sun, long shadows. Umpire chair 2.4, ball baskets, benches, drag brush, water cooler. Scoreboard flip cards, member rules sign.
- **Assets:** `modular_chainlink_fence`, `painted_wooden_bench`, `plastic_crate_02`; `red_sand`, `baseball_playground`.

### catwalk: Fashion runway

- **Analog:** New York Fashion Week runway. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Runway_show_in_New_York_1.jpg) [2](https://commons.wikimedia.org/wiki/File:Andres_Sarda_Miami_Fashion_Week_Runway_Show.jpg)
- **Traits:** Runway 2.5 by 25 raised 1.0, ceiling 6 black with truss. Glossy white floor, black drape or LED wall at the end. Light 5600 spots from the truss plus a 3200 backlight strip. Photographer pit 10 deep, front-row chairs with seating cards, tiered bleachers, rolling camera. Brand wall and sponsor step-and-repeat.
- **Assets:** `Camera_01`, `flood_lights`, `projector_screen`; aCG `Marble021`, `Concrete034`.

### marina: Marina

- **Analog:** Jersey Shore marina. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Boats_at_the_Victoria_Dock_Marina_-_geograph.org.uk_-_1794163.jpg) [2](https://commons.wikimedia.org/wiki/File:Boats_in_marina_at_Como,_looking_down_the_lake.jpg)
- **Traits:** Plan 120 by 60 with floating docks 1.0 wide and 0.5 above water, slips 3.7 by 12, pilings every 3. Open sky. Weathered decking and aluminum finger piers, pea-gravel lot behind. Light 6500 sun, sodium lamps on posts at night. Cleats, hoses, dock boxes, fenders, fuel pump, boats with canvas covers. Slip numbers, fuel-dock and no-wake signs.
- **Assets:** `modular_wooden_pier`, `ocean_buoy`, `lifebuoy`, `dutch_ship_medium`; `wood_floor_deck`, `weathered_planks`.

### gym: Gymnastics gym

- **Analog:** Club gymnastics hall. Photos are competition training halls. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Young_woman_in_sportswear_going_to_do_sports_training,_gymnastics,_indoors_gym.jpg) [2](<https://commons.wikimedia.org/wiki/File:European_Championships_2022-08-17_Junior_Men_Podium_training_Subdivision_3_(Norman_Seibert)_-_DSC_1251.jpg>)
- **Traits:** Hall 25 by 40, ceiling 8 with ducts, beam 1.25, bars 2.5. Spring floor 12 by 12 with carpet, white block walls. Light 4500 LED high bays. Chalk, foam pit, rings, mats. Banners and score sign.
- **Assets:** `plastic_crate_02`, `wall_clock`, `metal_stool_01`; `climbing_wall`, aCG `Rubber004`.

### skatepark: Skatepark

- **Analog:** Poured-concrete street and bowl park in a city lot. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Macon_Skatepark_Bowl.jpg) [2](https://commons.wikimedia.org/wiki/File:Skate_bowl_outside_Kenneli_DIY_in_Tampere_20250721_001.jpg)
- **Traits:** Plan 25 by 40, bowl 2 deep, quarter pipe 1.2, ledges 0.4, stair set of five. Open sky. Smooth gray concrete with black tire marks, steel pipe coping. Light 6500 sun, hard shadows, sodium floods at night. Hardware, rails, stickers, graffiti, benches, a boombox. "Skate at your own risk" sign.
- **Assets:** `concrete_road_barrier`, `spray_paint_bottles`, `metal_trash_can`, `boombox`; `concrete_floor_02`, aCG `Concrete046`.

### roller-rink: Roller rink

- **Analog:** Oaks Park style rink, Jersey equivalents. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Oaks_Park_Roller_Skating_Rink_(2019)_-_1.jpg>) [2](<https://commons.wikimedia.org/wiki/File:Oaks_Park_Roller_Skating_Rink_(2019)_-_3.jpg>)
- **Traits:** Floor 20 by 40 maple oval, rink wall 1.0 padded and carpeted, ceiling 6 black with trusses. Light disco ball and colored spots, 2700 at the snack bar. Skate rental counter, cubbies, benches, lockers, arcade corner. Carpet in loud geometric print. Rink rules board, skate-size chart, neon.
- **Assets:** `boombox`, `metal_stool_01`, `wooden_crate_01`, `CashRegister_01`; `wood_floor`, aCG `Carpet006`.

### galleria: Mall

- **Analog:** Paramus or Short Hills mall atrium. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Steeplegate_Mall_center_atrium_and_skylight.jpg) [2](<https://commons.wikimedia.org/wiki/File:Parks_Mall_at_Arlington_Atrium_(2024).jpg>)
- **Traits:** Atrium 12 high with skylight, concourse 8 wide, storefronts 6 each. Terrazzo floor, stone-clad pillars, glass balustrade 1.1. Light 4000 downlights plus daylight from above. Kiosks, planters, benches, escalators, a fountain. Backlit store signs, mall directory, "wet floor" cones.
- **Assets:** `potted_plant_01`, `modular_street_seating`, `metal_trash_can`, `WetFloorSign_01`; `terrazzo_tiles`, aCG `Terrazzo001`.

### dome: Domed stadium

- **Analog:** Houston Astrodome, a lamella-roof dome. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Interior_of_Kibbie_Dome,_University_of_Idaho,_circa_1970s_-_Moscow,_Idaho_(51594759816).jpg>) [2](https://commons.wikimedia.org/wiki/File:Cowboys_Stadium,_a_domed_stadium_with_a_retractable_roof_in_Arlington,_Texas_LCCN2013650777.tif)
- **Traits:** Roof 63 high, field 110 by 50, seat bowl in three tiers. Roof panels in gray lattice, seats in tiered colors, turf. Light 5000 metal halide banks plus skylight glow. Scoreboard, pennants, concourse stands. Section numbers and tier banners.
- **Assets:** `flood_lights`, `overhead_crane`, `american_football`; aCG `Concrete034`, `Grass004`.

### stadium: Baseball stadium

- **Analog:** Yankee Stadium, Bronx. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Yankee_Stadium_Bleacher_2009.jpg) [2](https://commons.wikimedia.org/wiki/File:Yankee-stadium-2023.jpg)
- **Traits:** Bases 27.4 apart, mound 18.4 from the plate, outfield fences 2.4. Open sky over a bowl of blue seats in three decks. Grass, infield dirt and a warning track. Light 5600 day, 4500 floods at night. Dugouts, bullpens, bleachers, scoreboard, foul poles. Frieze trim, section numbers, outfield ads without real brands.
- **Assets:** `baseball_01`, `baseball_bat`, `flood_lights`, `painted_wooden_bench`; `baseball_playground`, aCG `Grass005`.

### mini-golf: Mini golf

- **Analog:** Jersey Shore mini golf. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Barnacle_Bill's_Miniature_Golf_(Ortley_Beach,_New_Jersey)_P002.jpg>) [2](<https://commons.wikimedia.org/wiki/File:Miniature_Golf_Course,_Geneva-On-The-Lake_(54182002528).jpg>)
- **Traits:** 18 holes, fairways 1.0 wide and 3 to 6 long, bumper boards 0.1 high. Open sky. Green felt over concrete, painted rocks. Light 6500 sun, bulbs on poles at night. Windmill, lighthouse, hollow log, scorecard box, ball return. Painted hole numbers, par signs, hand-lettered "1 free game".
- **Assets:** `rubber_duck_toy`, `planter_box_02`, `garden_gnome`, `wooden_crate_02`; aCG `Grass008`.

### la-noche: Latin nightclub

- **Analog:** Jackson Heights salsa and bachata club. Photos are from other cities. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Vancouver_Salsa.JPG) [2](https://commons.wikimedia.org/wiki/File:Club_Salsa_-_geograph.org.uk_-_836433.jpg)
- **Traits:** Plan 10 by 18, wood dance floor 8 by 10, DJ booth raised 1.2. Ceiling 4 black with a mirror ball. Velvet banquettes, mirrored wall panels, black floor border. Light magenta and amber 2700 plus moving heads. Bottle-service tables, speaker stacks, fog, palm-frond decor. Neon logo, flag banners, drink-special board.
- **Assets:** `bar_chair_round_01`, `Chandelier_03`, `throw_pillows_01`, `caged_hanging_light`; `velour_velvet`, aCG `Leather036D`, `WoodFloor064`.

### arcade-bar: Arcade bar

- **Analog:** Barcade in Brooklyn or Jersey City. **Refs:** [1](https://commons.wikimedia.org/wiki/File:The_interior_of_Dive_Bar,_an_underground_arcade_bar_in_Mooresville,_North_Carolina..jpg) [2](https://commons.wikimedia.org/wiki/File:Mus%C3%A9e_M%C3%A9canique_160.JPG)
- **Traits:** Plan 6 by 16, cabinets 0.7 by 0.8 by 1.8 along both walls, 6 m bar at the back. Ceiling 3 painted dark. Sticky checkered floor, dark paint and brick walls. Light cabinet glow, neon and 2400 bar bulbs, nothing bright. Pinball row, stools, tap handles, token machine. Chalkboard beer list, high-score screen.
- **Assets:** `bar_chair_round_01`, `gaming_console`, `Television_01`, `industrial_wall_sconce`; `brick_wall_001`, aCG `Carpet004`.

### bowling: Glow bowling

- **Analog:** Brooklyn bowling alley with blacklight lanes. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Bowling_Alley_(8352536336).jpg>) [2](<https://commons.wikimedia.org/wiki/File:The_New_HUB_Bowling_Alley_(7975561895).jpg>) [3](<https://commons.wikimedia.org/wiki/File:Greystone_bowling_alley_(8690512327).jpg>)
- **Traits:** Lane 18.3 by 1.05, ten pins 0.38 high on a 0.3 triangle, approach 4.6, six lanes side by side. Ceiling 4 black with blacklight tubes. Maple lane, patterned carpet, dark walls. Light UV plus neon pin deck, 2700 at the bar. Ball racks, return hoods, score screens, rental shoe cubbies. Lane numbers, shoe-rental sign.
- **Assets:** `metal_stool_02`, `Television_01`, `plastic_crate_01`, `bar_chair_round_01`; aCG `Wood051`, `Carpet006`.

### karaoke: Karaoke loft

- **Analog:** Koreatown private room on West 32nd Street. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Karaoke-Box.jpg) [2](https://commons.wikimedia.org/wiki/File:Yakata_Karaoke_Lounge_20160405.jpg) [3](https://commons.wikimedia.org/wiki/File:TRA_35DC10507_hellokitty_KTV_room_20190828.jpg)
- **Traits:** Room 3 by 4, ceiling 2.4 padded in acoustic panels. Floor carpet, walls mirror and fabric. Light 3000 dimmable plus mirror ball and laser. L-shaped sofa, low table with menu tablet, 55 inch TV, tambourines, two mics in holders. Door glass with room number, price-per-hour card.
- **Assets:** `Megaphone_01`, `television_02`, `sofa_03`, `throw_pillows_01`, `modern_ceiling_lamp_01`; `velour_velvet`, aCG `Carpet012`.

### warehouse: Warehouse rave

- **Analog:** Bushwick warehouse party. Photos are other raves. **Refs:** [1](https://commons.wikimedia.org/wiki/File:A_Rave_in_Seoul,_South_Korea_in_2001.jpg) [2](https://commons.wikimedia.org/wiki/File:Night_techno_party,_dancing,_Koh_Chang,_Thailand.jpg)
- **Traits:** Floor 15 by 30, ceiling 6 with steel trusses at 5. Stained concrete floor, painted brick, roll-up door 3 wide. Light strobes, lasers, haze, no fixtures over 3000. Speaker stacks 2 high, chain-link barrier, graffiti, folding tables as bar, DJ table 1.1. Spray-painted event name, "no photos" sticker.
- **Assets:** `rollershutter_door`, `overhead_crane`, `industrial_pipe_lamp`, `modular_chainlink_fence`, `portable_generator`; `concrete_floor_worn_001`, `factory_brick`.

### sugar-rush: Candy store

- **Analog:** Dylan's Candy Bar on Third Avenue or Economy Candy on Rivington. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Boehm's_Candies_-_store_interior_01.jpg) [2](<https://commons.wikimedia.org/wiki/File:Greeks_Candy_Store_Interior_(Princeton,_Ind.)_-_DPLA_-_7dfa964f02fad490b7b642227138cd7b.jpg>) [3](https://commons.wikimedia.org/wiki/File:Japanese_candy_aisle.jpg)
- **Traits:** Plan 6 by 12, bulk bins at 0.9 on a center island, wall shelves to 2.4. Ceiling 3.4 with hanging lollipops. Black-white checker floor, rainbow-painted walls. Light 3500 bright with color spill. Jars, gumball machines, giant lollipops, candy scoops, paper bags. Price-per-pound signs, hand-lettered "fresh" tags.
- **Assets:** `wooden_display_shelves_01`, `CashRegister_01`, `wicker_basket_02`, `throw_pillows_01`; `checkered_pavement_tiles`, aCG `Tiles052`.

### rooftop-bar: Rooftop bar

- **Analog:** Brooklyn or Lower Manhattan rooftop. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Rooftop_bars_are_awesome_(New_York)_(27976295655).jpg>) [2](https://commons.wikimedia.org/wiki/File:Azul_Rooftop_Bar_1.jpg) [3](https://commons.wikimedia.org/wiki/File:People_in_the_rooftop_bar_of_the_Metropolitan_Museum_of_Art,_New_York,_2007.jpg)
- **Traits:** Deck 10 by 20 with a 6 m bar, rail 1.1, water tower in view. Open sky with a pergola over the bar at 2.6. Wood slat deck, painted parapet, planters. Light 5600 day, 2400 string lights and heat lamps at dusk. Mixed chairs, picnic tables, planters, blankets. Chalk menu, no-smoking placards.
- **Assets:** `outdoor_table_chair_set_01`, `planter_box_01`, `wooden_picnic_table`, `bar_chair_round_01`, `hanging_industrial_lamp`; `wood_floor_deck`, aCG `Wood066`.

### haunted-house: Haunted house

- **Analog:** Boardwalk or carnival walk-through haunt. **Refs:** [1](<https://commons.wikimedia.org/wiki/File:Haunted_House_(Enchanted_Forest,_Oregon).jpg>) [2](<https://commons.wikimedia.org/wiki/File:Vampire_in_Haunted_House_attraction_(Enchanted_Forest,_Oregon).jpg>)
- **Traits:** Corridors 1.2 wide and 2.4 high built from black plywood, six scenes in a 10 by 20 footprint. Painted plywood floor, cheesecloth and fake-cobweb walls. Light red and green strobes, black light, fog, no fixtures above 1000. Cabinets, skeletons, hanging sheets, air-cannon vents. Hand-lettered entrance sign, "enter at your own risk".
- **Assets:** `GothicCabinet_01`, `gothic_statue`, `dead_tree_trunk`, `GothicBed_01`, `Lantern_01`; aCG `Concrete036`, `Planks039`.

### hospital: Hospital

- **Analog:** NYC hospital ward. Photos are corridors from other hospitals. **Refs:** [1](https://commons.wikimedia.org/wiki/File:The_Link_Corridor_at_North_Devon_District_Hospital_-_geograph.org.uk_-_3187901.jpg) [2](https://commons.wikimedia.org/wiki/File:Corridor_of_the_West_Campus,_National_Taiwan_University_Hospital_04_20260920.jpg)
- **Traits:** Corridor 2.4 wide with 0.86 handrails, patient room 3.6 by 5.5 behind a 1.2 door, bed 0.9 by 2.1. Ceiling 2.7 drop tiles. Light-gray vinyl floor, pale green walls with a wainscot stripe. Light 4000 troffers with a slight green cast. Gurneys, wheelchairs, hand-sanitizer pumps, curtains. Wayfinding signs, unit numbers, hand-hygiene posters.
- **Assets:** `wheelchair_01`, `medical_box`, `mounted_fluorescent_lights`, `vintage_crutches_01`, `fire_alarm`; `smooth_concrete_floor`, aCG `Tiles133A`.

### jail: City jail block

- **Analog:** Manhattan Detention Complex. Photos are an Eastern State cell block and a tour cell. **Refs:** [1](https://commons.wikimedia.org/wiki/File:Prison_Tour_jail_cell.jpg) [2](https://commons.wikimedia.org/wiki/File:Eastern_State_Penitentiary_-_Cell_blocks_1.jpg)
- **Traits:** Cell 2.1 by 3.0 with bars or steel door, tier walkway 1.2 wide, ceiling 2.4. Polished concrete floor, painted cinder block in two-tone. Light 5000 caged fluorescents, bright and flat. Bunks 0.76 by 1.9, steel toilet, cameras, key station. Cell numbers, stenciled floor lines, rules sign.
- **Assets:** `metal_stool_01`, `security_camera_01`, `industrial_caged_sconce`, `tool_cart`; `concrete_wall_003`, aCG `Concrete032`.
