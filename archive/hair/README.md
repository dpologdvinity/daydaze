# hair/

Hairstyles taken out of the closet because their models looked wrong and couldn't be fixed by refitting. They are kept here in case a better build can save them later. Not shipped or loaded by the game.

Each id still exists in `HAIR_STYLES` (`src/game/avatar/look.ts`), so saved and online looks that wear one stay valid; `ARCHIVED_HAIR` there maps it to the style it now renders as, and the closet (`CLOSET_HAIR_STYLES`) no longer offers it.

| Style (id)                  | Built by                                     | Now renders as                          | Why it was archived                                                    |
| --------------------------- | -------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------- |
| Snatched pony (`ponytail`)  | Generated in `art/doll/blender/doll_hair.py` | Long ponytail with bangs (`pony-bangs`) | A flat, shell-like helmet with no strand detail                        |
| Knotless braids (`braids`)  | Generated in `art/doll/blender/doll_hair.py` | Braided high pony (`braid-pony`)        | Straight tubes on a smooth scalp dome, with scalp showing between      |
| Box braids (`box-braids`)   | Generated in `art/doll/blender/doll_hair.py` | Two cornrow braids (`two-braids`)       | Same as Knotless braids                                                |
| Locs (`locs`)               | Generated in `art/doll/blender/doll_hair.py` | Short locs, taper (`short-locs`)        | Same as Knotless braids                                                |
| Butterfly cut (`butterfly`) | MakeHuman community hair (`doll_hair.py`)    | Layered waves (`layered-long`)          | The same model as Layered waves, so the closet showed it twice (#1157) |

`models/` holds each style's four GLBs (feminine, masculine `-m`, and their `-lo` twins) and `closet/` its closet tile, as they shipped. The audit behind this is on issue #312; the archive was the owner's call (#249).

To bring one back: rebuild or replace its model, move the files back to `public/models/doll/` and `public/closet/`, and delete its line from `ARCHIVED_HAIR`.
