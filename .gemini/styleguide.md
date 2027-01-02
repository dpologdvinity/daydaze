# Daydaze review style guide

Gemini Code Assist reads this file when it reviews a pull request. It mirrors
"Code Review Rules" in `AGENTS.md`, which is the source of truth: read that
section first and keep the two in step. Flag these, most serious first. Do not
comment on formatting or lint; CI handles both.

1. Age gating: alcohol, drunk effects, drugs or 18+ venues reachable without
   `ADULT_OK` (`src/client/adult.ts`, `src/game/core/age.ts`); real alcohol or
   tobacco brands anywhere.
2. Trust boundaries: data from the network, the server or `localStorage` used
   without validation; secrets or keys in code, logs or issues.
3. Types: `any`, `as` assertions where a type guard or `as const` works, `!`
   non-null assertions.
4. Render cost: allocations inside `useFrame`, new real lights past four, or
   meshes that should be instanced (low-tier budget: 250 draw calls, 600k
   triangles).
5. Content rules: AI-generated NPC dialogue, or fewer than 10 handwritten lines
   for a situation; an asset missing from `docs/assets.md` and
   `src/game/core/credits.ts`.
6. A new room missing any item of the checklist under "Rules" in `AGENTS.md`.
7. Pure logic in `src/game/` without a test, or a bug fix without a test that
   failed before it.
8. Sparse or stale comments: missing header comment, undocumented non-obvious
   exports, state or branches, or `.md` docs left outdated by the change.

Use American spelling in any suggested comment or copy.
