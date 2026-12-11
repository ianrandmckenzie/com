# Font Configuration

The site serves the Cormorant Infant WOFF2 fonts in `public/fonts/`; the
original TTFs are retained there. When updating a font, regenerate its WOFF2
with `fonttools ttLib.woff2 compress -o output.woff2 input.ttf` (requires
`fonttools[woff]`) and review the preload and fallback metrics in
`vite.config.js` and `src/style.css`.

Breadcrumbs are mounted at runtime. Their initial CSS reservation in
`src/style.css` must stay aligned with the breadcrumb height, including
wrapping at narrow widths.

Run `sh scripts/optimize-media.sh` after changing gallery assets or before
starting the dev server on a fresh checkout. It generates gallery manifests
with image dimensions used to reserve space and prioritize visible images.

