#!/usr/bin/env bash
# The routing beat (0:10.6 to 0:23) as a README loop, played 1.4x so it lands near 9 s.
set -euo pipefail
cd "$(dirname "$0")"
ffmpeg -y -loglevel error -ss 10.6 -t 12.4 -i ../assets/launch.mp4 \
  -vf "setpts=PTS/1.4,fps=15,scale=720:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=160:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
  ../assets/launch.gif
