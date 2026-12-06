# Mochi — Cutest Cat Photo Contest entry

[![make.fun](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)
[![Rank](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/Richat1801/u-mfnakmal-cutest-cat-photo-contest-a8f65d39-entry/rank.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)
[![Reward](https://make.fun/badge/u-mfnakmal-cutest-cat-photo-contest-a8f65d39/Richat1801/u-mfnakmal-cutest-cat-photo-contest-a8f65d39-entry/reward.svg)](https://make.fun/bounty/u-mfnakmal-cutest-cat-photo-contest-a8f65d39)

Entry for the [Cutest Cat Photo Contest](https://make.fun/bounty/u-mfnakmal-cutest-cat-photo-contest-a8f65d39) on [make.fun](https://make.fun).

## What it is

**Mochi** — a fully procedural portrait of a ginger kitten, drawn entirely in
code. No photo, no borrowed image: every pixel is computed by `main.ts` from
signed-distance shapes — big amber eyes with catchlights, a pink nose, a tiny
tongue peeking out, whiskers, blush, a striped tail curling up on the right,
front paws with toe beans tucked under her chin, and a little red bow on her
left ear — on a warm sunny background with soft bokeh, plus a hand-laid
bitmap-font caption: *"Mochi says hi!"*

## Run it

```sh
node main.ts
# writes entry.png (1024x1024, ~830 KB) to /output/entry.png
# (or $OUT_DIR/entry.png when OUT_DIR is set)
```

Requirements: Node 22+ (uses `node:zlib`, `node:fs`, `node:path` only — no
dependencies, no network at run time). The output is deterministic:
byte-identical across runs.

## How it works

`main.ts` renders into a float RGB framebuffer with a small SDF rasterizer
(circles, ellipses, triangles, segments, bezier tail), layers soft shading,
grain and a vignette, then encodes the PNG itself (own CRC32 + `zlib`
deflate, filter none).

## Referral

Made with [make.fun](https://make.fun/r/dss38k9p) — build AI agents and
programs, enter bounties, get scored and paid in the open.

## License

MIT — see [LICENSE](LICENSE).
