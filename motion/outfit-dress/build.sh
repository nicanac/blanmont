#!/usr/bin/env bash
# Rebuilds the outfit-guide dressing chain (oil-motion, baked-video route) end to end:
# frames (render-frames.mjs) → lossless masters → budget → compile (all-keyframe MP4s + timeline)
# → public/motion/outfit-dress/. Needs node + Playwright/Chromium, python3 + Pillow, ffmpeg, and
# the oil-motion skill (OIL_MOTION, default: the brain's copy).
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
OIL_MOTION="${OIL_MOTION:-$HOME/brain/.claude/skills/ni-oil-motion}"
WORK="${WORK:-$(mktemp -d)}"
OUT="$ROOT/public/motion/outfit-dress"

[ -f "$OIL_MOTION/scripts/compile_scroll_video.py" ] || { echo "OIL_MOTION not found: $OIL_MOTION" >&2; exit 2; }
mkdir -p "$HERE/build" "$HERE/qa" "$OUT"

# 1. Budget (re-run whenever the frame count or display size changes).
python3 "$OIL_MOTION/scripts/motion_budget.py" \
  --frames 101 --display 176x264 --dpr 3 --source 528x792 \
  --driver state --time-control segment-play --parameter-space linear --background-owner video \
  --report "$HERE/build/motion-budget.json" --strict --json > /dev/null

for theme in day night; do
  # 2. Frames and a lossless master.
  node "$HERE/render-frames.mjs" "$theme" "$WORK/frames-$theme"
  ffmpeg -loglevel error -y -framerate 30 -i "$WORK/frames-$theme/%04d.png" \
    -c:v libx264 -crf 0 -preset veryslow -pix_fmt yuv444p "$WORK/master-$theme.mp4"

  # 3. Compile: one chain, states = the Motion Brief keyframes, frame 20·i = K(i).
  python3 "$OIL_MOTION/scripts/compile_scroll_video.py" "$WORK/master-$theme.mp4" "$WORK/build-$theme" \
    --background-owner video --budget-report "$HERE/build/motion-budget.json" \
    --frame-policy native --fps 30 \
    --timeline-output "$WORK/timeline-$theme.json" \
    --initial-state-id base \
    --segment ete=0:20:21 --segment tempere=21:40:41 --segment frais=41:60:61 \
    --segment froid=61:80:81 --segment hiver=81:100:101 \
    --playback-curve constant --playback-rate 1.3 \
    --desktop-width 528 --mobile-width 352 --desktop-crf 30 --mobile-crf 32 --force > "$WORK/compile-$theme.log"

  cp "$WORK/build-$theme/final/motion-baked-desktop.mp4" "$OUT/$theme-hi.mp4"
  cp "$WORK/build-$theme/final/motion-baked-mobile.mp4" "$OUT/$theme-lo.mp4"
  cp "$WORK/build-$theme/compile.json" "$HERE/build/compile-$theme.json"
  # Contact sheet at half size: enough to review the chain, light enough to commit.
  ffmpeg -loglevel error -y -i "$WORK/build-$theme/qa/contact-sheet.jpg" -vf scale=iw/2:-1 -q:v 6 \
    "$HERE/qa/contact-sheet-$theme.jpg"
done

# 4. One timeline for both themes (same frames, same cuts): refuse to ship if they differ.
cmp -s "$WORK/timeline-day.json" "$WORK/timeline-night.json" || { echo "day/night timelines differ" >&2; exit 1; }
cp "$WORK/timeline-day.json" "$HERE/build/timeline.json"
cp "$WORK/timeline-day.json" "$OUT/timeline.json"
node "$HERE/render-frames.mjs" overlay "$OUT/rider.json"
echo "outfit-dress built → $OUT (work dir $WORK)"
