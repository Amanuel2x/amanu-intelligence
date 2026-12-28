#!/usr/bin/env bash
# Renders the film's audio only, masters it to -16 LUFS and muxes it onto the picture
# in the given mp4 (default: the published film). The picture is copied, never re-encoded.
set -euo pipefail
cd "$(dirname "$0")"
PICTURE=${1:-../assets/launch.mp4}
mkdir -p out
npx remotion render src/index.ts Launch out/mix.wav --codec=wav --log=error

# Plain gain into a 4x oversampled limiter. loudnorm is not used: on this mix it switches to its
# dynamic mode, which would undo the ducking under the voice.
lufs() { ffmpeg -hide_banner -i "$1" -af ebur128 -f null - 2>&1 | awk '/^ *I:/ {v = $2} END {print v}'; }
gain=$(awk -v i="$(lufs out/mix.wav)" 'BEGIN {print -16 - i}')
for _ in 1 2; do
  ffmpeg -y -loglevel error -i out/mix.wav -af "volume=${gain}dB,aresample=192000,alimiter=limit=-2.2dB:level=false:attack=2:release=80,aresample=48000" -c:a pcm_s24le out/master.wav
  gain=$(awk -v g="$gain" -v i="$(lufs out/master.wav)" 'BEGIN {print g - 16 - i}')
done
# The default AAC coder put a full-scale spike on a card snap; the fast one does not.
ffmpeg -y -loglevel error -i "$PICTURE" -i out/master.wav -map 0:v -map 1:a -c:v copy -c:a aac -aac_coder fast -b:a 192k -ac 2 -t 70 -movflags +faststart out/final.mp4
mv out/final.mp4 ../assets/launch.mp4
ffmpeg -hide_banner -i ../assets/launch.mp4 -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +(I|LRA|Peak):"
