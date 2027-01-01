# Premagnetted Base

A free, browser-only designer for **hollow, FDM-friendly miniature bases with flush magnet pockets**
wherever you want them. Pick a base, add any number of magnets of any size, drag them into place,
add ribs, and download an STL or 3MF. Nothing is uploaded; everything runs in your browser.

Downloaded files carry the design inside them, so you can **Open** one again (or drop it on the page)
and keep editing. 3MF: stored as `Metadata/premagnetted-base.json` in the package. STL: compressed
into the per-triangle "attribute" bytes, marked in the 80-byte header. The file stays a normal
binary STL of the same size, so slicers read it as usual. Only files exported by this app can be
reopened. A file that a slicer has saved again usually loses the design.

## How the base is built

Real plastic bases are hollow shells. This tool makes the same shape, upside down (that's also how it
prints: top face on the bed, no supports needed):

- **Outside**: never changes. Bottom size, top size and height come from the preset (or Custom).
- **Top floor / side wall**: grow inwards from the outside.
- **Magnet mounts**: a boss rises from the underside of the top up to the ground side. The pocket
  opens at the ground side, so the magnet sits **flush with the table**. The pocket gets a fit
  clearance (default +0.2 mm on diameter) and depth clearance (default +0.1 mm), both editable per
  magnet.
- **Reinforcement**: spokes, ring + spokes, or grid ribs, flush with the ground side (they carry the
  load) or a custom height.
- Checks: magnets too close to the wall (they can't be dragged there), too tall for the base,
  overlapping, and walls thinner than a nozzle line.

Magnet sizes are typed as `5x2` (diameter × height) or `10x5x2` (block: length × width × height).

## Development

```bash
npm install
npm run dev        # http://localhost:5173/premagnetted-base/
npm test           # geometry, validation and URL unit tests (vitest)
npm run lint
npm run build && npm run e2e   # Playwright smoke test against the production build (system Chrome)
```

Stack: Vite + React + TypeScript, three.js via @react-three/fiber, manifold-3d (CSG) in a web
worker, zustand. Much of the scaffolding is shared with the sibling project `nameplate-forge`.

## Deploy

`.github/workflows/deploy.yml` lints, tests, builds and publishes `dist/` to GitHub Pages on every
push to `main`. In the repo settings set **Pages → Source: GitHub Actions** once. The site is served
from <https://fireb1scuit.github.io/premagnetted-base/> (`base` in `vite.config.ts`).

See [plan.md](plan.md) for the design notes and open questions.

## Fire's Toolbox

This tool is part of [Fire's Toolbox](https://fireb1scuit.github.io/FireB1scuit-s-minihobby-toolbox/). The hub button, the banner, the logo and the shared colours come from `src/toolbox`, which is a copy: change them in the [hub repository](https://github.com/FireB1scuit/FireB1scuit-s-minihobby-toolbox) and run `npm run sync` there.
