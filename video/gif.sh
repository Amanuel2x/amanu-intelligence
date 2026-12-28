#!/usr/bin/env bash
# The recall beat (0:22.3 to 0:30.6) as a README loop, at real speed.
set -euo pipefail
cd "$(dirname "$0")"
ffmpeg -y -loglevel error -ss 22.3 -t 8.3 -i ../assets/launch.mp4 \
  -vf "fps=15,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
  ../assets/launch.gif
