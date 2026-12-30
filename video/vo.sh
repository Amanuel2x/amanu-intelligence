#!/usr/bin/env bash
# Regenerates the nine voice-over lines in public/vo/ with OmniVoice, on this machine,
# through the runtime the VoiceStudio desktop app installs (open the app once to set it up).
# Nothing of VoiceStudio or the model is copied into this repo.
set -euo pipefail
cd "$(dirname "$0")"

RUNTIME=${VOICESTUDIO_RUNTIME:-"$HOME/Library/Application Support/VoiceStudio/runtime/project"}
[ -x "$RUNTIME/.venv/bin/python" ] || { echo "VoiceStudio runtime not found at $RUNTIME" >&2; exit 1; }
mkdir -p public/vo out

PYTHONPATH="$RUNTIME" "$RUNTIME/.venv/bin/python" - <<'PY'
import numpy as np, soundfile as sf, torch
from omnivoice.models.omnivoice import OmniVoice

VOICE = "male, low pitch, american accent"   # designed once, then cloned so every line is the same speaker
SPEED = 0.82   # the model reads fast; this is close to the pace of the picture
REF_TEXT = "Development and maintenance, in one loop. This is the voice for the whole film."
# A list is several phrases with a pause between them. "M. I. T." is spelled out so it is read as letters.
LINES = {
    "1-over": ["People keep asking how I ship so much.", "Here's what I use."],
    "2-title": ["Amanu Intelligence.", "One index for your whole project."],
    "3-knows": ["Your code, notes, sessions and research.", "One local index."],
    "4-ask": ["Ask.", "Don't grep."],
    "5-swe": ["Forty out of fifty real GitHub issues.", "Toe to toe with plain Claude."],
    "6-wins": ["Faster.", "Cheaper.", "Free."],
    "7-routes": ["One prompt.", "Three routes."],
    "8-loop": ["Development and maintenance.", "One loop."],
    "9-yours": ["Free. M. I. T. licensed. Yours."],
}
# Seconds from the start of a line to the start of each later phrase: it lands with its on-screen copy.
STARTS = {"1-over": [85 / 30], "2-title": [57 / 30], "3-knows": [102 / 30], "4-ask": [27 / 30], "5-swe": [142 / 30], "6-wins": [40 / 30, 80 / 30], "7-routes": [92 / 30], "8-loop": [75 / 30]}

torch.manual_seed(7)
# ponytail: CPU only. On Apple GPUs this build's decoder fails with an index error; ten seconds a line is fine.
model = OmniVoice.from_pretrained("k2-fsa/OmniVoice", device_map="cpu", dtype=torch.float32,
                                  allow_tokenizer_fallback=True)
sr = model.sampling_rate

def wave(audio):
    y = audio.detach().cpu().numpy() if hasattr(audio, "detach") else np.asarray(audio)
    return y.astype(np.float64).reshape(-1)

def trim(y):
    loud = np.flatnonzero(np.abs(y) > 0.01 * np.abs(y).max())
    y = y[max(0, loud[0] - sr // 100): loud[-1] + sr // 10].copy()
    y[:sr // 200] *= np.linspace(0, 1, sr // 200)
    y[-sr // 20:] *= np.linspace(1, 0, sr // 20)
    return y

sf.write("out/vo-ref.wav", wave(model.generate(text=REF_TEXT, instruct=VOICE)[0]), sr)

def say(text):
    return trim(wave(model.generate(text=text, ref_audio="out/vo-ref.wav", ref_text=REF_TEXT, speed=SPEED)[0]))

for name, parts in LINES.items():
    takes = [say(t) for t in parts]
    at = [0] + [round(s * sr) for s in STARTS.get(name, [])]
    for y, a, b in zip(takes, at, at[1:]):
        assert a + len(y) < b, f"{name}: phrase runs into the next ({(a + len(y)) / sr:.2f} s > {b / sr:.2f} s)"
    out = np.zeros(at[-1] + len(takes[-1]))
    for y, a in zip(takes, at):
        out[a:a + len(y)] += y
    voiced = out[np.abs(out) > 0.02 * np.abs(out).max()]
    out *= min(10 ** (-19 / 20) / np.sqrt(np.mean(voiced ** 2)), 0.8 / np.abs(out).max())
    sf.write(f"public/vo/{name}.wav", out, sr, subtype="PCM_16")
    print(f"{name}: {len(out) / sr:.2f} s, peak {np.abs(out).max():.2f}, phrases "
          + ", ".join(f"{len(y) / sr:.2f}" for y in takes))
PY
