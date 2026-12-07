#!/usr/bin/env bash
# Rebuilds the safety-charter signal demos (oil-motion, baked-video route, autonomous loop) end to
# end: budget → frames (render-frames.tsx) → one closed-loop MP4 per signal, theme and size, plus a
# poster still → public/motion/signal-demos/. Needs node + Playwright/Chromium, python3, ffmpeg with
# libx264 and libwebp, and the oil-motion skill (OIL_MOTION, default: the brain's copy).
#
#   motion/signal-demos/build.sh            all eight signals
#   motion/signal-demos/build.sh trou       one signal (the pilot)
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OIL_MOTION="${OIL_MOTION:-$HOME/brain/.claude/skills/ni-oil-motion}"
WORK="${WORK:-$(mktemp -d)}"
OUT="$ROOT/public/motion/signal-demos"
SIGNALS="${*:-trou obstacle ralentissement voiture-face voiture-arriere file carrefour relais}"

[ -f "$OIL_MOTION/scripts/motion_budget.py" ] || { echo "OIL_MOTION not found: $OIL_MOTION" >&2; exit 2; }
mkdir -p "$HERE/build" "$HERE/qa" "$OUT"
cd "$ROOT"

# 1. Budget for the longest clip (re-run whenever a frame count or the display size changes).
PYTHONIOENCODING=utf-8 python3 "$OIL_MOTION/scripts/motion_budget.py" \
  --frames 150 --display 480x240 --dpr 2 --source 960x480 \
  --driver state --time-control autonomous --parameter-space circular --background-owner video \
  --report "$HERE/build/motion-budget.json" --strict --json > /dev/null

# 2. Frame counts and posters straight from scene.tsx: the page reads the same file.
npx tsx "$HERE/render-frames.tsx" plans "$HERE/build/timeline.json"
cp "$HERE/build/timeline.json" "$OUT/timeline.json"

for id in $SIGNALS; do
  poster=$(node -e "process.stdout.write(String(require('./motion/signal-demos/build/timeline.json')['$id'].poster))")
  for theme in day night; do
    frames="$WORK/$id-$theme"
    npx tsx "$HERE/render-frames.tsx" "$id" "$theme" "$frames"
    # Closed loop: the last frame is u = (N−1)/N, frame N would be frame 0, so the seam is one
    # ordinary step. One keyframe a second keeps seeking cheap; no audio track.
    for size in hi:960 lo:640; do
      ffmpeg -loglevel error -y -framerate 30 -i "$frames/%04d.png" -vf "scale=${size#*:}:-2:flags=lanczos" \
        -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p -g 30 -movflags +faststart -an \
        "$OUT/$id-$theme-${size%%:*}.mp4"
    done
    # Poster: the gesture held (reduced motion, before the first frame decodes).
    ffmpeg -loglevel error -y -i "$frames/$(printf %04d "$poster").png" -c:v libwebp -quality 82 \
      "$OUT/$id-$theme.webp"
  done
  # Contact sheet of the day loop (every 8th frame, half size): enough to review a clip.
  ffmpeg -loglevel error -y -i "$WORK/$id-day/%04d.png" \
    -vf "select='not(mod(n\,8))',scale=480:-1,tile=4x5" -frames:v 1 -q:v 6 "$HERE/qa/$id-day.jpg"
done
echo "signal-demos built → $OUT (work dir $WORK)"
