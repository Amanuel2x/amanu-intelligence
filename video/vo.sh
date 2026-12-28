#!/usr/bin/env bash
# Regenerates the eight voice-over lines in public/vo/ with Kokoro-82M, on this machine.
# Needs: python3.12 -m venv .venv && .venv/bin/pip install kokoro-onnx==0.7.0 soundfile
set -euo pipefail
cd "$(dirname "$0")"

MODELS=.venv/kokoro
BASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1
mkdir -p "$MODELS" public/vo
for f in kokoro-v1.0.onnx voices-v1.0.bin; do
  [ -s "$MODELS/$f" ] || { curl -fL --retry 3 -o "$MODELS/$f.part" "$BASE/$f" && mv "$MODELS/$f.part" "$MODELS/$f"; }
done
(cd "$MODELS" && shasum -a 256 -c -) <<'SUMS'
beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a  kokoro-v1.0.onnx
bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d  voices-v1.0.bin
SUMS

.venv/bin/python - "$MODELS" <<'PY'
import sys
import numpy as np, soundfile as sf, soxr
from kokoro_onnx import Kokoro

VOICE, SPEED = "am_michael", 0.9
# A list is several phrases with a pause between them: [text, seconds, text, ...].
# "M. I. T." is spelled out so it is read as three letters.
# "ah-MAH-noo" is written straight in phonemes, so espeak never guesses at it.
AMANU = "ɑmˈɑnu"
LINES = {
    "1-over": ["Every session, your agent starts over."],
    "2-title": ["@ Intelligence.", None, "One point oh."],
    "3-knows": ["It already knows your project."],
    "4-ask": ["Ask.", None, "Don't grep."],
    "5-routes": ["One prompt.", None, "Three routes."],
    "6-cleans": ["It cleans up after itself."],
    "7-loop": ["Development and maintenance.", None, "One loop."],
    "8-yours": ["Free. M. I. T. licensed. Yours."],
}
# Seconds from the start of a line to the start of each later phrase: it lands with its on-screen copy.
STARTS = {"2-title": [57 / 30], "4-ask": [27 / 30], "5-routes": [120 / 30], "7-loop": [75 / 30]}

k = Kokoro(f"{sys.argv[1]}/kokoro-v1.0.onnx", f"{sys.argv[1]}/voices-v1.0.bin")

def say(text):
    ph = k.tokenizer.phonemize(text.replace("@", "Amanu"), "en-us")
    if "@" in text:
        a, b = (k.tokenizer.phonemize(t.strip(), "en-us").strip() for t in text.split("@"))
        ph = f"{a} {AMANU} {b}".strip()
    y, sr = k.create(ph, voice=VOICE, speed=SPEED, is_phonemes=True)
    y = soxr.resample(np.asarray(y, dtype=np.float64), sr, 48000)
    loud = np.flatnonzero(np.abs(y) > 0.01 * np.abs(y).max())
    y = y[max(0, loud[0] - 480): loud[-1] + 4800]
    y[:240] *= np.linspace(0, 1, 240); y[-2400:] *= np.linspace(1, 0, 2400)
    return y, ph

for name, parts in LINES.items():
    takes = [say(t) for t in parts if t]
    at = [0] + [round(s * 48000) for s in STARTS.get(name, [])]
    for (y, ph), a, b in zip(takes, at, at[1:]):
        assert a + len(y) < b, f"{name}: phrase runs into the next ({a + len(y)} > {b})"
    out = np.zeros(at[-1] + len(takes[-1][0]))
    for (y, _), a in zip(takes, at):
        out[a:a + len(y)] += y
    voiced = out[np.abs(out) > 0.02 * np.abs(out).max()]
    out *= min(10 ** (-19 / 20) / np.sqrt(np.mean(voiced ** 2)), 0.8 / np.abs(out).max())
    sf.write(f"public/vo/{name}.wav", out, 48000, subtype="PCM_16")
    print(f"{name}: {len(out) / 48000:.2f} s, peak {np.abs(out).max():.2f}, phrases "
          + ", ".join(f"{len(y) / 48000:.2f}" for y, _ in takes) + "  " + " | ".join(p for _, p in takes))
PY
