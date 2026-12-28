# Launch film

The Remotion project behind `assets/launch.mp4` and `assets/launch.gif`. Needs Node and ffmpeg. The words and timings are in [SCRIPT.md](SCRIPT.md).

```bash
npm install
npm run studio   # preview
npm run render   # writes ../assets/launch.mp4
npm run mix      # redoes only the soundtrack, the picture is copied untouched
npm run gif      # cuts ../assets/launch.gif from the mp4
```

The picture is in `src/Film.tsx`, the sound in `src/Sound.tsx`. Effects and music are made with [earshot](https://github.com/Leonxlnx/earshot), the voice with OmniVoice, run through the VoiceStudio app's local runtime. [SOUND.md](SOUND.md) has the cue sheet, licenses and how to rebuild them. Fonts are bundled, so a render makes no font requests. The colours are the console's, from `console-src/design-tokens.json`. Never put anything from the Usage view on screen, its numbers are private.
