# Built-in stickers

The built-in sticker library in `public/stickers/builtin/*.webp` and its index
`src/stickers/catalog.json` are generated from `art.mjs`.

- All artwork is original, drawn as SVG in `art.mjs` for Vrinzu. There is no third-party sticker art.
- The text stickers use Fredoka and Caveat, both under the SIL Open Font License. Their shapes are baked into the images, so the fonts are not shipped.
- The fish stickers are made from Vrinzu's own logo.

## Rebuild

```sh
# woff2 files for Fredoka 600 and Caveat 700, e.g. from @fontsource/fredoka and @fontsource/caveat
node scripts/stickers/build.mjs --fonts <dir with woff2 files> [--sheet contact-sheet.png]
```

This needs Playwright and Chromium. Set `CHROME_PATH` to use a specific browser binary.
To add a sticker, add an entry to `STICKERS` in `art.mjs` and run the build again.
