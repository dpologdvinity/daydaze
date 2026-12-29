# Meshy generations

AI-generated 3D models, reference images and generation tooling produced by the
owner with [Meshy](https://www.meshy.ai/) on 2026-12-15. They are archived as
generated; no conversion was applied. The game ships optimized copies of the
selected GLBs in `public/models/meshy/` of the main repository.

- `2026-12-15/`: every output of that generation run (GLBs, previews, review
  renders, logs, catalogs and the helper scripts that drove it).
- `SHA256SUMS`: digest of every file here, relative to the branch root.

One change from the local originals: 21 text files (logs, scripts, QA JSON)
contained an absolute home-directory path, which was replaced with `~` so no
personal path is committed. Binary files are byte-for-byte originals. The
untouched originals of every file are also kept in the private
`daydaze-archive` repository under `assets/meshy/2026-12-15/`.
