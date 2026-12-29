# scripts/hair-batches

One-off Blender rebuild batches for specific hairstyles, run by hand. Each needs
`HAIR_DOWNLOADS` (the downloaded hair sources) and `DOLL_OUT` (an output
directory), builds both doll bodies with `art/doll/blender/build_doll.py`, and
is followed by `scripts/optimize-doll.sh`.

| File               | What it does                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `braids2.sh`       | Rebuilds the braided tieback, with its far variant generated separately into `$DOLL_OUT/far` |
| `pocolov-sakae.sh` | Rebuilds the source-textured `mermaid` and `wispy-layers` styles                             |
