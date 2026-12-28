# Launch film

The Remotion project behind `assets/launch.mp4` and `assets/launch.gif`. Needs Node and ffmpeg. The words and timings are in [SCRIPT.md](SCRIPT.md).

```bash
npm install
npm run studio   # preview
npm run render   # writes ../assets/launch.mp4
npm run mix      # redoes only the soundtrack, the picture is copied untouched
npm run gif      # cuts ../assets/launch.gif from the mp4
```

The picture is in `src/Film.tsx`, the sound in `src/Sound.tsx`. Effects and music are made with [earshot](https://github.com/Leonxlnx/earshot), the voice with Kokoro-82M. [SOUND.md](SOUND.md) has the cue sheet, licenses and how to rebuild them. Fonts are bundled, so a render makes no font requests. `public/recall*.png` and `public/stack.png` are captures of the local console at 1440×810, 2x. Do not capture the Usage view, its numbers are private.
