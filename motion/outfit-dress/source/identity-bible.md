# Identity Bible: the outfit-guide rider

- Front view, A-pose, feet on a hairline ground at y 199 of the 150×225 viewBox; never moves.
- Outline: one 0.8 hairline in the sheet ink (ink by day, snow by night). No face features.
- Bare zones: paper-2 by day, night-3 by night (the map legend's "Peau").
- Helmet: always on, ink by day / snow by night, three vents in the ground colour.
- Jersey: Route Red (brand by day, brand-vif by night) with a brand-strong side panel and a dashed paper zip.
- Bib shorts: ink (day) / night-line-strong (night), straps over the base layer.
- Layers: arm and leg warmers bistre 45° hatching; gilet amber; windproof ink-3 / snow-3;
  winter jacket in the club kit (Route Red body, ink yoke, side panels, hem, cuffs and collar,
  white chest band, the white heart-line logo on the wearer's left chest);
  tights ink-2; thermal tights cross-hatched; neck warmer and headband bistre; cap ink-2.
- Geometry source of truth: `render-frames.mjs` (`G`, `S`); inks and logo: `palette.json`.
- Ride-off (side view, `OutfitRide.tsx`): same inks and outfit per state, white bike with a hairline
  ink outline and the red heart on the down tube; kinematics in `ride-pose.ts`.
