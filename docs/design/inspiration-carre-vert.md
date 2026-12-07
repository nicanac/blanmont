# Design inspiration: /leaderboard, le Carré Vert (2026-12-07, ni-awwwards-ui + ni-awwwards)

## Brief

The season ranking of attendance at club rides (97 riders, 59 rides in December 2026), plus the Panthéon across seasons. Readers are members: "where am I", "who rode on Saturday", "how full were the rides this autumn". The page stays inside the Carte IGN system (`design-system/README.md`): map paper, Archivo on its width axis, spot inks, hairlines, the `SheetHeader` cartouche.

What the old page did (live, 2026-12-07): three equal white cards for the podium (the winner differed only by a green border), then a plain table from rank 4 with a 59-square strip per row that no column lined up with. The season itself (how many came to each ride) appeared nowhere. Rows were `<tr role="button">`, which hides the table semantics from screen readers.

## Concept card

```
Idea:        The season printed like the profile of a route sheet, and the ranking as the woodland of the map.
Metaphor:    An IGN sheet: the elevation profile under the route, green woodland squares, a crosshair to read a point.
Signature:   Scrub the season profile (pointer, drag, arrow keys): the chosen ride is bracketed in every row of the
             attendance matrix below, so "who was there on 11 April" reads down one column.
Emotion:     A precise instrument; the club's season at a glance, then any single Saturday.
Motion verb: "read": the crosshair moves, nothing bounces. Colour transitions 150 ms, `ease-plot`.
Screenshot:  The profile with one green bar, and the matrix below with that column bracketed through the forest.
```

Three concepts were weighed (territories: the map legend, the route sheet, the podium):

| Concept | Anchor | Originality | Fit | Feasibility | Portability (lower is better) |
|---|---|---|---|---|---|
| Woodland matrix: green squares = the "Carré Vert" name = the IGN woodland symbol | the challenge's own name | 4 | 5 | 5 | 1 |
| Season elevation profile: turnout per ride drawn like a route's profile | route sheets the club prints | 4 | 5 | 5 | 2 |
| Stepped podium in relief | generic | 2 | 3 | 5 | 4 |

Picked: the first two, joined by one driver (the chosen ride), because each explains the other and both come from the club's own sheets.

Rest state: still. A ranking is a screen people read; the life is in the scrub and the hover/press states. Written here on purpose (ni-awwwards rule on idle motion).

## References

| Site | Award · score | Why it fits | Borrow | Links |
|---|---|---|---|---|
| Where Opportunity Takes Root | SOTD 28 Nov 2026 · 7.26 (Usability 7.25) | Data visualization tag, infographics element | One figure per section with a plain-language sentence beside it | awwwards.com/sites/where-opportunity-takes-root |
| Justin Jefferson | SOTD + DEV 7 Nov 2026 · 7.26 | Sports stats ("record books") | Records as huge numerals with a short label under them (podium plates) | awwwards.com/sites/justin-jefferson · jjettas.com |
| Baztan Race | HM 28 Oct 2026 | Trail race, interactive GPX maps | The race profile as a primary figure, not decoration | awwwards.com/sites/baztan-race |
| Gravelle du Parc | HM 11 Nov 2026 | Gravel cycling event (see /members brief) | Control transitions 0.18–0.2 s confirm the 150 ms colour transitions | awwwards.com/sites/gravelle-du-parc |

Scan: `/websites/data-visualization/` (2 pages) and `/websites/sports/` (1 page), element category `stats` (12 newest read). The live-site token runs (`tokens.js`) did not complete: the Chrome renderer stopped answering on awwwards.com, so no value below is measured on these sites; every token is the project's own.

## Components

- **Section head**: one per section, a legend line: semiwide uppercase title left, one sentence right, hairline under it (also on the Panthéon).
- **Tableau d'honneur**: three plates standing as podium steps (winner tallest and centred on wide screens, #305 kept); a 6 px base in the rank's ink: route green, ink, relief bistre (amber for the Panthéon winner). The ride count is the largest thing on the plate (`font-wide`, 60–72 px), the name second. Each plate is one native `<button>`.
- **Profil de la saison**: one bar per ride, height = riders present; bistre (relief) with the chosen ride in route green; dashed contour at the average; month axis under the first ride of each month; readout beside it (date, place, distance, present, record, calendar link). Input is a transparent native `<input type="range">` over the profile: hover, drag, touch and arrow keys come from the platform; its focus ring is drawn around the profile.
- **Classement complet**: every ranked rider (podium included) in one matrix; each row's ticks share the same columns as the profile's bars, so the green mass reads as woodland, densest at the top. The chosen ride is bracketed by two hairlines in every row, driven by CSS variables (`--col`, `--n`) so moving it never re-renders 5 000 ticks. Under a 44 rem container a row folds into two lines (#306). The name is a native button in a row header (`<th scope="row">`), stretched over the row.

## Libraries (ni-ui-stack, ni-react-bits)

| Need | Choice | Why |
|---|---|---|
| Foundation | the project's own Carte IGN components | shadcn would bring a second token set; the design system is the foundation here |
| Drawer | existing `MemberDrawer` | already accessible (focus trap, Esc) |
| Ride picker | native `<input type="range">` | keyboard, touch and screen-reader support for free |
| Animated number | none | numbers change only between seasons; a count-up is anti-vibecode sign 24 |
| React Bits standout | none | candidates read (Count Up, Animated List, Spotlight Card, Fade Content): each is either a count-up, a scroll fade (sign 26) or decoration on a working screen; the profile scrubber is the page's one standout |

## Avoid

- Fake buttons on table rows (`<tr role="button">`).
- Count-up numbers and fade-in on scroll.
- Hover-only information: everything the crosshair shows is also in the readout and reachable by keyboard.
- Colour-only meaning: present/absent ticks are also counted in each row's accessible name.
