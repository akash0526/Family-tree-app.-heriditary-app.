# UI libraries considered for the Family Atlas tree canvas

Researched 2026-12-24. Every repository named here was read from the GitHub API (stars, licence,
last push, archived flag) and every package from the npm registry (version, declared licence,
`dist.unpackedSize`), on that date. Nothing is adopted yet — this is the shortlist and the
reasoning, so the choice can be reviewed.

`unpackedSize` is disk footprint after install, not bytes shipped: `lucide-react` and `pixi.js`
look enormous there and ship far less once tree-shaken. It is still a fair tiebreaker for the
small libraries, which are what actually get adopted.

## The honest verdict first

The tree canvas is a single transformed `<div>` with absolutely-positioned cards, plus SVG links,
driven by about 250 lines of hand-written camera code. **No library found replaces that, and
most would make it worse**: the thing that makes this canvas feel personal is that the camera
eases to *people*, not to coordinates — generation bands, bloodline threads, who-you-landed-on.
Every pan/zoom library above stops at "transform a box". Adopting one means deleting the part
that matters and re-implementing it on top of their API anyway.

What is worth taking is narrower, and listed in **Adopt** below.

## Adopt — small, MIT, no design opinion, real gaps in this repo

| Package | Latest | Why here | Cost |
| --- | --- | --- | --- |
| `motion` (ex-Framer Motion) | 15.0.3, MIT, 37.3k★, pushed 2026-12-24 | Spring physics for `Peel`-style staggered card reveals and the landing pulse. The camera code stays hand-written; `motion` animates *cards* inside the already-transformed scene, which is where hand-rolled staggering gets tedious. React 19 peer dep. | ~1.1 MB unpacked on disk; ships far less after tree-shaking (`motion/react` is the entry). |
| `@use-gesture/react` | 10.3.1, MIT, 9.6k★ | Pointer/pinch/wheel-state machine. Replaces the manual `pointers` map and `pair()` maths in `oak-canvas.tsx` and would have caught the touch bug on its own. Only worth it if gesture work keeps growing. | 36 KB unpacked. Repo last pushed 2024-07-15 — mature but quiet. |
| `lucide-react` | 1.96.0, ISC, 26.7k★, pushed 2026-12-23 | The controls use text glyphs (`+ − ↑ ↓`). Real icons at 1.5px stroke would sit better next to the engraved photo. | 36 MB unpacked is the whole icon set; individual imports tree-shake. |
| `vaul` | 1.1.2, MIT, 8.9k★, pushed 2026-12-23 | The `ThreadRail` wants to be a bottom sheet on mobile (it is the one thing that genuinely does not fit in `clamp(440px, 63svh, 690px)`). Drawer primitives, drag-to-dismiss, focus handling. | 180 KB unpacked. |

## Trial — only after a decision about the design system

| Package | Latest | Note |
| --- | --- | --- |
| `lenis` | 1.3.32, MIT, 18k★, pushed 2026-12-23 | Smooth page scroll for the *document*, not the canvas. The canvas sets `touch-action: none` and owns its own wheel handling, so Lenis only affects the surrounding editorial page. |
| `@xyflow/react` (React Flow) | 13.1.0, MIT, 39.5k★, pushed 2026-12-23 | The best-engineered option, and the wrong fit: nodes are DOM panels in *their* viewport with *their* ARIA model. `tests/atlas.spec.ts` asserts a region named "Scrollable family tree", an output named "Zoom level", exact zoom percentages. Every assertion would be re-expressed through React Flow's internals. |
| `@react-spring/web` | 10.1.2, MIT, 29.4k★ | Same job as `motion`, smaller (55 KB), no layout/animate-in-view helpers. |
| `@floating-ui/react` | 0.27.20, MIT, 33.1k★ | Only if profile popovers need to escape the clipped scene. |
| `pixi.js` / `react-konva` | 8.24.0 MIT / 19.3.2 MIT | Canvas/WebGL rendering. Premature at 12 people; revisit past ~500 cards. |

## Skip

- **GSAP** — superb engine, but not an open-source licence: the npm package declares
  `Standard 'no charge' license: https://gsap.com/standard-license` (3.15.1) and GitHub detects no
  licence file for `greensock/GSAP`. Free to use commercially, but it is Webflow's terms rather
  than MIT, and some plugins sit behind a separate paid club. Fine for us if chosen deliberately —
  wrong as a surprise transitive dependency.
- **react-zoom-pan-pinch** (1,980★, MIT, active) — does exactly what `zoomAt` already does in 60
  lines, without the "ease to a person" concept. 1.4 MB unpacked for that is a bad trade.
- **d3 / d3-hierarchy** — the layout here is hand-authored (`oakPeople`), not computed. If the tree
  ever grows past authored positions, `elkjs` (2,964★) or `d3-hierarchy` (ISC) is the right layer.
- **`@tanstack/react-virtual`** — no long list; everything is in one transformed scene.
- **Tailwind / shadcn-ui / Radix** — the whole UI is hand-written CSS Modules with tokens
  (`--violet`, `--card`, `--canvas`, `--wire`) in `app/atlas/atlas.module.css`. The editorial look is
  the product. A utility-first reset would undo it, not improve it.
- **`roughjs`** — searched for, no usable result; a "family tree app" should not look like a sketch.

## Existing family-tree projects worth reading, not depending on

| Repo | Stars | Licence | Note |
| --- | --- | --- | --- |
| `qiaoshouqing/familytree` | 564 | MIT | Minimalist family-tree site, active 2026-11. Good reference for card/kinship copy. |
| `SanichKotikov/react-family-tree` | 71 | MIT | React component; unmaintained since 2024-07. |
| `genea-app/genea-app` | 290 | MIT | Serverless GEDCOM viewer — useful for a future import path. |
| `FamilySearch/GEDCOM` + `awesome-gedcom` | 297 / 270 | Apache-2.0 / CC0 | The format spec and tooling index. Where GEDCOM import should start. |
| `n1kozor/Tree-Monk` | 39 | none declared | Local-first genealogy workbench. No licence = do not vendor. |

Nothing found names the relationship-in-words problem this repo solves (`lib/relationship.ts`).
That is the differentiator, not the canvas.

## Suggested order

1. `motion` for the peel/stagger animations (highest visual gain per line changed).
2. `lucide-react` for the control glyphs.
3. `vaul` when the mobile thread rail is designed.
4. `@use-gesture/react` only if more gesture modes are added.
