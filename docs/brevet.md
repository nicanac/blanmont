# Le Brevet: member onboarding

`/brevet` teaches a member the whole site by riding it: a 74.5 km loop on the real roads around Blanmont, 11 controls, one skill at each, an exam at the arrival and a printed diploma. Every gesture is made in the real screens of the site, with an invented club: nothing reaches the real one.

| Page | What it is |
|---|---|
| `/brevet` | The hub: progress, the course page by page, first real steps, « Comment faire… » search, and a table of who is where (administrators only) |
| `/brevet/<mission>` | A control: 3 to 6 steps, 2 or 3 questions, a stamp |
| `/brevet/epreuve` | The exam, « Le grand samedi »: 10 objectives with no instructions, 8 needed |
| `/brevet/libre` | The practice club without a coach |
| `/brevet/revision` | The questions due today, 5 at a time |
| `/brevet/certificat` | The diploma, one A4 page landscape |

Open to everybody. A visitor's progress stays in the browser and goes to the club when they sign in.

## Why it is built this way

Read in December 2026:

| Finding | Source | What it gave |
|---|---|---|
| Tours the person starts are finished twice as often as those that pop up (67 % against 31 %). 3 or 4 steps: 72 to 74 % finished; 7 steps and more: 16 % | [Chameleon, 550 M data points](https://www.chameleon.io/blog/mastering-product-tours) | Nothing opens by itself; missions of 3 to 6 steps, each with a button to start |
| Reading a tutorial does not make people better at the task (91 % success with, 94 % without), and the task feels harder | [Nielsen Norman Group](https://www.nngroup.com/articles/mobile-tutorials/) | The person does the gesture; a step is over when the result is there, not when « Suivant » is clicked |
| Help works when it is interactive, asked for, and easy to find again | [Nielsen Norman Group](https://www.nngroup.com/articles/onboarding-tutorials/) | « S’entraîner sur cette page » in the header of each page; the « Comment faire… » search |
| Median completion of product tours: 29 % | [Produktly, 464 products](https://dev.to/olli_produktly/onboarding-benchmarks-from-real-data-across-464-saas-products-median-tour-completion-is-29-1-2-101n) | One skill at a time, two minutes, resumable anywhere |
| A real, separate place to practise, then a check of the result | [Salesforce Trailhead](https://trailhead.salesforce.com/en/content/learn/modules/trailhead_playground_management/create-a-trailhead-playground) | The practice club, the checked steps, the exam |
| Being questioned again after a delay is what makes knowledge stay | [Review of retrieval practice](https://pubmed.ncbi.nlm.nih.gov/25150680/) | Questions come back after 1, 3, 7, 21 and 60 days |

Hosted tools ([Userpilot, Appcues, UserGuiding, Chameleon, Userflow, WalkMe](https://userpilot.com/blog/product-tour-software/)) cost from about $240 a month, send member data to a third party and have neither practice data nor a check of what was done. Open-source libraries ([list](https://www.usertour.io/blog/open-source-onboarding-tools-2026)) only light an element. `driver.js` stays in use for the back-office tours.

## How it works

| Part | Where |
|---|---|
| Course, controls, altitude | `app/data/brevet-route.json`, written by `scripts/generate-brevet-route.mjs`; read by `app/lib/brevet/course.ts` |
| The invented club (people, rides, poll, routes, messages, orders), built around today's date | `app/lib/brevet/world.ts` |
| The real screens, fed with that club | `app/lib/brevet/screens.ts`, `app/components/brevet/PracticeScreens.tsx` |
| What a server action does during the practice | `app/lib/brevet/practice-actions.ts` |
| Coach: finds the next thing to use, lights it, recognises that it is done | `app/lib/brevet/{steps,dom,play}.ts`, `app/components/brevet/use-coach.ts` |
| Missions and exam | `app/lib/brevet/missions/` |
| Progress and its merge between devices | `app/lib/brevet/progress.ts`, `use-progress.ts`, `/api/brevet/progress`, RTDB `brevet/<memberId>` ([database.md](database.md)) |

Each step offers « Pourquoi ? » and « Montrez-moi » (a hand does it). The stamp says how much help was used: **En solo** (none), **En relais** (half the steps at most), **Dans la roue** (more). Riding a control again keeps the better one.

### Nothing gets out

The practice pages load as full pages, so the locks live and die with them (`BrevetPractice.tsx`). Four locks:

1. **Server actions.** A client component calls them through `viaPractice('name', () => realAction)` (`app/lib/brevet/gate.ts`). On every normal page this is the real action, unchanged. During the practice, only the practice version can run; one that is missing throws.
2. **Requests.** `fetch` lets through reads, the progress and the bug report. Anything else is stopped and written to the console.
3. **Links.** They open the practice screen. A download or an outside link is announced instead of followed.
4. **Device features.** Notifications, NFC writing and the badge revocation are out of reach.

`tests/brevet/practice-locks.test.ts` walks every file the practice loads and fails when a server action is called without `viaPractice`, or has no practice version.

## Keeping it right

- **A label changed on the site.** Bold text in a lesson is a label exactly as the site shows it. `tests/brevet/lessons.test.ts` fails when it no longer exists: change the lesson with the button.
- **A new server action in a screen of the practice.** Wrap it in `viaPractice` and add it to `practice-actions.ts`.
- **A new mission.** Add its card to `catalogue.ts` (village, act, minutes, pages it `teaches`), its lesson to `missions/`, its village to `STOPS` in the route script, run the script, and update `MISSION_COUNT`. Then ride it with « Montrez-moi » from start to finish.
- **A new page of the site.** Add it to `screens.ts` and `PracticeScreens.tsx`, with the view taken out of the page so that both draw the same one.
- **Dates.** The invented club follows today's date. `tests/brevet/world.test.ts` builds it for 800 days in a row.

## Tests

- Unit: `npx vitest run tests/brevet tests/api/brevet-progress-route.test.ts`.
- End to end: `npx playwright test 11-brevet`. It rides the 11 missions and the exam with « Montrez-moi », on a computer and on a phone. `brevet:speed` in the browser's local storage makes the demonstrations faster; it also opens `window.brevetExam`, which the exam test uses. Accessibility of the pages is in `09-accessibility.spec.ts`.
