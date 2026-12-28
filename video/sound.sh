#!/usr/bin/env bash
# Regenerates every effect and music bed in public/sfx/ with earshot, plus peaks.json
# (seconds to each sound's loudest moment, which src/Sound.tsx lines up with the picture).
# Needs: python3.12 -m venv .venv && .venv/bin/pip install \
#   "earshot @ git+https://github.com/Leonxlnx/earshot@613c86743cc912c1dbbbf7a8c54ac472184b5b05"
set -euo pipefail
cd "$(dirname "$0")"
OUT=public/sfx
mkdir -p "$OUT"
TMP=$(mktemp -d)
trap 'rm -r "$TMP"' EXIT

# make NAME.EXT [earshot make arguments]
make() {
  .venv/bin/earshot make "${@:2}" -o "$OUT/$1" --json >"$TMP/${1%.*}.json"
  python3 -c 'import json, sys; print(json.load(open(sys.argv[1]))["summary"].splitlines()[0])' "$TMP/${1%.*}.json"
}

# beds
make air.m4a "a breathy airy pad" --pitch D4 --dur 70 --bright -0.4 --seed 1
make day.m4a "a warm music bed in D major" --voice felt_piano --pitch D3 --dur 43.25 --no-loop --energy -0.5 --motion -0.557 --seed 3
make loop.m4a "a warm music bed in D major" --voice felt_piano --pitch D3 --dur 21.6 --no-loop --energy -0.5 --motion -0.557 --seed 3
make night.m4a "a dark low drone" --pitch D3 --dur 14 --bright -0.3

# typing
make type-prompt.wav "typing on a laptop keyboard" --events 20 --dur 1.9 --mono
make type-ask.wav "typing on a laptop keyboard" --events 12 --dur 1.15 --mono --seed 1
make type-command.wav "typing on a laptop keyboard" --events 10 --dur 0.9 --mono --seed 2

# air
make whoosh-a.wav "a soft whoosh"
make whoosh-b.wav "a soft whoosh" --seed 1
make whoosh-c.wav "a soft whoosh" --seed 2 --size 0.4
make nightfall.m4a "a deep whoosh"
make rise.m4a --sound rise/air --dur 2.5 --bright -0.4

# small things
make tick.wav "a soft key tick" --sound tick/key --bright -0.4
make signal.wav --sound flick/thin
make snap.wav "a card snapped onto a table"
make click.wav "a laptop trackpad click"

# notes, all in D
make note-d.wav "a soft marimba note" --pitch D5 --mono
make note-fs.wav "a soft marimba note" --pitch F#5 --mono
make note-a.wav "a soft marimba note" --pitch A5 --mono
make note-low.wav "a soft marimba note" --pitch A4 --mono
make alert.wav "one muted alert note on a felt piano" --sound notify/single --voice felt_piano --pitch F4 --bright -0.6 --mono
make bloom.m4a "logo reveal" --voice felt_piano --pitch D4
make swell.m4a "a tonal riser" --pitch D3 --bright -0.3
make close.m4a --sound sting/soft --pitch D3
make hit.wav --sound title/bag
make end.m4a --sound logo/duo --voice felt_piano --pitch D4

python3 - "$TMP" "$OUT/peaks.json" <<'PY'
import glob, json, os, sys
peaks = {}
for f in sorted(glob.glob(f"{sys.argv[1]}/*.json")):
    peaks[os.path.basename(f)[:-5]] = round(json.load(open(f))["takes"][0]["peak_s"], 3)
json.dump(peaks, open(sys.argv[2], "w"), indent=1)
PY
