# Outfit guide — dressing chain (oil-motion)

The rider of `RideOutfitGuide` dresses itself for the ride's band when the guide opens
(`app/components/outfit/OutfitMotion.tsx`). Built with the oil-motion method
(`oil-oil/oil-motion`, skill `ni-oil-motion`), **baked-video** route, **segment-playback** controller.

| File | Role |
|---|---|
| `source/concept-contract.yaml` | what was asked (look, interaction, continuity) |
| `source/motion-brief.yaml` | keyframes K0–K5, clip chain, band → state map |
| `source/identity-bible.md` | the rider's fixed appearance |
| `palette.json` | day and night inks and the club heart-line logo: shared by the frames and the live ride |
| `render-frames.mjs` | draws every frame in code (SVG → Chromium); geometry source of truth |
| `build.sh` | frames → masters → budget → compile → `public/motion/outfit-dress/` |
| `build/motion-budget.json` | delivery + controller choice (`baked-video`, `segment-playback`) |
| `build/timeline.json` | the compiled timeline (copied to `public/…/timeline.json`, read by the page) |
| `build/compile-*.json` | compile reports (all frames keyframes, sizes) |
| `pilot/` | first clip, keyframes and page evidence + `approval.json` (oil-motion pilot gate) |
| `qa/` | contact sheets of the 101 frames |

The ride-off that follows the dressing (side view on the bike) is not baked: it is drawn live by
`app/components/outfit/OutfitRide.tsx` from the pure kinematics of `ride-pose.ts`, in the outfit of
the state the video settled on.

No AI generator: the frames are drawn in code (decision 2026-12-05, no ZenMux), so the chain is
continuous by construction (frame `20·i` is keyframe K(i), the hold of each segment is the first
state of the next).

## Rebuild

```bash
OIL_MOTION=~/brain/.claude/skills/ni-oil-motion motion/outfit-dress/build.sh
npx vitest run tests/components/OutfitMotion.test.tsx tests/lib/segment-player.test.ts
```

Changing the frame count or size: update `render-frames.mjs` (`SEG`, `WIDTH`, `HEIGHT`), the
`--segment` bounds and `--frames`/`--display` in `build.sh`, the Motion Brief, then rebuild: the
budget, the timeline and the assets are regenerated together; never edit `timeline.json` by hand.
