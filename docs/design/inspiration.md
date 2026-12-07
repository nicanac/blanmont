# Design inspiration: /members (2026-12-07, ni-awwwards-ui + ni-awwwards)

## Brief

The public directory of the people who run the club: the bureau, the road captains and the other volunteer posts (15 people in December 2026). Visitors are prospective riders ("who will I ride with?") and members ("who do I ask about the jersey order?"). The page must stay inside the Carte IGN system (`design-system/README.md`): map paper, Archivo on its width axis, spot inks, hairline frames, no SaaS cards.

What the old page did wrong (live, 2026-12-07): 15 identical cards in a 4-column grid, the same filler bio ("Membre actif du peloton de Blanmont") and footer ("Club de Blanmont") printed 15 times, no hierarchy between the president and a site admin, a search box and filter pills for 15 people, and selfies of every style side by side.

## Concept card

```
Idea:        The club's people printed on the sheet like a map legend: who holds which post, in the club's own inks.
Metaphor:    A contact sheet of portraits laid on the topographic sheet, developed under a lamp.
Signature:   Portraits printed in one ink (greyscale) develop back to colour under the pointer's light,
             across plate borders (React Bits Chroma Grid mechanism); a hovered or focused plate develops whole;
             on phones a plate develops as it reaches the middle of the screen.
Emotion:     Calm and precise; the people come forward one by one.
Motion verb: "develop": the same radial gesture as the cover sheet (`.carte-develop`).
Screenshot:  The bureau: the président's large plate beside three captioned plates, the light passing over two faces.
```

Rest state: still. The page has no idle loop; the life is in the hover/focus/scroll develop and the existing sheet choreography (`reveal-plate`, `reveal-slide`, `reveal`). Decision recorded here on purpose (ni-awwwards rule on idle motion).

## References

| Site | Award · score | Why it fits | Borrow | Links |
|---|---|---|---|---|
| Applied Arts, Judges | Element (Team) | Directory of people grouped by discipline, uniform B&W portraits | One-ink portraits that unify mismatched photos; grouping by role | awwwards.com/inspiration/judges-applied-arts-2 |
| Sportclub Cambuur, Player profile | Element (Team), PRO | Sports club person page | Huge condensed name, a labelled fact strip under it (Fonction / Aussi / Profil) | awwwards.com/inspiration/player-profile-sportclub-cambuur |
| Breakpoint Tennis Club, Coaches | Element (Team) | Club coaches as "one of them is yours" | Copy angle: the page ends on "ride with them", not on a grid | awwwards.com/inspiration/coaches-breakpoint-tennis-cluv |
| Gravelle du Parc | HM, Nov 2026 | Gravel cycling event, closest subject | Control durations 0.18–0.2 s confirm our 150 ms colour transitions; nothing else borrowed (colourful pastel palette is off-system) | awwwards.com/sites/gravelle-du-parc · gravelleduparc.com |

Scan: `/websites/sports/` and `/websites/typography/` (2 pages each, 119 sites, 27 awarded), elements `team`, `about_us`, `maps`.

## Components

- **Section head**: a line of the map legend: ink swatch (bureau `brand`, captains `vert` like their Carré Vert badge, posts `bistre`), semiwide headline, tabular count, one sentence taken from the posts' definitions in `app/constants/roles.ts`.
- **Bureau**: asymmetric 5/7 split: the président as a feature plate (name in `font-wide`, fact strip), the other officers as horizontal plates.
- **Captains**: a contact sheet of 4:5 plates with captions, no card chrome.
- **Other posts**: an index (gazetteer) hung on the right 7 columns, 4 rem thumbnails.
- **Close**: corner-ticked band "Rouler avec eux", primary `/rejoindre`, outline `/contact`.

## Tokens (measured → kept)

| Token | Measured on | Project now | Decision |
|---|---|---|---|
| Control transition | gravelleduparc.com: 0.18 s / 0.2 s ease | 150 ms colours, `ease-plot` | keep |
| H1 | gravelleduparc.com: 112/112 display | SheetHeader cartouche title | keep (cartouche is mandatory) |
| Spacing step | gravelleduparc.com: 4 / 8 / 16 / 32 / 64 | 4 px base | keep; sections 80–112 px apart |

No new token: everything above maps to `app/globals.css`.

## Avoid

- Search and filter chrome for a list that fits on two screens.
- Filler copy when a member has no bio: print nothing.
- Hover-only information: the develop effect is decoration; names, roles and links are always printed.
- Frame-sequence or AI-generated motion of real members (evaluated with ni-oil-motion: identities of real people must not be generated, and the page has no scrubbed-motion moment that earns a paid generation run).
