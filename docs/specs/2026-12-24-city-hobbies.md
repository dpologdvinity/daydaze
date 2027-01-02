# City hobbies

Status: implemented (PRs #1498, #1722, #1714, #1713, #1499, #1505, #1503, one per issue in the table)

Daydaze's next hobby expansion gives players things to do during a city drive, at home, and with friends. Each activity has its own entry point and contributes to existing collections or progression.

| Activity         | First release                                                                                                                                                                                                                | Issue |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| Photography      | Twelve assignments through the existing camera, an album checklist, and photos players can select for their apartment wall. Guest sets award Fame. Signed-in journals are collections pending server-validated rewards.      | #1493 |
| Restoration      | Restore found furniture and props into placeable apartment pieces with a choice of finish. Finishing the drum bookcase table or vintage cabinet for the first time awards 20 Hustle XP per piece in guest and account saves. | #1487 |
| Car meets        | Visit rotating themed gatherings, show a car, and take a picture with other players. Attendance awards limited Fame.                                                                                                         | #1492 |
| Flower arranging | Grow and harvest flowers, assemble bouquets, and display or share them. First arrangements award Hustle.                                                                                                                     | #1489 |
| Stargazing       | Use a rooftop telescope in suitable conditions and complete a sky journal. A set unlocks a star map for the apartment.                                                                                                       | #1488 |
| Aquascaping      | Arrange plants, rocks, lighting, and fish inside a persistent, placeable apartment tank that visitors can see.                                                                                                               | #1490 |
| Museum trails    | Follow clues through a district and unlock exhibits that connect existing city finds. Each finished trail awards one milestone.                                                                                              | #1491 |

Use Daydaze's existing guest and account save rules, graphics settings, asset credits, and age gates. Archive selected Sketchfab source packages with their attribution and checksums before conversion. Use higher-detail variants for nearby views when the asset warrants them. Sound additions can follow separately.

## Photography

The regular camera checks the active venue, its district where relevant, and the city clock and weather. New photos can satisfy an assignment as soon as they are rendered. Collections shows the clue and completion state, and saved completion IDs survive old saves, reloads, and concurrent updates. Photos can stay on the device using the existing bounded album. Players choose display photos in the album and see those choices on the apartment wall. The ordinary photo download remains available.

## Flower arranging

The first bouquet arranged from harvested stems earns 20 Hustle XP. The owner can choose an arrangement to show to visiting friends or hide it again. A visitor sees the owner's selected display.

## Car meets

Check in beside a parked car at the live forecourt. Guests earn 20 Fame XP once per slot. For signed-in players, the server checks the live slot, their on-foot city position, and their saved parked car before awarding Fame, subject to the account XP cap. The photo control opens the regular camera for the group.
