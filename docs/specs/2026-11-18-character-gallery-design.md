# Character appearance gallery

Status: implemented (`scripts/appearance/appearance-gallery.ts`, run by `.github/workflows/appearance-gallery.yml`, now manual since PR #1553; see `docs/guides/character-lab.md`)

Capture every selectable character appearance option on PRs that affect character visuals, so reviewers can inspect the result without opening the game and changing each setting.

## Agreed coverage

- Capture each option independently on both feminine and masculine builds, including unlockable options.
- Cover skin, face presets, eyes, makeup, brows, hair, facial hair, figures, body proportions, prostheses, piercings, glasses, bindis, hearing aids, outfits, shoes, swimwear, and walk styles.
- Sample face and body sliders at minimum, midpoint, and maximum. Capture every preset color; unrestricted RGB combinations are unbounded and are outside exhaustive coverage.
- Use neutral studio lighting, feature-appropriate framing, and labels. Use an angle that reveals the feature (including hearing aids and hair).
- Change one option at a time from an appropriate baseline; activate blush or eyeshadow when testing its strength or color so the change is visible. Use revealing clothing for body proportions and prostheses.

## Approaches

The recommended and accepted approach is a dedicated catalog-driven gallery using the existing character lab. It gives complete option coverage and keeps unrelated PRs free of rendering work. Extending the existing six-shot PR sampler would not provide exhaustive coverage. Capturing every combination would have an impractical rendering cost.

## Implementation choices

These details are the builder's choices: publish labeled PNGs, a coverage manifest, and a browsable HTML index as a GitHub Actions artifact; shard captures into bounded jobs; retain artifacts for seven days, matching existing screenshot retention. Report the artifact location in the run summary. Use read-only PR permissions, including for fork PRs, and do not introduce a privileged pull_request_target job.

Trigger on character rendering, character assets and source art, appearance catalogs, customization controls, shared rendering configuration, or the gallery's own implementation. Exclude ordinary room, city, networking, audio, and documentation changes. Path filters approximate visual impact and must stay documented and tested.

## Constraints and validation

Reuse the installed Playwright and R3F stack without new dependencies. Keep capture tooling out of production gameplay. Wait for loaded assets, painted textures, and rendered frames; fail captures on missing assets or browser errors. Do not accept an empty successful artifact. Generate filenames and index content safely from trusted catalog data. Check catalog coverage and PR path selection with focused Node tests, then run a small browser smoke capture and inspect its images. Run exhaustive captures and the merge checks on GitHub rather than loading the owner's machine.
