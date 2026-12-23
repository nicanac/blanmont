# Le film de l'année (`/annee/[year]`)

The season is told as one film on the Blanmont survey sheet: a red loop leaves Blanmont on
1 January and comes home on 31 December, with one stop per month. A month with rides opens a
sheet (rides, attendance, km together); then the records, the Carré Vert, the favourite courses
and the arrival card. The look comes from the app-tour Motion film (topo sheet, red route,
numbered stops, unfolding sheets, badges, chips with leader lines).

One timeline, two outputs:

| Output | How the timeline is driven |
|---|---|
| The page | Scroll: the film section is `duration × 100 px` tall, its sticky stage plays the second the scroll has reached. Reduced motion: the last frame, no scrubbing. |
| MP4 | HyperFrames seeks the same renderer frame by frame (`hf-seek` and a paused GSAP timeline). |

## A season with a finished video

A season listed in `app/lib/year-video.ts` opens on its video (`film/YearVideo.tsx`, files in
`public/films/`) in place of the scroll-driven film; the season's detail follows either one. 2026 has
one: 52 s, 1080p, with sound. It is a HyperFrames project kept outside this repository.

- The player never starts by itself, and loads only the poster and the file's header before that.
- A video's figures do not follow the season: `figuresAsOf` is printed under it.
- To replace one, export H.264 at 30 fps with `-movflags +faststart` and no metadata, under 16 MB, and give
  it a new file name: `/films/*` is cached for a year.

```bash
ffmpeg -i master.mp4 -vf fps=30 -c:v libx264 -preset slower -crf 30 -pix_fmt yuv420p \
  -c:a aac -b:a 128k -movflags +faststart -map_metadata -1 public/films/annee-2026-v2.mp4
```

## Files

| File | Role |
|---|---|
| `app/lib/year-film.ts` | Pure: the film's data (`toFilmData`), its timeline, chapters, camera, stage layout. |
| `app/lib/year-film-sheet.ts` | Pure: the sheet drawing, the loop and where each day sits on it. |
| `app/annee/[year]/film/mount-film.ts` | Draws the stage and paints any instant with `seek(t)`. A frame depends on `t` alone. |
| `app/annee/[year]/film/YearFilm.tsx` | The scroll-driven section with the chapter links. |
| `app/annee/[year]/film.json/route.ts` | The film's data as JSON, for the video build. |
| `scripts/year-film-video.ts` | Builds the HyperFrames project in `video/annee-<year>/` (git-ignored). |

## Render the MP4

```bash
npx tsx scripts/year-film-video.ts --year 2026            # live data from blanmont.nicode.eu
npx tsx scripts/year-film-video.ts --year 2026 --fixture  # synthetic season, no member data
cd video/annee-2026
npx hyperframes check --json
npx hyperframes preview
npx hyperframes render
```

The film is silent: add a music bed in HyperFrames (an `<audio id>` in `index.html`) if the
video is shared with sound.

## Privacy & GDPR note (Garmin tracks)

Rides without a linked catalogue trace can fall back to the club segment of a consenting member's
Garmin activity (`app/lib/garmin-ride-tracks.ts`, `GARMIN_API_TOKEN`). Before publication on the
public `/annee/[year]` page and `/annee/[year]/film.json`:

- Timestamps and personal activity metadata are stripped; only the route polyline is kept.
- The first and last `4 km` (`PRIVACY_M = 4000`) around the start/end are trimmed so home addresses
  are never exposed, and only the segment departing from Place de la Féchère during the club window
  is retained.
- Participation relies on explicit member consent (GDPR Art. 6(1)(a)) and can be revoked at any
  time by unsetting `GARMIN_API_TOKEN`.
