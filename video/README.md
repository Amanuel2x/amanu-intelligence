# Launch film

The Remotion project behind `assets/launch.mp4` and `assets/launch.gif`. Needs Node and ffmpeg. The words and timings are in [SCRIPT.md](SCRIPT.md).

```bash
npm install
npm run studio   # preview
npm run render   # writes ../assets/launch.mp4
npm run gif      # cuts ../assets/launch.gif from the mp4
```

Everything is in `src/Film.tsx`. Fonts are bundled, so a render makes no font requests. `public/recall*.png` and `public/stack.png` are captures of the local console at 1440×810, 2x. Do not capture the Usage view, its numbers are private.
