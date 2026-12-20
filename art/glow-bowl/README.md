# Glow Bowl models

The Glow Bowl trophy is a byte-for-byte copy of the optimized GLB from the
[archived creative variants][variants]. Copy the archived file to
`public/models/meshy/glow-bowl/` under the same name to restore it, or rebuild
it from the placement source GLB:

```sh
bash art/glow-bowl/build.sh path/to/glow-bowl-celestial-strike.glb
```

- `glow-bowl-celestial-strike.glb` ("Strawberry Strike"), from
  `variants/creative/trophies/`. Its placement source is
  `variants/placement/trophies/glow-bowl-celestial-strike.glb`.
  Check a checkout with `sha256sum`; the shipped file is
  `58be385ca5ab9fceda4685cea8e25e699486843725ae9fed7970f46c3ce8d2a6`.

The archive's creative manifest records the input and output checksums.
[Creative variant sources][sources]

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/trophies
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
