# Safety charter — signal demos (oil-motion)

Each of the eight peloton calls of `/securite` (« Les annonces ») has a short looping demo that
opens under its row in the lexicon (`app/securite/SignalDemo.tsx`): on the left the club rider
makes the gesture on the bike, on the right the group, seen from above as on the map, does what
the call asks. Built with the oil-motion method (`oil-oil/oil-motion`, skill `ni-oil-motion`),
**baked-video** route, **autonomous-playback** controller (muted, inline, looped; plays when the
row is opened, pause button, rests off screen, still poster under reduced motion).

| File | Role |
|---|---|
| `source/concept-contract.yaml` | what was asked (look, trigger, continuity) |
| `source/motion-brief.yaml` | storyboard per signal, loop rules, sizes |
| `scene.tsx` | every frame as a pure function: `sceneState(id, u)` holds the numbers, `frameSvg` draws them; geometry source of truth |
| `render-frames.tsx` | frames → PNGs through Chromium (`npx tsx`) |
| `build.sh` | budget → frames → MP4s and posters → `public/motion/signal-demos/` |
| `build/motion-budget.json` | delivery + controller choice (`baked-video`, `autonomous-playback`) |
| `build/timeline.json` | frame count and poster frame per signal (copied to `public/…/timeline.json`) |
| `qa/` | contact sheet of each day loop (every 8th frame) |

The rider is the outfit guide's (`app/components/outfit/OutfitRide.tsx`, `RideScene` with
`rings={false}`), posed by `cruisePose` in `ride-pose.ts`: the same pedalling as the ride-off,
without its start and stop. No AI generator (decision 2026-12-07, frames drawn in code like the
outfit chain), so each clip is a closed loop by construction: crank turns are a multiple of 5
(gear 2.6, 16 spokes), the side road travels 2380 units (dashes and speed marks), the plan road a
multiple of its 12-unit dash, and road objects wrap on the road length.
`tests/motion/signal-demos-scene.test.ts` checks that frame `u = 1` draws what frame `u = 0` draws.

## Rebuild

```bash
OIL_MOTION=~/brain/.claude/skills/ni-oil-motion motion/signal-demos/build.sh          # all eight
OIL_MOTION=~/brain/.claude/skills/ni-oil-motion motion/signal-demos/build.sh trou     # one signal
npx vitest run tests/motion/signal-demos-scene.test.ts tests/app/signal-demo.test.tsx
```

Changing a frame count, a poster frame or the size: edit `PLANS` / `WIDTH` / `HEIGHT` in
`scene.tsx` and `--frames`/`--display` in `build.sh`, then rebuild; the timeline and the assets
are regenerated together, never edit `timeline.json` by hand.
