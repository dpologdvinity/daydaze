# Arts and shops B models (Petal & Stem, Thrift Temple, Rewind Video)

Each decoration is a Meshy-generated creative variant, a byte-for-byte copy of
the optimized GLB in the [archived creative variants][variants] (the Meshy
credits were spent in the archive run; nothing here is regenerated). Files are
committed under `public/models/meshy/<venue>/`. The archive's [creative
manifest][sources] records each file's source and checksums, and the
`art/meshy/optimize.sh` rebuild is not needed: copy the archived file instead.

- `petal-stem/petal-parlor-botanical-fan.glb`: Night-Bloom Fan
  (`variants/creative/arts/`), on the wrapping counter in Petal & Stem.

To prove a checkout holds the archived files, run `sha256sum` in each folder
and compare:

```text
be7efc54150d8407f12ddaa6cf24523803b07d833a581371f3993081bb694abe  petal-stem/petal-parlor-botanical-fan.glb
```

[variants]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/variants/creative/arts
[sources]: https://github.com/dpologdvinity/daydaze-archive/tree/1da0adec8adb5aa5bacb4fdd17b047a0c62d237b/assets/meshy/2026-12-15/creative-review
