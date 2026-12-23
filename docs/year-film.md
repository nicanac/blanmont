# Le film de l'année (`/annee/[year]`)

**One red point is one kilometre ridden by one of us.** The film opens on a single beating point,
which bursts into the season's total, printed in its own points. Month after month the points leave
the figures, fall on Blanmont and run the course they were ridden on, over the real relief, while
the figures empty. At the end the same points become the records, the Carré Vert, the favourite
courses and the Heart Line mark.

| Scene | What the points do |
|---|---|
| Départ | One point, then the total in figures; the figures dock at the top as a gauge. |
| Twelve months | Each ride's points drop on Blanmont and run its course. The sheet turns to day in April and back to night in October. |
| Records | Behind the biggest peloton; the toughest ride in storeys of 100 m; every course pulled straight, the longest on top. |
| Carré Vert | One green square per attendance, one column per ride, then the podium. |
| Parcours | The favourite courses, one storey per passage. Left out when no course was ridden twice. |
| Arrivée | The Heart Line mark beats twice, then « Rendez-vous en <year + 1> ». |

A ride without a known course is a circle of its true length through Blanmont, turned toward its
day of the year (January north, July south).

A big season prints one point for 2, 5 or 10 km: `grainUnit` keeps the count under `MAX_GRAINS`
(150 000 on a desktop, 80 000 on a phone), and the first line of the film says which.

## How it plays

- The film loads when the reader gets near it and plays while more than half of it is on screen.
  It stops off screen and in a hidden tab.
- Reduced motion: the last frame, still. The film stays one press away.
- A slow graphics card gets fewer pixels, not a jerky film. Without WebGL2 the season is drawn flat.
- The stage is `aria-hidden`: `SeasonSheet` tells the whole season in text below it.
- In the dark theme the film ends on the night sheet.

Every frame is a function of the time `t` alone, so the page and the MP4 are the same film.
No dependency: raw WebGL2, plus HTML for the lettering.

## Files

| File | Role |
|---|---|
| `app/lib/year-film.ts` | Pure: the film's data (`toFilmData`), timeline, chapters, courses and points. |
| `app/annee/[year]/film/direction.ts` | Pure: camera, light and shape of the points at any `t`; matrices. |
| `app/annee/[year]/film/gl-scene.ts`, `shaders.ts` | WebGL2: relief, sheet, points, peloton. |
| `app/annee/[year]/film/shapes.ts` | Where the points sit in the figures and in the heart. |
| `app/annee/[year]/film/lettering.ts` | The words, as HTML over the canvas. |
| `app/annee/[year]/film/inks.ts` | The inks as numbers; a test keeps them equal to `app/globals.css`. |
| `app/annee/[year]/film/mount-film.ts` | Puts the film in an element: `seek(t)`, `resize`, `destroy`. |
| `app/annee/[year]/film/YearFilm.tsx` | The player. |
| `app/annee/[year]/SeasonSheet.tsx` | The season in text, below the film. |
| `app/annee/[year]/film.json/route.ts` | The film's data as JSON, for the video build. |
| `scripts/year-film-video.ts` | Renders the MP4 or stills into `video/` (git-ignored). |

## Render the MP4

Needs `ffmpeg` and a Playwright Chromium.

```bash
npx tsx scripts/year-film-video.ts --year 2026                    # live data from blanmont.nicode.eu
npx tsx scripts/year-film-video.ts --year 2026 --fixture          # synthetic season, no member data
npx tsx scripts/year-film-video.ts --year 2026 --size 1080x1920   # upright, for a phone
npx tsx scripts/year-film-video.ts --fixture --stills 4,30,60     # a few frames as PNG
```

The film is silent.

## Privacy & GDPR note (Garmin tracks)

The page and `film.json` carry the same data: course outlines, ride facts and podium names, never
member ids. Rides without a linked catalogue trace can fall back to the club segment of a consenting member's
Garmin activity (`app/lib/garmin-ride-tracks.ts`, `GARMIN_API_TOKEN`). Before publication on the
public `/annee/[year]` page and `/annee/[year]/film.json`:

- Timestamps and personal activity metadata are stripped; only the route polyline is kept.
- The first and last `4 km` (`PRIVACY_M = 4000`) around the start/end are trimmed so home addresses
  are never exposed, and only the segment departing from Place de la Féchère during the club window
  is retained.
- Participation relies on explicit member consent (GDPR Art. 6(1)(a)) and can be revoked at any
  time by unsetting `GARMIN_API_TOKEN`.
