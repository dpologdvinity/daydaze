# Fairground A: Meshy decor for the amusement park

Fairground A (Starlight Coaster, midway, Kiddie Land, Starship) is five Meshy-generated
creative variants, byte-for-byte copies of the optimized GLBs in the
[archived creative variants][variants] (`variants/creative/fair/`). They are committed under
`public/models/meshy/<venue>/` and loaded by `src/client/rooms/amusementpark/MeshyDecor.tsx`.
Where each stands, its size and its blocker are in `src/game/venues/water/amusementParkDecor.ts`.

Four of the five are a little over the 8000-triangle prop limit of `qa_glb.mjs` (8.1k to
9.3k triangles; the star signal has 6.5k), so run it with `--max-tris 10000`. Each has two
draws and one set of 1024 px textures.

## Starlight Coaster (`public/models/meshy/starlight-coaster/`)

- `starlight-coaster-roof-crest.glb` (archive `variants/creative/fair/starlight-coaster-roof-crest.glb`): Cobalt Comet (lit finish). Stands on a new station roof over the boarding straight.
- `starlight-coaster-queue-portal.glb` (archive `variants/creative/fair/starlight-coaster-queue-portal.glb`): Night Launch (lit finish). A walk-through arch on the way to the boarding ring.

To prove a checkout holds the archived files, run `sha256sum` in each folder and compare:

```text
f783bbd9acf84d5e9112a2c6cf9b682d586f5011f2cabbaf96d5fabbc7b0de6f  starlight-coaster-roof-crest.glb
6165cc346ebb9e9524ca310fa6cc0dd06f613f57c87af2f86b4f0353f03ab4b6  starlight-coaster-queue-portal.glb
```

## Fairground midway (`public/models/meshy/fairground-midway/`)

- `fairground-mango-comet-cart.glb` (archive `variants/creative/fair/fairground-mango-comet-cart.glb`): Mango Ube Comet (enamel finish). A cart in the west line of booths, beside RING TOSS.

```text
dcab3c90fc232dd55433f72fa9a0e17130fbe7c23d86d2c0a8512dff766d23df  fairground-mango-comet-cart.glb
```

## Kiddie Land (`public/models/meshy/kiddie-land/`)

- `kiddie-land-star-signal.glb` (archive `variants/creative/fair/kiddie-land-star-signal.glb`): Sherbet Signal (enamel finish). Shown at 1.4x beside the lane to the toy train's station.

```text
536333b115ae7b76f010ea9eb05db10a84e2812e6a2680db0d15d04bffda4b02  kiddie-land-star-signal.glb
```

## Starship ride (`public/models/meshy/starship-ride/`)

- `starship-ride-marquee-sculpture.glb` (archive `variants/creative/fair/starship-ride-marquee-sculpture.glb`): Starship Apricot (enamel finish). Shown at 0.8x on a lit plinth on the fixed side of the ride.

```text
5be7e3a1ff31eb88484cd1350b9ec969eae137faf1009f6ca70b367f5299f448  starship-ride-marquee-sculpture.glb
```

The archive also holds the variant generator and a manifest with the input and output
checksums. [Creative variant sources][sources]

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
