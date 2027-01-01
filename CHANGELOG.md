# Changelog

All notable changes to **blanmont** are documented in this file.
Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).






































## [0.174.2] - 2027-01-01

### Chores
- docs(emails): the second mail service is a send-only mail server on the club's own server (#674) (`dc17501b`)
## [0.174.1] - 2027-01-01

### Changed
- perf(annee): the year page keeps the courses of the rides in its cache instead of downloading them again at each visit (`edd675e1`)
## [0.174.0] - 2027-01-01

### Added
- feat(admin): the activity journal has a « Technique » category: error pages, error messages shown to a member, browser and server errors (`a4051a95`)

### Fixed
- fix(galerie): « Transmettre des photos » opens the contact form instead of writing to an e-mail address that does not exist (#671) (`5be6de25`)

### Changed
- perf(traces): the weekend poll, the Saturday vote and the year page no longer read every route in full from the database at each visit (`2ecf1892`)

### Chores
- chore(deploy): a release reuses the installed dependencies, so updates go live faster and use less disk (#670) (`33dc1265`)
## [0.173.0] - 2027-01-01

### Added
- feat(admin): an e-mail the first mail service refuses leaves through a second one, and the dashboard shows the e-mails that did not leave (#669) (`62f60bd8`)
## [0.172.1] - 2027-01-01

### Chores
- docs(admin): one page lists every e-mail of the site, when it leaves, how Resend, DNS and Firebase are set up, and what to check when one does not arrive (#668) (`c399665d`)
## [0.172.0] - 2027-01-01

### Added
- feat(auth): the site's e-mails are printed like the club's map sheet, readable on a phone and at night (`abc2e03c`)
- feat(auth): members change their password from their profile, without an e-mail (`9f3d0960`)
## [0.171.0] - 2027-01-01

### Added
- feat(admin): « Inviter à se connecter » writes the e-mail that tells a new member how to sign in (#666) (`2f30d2d2`)
## [0.170.0] - 2027-01-01

### Added
- feat(auth): signing in is easier: visible password, e-mail you can send again, « Se connecter » on phones, and the club sees who is stuck (#662) (`fe4a1d3f`)
## [0.169.0] - 2027-01-01

### Added
- feat(auth): the e-mail to choose a password comes from the club and opens the club's own page (#663) (`6010765a`)
## [0.168.3] - 2027-01-01

### Changed
- perf(firebase): a route page reads only its own reviews and an article page only its own article, instead of the whole list (#665) (`7ce9345d`)
## [0.168.2] - 2027-01-01

### Fixed
- fix(admin): the end-of-ride e-mail is addressed to the club's reply address, so a no-reply sender no longer bounces on every send (#664) (`2882d2fa`)
## [0.168.1] - 2026-12-29

### Fixed
- fix(admin): « Prévisions de stock » can leave out a test group order, whose pieces looked like real sales after a stock count (#661) (`69922e96`)
## [0.168.0] - 2026-12-29

### Added
- feat(equipement): every club kit article shows its photo from the 2027 price list instead of a drawing (#660) (`e823c693`)
## [0.167.0] - 2026-12-29

### Added
- feat(admin): « Compter le stock » updates every article and size of the club stock on one sheet (#659) (`75696bb8`)
## [0.166.0] - 2026-12-29

### Added
- feat(admin): « Reprendre les anciennes commandes » recreates the Gobik orders placed before the site, member by member, and the stock forecast counts them (#658) (`5255d8b6`)
## [0.165.0] - 2026-12-29

### Added
- feat(admin): « Prévisions de stock » says how many pieces of each size to order from Gobik, with statistics per article and the past orders (#657) (`ef5c89a5`)
## [0.164.2] - 2026-12-28

### Fixed
- fix(admin): after saving a ride, a short loss of connection no longer ends on the error page, and « Réessayer » really loads the page again (#655) (#656) (`e9fdbbe1`)
## [0.164.1] - 2026-12-28

### Fixed
- fix(feedback): « Tester et enregistrer » refuses a GitHub token that can only read, and names the missing rights (#653) (`c6ae9875`)
## [0.164.0] - 2026-12-25

### Added
- feat(brevet): « Le Brevet du comité » teaches the whole back office: 24 short stages in the real pages on an invented club, an exam and a diploma (#652) (`d15c18f0`)
## [0.163.0] - 2026-12-25

### Added
- feat(brevet): « Le Brevet » teaches the whole site: 11 short missions ridden in the real pages with invented data, an exam and a diploma (#651) (`5c05585d`)
## [0.162.4] - 2026-12-23

### Fixed
- fix(groups): GR1 now rides from 28 km/h, right after GR2 (25–28 km/h), on every page (`4a6bf138`)
- fix(a11y): on a ride form, « Ajouter une trace » always moves the cursor to the new line (`7f120363`)
- fix(admin): the statistics count paid fees only among members who owe one, the groups count each person once, and figures and labels read correctly in French (`7c9a7890`)
- fix(a11y): in the admin, Escape closes « Nouveau », closing a window returns to the button that opened it, and the shortcuts shown match the computer in use (`f3d3764c`)
- fix(mobile): on a phone, the admin portraits, save bars and feedback button no longer overlap, and the menu closes at once (`e6b2cd3c`)
- fix(footer): pages no longer download the footer map before a visitor reaches it (`b28458af`)
- fix(rejoindre): the first ride of a trial request can no longer be a past date (`91793f82`)
- fix(admin): an article, member, equipment or route that does not exist says so instead of opening an empty form, and saving a route sheet no longer gives it a status it did not have (`2b0c8559`)
- fix(commandes): the order run tells apart two articles with the same name and shows the day orders were really closed, and the test QR code no longer uses the reference of a real order (`27fd499d`)
- fix(logging): the activity log counts and shows every event of the chosen period, up to 90 days, splits visits after 30 minutes without activity, and keeps the page and device of each sign-in (`f0358196`)
## [0.162.3] - 2026-12-23

### Fixed
- fix(logging): the committee report and the « Analyse » charts count every event of the period instead of the last 400, and a security alert counts once (`855ed604`)
- fix(app): notifications that stopped arriving after the move to blanmont.nicode.eu can be turned on again, and « Mon profil » says when a device no longer receives them (`ce3347df`)
## [0.162.2] - 2026-12-23

### Fixed
- fix(home): the home and year pages fit a phone, and one changelog line per fix of 0.162.1 (#648) (`3702dad4`)
## [0.162.1] - 2026-12-23

### Changed
- perf(admin): the dashboard no longer loads every attendance sheet for nothing (`165e8b4c`)

### Fixed
- fix(profile): a cotisation paid for an earlier season shows as « Expirée » on the pass, the profile, the members list, the check-in and the statistics (`165e8b4c`)
- fix(app): the message « Nouvelle version disponible » appears again after each update of the site (`165e8b4c`)
- fix(admin): a role gives full access only with the exact name Président, Vice-Président, Admin or WebMaster, no longer with any name that contains one (`165e8b4c`)
- fix(galerie): albums reserved for members show a lock instead of a broken picture (`165e8b4c`)
- fix(sondage): the form warns before a new poll closes the open poll of the same weekend and its answers (`165e8b4c`)
- fix(privacy): the names of the season's top three on the year page are shown to signed-in members only (`165e8b4c`)
- fix(admin): the season table of the Carré Vert scrolls inside its card and no longer widens the whole page (`165e8b4c`)
- fix(profile): a phone number that cannot be dialled is refused, for the member and for the emergency contact (`165e8b4c`)
- fix(home): without a ride in the calendar, the next Saturday shows its winter departure at 13h00 instead of 8h30 (`165e8b4c`)
- fix(calendar): a new ride needs a date and a real departure time, and the form asks before a second ride on the same day (`165e8b4c`)
- fix(admin): the edit page of a deleted ride or member says so instead of showing an empty form (`165e8b4c`)
- fix(leaderboard): riders ticked ahead of a ride count from the ride's day on, the new season has its tab from 1 January and visitors no longer read « 0 membres » (`165e8b4c`)
- fix(sondage): the poll list in the administration no longer counts absent members as participants (`165e8b4c`)
- fix(traces): a route without a linked ride no longer says that it was never ridden (`165e8b4c`)
- fix(ui): routes with the same number of votes show the same percentage (`165e8b4c`)
- fix(home): the weather says « indisponible » when the forecast could not be loaded, and « J-14 » only when it is too early (`165e8b4c`)
- fix(sondage): the outfit advice says that its temperature is the felt one (`165e8b4c`)
- fix(landing): the FAQ of Rejoindre names the insurances of the FFBC affiliation: civil liability and bodily injury (`165e8b4c`)
- fix(privacy): the privacy page gives the real length of a session: 14 days (`165e8b4c`)
- fix(admin): the settings, tours and poll guide give the rules of the Sécurité page for groups of 15 riders and more, and the real hour of the automatic poll (`165e8b4c`)
- fix(ui): the list of the « Coureur du jour » shows the groups as GR1 to GR4 (`165e8b4c`)
- fix(le-club): the captains of each group come from the members' records, so Gravel and GR3 can have theirs (`165e8b4c`)
- fix(nav): the menu no longer covers the icons on small laptops: below 1280 px it becomes the phone menu, and « Mon compte » stays on one line (`165e8b4c`)
- fix(admin): the dashboard and the top bar fit on a phone, and the low stock tile has the right colour (`165e8b4c`)
- fix(sondage): the slots and groups table shows every club group, Gravel included, and says when it scrolls on a phone (`165e8b4c`)
- fix(calendrier): on a phone the season strip opens on the current month (`165e8b4c`)
- fix(nav): messages appear under the menu bar and no longer hide the buttons at the bottom of the page (`165e8b4c`)
- fix(nav): page titles no longer break inside a long word, nor in « week-end » (`165e8b4c`)
- fix(ui): every page has its own name in the browser tab, in the back office too (`165e8b4c`)
- fix(leaderboard): on a phone the seasons, « Panthéon » and the month letters are no longer cut or on top of each other (`165e8b4c`)
- fix(mobile): « Gravel » no longer covers its title on Le Club, and Members, the route albums and the route comparison fit a small phone (`165e8b4c`)
- fix(home): once you have answered the poll, the button says « Ma réponse » or « Modifier ma réponse » instead of « J'ai voté » (`165e8b4c`)
- fix(admin): editing a ride or an article shows its stored group or category instead of « Sélectionner… » (`165e8b4c`)
- fix(admin): an unknown record or address keeps the back-office menu and says how to go back (`165e8b4c`)
- fix(admin): the address of the club, dates, poll titles, activity labels and terrain are written as on the rest of the site (`165e8b4c`)
- fix(changelog): every part of the site has a French name on this page, and a technical version says so (`165e8b4c`)
- fix(annee): a year without rides no longer describes a film, and the number of routes is left out when none is linked (`165e8b4c`)
- fix(retours): members who cannot see the reports get the usual page header and the way to send a remark (`165e8b4c`)
- fix(admin): the marks of the season are wide enough to touch, and the buttons and switch of the equipment pages read well in dark mode (`165e8b4c`)
- fix(a11y): badges, labels and links that were too pale are easier to read, in light and dark mode, and lists and titles are announced in the right order (`165e8b4c`)

### Chores
- test(repo): type-check all the tests again, freeze their season, and match the e2e suite to the current site (`165e8b4c`)
- chore(super-board): build tickets from master, the staging branch is abandoned (`165e8b4c`)
- docs(pwa): how the new version prompt compares builds (`165e8b4c`)
## [0.162.0] - 2026-12-23

### Added
- feat(leaderboard): the ranking counts only the check-ins made on the website, the Google Sheet is no longer read (`e5c27b0a`)

### Fixed
- fix(home): the footer no longer flashes the next ride card when a visitor opens the home page (`0e8fbebd`)
- fix(equipment): « Ajouter un équipement » opens the new article form instead of a not-found page (`3f0ccb7c`)
## [0.161.0] - 2026-12-23

### Added
- feat(le-club): the 2026 year page opens on a 52-second film of the season (#645) (`2fc9f0d0`)
## [0.160.1] - 2026-12-22

### Chores
- chore(tooling): enable Understand-Anything and add the project knowledge graph (#637) (`770ad45e`)
## [0.160.0] - 2026-12-22

### Added
- feat(admin): the route planner opens in full screen, with the map edge to edge and the panel on demand (#644) (`ee024df1`)
## [0.159.0] - 2026-12-22

### Added
- feat(admin): in the route planner, drag the route itself to make it pass elsewhere, undo with Ctrl+Z, redo with Ctrl+Y, and go back to any step from the history (#643) (`18a1dffb`)
## [0.158.0] - 2026-12-22

### Added
- feat(admin): the route planner edits any trace point by point, adds water, food and coffee stops, and proposes them along the way (#642) (`12f6e225`)
## [0.157.2] - 2026-12-22

### Fixed
- fix(calendar): on a phone the ride sheet fills the screen again instead of starting halfway and running off the right edge (#638) (`afd3fc74`)
## [0.157.1] - 2026-12-21

### Fixed
- fix(admin): affiliations, logs, gallery, equipment, Carré Vert and statistics searches ignore accents, so « sebastien » finds Sébastien (#641) (`c644c0a8`)
## [0.157.0] - 2026-12-21

### Added
- feat(cron): support direct gzip stream download on backup-db (`08b84e6a`)

### Fixed
- fix(admin): member, photo, attendance, prospect and contact searches ignore accents, so « sebastien » finds Sébastien (#640) (`fb801924`)

### Changed
- refactor(ui): split monolith components into focused subcomponents (`83a33dd0`)
- refactor(motion): replace remaining GSAP reveals with native observers and remove gsap (`b5d0b85a`)

### Chores
- test(a11y): point navbar contrast guard at MobileNavDrawer after split (`119b5893`)
- chore(deps): upgrade firebase-admin to v14 and resolve all audit advisories (`fc7bc448`)
## [0.156.6] - 2026-12-21

### Fixed
- fix(security): restrict Firebase Storage CORS origins to production hosts (`a976015e`)
- fix(annee): sync chapter scrubber, smooth month row reveal, and keep real figures visible before scroll (`473a8838`)

### Changed
- perf(site): compress oversized club photos and refresh validation and year-film docs (`3e724262`)
- refactor(members): replace GSAP spotlight follower with native animation frame (`a39a1f15`)

### Chores
- chore(app): add member loading states, test coverage provider, test tsconfig, and drop legacy Python E2E (`2dff1a20`)
## [0.156.5] - 2026-12-21

### Fixed
- fix(app): a form saved from a tab opened before an update asks for a reload instead of failing with a Next.js error (#635) (`aaff52b6`)
## [0.156.4] - 2026-12-20

### Fixed
- fix(galerie): two albums created in the same millisecond no longer share one id (`3133e57b`)
- fix(traces): without a database the sample route opens its own page instead of a 404 (`3814f4c4`)
- fix(a11y): buttons are named after what they show, and four low-contrast texts are readable (`4c1bcb62`)
- fix(design): the blog tour, route previews, placeholders, dates and page titles follow the club's design system (`4653ba07`)
- fix(auth): sessions end when a role changes, a password is reset or a member is deleted, and health data stays off the phone's storage (`131c10a5`)
- fix(design): on the night sheet the map tiles are dimmed and the GR3 group swatch keeps its amber outline (`b469aafa`)

### Changed
- refactor(admin): one « Ajouter une trace » flow replaces the duplicate trace import pages (`4470bdf8`)
- perf(app): photos load lighter, resized and in AVIF or WebP, on the home, shop, equipment, review and admin pages (`e177890f`)

### Chores
- test(e2e): Playwright signs in, fails on console errors, runs on a phone and in the dark, and checks WCAG 2.2 AA (`8bede4fe`)
## [0.156.3] - 2026-12-20

### Changed
- Pre-launch hardening: SEO, privacy, security, reliability, cached home (audit items 11-21) (#633) (`a45b1ebf`)
## [0.156.2] - 2026-12-20

### Changed
- Pre-launch hardening: VPS-only deploy, privacy/GDPR, display fixes, and tests (#631) (`d5d88aec`)
## [0.156.1] - 2026-12-20

### Changed
- perf: serve hero and blog covers optimized, stop preloading the below-fold slider (`c6b01014`)
## [0.156.0] - 2026-12-17

### Added
- feat(admin): the sidebar sections fold under their title to save space, with the animated Animate UI collapsible (#629) (`b15d3ab1`)
## [0.155.0] - 2026-12-17

### Added
- feat(admin): Animate UI sidebar with icon collapse, rail and hover highlight (#628) (`652d550b`)
## [0.154.2] - 2026-12-16

### Changed
- perf(traces): the route sheet opens at once; today's wind, the calendar rides, the albums and the reviews load in behind map-style placeholders (#627) (`abc75add`)
## [0.154.1] - 2026-12-16

### Fixed
- fix(nav): the entries of the « Le Club » menu now line up row by row across its three columns (#626) (`7962aa7e`)
## [0.154.0] - 2026-12-16

### Added
- feat(members): turn the /affiliation bulletin into a multi-step stepper with per-step validation and a review screen (#624) (`1715a93f`)
## [0.153.0] - 2026-12-16

### Added
- feat(nav): the « Le Club » menu shows its pages in three balanced columns with a photo strip to join the club (#625) (`2f3fc662`)
## [0.152.4] - 2026-12-16

### Chores
- docs(workflow): an issue is closed only once its fix is live on Vercel and on the VPS (nicode-ci/deploy green) (#623) (`360a558d`)
## [0.152.3] - 2026-12-16

### Fixed
- fix(admin): writing a member's NFC tag from Samsung Internet now points to Chrome and the copy link instead of waiting forever (#618) (`f5524671`)
- fix(admin): the PDF programme import skips dates that already have a ride, so the calendar no longer shows a ride twice (#587) (`6bc50ecf`)
- fix(calendrier): « Sorties au programme » in the calendar header counts the rides of the current year, not every ride ever recorded (#565) (`29fdc473`)
- fix(footer): the club line in the footer names road cycling, MTB and gravel (#617) (`a973fdb8`)
## [0.152.2] - 2026-12-16

### Fixed
- fix(admin): « Groupe ou distance » now shows on every ride trace, even a single one, on Traces & Parcours GPS and the ride form (#621) (`5c8f53a0`)
## [0.152.1] - 2026-12-16

### Changed
- perf(sondage): the weekend poll opens at once; the GPS maps and the Saturday vote load in behind map-style placeholders (#620) (`8a51ad19`)
## [0.152.0] - 2026-12-16

### Added
- feat(profile): « Copier le lien de l'étiquette » on the pass lets a member write the NFC tag with an app like NFC Tools, on iPhone too (#619) (`1af05232`)
## [0.151.3] - 2026-12-15

### Fixed
- fix(deploy): mount BuildKit Firebase secret in Dockerfile and guard credential-less builds (#616) (`9eef614c`)
## [0.151.2] - 2026-12-15

### Fixed
- fix(deploy): copy .npmrc into Docker deps stage for legacy-peer-deps (#615) (`8c7325d5`)
## [0.151.1] - 2026-12-15

### Chores
- chore(deploy): add standalone Dockerfile for Dokploy VPS and move crons off Vercel (#614) (`6ec962fd`)
## [0.151.0] - 2026-12-15

### Added
- feat(members): the online affiliation bulletin takes the look of the trial-ride form on /rejoindre: a titled card, numbered steps, pill and card choices, examples in the fields, and the send button at the end (#613) (`061c9246`)
## [0.150.0] - 2026-12-15

### Added
- feat(layout): the key facts under each page title sit side by side on one line when there is room, instead of one under the other (#612) (`6e91444b`)
## [0.149.0] - 2026-12-15

### Added
- feat(carte): « L'année du club » becomes a film you play by scrolling: a red loop leaves Blanmont on 1 January, stops at each month to open its rides, then the records, the Carré Vert and the favourite courses, and the same film renders to MP4 (#611) (`23ef0ef3`)
- feat(home): the next ride's route on the home map sits on a red casing, so it stands out from the map's own red roads (#610) (`f69d1f11`)
## [0.148.1] - 2026-12-14

### Fixed
- fix: jury score card findings (cookie bar, CLS, page turn, SEO, accessibility, gallery) (#609) (`73e945d0`)
## [0.148.0] - 2026-12-14

### Added
- feat(home): the riders' feedback on the home cover folds into a sheet that shows the rider of the day and the route's score; « Tout voir » opens the reasons, the vote and the comments (#608) (`4614e511`)
## [0.147.0] - 2026-12-14

### Added
- feat(admin): the Secrétaire's and Trésorier's dashboard shows the affiliation bulletins to handle, oldest first, and counts them in its header (#606) (`3c27a8dd`)
- feat(ui): pages scroll smoothly with the mouse wheel, and « Aller au contenu » or « Réserver ma sortie d'essai » glide to their section (#607) (`d0b25af1`)
## [0.146.0] - 2026-12-14

### Added
- feat(admin): the dashboard's « Points d'attention » warns about affiliation bulletins to handle (new, or paid with members still to create) (#605) (`8b0ddd45`)
## [0.145.0] - 2026-12-14

### Added
- feat(members): « Bulletin d'affiliation » button next to « Réserver ma sortie d'essai » at the top of /rejoindre (#604) (`683d0000`)
## [0.144.0] - 2026-12-14

### Added
- feat(members): online 2027 affiliation bulletin with back-office settings and requests inbox (#603) (`bb0ee71a`)
## [0.143.0] - 2026-12-13

### Added
- feat(traces): back-office route planner reads the forecast wind on the route (sides, best daylight hour, kit, GPX, save as trace) (#601) (`b0fc5228`)
## [0.142.0] - 2026-12-13

### Added
- feat(carte): /annee pulls out to all of Belgium, no trace cut (#600) (`be7b991f`)
## [0.141.0] - 2026-12-13

### Added
- feat(carte): /annee told as a transit map with riders on the traces (#599) (`a7ae6b0e`)
## [0.140.0] - 2026-12-13

### Added
- feat(accueil): the « Retours » card offers the rider-of-the-day vote, or « Changer mon vote » once you have voted (#598) (`2158476c`)
## [0.139.2] - 2026-12-13

### Fixed
- fix(accueil): in « Ce que le peloton en a pensé », the route most riders reviewed comes first, its words leading the quotes (#597) (`f0e28e14`)
## [0.139.1] - 2026-12-13

### Fixed
- fix(accueil): once you have voted, the rider of the day shows on the post-ride card above the route questions still open (#596) (`6e6eb1a4`)
## [0.139.0] - 2026-12-13

### Added
- feat(carte): « L'année du club » back on the clean relief, carried by living figures: a peloton of little cyclists per ride, one per rider, pedalling its course or circling its column on the clock (#595) (`7aaf176b`)
## [0.138.0] - 2026-12-13

### Added
- feat(carte): « L'année du club » as a 2.5D pixel-art diorama: pixel render with dither and palette ramps, tilt-shift and bloom, trees and villages that turn with the seasons, a pixel peloton on each course, shotcraft camera flights (#594) (`7cb70b48`)
## [0.137.0] - 2026-12-13

### Added
- feat(carte): « L'année du club » turns into a season clock on the relief: one column per ride, as tall as its peloton, and the day's course from a member's Garmin ride when the ride has no trace (#593) (`ce3b75dc`)
## [0.136.0] - 2026-12-13

### Added
- feat(carte): « L’année du club » tells the season on a 3D relief of the territory, ride by ride (#592) (`f69d0be5`)
## [0.135.2] - 2026-12-13

### Fixed
- fix(feedback): « Pas cette fois » after a ride passes one question only, so a route review passed earlier no longer hides the rider-of-the-day vote (#590) (`796e310d`)
## [0.135.1] - 2026-12-13

### Fixed
- fix(feedback): the rider of the day shows the member's profile photo instead of their initials, on the home page and in the calendar drawer (#589) (`828c1dfd`)
## [0.135.0] - 2026-12-13

### Added
- feat(feedback): the rider-of-the-day vote comes first on the home after a ride, « Pas cette fois » skips one question, and the phone app shows the same card (#588) (`caa645a`)
## [0.134.2] - 2026-12-13

### Fixed
- fix(admin): « Carré Vert » shows the riders the weekend poll pre-checked (and those ticked in Pointage Express) as present, and « Retirer » takes them off (#586) (`2d4a705`)
## [0.134.1] - 2026-12-13

### Fixed
- fix(feedback): riders ticked from the Carré Vert sheet now get the rider-of-the-day vote and the route review, and the ride sheet says why when you cannot vote (#584) (`72a5855`)
## [0.134.0] - 2026-12-12

### Added
- feat(feedback): after a ride, the riders vote for the rider of the day, the teammate who made the ride, with a reason and a short note (#583) (`83ccc6e`)
## [0.133.0] - 2026-12-12

### Added
- feat(traces): the route map shows today's wind every 10 km, an arrow in red when it is in your face, amber from the side, green in your back (#582) (`b03f281`)
## [0.132.4] - 2026-12-11

### Fixed
- fix(tooling): guard hooks find their scripts from the worktree, not from CLAUDE_PROJECT_DIR (#581) (`d8d870d`)
## [0.132.3] - 2026-12-10

### Fixed
- fix(securite): align checklist rows across the three columns (#578) (`ede53c9`)
## [0.132.2] - 2026-12-10

### Fixed
- fix(admin): the calendar PDF import works on the live site (PDF reader file was missing from the deploy) (#579) (`737140e`)
## [0.132.1] - 2026-12-10

### Fixed
- fix(admin): search in Ctrl+K finds members by name, ignoring accents (#576) (`edd7b3f`)
- fix(ui): keep the page view transition open until its animations finish (#575) (`e51ddc0`)
- fix(admin): the calendar PDF import reads the file again instead of failing with "DOMMatrix is not defined" (#577) (`fb0d529`)
## [0.132.0] - 2026-12-10

### Added
- feat(ui): show picture and trace upload status and animate page navigation (#572) (`de07eaa`)
## [0.131.1] - 2026-12-10

### Fixed
- fix(members): show custom roles that contain a standard role name (#573) (`5323c7e`)
## [0.131.0] - 2026-12-09

### Added
- feat(traces): validate trace links and probe GPX availability (#569) (`d6879f8`)
## [0.130.6] - 2026-12-09

### Fixed
- fix(admin): the Secrétaire can record the cotisation of an administrator or owner account, the rest of that account stays admin-only (#568) (`ada144f1`)
## [0.130.5] - 2026-12-09

### Fixed
- fix(calendrier): « Peloton au départ » in the ride sheet keeps adding members who vote after Pointage Express was opened for the ride (#567) (`a194fbe`)
## [0.130.4] - 2026-12-09

### Fixed
- fix(calendrier): « Peloton au départ » in the ride sheet lists every member who voted in the weekend poll, like /sondage, even after the poll was re-created (#566) (`920fddf`)
## [0.130.3] - 2026-12-08

### Changed
- perf(app): pages answer faster: the site's server now runs in Paris, next to the club database in Belgium (#564) (`4e33da4`)
## [0.130.2] - 2026-12-08

### Chores
- chore(ci): Vercel builds only master, no more preview deployments per branch (#563) (`9100d50`)
## [0.130.1] - 2026-12-08

### Chores
- test(privacy): align PublicRscPrivacy test with SaturdayRidePage props (#562) (`3ddc06b`)
## [0.130.0] - 2026-12-08

### Added
- feat(sondage): restore the Saturday route vote at the end of the weekend poll, derived from the next ride trace and alternative, with a back-office toggle (#561) (`f064b2a`)
## [0.129.1] - 2026-12-08

### Fixed
- fix(security): apply quick-win security remediations from 2026-12-07 audit (#559) (`05064f1`)
## [0.129.0] - 2026-12-08

### Added
- feat(admin): the attendance chart of the statistics can draw another season over the selected one (« Comparer à ») to compare them (#560) (`39d5d2b`)
## [0.128.2] - 2026-12-08

### Fixed
- fix(admin): the weekday letters of the annual planning sit over their own day again (2 January 2027 under « S ») (#558) (`e419f68`)
## [0.128.1] - 2026-12-08

### Fixed
- fix(leaderboard): every rider of the Carré Vert ranking shows their squares again, like the podium plates (#557) (`377b0e9`)
## [0.128.0] - 2026-12-08

### Added
- feat(leaderboard): the Carré Vert podium and full ranking can be shown for one group (GR1, GR2, VTT…) (#556) (`64276c7`)
## [0.127.0] - 2026-12-08

### Added
- feat(galerie): the gallery viewer plays the videos of an album in a video player instead of showing a still (#555) (`38be11a`)
## [0.126.0] - 2026-12-08

### Added
- ✨ [feat] admin: treasurer dashboard with the cash position; members: responsables as plates (#554) (`b5b69d8`)
## [0.125.0] - 2026-12-08

### Added
- feat(home): the riders' reviews on the home cover show one comment, with « Voir plus d'avis » opening up to five and a link to the trace (#552) (`5f9d9d6`)

### Fixed
- fix(admin): the season import refuses a workbook that names another season, and a --purge mode removes a wrongly loaded one (#553) (`3ff1286`)

### Chores
- chore(agents): merge pull requests only once nicode-ci/verify is green (#551) (`5690278`)
## [0.124.0] - 2026-12-07

### Added
- feat(admin): the year planner copies a day's rides and pastes them on another day from a right-click menu, Ctrl+C / Ctrl+V or the day sheet (#550) (`6ee0d69`)
## [0.123.0] - 2026-12-07

### Added
- feat(traces): optional quick questions in the route review (surface, traffic, effort) (#549) (`8658d19`)
## [0.122.0] - 2026-12-07

### Added
- feat(home): members see the riders' reviews of last weekend's ride on the home cover while its review window is open (#547) (`c5c3a04`)

### Fixed
- fix(carte): extend the page header map across the full width on wide screens (#540) (#548) (`8b2482a`)
## [0.121.0] - 2026-12-07

### Added
- feat(admin): create roles on « Accès & Rôles » and choose the back-office sections each role opens (#546) (`05775b7`)
## [0.120.0] - 2026-12-07

### Added
- feat(admin): admins can load an old Carré Vert season from the club's sorties workbook, checking the header dates and matching each name to a member before saving (#545) (`643f17c`)
## [0.119.1] - 2026-12-07

### Fixed
- fix(messages): opening a conversation or sending a private message no longer ends on the « Hors carte » 404 page (#544) (`a474597`)
## [0.119.0] - 2026-12-07

### Added
- feat(feedback): the route review request after a club ride stays open until Thursday evening, a day the owner can change in Paramètres, and the notification waits on a switched-off phone until then (#541) (`1b97bdb`)

### Chores
- chore(data): admin script to load an old Carré Vert season from the yearly sorties workbook (#543) (`dd04129`)
## [0.118.1] - 2026-12-07

### Fixed
- fix(traces): the route sheet's admin tools no longer show the map-image URL field and the preview button (#542) (`7aae78d`)
## [0.118.0] - 2026-12-07

### Added
- feat(leaderboard): season profile of the club's rides and the full ranking as an attendance matrix (#539) (`2243b2f`)
- ✨ [feat] securite: « Voir la démo » under each peloton call shows the gesture and what the group does (#537) (`693f062`)
- feat(admin): show Belgian public holidays in the year planner (#538) (`656e3ca`)
## [0.117.0] - 2026-12-07

### Added
- ✨ [feat] members: map-legend directory with portraits that develop (#535) (`c6ae974`)
- feat(messages): private messages between members, with their trace reviews in one place (#536) (`883903c`)
## [0.116.1] - 2026-12-07

### Chores
- test(test): update logout logging test for view-as session lookup (#534) (`99433c9`)
## [0.116.0] - 2026-12-07

### Added
- feat(feedback): the day after a club ride, its riders get a notification « Comment était le parcours de samedi ? » that opens the route's review form (#533) (`898f1f0`)
## [0.115.1] - 2026-12-07

### Fixed
- fix(traces): isolate map stacking context and use MemberAvatar with live photos on route reviews (#532) (`9dba08e`)
## [0.115.0] - 2026-12-07

### Added
- ✨ [feat] securite: interactive safety charter (#531) (`403af91`)
## [0.114.0] - 2026-12-07

### Added
- feat(reviews): ask riders to review the ride's trace after a club ride (#530) (`f2912e3`)
## [0.113.0] - 2026-12-07

### Added
- feat(admin): admins can view the site as another member or a visitor (« Voir en tant que… ») to check access rights; saves are simulated (#529) (`6946010`)
## [0.112.0] - 2026-12-07

### Added
- feat(admin): « Nouvelle trace » button next to « Lier » in the trace linker (#526) (`dcb721a`)
## [0.111.0] - 2026-12-07

### Added
- feat(admin): add the ride's alternative in the year planner's day sheet (#525) (`2ccdcd7`)
## [0.110.0] - 2026-12-07

### Added
- feat(calendrier): once dressed, the outfit guide's rider takes the bike and rides off, and the winter jacket wears the club kit (#524) (`b9525c5`)
## [0.109.0] - 2026-12-07

### Added
- ✨ [feat] admin: year planner to plan the whole season on one sheet (#523) (`d5bc087`)

### Fixed
- fix(admin): Statistics open on the current season instead of the newest year with planned rides (#521) (`c130c2c`)
## [0.108.1] - 2026-12-07

### Fixed
- fix(auth): read the navbar photo from the member record, not the session cookie (#522) (`082679e`)
## [0.108.0] - 2026-12-07

### Added
- feat(admin): « Lier une trace à une sortie » shows each ride's forecast wind and suggests catalogue traces that head out into it (#520) (`3fe2996`)
## [0.107.1] - 2026-12-07

### Fixed
- fix(admin): "Par page" dropdown opened off screen on /admin/traces (#514) (`0ac5fac`)
## [0.107.0] - 2026-12-07

### Added
- feat(admin): list sent and scheduled notifications in a filterable table on /admin/notifications (#515) (`64c7772`)

### Fixed
- fix(admin): portal dropdown menus out of clipped containers so « Par page » opens on /admin/traces (#514) (`c5d038f`)
## [0.106.2] - 2026-12-07

### Fixed
- fix(calendrier): rebalance phone ride cards to remove empty space under ride details (#513) (`9519750`)
- fix(calendrier): match the gallery filter chips and phone « Filtres » drawer (#512) (`6e14e10`)
- fix(equipment): open each article on its own page instead of a pop-up (#511) (`2cf040b`)
- fix(equipment): match the gallery filter bar, category chips with counts, and phone « Filtres » drawer (#510) (`608342e`)
## [0.106.1] - 2026-12-05

### Changed
- Visual audit blocks 4–5: captain and admin P1, public P1/P2 (#509) (`dd618a9`)
## [0.106.0] - 2026-12-05

### Added
- feat(calendrier): when « Tenue conseillée » opens, the rider dresses itself for the ride, layer by layer, and re-dresses when you pick Frileux or J'ai chaud (#508) (`b74ceea`)
## [0.105.3] - 2026-12-05

### Changed
- Visual audit rework: sweep, mini-chart kit, member-facing P1 (#507) (`58c9125`)
## [0.105.2] - 2026-12-05

### Fixed
- fix(carre-vert): riders pre-checked from the poll stay ticked on a finished ride instead of vanishing at the next sheet sync (#506) (`ae147b1`)
## [0.105.1] - 2026-12-05

### Fixed
- fix(calendrier): on phone, a ride's sheet gives its content the whole screen — cover and figures scroll away, the tabs stay pinned, the four figures fit on one line and riders show two per row (#505) (`1d01cbd`)
## [0.105.0] - 2026-12-05

### Added
- feat(calendrier): a ride's sheet shows its gallery albums, and admins link the albums taken that day in one click (#504) (`1a9d2d7`)
## [0.104.0] - 2026-12-05

### Added
- feat(traces): a route sheet now shows the club rides that followed the route and their photo albums, plus albums from the same place to check (#503) (`b50d29f`)
## [0.103.0] - 2026-12-05

### Added
- feat(calendrier): a « Tenue conseillée » line under the ride forecast and in the poll says what to wear, with a dressed rider and a checklist to tick while getting ready (#502) (`93f177b`)
## [0.102.1] - 2026-12-05

### Fixed
- fix(galerie): on phone, an album opens full screen and its photos get the whole height — cover and title scroll away, the tools stay pinned, the buttons fit on one line (#501) (`d129b9d`)
## [0.102.0] - 2026-12-05

### Added
- feat(galerie): sharper photos, a full-screen viewer with zoom and slideshow, and albums that come alive as you browse (#498) (`95edbe6`)
## [0.101.1] - 2026-12-05

### Fixed
- fix(navigation): on phones with larger text, the pages no longer slide sideways and cut off the left edge (#500) (`7a7335a`)
## [0.101.0] - 2026-12-05

### Added
- feat(galerie): on phone, seasons and themes move into a « Filtres » panel, so the search, the sort and the albums fit on screen without swiping sideways (#499) (`5885229`)
## [0.100.0] - 2026-12-05

### Added
- feat(ui): every dropdown is now a searchable list — type to find a trace, a member, a group (accents ignored) (#497) (`52bef90`)
## [0.99.0] - 2026-12-05

### Added
- feat(admin): « Personnaliser » on the Quartier Général lets each admin choose the header buttons, drag the sections into their own order and hide the ones they do not need (#496) (`a6ca62c`)
## [0.98.0] - 2026-12-05

### Added
- feat(admin): at the end of a ride the admins and road captains get an e-mail with the riders ticked in Pointage Express and the poll answers not ticked, to check the Carré Vert or correct it (#495) (`1878191`)
## [0.97.1] - 2026-12-05

### Fixed
- fix: participants on one line, newest routes first, no guide button on phones (#494) (`dd58285`)
## [0.97.0] - 2026-12-05

### Added
- feat(admin): « Préremplir » on the events page adds a Saturday and a Sunday ride per weekend for a period, copied from the rides of a reference period, after a preview you can edit (#493) (`0521246`)
## [0.96.1] - 2026-12-05

### Chores
- chore(calendar): script to seed Saturday and Sunday rides for a period from a reference period (#491) (`312c6d7`)
## [0.96.0] - 2026-12-04

### Added
- feat(leaderboard): the Panthéon shows each rider's Carrés Verts season by season as a small line, on the podium cards and in the table (`9996178`)
- feat(traces): the route sheet colours the profile and the map line by grade, draws the route in, streams today's wind over the map with a hide button, and shows how members rated it (`346e60a`)
- feat(traces): route cards show the elevation profile, a « Nuage » view places every route by distance and climb, and the map colours routes by how recently the club rode them, with the OSM / relief switch (`914dd16`)
## [0.95.0] - 2026-12-04

### Added
- feat(home): the season shows as 52 weeks above the timetable, and members see the next ride's route and elevation line on the cover map (`f3ccaec`)
- feat(admin): the QG lists what waits with its count, the age of the oldest item and its page, and shows the next ride's route with its elevation line (`c4d3731`)
## [0.94.0] - 2026-12-04

### Added
- feat(leaderboard): the rider panel shows the season as an attendance strip, and ranks show places gained or lost at the latest ride (▲2) (#488) (`9dcf2da`)
## [0.93.0] - 2026-12-04

### Added
- feat(sondage): click a participant card to open the full name, group, weekend slots with departures and comment (#487) (`681c7fb`)
## [0.92.3] - 2026-12-04

### Fixed
- fix(sondage): participant cards show 3 riders per line with short slot text (pm) and no repeated group (#482) (#485) (`0d53fb2`)
## [0.92.2] - 2026-12-04

### Fixed
- fix(home): the riders announced line and the meeting place beside the hour share one icon column and text size, so their texts line up (#486) (`c541e31`)
## [0.92.1] - 2026-12-04

### Fixed
- fix(galerie): the album cover is picked among the photos of the pasted Google Photos album, no URL to paste (#481) (`e34481c`)
## [0.92.0] - 2026-12-04

### Added
- feat(sondage): group participants by cycling group, photos in the calendar roster (#480) (`cdb0186`)
## [0.91.7] - 2026-12-04

### Fixed
- fix(admin): clear stale sidebar tooltip when the rail closes (#475) (#479) (`1ad1075`)
## [0.91.6] - 2026-12-04

### Fixed
- fix(galerie): an album is created from its Google Photos link, checked as soon as it is entered (#476) (#478) (`3e2de4b`)
## [0.91.5] - 2026-12-04

### Fixed
- fix(home): put the riders and meeting place beside the departure hour (#473) (#477) (`afd1afc`)
## [0.91.4] - 2026-12-04

### Chores
- docs(agents): write commit subjects as member-readable changelog lines (`3086af0`)
- docs(changelog): describe each fix of 0.91.1 to 0.91.3 instead of "review feedback" (`bbbb9c5`)
## [0.91.3] - 2026-12-04

### Fixed
- fix(admin): the back-office side menu stays folded to an icon rail and opens over the page on hover or keyboard focus; Ctrl+B pins it open and the choice is remembered (#466) (`5651e0b`)
- fix(profile): optional blood group on the member pass, shown on the emergency (ICE) card and in its contact file (#467) (`5651e0b`)
- fix(sondage): the « enregistré · modifiable à tout moment » confirmation now sits right under « Quand roulez-vous ? » (#468) (`5651e0b`)
- fix(admin): the notifications page lists which members receive push notifications, with their devices and topics (#470) (`5651e0b`)
## [0.91.2] - 2026-12-04

### Fixed
- fix(admin): « Voir » on the albums list opens the album in the club gallery, and a missing cover shows a placeholder instead of a broken image (#461) (`49bded1`)
- fix(admin): creating or editing an album is a 3-step form in the page (identity, cover and link, publication) instead of a pop-up (#462) (`49bded1`)
- fix(feedback): « Donner un avis » is now a small icon button at the bottom right, with a tooltip on hover (#463) (`49bded1`)
- fix(admin): on the dashboard, the « Saison & Carré Vert » block now sits above « Équipements & Banque » (#464) (`49bded1`)
- fix(admin): « Voir le site » and « Voir la galerie publique » open in the same tab instead of a new one (#465) (`49bded1`)
## [0.91.1] - 2026-12-04

### Fixed
- fix(home): the home cover no longer repeats the map credits (relief, OpenStreetMap); they stay in the footer (#457) (`5e6c351`)
- fix(admin): on the dashboard, « Prochaine sortie » opens the next ride for editing and a new « Trace pour la prochaine sortie » button goes to the same page; « Nouvelle sortie » only shows when no ride is planned (#458) (`5e6c351`)
## [0.91.0] - 2026-12-04

### Added
- feat(stats): season trends, ride calendar, podium, compass rose and route map (#459) (`75039ba`)
## [0.90.3] - 2026-12-04

### Fixed
- fix(home): stop the Gravel group overflowing the weekend board (#455) (#456) (`35e567c`)
## [0.90.2] - 2026-12-03

### Fixed
- fix: nav outside-click, admin sidebar groups, le-club CTA layout (#446 #447 #452) (#454) (`cf90a7c`)
## [0.90.1] - 2026-12-03

### Fixed
- fix(sondage): show estimated group durations on weekend traces (#448) (#451) (`4bf13fd`)
## [0.90.0] - 2026-12-03

### Added
- feat(groups): add the Gravel pace group alongside VTT (#445) (#450) (`01c5468`)
- feat(pwa): prompt open apps to reload when a new deploy is live (#449) (`558211f`)
## [0.89.0] - 2026-12-03

### Added
- feat(badge): revoke a lost NFC badge, admin writes badges, read-back check and issued count (#444) (`5c0b4b8`)
## [0.88.0] - 2026-12-03

### Added
- feat(push): web push for new sondage, new trace and committee messages (#443) (`aa7cb5d`)
## [0.87.2] - 2026-12-03

### Fixed
- fix(sondage): show the member's current photo on poll answers (#442) (`f9bc2bd`)
## [0.87.1] - 2026-12-03

### Fixed
- fix(home): shrink the departure hour on large screens (#441) (`941d5ae`)
## [0.87.0] - 2026-12-02

### Added
- feat(pointage): tick members with signed NFC tags (Web NFC scan + tag writer) (#440) (`66534d5`)
## [0.86.1] - 2026-12-02

### Fixed
- fix(pointage-express): resolve rider groups from attendance, poll and leaderboard (#425) (`dfe4647`)
## [0.86.0] - 2026-12-02

### Added
- feat(pointage): live counts in the header, compact two-row filters (#439) (`6251bdb`)
- feat(app): replace the Mon tableau header block with a tool icon in the navbar (#438) (`7a1a8e8`)
## [0.85.0] - 2026-12-02

### Added
- feat(admin): link-first add-trace that prefills the form from the trace link (#436) (`aea8dc2`)

### Fixed
- fix(admin): topbar controls share one size and line up, main role only (#437) (`9c05eea`)
## [0.84.1] - 2026-12-02

### Fixed
- fix(admin): campaign form in one column, description fields grow with their text (#435) (`ceea56d`)
## [0.84.0] - 2026-12-02

### Added
- feat(admin): whole back office in the Quartier Général grammar, dashboard V1 removed (#434) (`1becc71`)
## [0.83.1] - 2026-12-02

### Fixed
- fix(calendrier): phone layout of the agenda ride card (#433) (`e0af66f`)
## [0.83.0] - 2026-12-02

### Added
- feat(pwa): « Mon tableau », a phone-app home each member composes in its profile (#432) (`a1e2638`)
## [0.82.0] - 2026-12-02

### Added
- feat(pwa): turn the PWA on in production and add « Installer l'app » to the header (#431) (`5520718`)
## [0.81.1] - 2026-12-02

### Fixed
- fix(seo): point every site link at blanmont.vercel.app from one constant (#429) (`77a951b`)
## [0.81.0] - 2026-12-02

### Added
- feat(admin): compact Dashboard V2 header so dashboard fits above the fold (#430) (`29868ae`)
## [0.80.0] - 2026-12-02

### Added
- feat(contact): add public contact form, back-office inbox, and /le-club CTAs (#428) (`a6b9d6e`)
## [0.79.0] - 2026-12-02

### Added
- feat(admin): add Prochain sondage redirect and V1/V2 dashboard switch (#427) (`3a649b6`)
## [0.78.0] - 2026-12-02

### Added
- feat(admin): add Groupe column and search filter to members table (#426) (`02969f1`)
- feat(pwa): installable app and offline page behind a preview-only flag (#424) (`a788580`)
## [0.77.2] - 2026-12-01

### Fixed
- fix(sondage): show group GPX links above the participants on phones (#423) (`79708a9`)
## [0.77.1] - 2026-12-01

### Fixed
- fix(home): replace "Contrôler mon vote" CTA label with "J'ai voté" (#422) (`f2992bf`)
## [0.77.0] - 2026-12-01

### Added
- feat(admin): page the trace library by 10, 20, 50 or all rows (#421) (`7fc4682`)
## [0.76.0] - 2026-12-01

### Added
- feat(admin): trace library with edit links on /admin/traces (#420) (`7bcc408`)
## [0.75.0] - 2026-12-01

### Added
- feat(admin): trace import and editor move into the back office (#419) (`63874bf`)
## [0.74.6] - 2026-12-01

### Fixed
- fix(home): cover GPX download as a text link, like the season timetable (#418) (`4f591d5`)
## [0.74.5] - 2026-12-01

### Fixed
- fix(traces): auto-generate static map thumbnails and route directions (#416) (`a8302b4`)
## [0.74.4] - 2026-12-01

### Fixed
- fix(ui): cover actions span the cartouche, article body fills the header width (#410, #415) (#417) (`f3b5600`)
## [0.74.3] - 2026-12-01

### Fixed
- fix(ui): finish the 2026-11-28 audit (19 issues): tokens, type, copy, a11y (#414) (`8aceca2`)
## [0.74.2] - 2026-12-01

### Fixed
- fix(sondage): GR2+ takes the GR1 trace and GR2− the GR2 trace when they have none (#413) (`1af6d25`)
## [0.74.1] - 2026-12-01

### Fixed
- fix(calendrier): tidy the agenda rows and toolbar, heart loader on every page (#412) (`97fe62c`)
## [0.74.0] - 2026-12-01

### Added
- feat(admin): sortable column headers on the back-office tables (#411) (`b6fdd2c`)
## [0.73.0] - 2026-12-01

### Added
- feat(payments): club payment setup in the back office drives the member QR code (#409) (`98b80d1`)
## [0.72.0] - 2026-12-01

### Added
- feat(admin,profile): add-trace as third block on traces page, wider member orders page (#403) (`ac2b876`)
## [0.71.4] - 2026-11-30

### Fixed
- fix(ui): align button rows on phones across the site (#408) (`44649a5`)
## [0.71.3] - 2026-11-30

### Fixed
- fix(pass): align the member pass header buttons on phones (#407) (`cf19071`)
## [0.71.2] - 2026-11-30

### Fixed
- fix(admin): French labels, no raw enums, no emoji in the back-office copy (#291) (`dc4ecd9`)
- fix(admin): wire the back-office to the day/night sheet, drop dead dark classes (#336) (`6521c58`)
- fix(admin): keep the active sidebar entry in view and cue more entries below (#280) (`64bf624`)
- fix(admin): breadcrumb from the sidebar config, leaf crumbs, 44px topbar targets (#279) (`b935e18`)
- fix(copy): sentence case, week-end, no "!" and French units on the public pages (#316) (`0757d7a`)
- fix(auth): one opaque card, red actions, 44 px links, login context and return to the vote (#329, #330, #331) (`de40cb5`)
- fix(forms): join, blog search and checkout fields use the shared field and label style (#325) (`7f98505`)
- fix(traces): the online map link appears once on the route sheet (#315) (`fea8514`)
- fix(securite): legible, on-palette diagrams on phones (#327) (`f21de7e`)
- fix(ui): one section headline on /rejoindre, /securite, /confidentialite (#333) (`1bcf256`)
- fix(tools): one cartouche head for import, retours and trace edit; plain French controls (#302, #342) (`76990a6`)
- fix(ui): one red action on /rejoindre, /securite and the article (#326) (`735a1cd`)
- fix(admin): pointage summary bar stays in the content column, hairline, dot key (#340) (`5910d90`)
- fix(admin): statistics charts use design-token inks, distinct months and a key (#296) (`52994dc`)
- fix(traces): decimal comma on estimated speeds, no-break spaces before units (#319, #320) (`4450af5`)
- fix(retours): missing GitHub token links the fix, no useless retry, dashed counters (#304) (`92f7ccf`)
- fix(groups): names and paces read from the group settings (#328) (`7e49747`)
- fix(admin): open the portraits page on all members when none has a photo (#295) (`ce2d9b5`)
- fix(admin): one fr-BE format for admin dates, euros, plurals and distances (#278) (`23e5975`)
- fix(equipement): rebuild the catalogue page: one primary action, flat cards, server-loaded data (#310, #311, #322, #323, #319, #320) (`bbd63f7`)
- fix(profile): cartouche on pass and articles, French role/date copy, one member avatar (#299, #300, #341) (`9732f96`)
- fix(admin): one Tous pill, one availability state, photo placeholder on equipment pages (#322, #321) (`10ee2f4`)
- fix(avatars): one existing default avatar, dead .png path read as no photo (#334) (`affeb85`)
- fix(equipement): no 404 on product photos, placeholder shown at once (#321) (`aeb24ae`)
- fix(blog): title, photo, text and share box share one left edge (#348) (`7dce360`)
- fix(members): compact row cards on phones instead of 470 px portraits (#298) (`43df20b`)
- fix(admin): wrap the journal triage filters on phones (#294) (`4c07df0`)
- fix(admin): make the paramètres theme preview readable in both modes (#293) (`fa923dd`)
- fix(home): key facts wrap instead of ending in an ellipsis (#346) (`0a0bc10`)
- fix(hero): show the computed home cards in /admin/hero and mark them automatic (#292) (`2460524`)
- fix(leaderboard): no future season tab, switcher stays on one line (#345) (`86dfe58`)
- fix(footer): scale plate off the town labels, one active style for the theme pill (#347) (`4314fb3`)
- fix(leaderboard): two-line rider rows on phones instead of five labelled rows (#306) (`b05ef6b`)
- fix(leaderboard): one tie-aware ranking and no unexplained bold (#305, #344) (`e6a9303`)
- fix(home): no eyebrow above "Qui roule ce week-end ?", date said once (#354) (`f75b47a`)
- fix(home): reprint the join band on the recessed sheet, one red action (#312) (`5570235`)
- fix(copy): one trial-ride rule, "trois sorties", from a shared constant (#317) (`2efa555`)
- fix(sondage): seasonal slots, French poll title, one group naming and question heading (#297, #303, #343) (`e2c3eba`)
- fix(galerie): badges no longer overlap on phones, single stats source in the cartouche (#307, #308) (`3555e4b`)
- fix(admin): share one photo uploader between create and edit member forms (#287) (`50f5744`)
- fix(admin): print « Feuille » once in cartouche margins, badge beside the h1 (#277) (`031ea3a`)
- fix(admin): keep equipement stock inputs readable on desktop (#286) (`2a75661`)
- fix(footer): sign-in / sign-out entry follows the session (#301) (`52beb90`)
- fix(admin): stack role toggles and campaign totals on phones (#282) (`33f1fdc`)
- fix(admin): keep events rows inside the card on phones (#281) (`189341d`)

### Changed
- refactor(admin): shared buttons, row actions, save bar and form fields (#283, #284, #285) (`7647d66`)
- refactor(admin): one FilterChips control for every status filter (#289) (`2abbf1f`)
- refactor(admin): one header and one section heading for every admin page (#276) (`15735c8`)
- refactor(securite): signals as a legend, steps as numbered lists, one title per step (#349) (`e0cebf1`)
- refactor(ui): one GPX download action on every public page (#314) (`a8f0b67`)
- refactor(ui): public primary actions use the shared Button, no glow (#332) (`00e7cdc`)
- refactor(admin): move headline figures into cartouche legends, drop KPI tile rows (#290) (`c402984`)

### Chores
- chore(admin): drop the unused Button import after the trace linker merge (`f2f96e8`)
- test(securite): match the sentence-case checklist titles (#316, #349) (`a684a03`)
## [0.71.1] - 2026-11-30

### Fixed
- fix(club): keep the two join buttons side by side on narrow screens (#405) (`5fe6e52`)
## [0.71.0] - 2026-11-30

### Added
- feat(shop): header cart with a short list of the order's articles (#404) (`f9a8f04`)
## [0.70.1] - 2026-11-30

### Fixed
- fix(home): balance the vote action and GPX traces on phones (#402) (`f2902b1`)
## [0.70.0] - 2026-11-30

### Added
- feat(admin): link several traces per ride in the trace linker (#397) (`b00237b`)
## [0.69.0] - 2026-11-30

### Added
- feat(home): sheet choreography, scroll and load motion on the home page (#400) (`2d6a3d3`)
## [0.68.0] - 2026-11-30

### Added
- feat(traces): two-block admin page, import from GPX or Strava/Komoot/Garmin link (#399) (`4e39939`)
- feat(shop): member catalogue with cart and checkout ending on the payment card (#398) (`dd2dc70`)
## [0.67.0] - 2026-11-30

### Added
- feat(orders): members can cancel their own unpaid order (#396) (`58ceaac`)
- feat(sondage): hide participants from guests; trace label is a select (#395) (`1d1282f`)
## [0.66.0] - 2026-11-30

### Added
- feat(members): sort members by role importance (président first) (#394) (`c51551f`)
## [0.65.1] - 2026-11-30

### Changed
- perf(traces): cut map tile storm, slim RSC payloads, cache assets & fix Komoot thumbs (#393) (`29206d5`)
## [0.65.0] - 2026-11-30

### Added
- feat(home): "Contrôler mon vote", phone note beside the hour, full-width footer card (#391) (`fadd621`)
## [0.64.0] - 2026-11-30

### Added
- feat(sondage): participants in the form column and trace cards link to the route page (#392) (`a6834bd`)
## [0.63.5] - 2026-11-30

### Fixed
- fix(auth): wait for the session before redirecting on add-trace and the member pass (#273) (#390) (`570030d`)
## [0.63.4] - 2026-11-30

### Fixed
- fix(leaderboard): keep the rider drawer inside the phone viewport (#270) (#389) (`5644986`)
## [0.63.3] - 2026-11-30

### Fixed
- fix(carte): long French words in cartouche titles no longer overflow the panel (#272) (#388) (`1784be0`)
## [0.63.2] - 2026-11-30

### Fixed
- fix(profile): wait for the session check before redirecting to login (#273) (#387) (`2af0808`)
## [0.63.1] - 2026-11-30

### Fixed
- fix(a11y): name icon buttons, links, fields and row checkboxes (#274) (#386) (`05d7781`)
## [0.63.0] - 2026-11-30

### Added
- feat(home): riders announced and GPX link in each group row of the cover (#384) (`93ec956`)

### Fixed
- fix(commandes): name campaign stock lines from the catalogue (#268) (#383) (`eea8db4`)
- fix(schedule): derive rendez-vous and departure copy from the seasonal schedule (#271) (#385) (`d5cb378`)
## [0.62.4] - 2026-11-30

### Fixed
- fix(admin): keep the members table Actions column and ICE chips visible (#269) (#382) (`65e8042`)
## [0.62.3] - 2026-11-30

### Fixed
- fix(calendar): show "J'ai déjà voté" once the weekend poll is answered (#379) (`2eafa47`)
## [0.62.2] - 2026-11-30

### Fixed
- fix(pointage-express): pre-check the poll voters of today's and upcoming rides (#380) (`5335cb0`)
## [0.62.1] - 2026-11-30

### Fixed
- fix(traces): auto-enrich route geometry, backfill all traces & unify sheet render (#381) (`f4c8207`)
## [0.62.0] - 2026-11-30

### Added
- feat(home): departure cover v3 with GPX links beside "Je roule" (#378) (`106d8ce`)
## [0.61.0] - 2026-11-30

### Added
- feat(members): split Nom and Prénom in the admin list and the CSV (#377) (`9c42b93`)
## [0.60.1] - 2026-11-30

### Fixed
- fix(traces): refresh the catalogue without importing firebase/traces (`e89c135`)
- fix(traces): a trace added from a ride shows in the catalogue at once (`503dd30`)
## [0.60.0] - 2026-11-30

### Added
- feat(traces): upgrade route catalogue, GPX pipeline, map & elevation sheets (#374) (`30e6f3c`)
## [0.59.0] - 2026-11-30

### Added
- feat(sondage): Komoot weekend traces, map and GPX download (`822dcb2`)
## [0.58.0] - 2026-11-30

### Added
- feat(sondage): GPX link at the end of each group row (#372) (`195952e`)
## [0.57.1] - 2026-11-30

### Fixed
- fix(calendrier): show weekend poll signups in the ride drawer (#371) (`890fb0f`)
## [0.57.0] - 2026-11-30

### Added
- feat(ui): heartbeat loader built from the app's Heart Line logo (#370) (`0cf05eb`)
## [0.56.0] - 2026-11-30

### Added
- ✨ [feat] traces: script to move Notion-hosted trace files into the club database (#369) (`33aa768`)
## [0.55.4] - 2026-11-30

### Fixed
- 🐛 [fix] sondage: a new weekend poll always starts empty and replaces the old one (#368) (`0a6f020`)
## [0.55.3] - 2026-11-30

### Fixed
- fix(rejoindre): ask Nom and Prénom separately on the trial-ride form (#362) (#367) (`49af0d0`)
## [0.55.2] - 2026-11-30

### Fixed
- fix(home): tighter spacing between home sections on phones (#366) (`6960668`)
## [0.55.1] - 2026-11-30

### Fixed
- 🐛 [fix] home: raise the departure cartouche on phones (#359) (#365) (`ea031c0`)
## [0.55.0] - 2026-11-29

### Added
- ✨ [feat] members, home: Nom/Prénom split, cotisation labels, mobile hero (#362, #359) (#364) (`c0567f3`)
## [0.54.1] - 2026-11-29

### Fixed
- fix(traces): route sheet with one set of actions and visitor-aware parts (#309, #315) (#361) (`4814a58`)
## [0.54.0] - 2026-11-29

### Added
- feat(traces): rebuild the route catalogue for the real data (#360) (`4af4a93`)
## [0.53.0] - 2026-11-28

### Added
- feat(footer): version badge and /nouveautes changelog page (#358) (`6c04b00`)
## [0.52.0] - 2026-11-28

### Added
- feat: several GPX traces per ride and poll respondents pre-checked in Pointage Express (#356) (`413df07`)
## [0.51.2] - 2026-11-28

### Fixed
- fix(auth): close account-takeover paths found in review (`0b63b85`)
- fix(auth): send the first-login email from the server and make admin-set passwords work (`fc42ae2`)
- fix(logging): drop undefined values before writing activity logs (`b9244fc`)
## [0.51.1] - 2026-11-28

### Chores
- docs(design): Impeccable 4.11.1, DESIGN.md from the design-system package, full UI audit (#267) (`7b3c145`)
## [0.51.0] - 2026-11-28

### Added
- feat(traces): add the trace links of calendar rides to the club catalogue (#263) (#266) (`acb6b20`)
## [0.50.3] - 2026-11-28

### Fixed
- fix(members): print each role badge once (#262) (#265) (`1566c30`)
## [0.50.2] - 2026-11-28

### Fixed
- fix(members): store member photos at full quality and serve sized renditions (#260) (#264) (`b77424a`)
## [0.50.1] - 2026-11-28

### Fixed
- fix(sondage): download the weekend GPX like the home page (#259) (#261) (`ff27d32`)
## [0.50.0] - 2026-11-27

### Added
- feat(traces): link a catalog trace to a calendar ride (#255) (#258) (`85656ef`)
## [0.49.4] - 2026-11-27

### Fixed
- fix(traces): serve calendar traces to signed-in members only (#252) (#257) (`02a24ad`)
## [0.49.3] - 2026-11-27

### Fixed
- fix(import): save GPX imports to the club database, not Notion (#254) (#256) (`4c74595`)
## [0.49.2] - 2026-11-27

### Fixed
- fix: visual review batch (#243, #246, #249, #250, #251, #252) (#253) (`006bab4`)
## [0.49.1] - 2026-11-27

### Fixed
- fix(calendrier): show a trace added in the admin at once (#245) (#248) (`eb36ead`)
## [0.49.0] - 2026-11-27

### Added
- feat(sondage): show the weekend GPS trace in the poll legend column (#244) (#247) (`993962f`)
- feat(sondage): share the live poll on WhatsApp (#239) (`b652242`)
- feat(traces): reactivate the traces feature (#229) (`0e8f297`)
- feat(members): CSV export and import of members (#218) (#223) (`814276d`)
- feat(feedback): +1 votes on visual-feedback reports (#216) (#224) (`eb3e7e4`)
- feat(admin): access matrix page and role-filtered back-office UI (#222) (`1be0fe7`)
- feat(checkout): order several articles in one order and one payment (#208) (`b823eca`)
- feat(sondage): group breakdown in header legend, full-width participant list (#207) (`ccae274`)
- feat(admin): role-based access to back-office sections, owner-only settings (#206) (`0bb3f31`)
- ✨ [feat] maillots: group orders, club stock and CODA bank reconciliation (#200) (`0cb5fe7`)
- feat(sondage): print the quick vote inside the map cartouche (#204) (`9c8206a`)
- feat(sondage): one-screen quick vote with weekend slots and GR2 objectives (#198) (`451b03f`)
- feat(feedback): let admins paste the GitHub token in settings (#197) (`43bb281`)
- feat(feedback): reports board for admins and club officers (#196) (`4711b3b`)
- ✨ [feat] security: require cron and session secrets, daily RTDB backup (#188) (`5c7e292`)
- feat(feedback): admin-activated screenshot feedback tool that files GitHub issues (#194) (`cdaf8a6`)
- feat(groups): GR3 in every picker and configured group names across the site (#191) (`9946605`)
- feat(groups): propose merging legacy codes into GR1–GR4 + VTT (#190) (`0e7c7bf`)
- feat: Blanmont Carte IGN design system package and Heart Line app icon (#187) (`7c118e5`)
- feat(admin): let administrators rename cycling groups (#186) (`386c65d`)
- feat(shop): persist equipment orders and add admin tracking (#179) (`39875ef`)
- feat(privacy): restreindre le Carré Vert et les albums photos aux membres connectés (#170) (#171) (`d889a46`)
- ✨ [feat] sentry: install and configure Sentry Next.js SDK (#169) (`47a1500`)
- feat(ui): implement custom navigation-style tooltip for buttons and fix pointage express selection (#138) (`c5989b0`)
- feat(admin): apply La Feuille de Blanmont IGN design system across admin modules (#137) (`e39fde1`)
- feat(galerie): elevate gallery and lightbox craft to La Feuille de Blanmont specifications (#136) (`c55b397`)
- feat(brand): implement heart line logo mark across platform components (#135) (`2af2d6f`)
- feat(home): reorder homepage sections and fix Vercel pnpm deployment issue (#133) (`0f61869`)
- feat(carte): implement ground-up topographic redesign 'La Feuille de Blanmont' with map and slider fixes (#132) (`4f7bc4d`)
- feat(leaderboard): elevate multi-season and hall of fame to impeccable craft standards with vector icons and tests (`5ddf8b2`)
- feat(leaderboard): add multi-season selector and all-time Hall of Fame fidelity rankings (#128) (`a1dee39`)
- feat(admin): add trial ride requests lead management CRM (/admin/prospects) (#127) (`9f6e131`)
- feat(admin): reorganize navigation hierarchy and eliminate duplicate icons (#120) (`70c0471`)
- feat(galerie): refine filter toolbar layout, dual-axis controls, and active chips (#119) (`57dcff5`)
- feat(galerie): implement historical albums migration and editorial gallery viewer (#118) (`3f31fbf`)
- feat(blog): implement editorial prose styling and Cloudinary WYSIWYG image upload (#117) (`fb94d8c`)
- feat(ui): complete dark mode variants for calendar subscription, 404, and error boundary (#113) (`ab0cafe`)
- feat(mobile): enlarge interactive touch targets to 44px minimum (#112) (`2b2aa66`)
- feat(mobile): enlarge 82 interactive touch targets to 44px minimum (#110) (`3ab0679`)
- feat(mobile): adapt interactive touch targets to 44px and fix reduced motion handling (#107) (`dc5550e`)
- feat(ui): add editorial parallax layers, align type ramp, and fix image props (#106) (`cee05b7`)
- feat(sondages): auto-create weekend poll on Mondays with manual sync & editing (#99) (`d4ba046`)
- feat(a11y): harden form controls, modals, and admin UI accessibility (#95) (`7ec15e6`)
- feat(leaderboard): improve accessibility, date formatting and dynamic metadata (#92) (`81e019a`)
- feat(nav): clarify, reorder, and reshape navigation and Le Club menu (#91) (`f806035`)
- feat: implement content-gap features and editorial peloton enhancements (`557a99f`)
- feat: display GPX info on NextRideCard (#86) (`20342a5`)
- feat(admin): add member photo cadrage, positioning and 4:5 cropper (#89) (`04b99f8`)
- feat(ux): add aria-label and focus states to delete buttons (#88) (`ab2d366`)
- 🧪 Add tests for logger (#82) (`56d5c87`)
- Add tests for useImageUpload hook (#77) (`1bad13e`)
- feat: clarify calendrier agenda UX, polish checkout page and e2e testing (#76) (`1296815`)
- feat(calendrier): redesign drawer with debriefs, cycling telemetry, and fix SSR hydration (#74) (`7fa763a`)
- feat(admin): add Capitaine de Route status and member role management (`3614333`)
- feat(admin): create weekend poll based on Saturday ride info and distances (`dc4d76e`)
- feat(ui): harmonize editorial cycling iconography and architectural frames across app (`6335d58`)
- feat(ui): add bespoke cycling icons and refine visual elements across core pages (`7ea7103`)
- feat(auth): restrict account activation to registered members only (`dd2953e`)
- feat(leaderboard): allow clicking attendance dates to view calendar event details (`72752f6`)
- feat(admin): lock admin backoffice strictly to light mode (`434016a`)
- feat(ui): fix navbar presentation icon in light mode and adapt le-club page for dark mode (`79814d9`)
- feat(admin): add interactive 21:9 cropper and visual framing adjustment for hero slider (#63) (`799bd50`)
- feat(ui): adapt leaderboard podium cards, rankings table, and drawer for dark mode (`c713eb8`)
- feat(ui): adapt equipment catalog and loading states for light and dark modes (`0a0fcd7`)
- feat(ui): add header theme toggle and complete light/dark mode styling (`b4e877f`)
- feat(ui): fix homepage double hairline border, add hero telemetry customization and theme toggle (#62) (`b58ec53`)
- feat(ui): trigger hamburger menu earlier and refine group badges on le-club (#61) (`62ce8c8`)
- feat(ui): display 'Mon Compte' label next to user avatar in navbar (#60) (`961f794`)
- feat(admin): hide traces GPS section from navigation and checklist (#58) (`79ffd44`)
- feat(ui,auth): visual typography watermark layers, activation flow, and editorial chronicle (`d72590a`)
- feat(ui): implement hairline stat strips, strip banned kickers and halos, harden a11y across all pages (#57) (`c50d305`)
- feat(ui): polish hero actions, footer ride card deduplication, and weather badge styling (`59da262`)
- feat(admin): implement comprehensive onboarding, tutorials, and driver.js guided tours (#56) (`4d5492f`)
- feat(app): harden resilience, date parsing, error boundaries, and loading states (#55) (`cc4f848`)
- feat(calendar,admin): global multi-month calendar search and admin portal distillation (`a199893`)
- feat(ui): align main pages with Editorial Peloton design system and vector fallbacks (`26b4e95`)
- feat(calendrier): redesign calendar page with editorial cover hero and interactive views (`1f883ca`)
- feat(ui): implement cycling gazette editorial design system across app (`61e0735`)
- feat(home): colorize app subtly and modernize homepage (#50) (`afbc6db`)
- feat(landing): lighten color scheme, streamline CTAs, and create spacious airy layout (`da8b844`)
- feat(landing): amplify landing page with bold athletic design and bento showcase (`c010847`)
- feat(ui): add first-arrival brand kinetic loading animation (`83a9cab`)
- feat(polls): add weekend attendance QCM poll and admin management suite (`e497564`)
- feat(footer): make next ride rendezvous card expandable (`c5865b8`)
- feat(calendar): add iCal sync feed, Open-Meteo weather integration, and 2-step PDF import preview (`ce3a22e`)
- feat(security): secure admin api routes, httponly session auth, and prevent blog xss (`0a6ae60`)
- feat(calendar): move GPX trace card to top of event drawer and top-align brand in footer (`70cc9aa`)
- feat: add Garmin/Strava GPX trace link to calendar events, admin edit, and footer next ride card, and hide traces from header navbar (`d3dbeea`)
- feat: add Carré Vert Google Sheet sync button in admin and display remarks in footer next ride card (`e6833a4`)
- feat(footer): reposition next ride card beside club identity and align navigation below (`550679a`)
- feat(calendar): allow admin click on event to redirect to edit page (`cdc93ad`)
- feat(footer): make next rendez-vous dynamic from calendar with redirect link (`7ce3f18`)
- feat(ai): integrate graft context graph and impeccable design context (`5f411ef`)
- feat(footer): update footer with live club navigation and details (`d882727`)
- feat: migrate leaderboard sync from Notion to Firebase DB (`838d542`)
- feat(leaderboard): update Carré Vert Google Sheet URL to 2026 spreadsheet (`8c17e56`)
- feat(stats): refactor statistics with chart.js and Carre Vert rules (`2828b6c`)
- feat(actions): enhance profile image upload with Cloudinary (`02d6f19`)
- feat(storage): implement Firebase Storage for image uploads (`1340e22`)
- feat(data): add firebase integration and migration scripts (`bd8a26e`)
- feat(ui): add error handling and 404 pages (`63af997`)
- feat(admin): add admin dashboard and authentication enhancements (`f5372d0`)
- feat(blog): add blog system with admin management (`cf11d51`)
- feat(ui): unify TracePreviewForm styling with AddTraceForm (`6c2ecfa`)
- feat(traces): replace browser confirm with Headless UI modal (`3010518`)
- feat(traces): add immediate edit/delete after import (`1f66258`)
- feat(traces): add post-import editing capability (`1cba387`)
- feat(import): add editable distance, elevation and description fields (`751efec`)
- feat(members): filter list to show only club officials (`b056ddd`)
- feat(garmin): add URL input support (`1e2126c`)
- feat(garmin): Implement Garmin Import (GPX) (`c7a5d85`)
- feat: Implement Strava import, GPX download, and Navbar refactor (`7a50967`)
- feat(import): use MUI Snackbar for feedback notifications (`8ad8d55`)
- feat(import): add view trace link and delete option to success notification (`48a8bbb`)
- feat(import): enhance feedback UI with tailwind notification style (`99d4af0`)
- feat(import): add map preview, surface, rating, and improved feedback (`e65d537`)
- feat(import): implement Strava Trace Import (`214fa48`)
- feat(calendar): implement event details drawer with map (`56c12fa`)
- feat(profile): add profile picture upload with crop and zoom (`bdd8b94`)
- feat(profile): add profile photo update functionality (`d2e5bb3`)
- feat(profile): add user profile page and update navbar (`bbb2554`)
- feat(leaderboard): highlight top 3 members per group (`d444917`)
- feat(calendar): add page header (`f1073f1`)
- feat(calendar): implement calendar page & optimize GPX (`6006da2`)
- feat: enhance trace filtering with direction and improve filter UI (`d828771`)
- feat(app): localize to French and complete UI refactor (`f514415`)
- feat(ui): Material UI integration, Direction field, and UX enhancements (`b162a18`)
- feat(filter): add filter feature to the trace page (`d23bb52`)
- feat(trace): refactor doc and add set of instruction for ai (`8772502`)
- feat(poll): implement poll for selecting trace (`d501def`)
- feat(trace-detail): implement trace detail feature (`07d4b7a`)

### Fixed
- fix(navbar): show Admin to officers whose role opens a back-office section (#242) (`ae9cea4`)
- fix(commandes): banque and campagnes pages no longer crash on load (`6cb4081`)
- fix(whatsapp): keep emoji in prefilled WhatsApp messages (#240) (`3258334`)
- fix(feedback): snapshot the scrolled viewport, not the top of the page (#236) (#237) (`f77a66d`)
- fix(ui): footer alignment, members search width, Parcours GPS in Le Club menu (#235) (`6af7bf8`)
- fix(home): let the groups heading use the full width (#226) (`c9ecea1`)
- fix(home): dynamic groups and seasonal departure times in the info strip (#228) (`e5ffaf0`)
- fix(sondage): count members, not coureurs (#227) (`59c6951`)
- fix(calendar): agenda lists next ride first, then past rides newest to oldest (#214) (#221) (`5778480`)
- fix(statistics): remove 3D trophy showcase from stats page (#217) (#220) (`f2a81e0`)
- fix(auth): login pages follow the chosen light/dark theme (#215) (`f7105a7`)
- fix(home): give group names room before their road line (#211) (`e1e26d9`)
- fix(ui): stack data tables into labelled cards on mobile (#209) (#210) (`8ffd723`)
- fix(auth): send the activation link by email instead of returning it (#205) (`3567128`)
- fix(profile): save profile photo URL with the Admin SDK (#199) (`0cdc2a7`)
- fix(profile): downscale cropped avatar so the upload fits the Server Action limit (#193) (`1f3616c`)
- fix(le-club): widen group label column so GRx no longer overlaps the title (#192) (`52514d6`)
- fix(footer): keep the situation map full-bleed on wide screens (#184) (`0cef042`)
- fix(home): prevent mobile collisions in group roads and photo plates (#177) (`efd7d6b`)
- fix(lint): resolve all 213 eslint errors (#176) (`813e0f8`)
- fix(deps): clear critical/high npm audit findings (#174) (`bd3660c`)
- fix(tooling): add Windows path normalization and utf-8 support in super-board scripts (#172) (`076cc14`)
- fix(admin): resolve horizontal tab overflow and modernize admin tutorial modals (#145) (`7cfe6df`)
- fix(stats): differentiate group colors in dynamics chart and elevate admin views (#144) (`bd71572`)
- fix(deps): update pnpm-lock.yaml to synchronize with package.json (#130) (`cc02448`)
- fix(firebase): use Admin SDK for server-side feedback operations (#115) (`00f8bac`)
- fix(ui): remove black bar on hero slider and border clash on PELOTON section (#114) (`059609a`)
- fix(equipment): add optional cut property to Equipment interface and exclude tests from build tsconfig (#109) (`9c3b8a3`)
- fix(ui): polish mobile reviews and drawer footer button alignment (`9005ffe`)
- fix(calendar): prevent mobile line break and fix truncation in shortcut pill (#97) (`f3fb64e`)
- fix(auth): correct badge and notification contrast across authentication flows (#96) (`8e5b640`)
- fix(leaderboard): remove unused imports and add return type to keydown handler (#93) (`c147698`)
- fix(deps): update pnpm-lock.yaml to synchronize with package.json (`ef9dad6`)
- fix(config): disable devIndicators to prevent overlay in admin layout (`15e1004`)
- fix(admin): use fixed portal tooltip for collapsed sidebar navigation (`74e15b3`)
- fix(a11y): address PR review feedback on accessible buttons and map toggle (`d1c647a`)
- fix(deps): resolve peer dependency conflict for Vercel deployment (`ee6e9a4`)
- fix(hero): add no-referrer policy, URL sanitization and image error fallback (#64) (`e4db4bb`)
- fix(auth): implement secure password hashing, secure sessions, and Zod input validation (#59) (`02d0b62`)
- fix: place weekend poll at end of navbar menu and fix top hero layout on /sondage (`4b07b30`)
- fix(navbar): add solid background and contrast to header navigation (`364ac0d`)
- fix(api): fix CalendarEvent import and export in firebase library (`7653e64`)
- fix: improve mobile responsiveness for home page hero and admin layout (`c9b05d8`)
- fix(build): resolve script-related build errors (`663f5c1`)
- fix(build): add missing @emotion/cache dependency (`36149bd`)
- fix: resolve traces page crash and update app components (`9875281`)
- fix(traces): skip empty select values when updating trace (`a35edc9`)
- fix(traces): correct direction and surface options to match Notion schema (`86659ef`)
- fix(notion): implement polyline chunking for >2000 char strings (`95ab9f7`)
- fix(import): fix notification width and syntax (`2324578`)
- fix(import): fix broken trace view link to /traces/[id] (`cfbaef3`)
- fix(import): fix 0km by adding Distance property, fix direction duplicates (`f60b498`)
- fix(import): fix Notion API photos/distance error, embed photos as content blocks (`4526683`)
- fix(import): add photos support, fix distance prop, improve direction handling (`39a41d0`)
- fix(import): fix Notion API error and add Name/Direction fields (`97b983e`)
- fix(calendar): replace broken iframe with map link card (`d19a997`)
- fix(auth): add local storage persistence and prevent reload on upload (`3faa890`)
- fix(profile): split name, add phone, hide id, fix button hover (`afc49c3`)
- fix(leaderboard): implement shared ranking for tied scores (`2c19428`)
- fix(calendar): resolve timezone parsing issue hiding 2026 events (`6fc2db5`)
- fix(calendar): initialize view with current month (`294f6c2`)

### Changed
- 🚀 [release] promote staging to master (issues #150, #163) (`ce7862f`)
- Staging (#162) (`0b8b1a5`)
- Staging (#158) (`da10f93`)
- Staging (#156) (`3031675`)
- style(hero): align background watermark consistently across all pages (#122) (`6c448f7`)
- style(layout): remove repetitive hairline divider below hero titles across all pages (#121) (`d92dbee`)
- Scrape gallery albums from cyclo-blanmont.be (#116) (`f9f8ef5`)
- style(ui): polish transitions and hairline borders across screens (#111) (`67133b2`)
- refactor(ui): eliminate redundant kickers, inert controls, and orphan styles in v2 (#108) (`6fa8491`)
- style(typography): replace 192 arbitrary micro font-sizes with text-xs (#103) (`4b0b0a1`)
- refactor: context architecture optimization and mobile UI polish (#98) (`36e8f6c`)
- Remove unused Firebase Storage in favor of Cloudinary (#85) (`a955a88`)
- perf: Optimize Firebase equipment data seeding with Promise.all() (#79) (`36cca9f`)
- 🎨 Palette: Add ARIA labels to icon-only buttons and aria-expanded to map toggle (`cfecbd7`)
- refactor(traces): temporarily hide traces and GPX catalog routes (`49c5b0d`)
- style(typography): harmonize application-wide typographic system and tokens (`557a189`)
- refactor(ui): apply quieter and refined visual design across the app and home page (`852eaed`)
- refactor: completely remove MUI/Emotion, introduce Sonner toasts, and clean up HTML & dead code (`3acc4bd`)
- style(footer): set 50/50 equal width split between brand block and next ride card (`88397bf`)
- style(footer): align brand block to the top of next ride box (`e1cd98e`)
- refactor: replace Blanmont Cycling Club with Club de Blanmont and remove social links from footer (`03c1658`)
- style: fix Tailwind class ordering in home page stat bar (`a8e7bcb`)
- Initial plan (`4c3bec7`)
- refactor: migrate data source from Notion to Firebase (`8fec2e0`)
- style: unify garmin import page with add-trace card layout (`873d933`)
- refactor(utils): extract duplicate classNames utility to shared cn module (`241885c`)
- **Code Style & Consistency** (vibe-kanban 11a5e052) (`1b0e29d`)
- Potential for invalid data   (vibe-kanban 665b39e5) (`9f662be`)
- Performance Issues (vibe-kanban 0a320dbc) (`ceea744`)
- Mixed Architecture Patterns (vibe-kanban 7af20874) (`d0c1540`)
- review code for improvement (vibe-kanban ed565be0) (`644be69`)
- Refactor: Feature-based architecture and strict typing (`33d3ee3`)
- refactor(nav): mobile overlay and user avatar (`9abade1`)
- refactor(nav): refactor User Menu to Popover style (`bb7306f`)
- refactor(nav): move admin and import links to user dropdown menu (`357283f`)
- style(import): update feedback to top-right notification with actions below text (`fd0c593`)
- style(profile): update buttons to use brand-primary color (`5c07e10`)
- style(profile): redesign page to match product overview layout (`947ffb0`)
- style(calendar): fix color visibility and emphasis - Enable visible black dates for weekends - Add red background styling for weekday events (`84d1877`)
- style(calendar): apply brand colors to dates - Weekdays: Brand Primary (Red) - Weekends: Brand Secondary (Green) (`e234fb0`)
- style(calendar): simplify UI controls - Remove 'Ajouter' and 'Vue mensuelle' buttons - Rename 'Aujourd'hui' to 'Ce mois-ci' (`e2f11f6`)
- Update leaderboard and komoot files (`ba43fbc`)
- bugfix(cors): fix issue with google image caused by cors (`45089be`)
- Initial commit (`d0d8b50`)
- Initial commit from Create Next App (`67b0ff6`)

### Chores
- chore(repo): remove unused tool configs and clean project docs (`3fe8c74`)
- docs(manuel): back-office user manual (PDF, 291 pages) and its sources (`be470c5`)
- chore(agents): keep the Next.js agent rules block that next dev writes (`fbd44f7`)
- chore(test): cap vitest workers at 2 (#225) (`754a185`)
- docs(agents): fixing an issue ships it to production and closes it (#212) (`2908b73`)
- 📝 [docs] architecture: add as-built system design and fix doc drift (#185) (`1c504b5`)
- 🔧 [chore] deps: make graft optional so CI installs survive (#189) (`ba2cc69`)
- chore(ci): switch to Variant C zero-Actions VPS CI & release workflow (`0313276`)
- chore: remove tracked scratch files, refresh stale docs, harden storage rules (#178) (`06b67b4`)
- docs(audit): 2026-11-04 project audit + Brain sync (#173) (`e631712`)
- ci: add verify workflow (tsc, vitest, lint, build, audit) (#175) (`fe3cd3e`)
- 📝 [docs] super-board: add pre-flight readiness checklist (`2f55820`)
- 🔧 [chore] super-board: configure autonomous project pipeline (`d1b1705`)
- docs(admin): update tutorial modals with La Feuille de Blanmont styling (`acaf988`)
- docs(design): align impeccable documentation with La Feuille de Blanmont and git workflow (#134) (`2e76e5a`)
- docs(design): update DESIGN.md and design tokens (#129) (`3169a5d`)
- docs(roadmap): establish comprehensive application audit and master feature roadmap (2026-2027) (#126) (`e830fa7`)
- test(coverage): add comprehensive test suites for api routes, firebase services, and ui components (#125) (`afd8370`)
- docs(design): sync design tokens and harmonize component snippets (#105) (`a455b38`)
- test: add comprehensive test suite across middleware, actions, api, and ui components (#102) (`4912c57`)
- docs(workflow): add git workflow guide and link in conventions (#101) (`9345462`)
- docs(design): automate git flow for document and sync sidecar (#100) (`06d2248`)
- docs(design): update design token definitions in DESIGN.md (`4d1237b`)
- docs(design): refresh DESIGN.md with Stitch schema and Editorial Peloton rules (`f9af88c`)
- test(auth): add unit test suite for member account activation gate (`667e73f`)
- test(e2e): configure playwright webapp testing and server lifecycle (`f874319`)
- test: configure vitest and add comprehensive unit test suite (`caf0917`)
- build(deps): regenerate package-lock.json (`e6986b0`)
- chore: remove package-lock.json (`617166c`)
- chore: update build config and homepage padding (`c272fd2`)
- docs: remove exposed Cloudinary credentials from documentation (`d02374a`)
- chore: update dependencies and project configuration (`41cd8ac`)
- chore: exclude local backups, public uploads and temp files (`f0ba7ec`)
- docs: update AI context and README for full project scope (`056056f`)
- docs: add rule for committing changes after task completion (`ce0e8a9`)
- docs: refactor documentation (`6938089`)
## [0.48.3] - 2026-11-27

### Fixed
- fix(navbar): show Admin to officers whose role opens a back-office section (#242) (`ae9cea4`)

### Chores
- chore(repo): remove unused tool configs and clean project docs (`3fe8c74`)
## [0.48.2] - 2026-11-27

### Fixed
- fix(commandes): banque and campagnes pages no longer crash on load (`6cb4081`)

### Chores
- docs(manuel): back-office user manual (PDF, 291 pages) and its sources (`be470c5`)
- chore(agents): keep the Next.js agent rules block that next dev writes (`fbd44f7`)
## [0.48.1] - 2026-11-27

### Fixed
- fix(whatsapp): keep emoji in prefilled WhatsApp messages (#240) (`3258334`)
## [0.48.0] - 2026-11-27

### Added
- feat(sondage): share the live poll on WhatsApp (#239) (`b652242`)
## [0.47.3] - 2026-11-27

### Fixed
- fix(feedback): snapshot the scrolled viewport, not the top of the page (#236) (#237) (`f77a66d`)
## [0.47.2] - 2026-11-26

### Fixed
- fix(ui): footer alignment, members search width, Parcours GPS in Le Club menu (#235) (`6af7bf8`)
## [0.47.1] - 2026-11-26

### Fixed
- fix(home): let the groups heading use the full width (#226) (`c9ecea1`)
- fix(home): dynamic groups and seasonal departure times in the info strip (#228) (`e5ffaf0`)
- fix(sondage): count members, not coureurs (#227) (`59c6951`)
## [0.47.0] - 2026-11-26

### Added
- feat(traces): reactivate the traces feature (#229) (`0e8f297`)
## [0.46.0] - 2026-11-26

### Added
- feat(members): CSV export and import of members (#218) (#223) (`814276d`)
## [0.45.0] - 2026-11-26

### Added
- feat(feedback): +1 votes on visual-feedback reports (#216) (#224) (`eb3e7e4`)
## [0.44.2] - 2026-11-26

### Chores
- chore(test): cap vitest workers at 2 (#225) (`754a185`)
## [0.44.1] - 2026-11-26

### Fixed
- fix(calendar): agenda lists next ride first, then past rides newest to oldest (#214) (#221) (`5778480`)
## [0.44.0] - 2026-11-26

### Added
- feat(admin): access matrix page and role-filtered back-office UI (#222) (`1be0fe7`)

### Fixed
- fix(statistics): remove 3D trophy showcase from stats page (#217) (#220) (`f2a81e0`)
## [0.43.3] - 2026-11-26

### Fixed
- fix(auth): login pages follow the chosen light/dark theme (#215) (`f7105a7`)
## [0.43.2] - 2026-11-26

### Chores
- docs(agents): fixing an issue ships it to production and closes it (#212) (`2908b73`)
## [0.43.1] - 2026-11-26

### Fixed
- fix(home): give group names room before their road line (#211) (`e1e26d9`)
## [0.43.0] - 2026-11-26

### Added
- feat(checkout): order several articles in one order and one payment (#208) (`b823eca`)

### Fixed
- fix(ui): stack data tables into labelled cards on mobile (#209) (#210) (`8ffd723`)
## [0.42.0] - 2026-11-26

### Added
- feat(sondage): group breakdown in header legend, full-width participant list (#207) (`ccae274`)
## [0.41.0] - 2026-11-26

### Added
- feat(admin): role-based access to back-office sections, owner-only settings (#206) (`0bb3f31`)
## [0.40.1] - 2026-11-26

### Fixed
- fix(auth): send the activation link by email instead of returning it (#205) (`3567128`)
## [0.40.0] - 2026-11-26

### Added
- ✨ [feat] maillots: group orders, club stock and CODA bank reconciliation (#200) (`0cb5fe7`)
## [0.39.0] - 2026-11-26

### Added
- feat(sondage): print the quick vote inside the map cartouche (#204) (`9c8206a`)
## [0.38.0] - 2026-11-26

### Added
- feat(sondage): one-screen quick vote with weekend slots and GR2 objectives (#198) (`451b03f`)
## [0.37.1] - 2026-11-26

### Fixed
- fix(profile): save profile photo URL with the Admin SDK (#199) (`0cdc2a7`)
## [0.37.0] - 2026-11-26

### Added
- feat(feedback): let admins paste the GitHub token in settings (#197) (`43bb281`)
## [0.36.0] - 2026-11-26

### Added
- feat(feedback): reports board for admins and club officers (#196) (`4711b3b`)
## [0.35.0] - 2026-11-26

### Added
- ✨ [feat] security: require cron and session secrets, daily RTDB backup (#188) (`5c7e292`)
## [0.34.1] - 2026-11-26

### Chores
- 📝 [docs] architecture: add as-built system design and fix doc drift (#185) (`1c504b5`)
## [0.34.0] - 2026-11-26

### Added
- feat(feedback): admin-activated screenshot feedback tool that files GitHub issues (#194) (`cdaf8a6`)
## [0.33.2] - 2026-11-26

### Fixed
- fix(profile): downscale cropped avatar so the upload fits the Server Action limit (#193) (`1f3616c`)
## [0.33.1] - 2026-11-25

### Fixed
- fix(le-club): widen group label column so GRx no longer overlaps the title (#192) (`52514d6`)
## [0.33.0] - 2026-11-25

### Added
- feat(groups): GR3 in every picker and configured group names across the site (#191) (`9946605`)
## [0.32.0] - 2026-11-25

### Added
- feat(groups): propose merging legacy codes into GR1–GR4 + VTT (#190) (`0e7c7bf`)
## [0.31.1] - 2026-11-25

### Chores
- 🔧 [chore] deps: make graft optional so CI installs survive (#189) (`ba2cc69`)
## [0.31.0] - 2026-11-25

### Added
- feat: Blanmont Carte IGN design system package and Heart Line app icon (#187) (`7c118e5`)
## [0.30.0] - 2026-11-25

### Added
- feat(admin): let administrators rename cycling groups (#186) (`386c65d`)
## [0.29.2] - 2026-11-25

### Fixed
- fix(footer): keep the situation map full-bleed on wide screens (#184) (`0cef042`)
## [0.29.1] - 2026-11-11

### Chores
- chore(ci): switch to Variant C zero-Actions VPS CI & release workflow (`0313276`)
## [0.29.0] - 2026-11-04

### Added
- feat(shop): persist equipment orders and add admin tracking (#179) (`39875ef`)

### Fixed
- fix(deps): clear critical/high npm audit findings (#174) (`bd3660c`)
- fix(lint): resolve all 213 eslint errors (#176) (`813e0f8`)
- fix(home): prevent mobile collisions in group roads and photo plates (#177) (`efd7d6b`)

### Chores
- ci: add verify workflow (tsc, vitest, lint, build, audit) (#175) (`fe3cd3e`)
- docs(audit): 2026-11-04 project audit + Brain sync (#173) (`e631712`)
- chore: remove tracked scratch files, refresh stale docs, harden storage rules (#178) (`06b67b4`)

## [0.28.0] - 2026-10-12

### Added
- feat(privacy): restreindre le Carré Vert et les albums photos aux membres connectés (#170) (#171) (`d889a46`)

### Fixed
- fix(tooling): add Windows path normalization and utf-8 support in super-board scripts (#172) (`076cc14`)

## [0.27.3] - 2026-10-09

### Changed
- ✨ [feat] sentry: install and configure Sentry Next.js SDK (#169) (`47a1500`)

## [0.27.2] - 2026-10-08

### Changed
- Staging (#156) (`3031675`)
- Staging (#158) (`da10f93`)
- Staging (#162) (`0b8b1a5`)
- 🚀 [release] promote staging to master (issues #150, #163) (`ce7862f`)

## [0.27.1] - 2026-10-07

### Fixed
- fix(stats): differentiate group colors in dynamics chart and elevate admin views (#144) (`bd71572`)
- fix(admin): resolve horizontal tab overflow and modernize admin tutorial modals (#145) (`7cfe6df`)

### Changed
- 🔧 [chore] super-board: configure autonomous project pipeline (`d1b1705`)
- 📝 [docs] super-board: add pre-flight readiness checklist (`2f55820`)

### Chores
- docs(admin): update tutorial modals with La Feuille de Blanmont styling (`acaf988`)

## [0.27.0] - 2026-09-25

### Added
- feat(admin): apply La Feuille de Blanmont IGN design system across admin modules (#137) (`e39fde1`)
- feat(ui): implement custom navigation-style tooltip for buttons and fix pointage express selection (#138) (`c5989b0`)

## [0.26.0] - 2026-09-23

### Added
- feat(carte): implement ground-up topographic redesign 'La Feuille de Blanmont' with map and slider fixes (#132) (`4f7bc4d`)
- feat(home): reorder homepage sections and fix Vercel pnpm deployment issue (#133) (`0f61869`)
- feat(brand): implement heart line logo mark across platform components (#135) (`2af2d6f`)
- feat(galerie): elevate gallery and lightbox craft to La Feuille de Blanmont specifications (#136) (`c55b397`)

### Chores
- docs(design): align impeccable documentation with La Feuille de Blanmont and git workflow (#134) (`2e76e5a`)

## [0.25.0] - 2026-09-22

### Added
- feat(admin): add trial ride requests lead management CRM (/admin/prospects) (#127) (`9f6e131`)
- feat(leaderboard): add multi-season selector and all-time Hall of Fame fidelity rankings (#128) (`a1dee39`)
- feat(leaderboard): elevate multi-season and hall of fame to impeccable craft standards with vector icons and tests (`5ddf8b2`)

### Fixed
- fix(deps): update pnpm-lock.yaml to synchronize with package.json (#130) (`cc02448`)

### Chores
- test(coverage): add comprehensive test suites for api routes, firebase services, and ui components (#125) (`afd8370`)
- docs(roadmap): establish comprehensive application audit and master feature roadmap (2026-2027) (#126) (`e830fa7`)
- docs(design): update DESIGN.md and design tokens (#129) (`3169a5d`)

## [0.24.0] - 2026-09-18

### Added
- feat(mobile): adapt interactive touch targets to 44px and fix reduced motion handling (#107) (`dc5550e`)
- feat(mobile): enlarge 82 interactive touch targets to 44px minimum (#110) (`3ab0679`)
- feat(mobile): enlarge interactive touch targets to 44px minimum (#112) (`2b2aa66`)
- feat(ui): complete dark mode variants for calendar subscription, 404, and error boundary (#113) (`ab0cafe`)
- feat(blog): implement editorial prose styling and Cloudinary WYSIWYG image upload (#117) (`fb94d8c`)
- feat(galerie): implement historical albums migration and editorial gallery viewer (#118) (`3f31fbf`)
- feat(galerie): refine filter toolbar layout, dual-axis controls, and active chips (#119) (`57dcff5`)
- feat(admin): reorganize navigation hierarchy and eliminate duplicate icons (#120) (`70c0471`)

### Fixed
- fix(equipment): add optional cut property to Equipment interface and exclude tests from build tsconfig (#109) (`9c3b8a3`)
- fix(ui): remove black bar on hero slider and border clash on PELOTON section (#114) (`059609a`)
- fix(firebase): use Admin SDK for server-side feedback operations (#115) (`00f8bac`)

### Changed
- refactor(ui): eliminate redundant kickers, inert controls, and orphan styles in v2 (#108) (`6fa8491`)
- style(ui): polish transitions and hairline borders across screens (#111) (`67133b2`)
- Scrape gallery albums from cyclo-blanmont.be (#116) (`f9f8ef5`)
- style(layout): remove repetitive hairline divider below hero titles across all pages (#121) (`d92dbee`)
- style(hero): align background watermark consistently across all pages (#122) (`6c448f7`)

## [0.23.0] - 2026-09-17

### Added
- feat(ui): add editorial parallax layers, align type ramp, and fix image props (#106) (`cee05b7`)

### Changed
- style(typography): replace 192 arbitrary micro font-sizes with text-xs (#103) (`4b0b0a1`)

### Chores
- docs(design): sync design tokens and harmonize component snippets (#105) (`a455b38`)

## [0.22.0] - 2026-09-16

### Added
- feat(a11y): harden form controls, modals, and admin UI accessibility (#95) (`7ec15e6`)
- feat(sondages): auto-create weekend poll on Mondays with manual sync & editing (#99) (`d4ba046`)

### Fixed
- fix(auth): correct badge and notification contrast across authentication flows (#96) (`8e5b640`)
- fix(calendar): prevent mobile line break and fix truncation in shortcut pill (#97) (`f3fb64e`)
- fix(ui): polish mobile reviews and drawer footer button alignment (`9005ffe`)

### Changed
- refactor: context architecture optimization and mobile UI polish (#98) (`36e8f6c`)

### Chores
- docs(design): update design token definitions in DESIGN.md (`4d1237b`)
- docs(design): automate git flow for document and sync sidecar (#100) (`06d2248`)
- docs(workflow): add git workflow guide and link in conventions (#101) (`9345462`)
- test: add comprehensive test suite across middleware, actions, api, and ui components (#102) (`4912c57`)

## [0.21.0] - 2026-09-15

### Added
- feat(nav): clarify, reorder, and reshape navigation and Le Club menu (#91) (`f806035`)
- feat(leaderboard): improve accessibility, date formatting and dynamic metadata (#92) (`81e019a`)

### Fixed
- fix(leaderboard): remove unused imports and add return type to keydown handler (#93) (`c147698`)

## [0.20.0] - 2026-09-14

### Added
- feat(ux): add aria-label and focus states to delete buttons (#88) (`ab2d366`)
- feat(admin): add member photo cadrage, positioning and 4:5 cropper (#89) (`04b99f8`)
- feat: display GPX info on NextRideCard (#86) (`20342a5`)
- feat: implement content-gap features and editorial peloton enhancements (`557a99f`)

### Fixed
- fix(deps): update pnpm-lock.yaml to synchronize with package.json (`ef9dad6`)

## [0.19.1] - 2026-09-11

### Changed
- Remove unused Firebase Storage in favor of Cloudinary (#85) (`a955a88`)

## [0.19.0] - 2026-09-10

### Added
- Add tests for useImageUpload hook (#77) (`1bad13e`)

### Changed
- perf: Optimize Firebase equipment data seeding with Promise.all() (#79) (`36cca9f`)
- 🧪 Add tests for logger (#82) (`56d5c87`)

## [0.18.0] - 2026-09-09

### Added
- feat(ui): add bespoke cycling icons and refine visual elements across core pages (`7ea7103`)
- feat(ui): harmonize editorial cycling iconography and architectural frames across app (`6335d58`)
- feat(admin): create weekend poll based on Saturday ride info and distances (`dc4d76e`)
- feat(admin): add Capitaine de Route status and member role management (`3614333`)
- feat(calendrier): redesign drawer with debriefs, cycling telemetry, and fix SSR hydration (#74) (`7fa763a`)
- feat: clarify calendrier agenda UX, polish checkout page and e2e testing (#76) (`1296815`)

### Fixed
- fix(a11y): address PR review feedback on accessible buttons and map toggle (`d1c647a`)
- fix(admin): use fixed portal tooltip for collapsed sidebar navigation (`74e15b3`)
- fix(config): disable devIndicators to prevent overlay in admin layout (`15e1004`)

### Chores
- test(auth): add unit test suite for member account activation gate (`667e73f`)
- docs(design): refresh DESIGN.md with Stitch schema and Editorial Peloton rules (`f9af88c`)

## [0.17.0] - 2026-09-08

### Added
- feat(ui): fix homepage double hairline border, add hero telemetry customization and theme toggle (#62) (`b58ec53`)
- feat(ui): add header theme toggle and complete light/dark mode styling (`b4e877f`)
- feat(ui): adapt equipment catalog and loading states for light and dark modes (`0a0fcd7`)
- feat(ui): adapt leaderboard podium cards, rankings table, and drawer for dark mode (`c713eb8`)
- feat(admin): add interactive 21:9 cropper and visual framing adjustment for hero slider (#63) (`799bd50`)
- feat(ui): fix navbar presentation icon in light mode and adapt le-club page for dark mode (`79814d9`)
- feat(admin): lock admin backoffice strictly to light mode (`434016a`)
- feat(leaderboard): allow clicking attendance dates to view calendar event details (`72752f6`)
- feat(auth): restrict account activation to registered members only (`dd2953e`)

### Fixed
- fix(auth): implement secure password hashing, secure sessions, and Zod input validation (#59) (`02d0b62`)
- fix(hero): add no-referrer policy, URL sanitization and image error fallback (#64) (`e4db4bb`)
- fix(deps): resolve peer dependency conflict for Vercel deployment (`ee6e9a4`)

### Changed
- refactor(traces): temporarily hide traces and GPX catalog routes (`49c5b0d`)
- 🎨 Palette: Add ARIA labels to icon-only buttons and aria-expanded to map toggle (`cfecbd7`)

### Chores
- test: configure vitest and add comprehensive unit test suite (`caf0917`)
- test(e2e): configure playwright webapp testing and server lifecycle (`f874319`)

## [0.16.0] - 2026-09-07

### Added
- feat(ui): display 'Mon Compte' label next to user avatar in navbar (#60) (`961f794`)
- feat(ui): trigger hamburger menu earlier and refine group badges on le-club (#61) (`62ce8c8`)

## [0.15.0] - 2026-09-02

### Added
- feat(calendrier): redesign calendar page with editorial cover hero and interactive views (`1f883ca`)
- feat(ui): align main pages with Editorial Peloton design system and vector fallbacks (`26b4e95`)
- feat(calendar,admin): global multi-month calendar search and admin portal distillation (`a199893`)
- feat(app): harden resilience, date parsing, error boundaries, and loading states (#55) (`cc4f848`)
- feat(admin): implement comprehensive onboarding, tutorials, and driver.js guided tours (#56) (`4d5492f`)
- feat(ui): polish hero actions, footer ride card deduplication, and weather badge styling (`59da262`)
- feat(ui): implement hairline stat strips, strip banned kickers and halos, harden a11y across all pages (#57) (`c50d305`)
- feat(ui,auth): visual typography watermark layers, activation flow, and editorial chronicle (`d72590a`)
- feat(admin): hide traces GPS section from navigation and checklist (#58) (`79ffd44`)

## [0.14.0] - 2026-09-01

### Added
- feat(home): colorize app subtly and modernize homepage (#50) (`afbc6db`)
- feat(ui): implement cycling gazette editorial design system across app (`61e0735`)

### Changed
- style(typography): harmonize application-wide typographic system and tokens (`557a189`)

## [0.13.0] - 2026-08-31

### Added
- feat(security): secure admin api routes, httponly session auth, and prevent blog xss (`0a6ae60`)
- feat(calendar): add iCal sync feed, Open-Meteo weather integration, and 2-step PDF import preview (`ce3a22e`)
- feat(footer): make next ride rendezvous card expandable (`c5865b8`)
- feat(polls): add weekend attendance QCM poll and admin management suite (`e497564`)
- feat(ui): add first-arrival brand kinetic loading animation (`83a9cab`)
- feat(landing): amplify landing page with bold athletic design and bento showcase (`c010847`)
- feat(landing): lighten color scheme, streamline CTAs, and create spacious airy layout (`da8b844`)

### Fixed
- fix: place weekend poll at end of navbar menu and fix top hero layout on /sondage (`4b07b30`)

### Changed
- refactor: completely remove MUI/Emotion, introduce Sonner toasts, and clean up HTML & dead code (`3acc4bd`)
- refactor(ui): apply quieter and refined visual design across the app and home page (`852eaed`)

## [0.12.0] - 2026-08-27

### Added
- feat(footer): reposition next ride card beside club identity and align navigation below (`550679a`)
- feat: add Carré Vert Google Sheet sync button in admin and display remarks in footer next ride card (`e6833a4`)
- feat: add Garmin/Strava GPX trace link to calendar events, admin edit, and footer next ride card, and hide traces from header navbar (`d3dbeea`)
- feat(calendar): move GPX trace card to top of event drawer and top-align brand in footer (`70cc9aa`)

### Changed
- refactor: replace Blanmont Cycling Club with Club de Blanmont and remove social links from footer (`03c1658`)
- style(footer): align brand block to the top of next ride box (`e1cd98e`)
- style(footer): set 50/50 equal width split between brand block and next ride card (`88397bf`)

## [0.11.0] - 2026-08-26

### Added
- feat(footer): update footer with live club navigation and details (`d882727`)
- feat(tooling): integrate graft context graph and impeccable design context (`5f411ef`)
- feat(footer): make next rendez-vous dynamic from calendar with redirect link (`7ce3f18`)
- feat(calendar): allow admin click on event to redirect to edit page (`cdc93ad`)

### Fixed
- fix(navbar): add solid background and contrast to header navigation (`364ac0d`)

## [0.10.0] - 2026-03-10

### Added
- feat(leaderboard): update Carré Vert Google Sheet URL to 2026 spreadsheet (`8c17e56`)
- feat: migrate leaderboard sync from Notion to Firebase DB (`838d542`)

## [0.9.0] - 2026-02-07

### Added
- feat(stats): refactor statistics with chart.js and Carre Vert rules (`2828b6c`)

### Fixed
- fix(api): fix CalendarEvent import and export in firebase library (`7653e64`)

## [0.8.0] - 2026-02-06

### Added
- feat(actions): enhance profile image upload with Cloudinary (`02d6f19`)
- Initial plan (`4c3bec7`)

### Fixed
- fix: resolve traces page crash and update app components (`9875281`)
- fix(build): add missing @emotion/cache dependency (`36149bd`)
- fix(build): resolve script-related build errors (`663f5c1`)
- fix: improve mobile responsiveness for home page hero and admin layout (`c9b05d8`)

### Changed
- style: fix Tailwind class ordering in home page stat bar (`a8e7bcb`)

### Chores
- docs: remove exposed Cloudinary credentials from documentation (`d02374a`)
- chore: update build config and homepage padding (`c272fd2`)
- chore: remove package-lock.json (`617166c`)
- build(deps): regenerate package-lock.json (`e6986b0`)

## [0.7.0] - 2026-02-04

### Added
- feat(blog): add blog system with admin management (`cf11d51`)
- feat(admin): add admin dashboard and authentication enhancements (`f5372d0`)
- feat(ui): add error handling and 404 pages (`63af997`)
- feat(data): add firebase integration and migration scripts (`bd8a26e`)
- feat(storage): implement Firebase Storage for image uploads (`1340e22`)

### Changed
- refactor: migrate data source from Notion to Firebase (`8fec2e0`)

### Chores
- chore: exclude local backups, public uploads and temp files (`f0ba7ec`)
- chore: update dependencies and project configuration (`41cd8ac`)

## [0.6.0] - 2026-01-07

### Added
- feat(import): add editable distance, elevation and description fields (`751efec`)
- feat(traces): add post-import editing capability (`1cba387`)
- feat(traces): add immediate edit/delete after import (`1f66258`)
- feat(traces): replace browser confirm with Headless UI modal (`3010518`)
- feat(ui): unify TracePreviewForm styling with AddTraceForm (`6c2ecfa`)

### Fixed
- fix(traces): correct direction and surface options to match Notion schema (`86659ef`)
- fix(traces): skip empty select values when updating trace (`a35edc9`)

### Changed
- review code for improvement (vibe-kanban ed565be0) (`644be69`)
- Mixed Architecture Patterns (vibe-kanban 7af20874) (`d0c1540`)
- Performance Issues (vibe-kanban 0a320dbc) (`ceea744`)
- Potential for invalid data   (vibe-kanban 665b39e5) (`9f662be`)
- **Code Style & Consistency** (vibe-kanban 11a5e052) (`1b0e29d`)
- refactor(utils): extract duplicate classNames utility to shared cn module (`241885c`)
- style: unify garmin import page with add-trace card layout (`873d933`)

## [0.5.0] - 2025-12-29

### Added
- feat(leaderboard): highlight top 3 members per group (`d444917`)
- feat(profile): add user profile page and update navbar (`bbb2554`)
- feat(profile): add profile photo update functionality (`d2e5bb3`)
- feat(profile): add profile picture upload with crop and zoom (`bdd8b94`)
- feat(calendar): implement event details drawer with map (`56c12fa`)
- feat(import): implement Strava Trace Import (`214fa48`)
- feat(import): add map preview, surface, rating, and improved feedback (`e65d537`)
- feat(import): enhance feedback UI with tailwind notification style (`99d4af0`)
- feat(import): add view trace link and delete option to success notification (`48a8bbb`)
- feat(import): use MUI Snackbar for feedback notifications (`8ad8d55`)
- feat: Implement Strava import, GPX download, and Navbar refactor (`7a50967`)
- feat(garmin): Implement Garmin Import (GPX) (`c7a5d85`)
- feat(garmin): add URL input support (`1e2126c`)
- feat(members): filter list to show only club officials (`b056ddd`)

### Fixed
- fix(calendar): resolve timezone parsing issue hiding 2026 events (`6fc2db5`)
- fix(leaderboard): implement shared ranking for tied scores (`2c19428`)
- fix(profile): split name, add phone, hide id, fix button hover (`afc49c3`)
- fix(auth): add local storage persistence and prevent reload on upload (`3faa890`)
- fix(calendar): replace broken iframe with map link card (`d19a997`)
- fix(import): fix Notion API error and add Name/Direction fields (`97b983e`)
- fix(import): add photos support, fix distance prop, improve direction handling (`39a41d0`)
- fix(import): fix Notion API photos/distance error, embed photos as content blocks (`4526683`)
- fix(import): fix 0km by adding Distance property, fix direction duplicates (`f60b498`)
- fix(import): fix broken trace view link to /traces/[id] (`cfbaef3`)
- fix(import): fix notification width and syntax (`2324578`)
- fix(notion): implement polyline chunking for >2000 char strings (`95ab9f7`)

### Changed
- style(profile): redesign page to match product overview layout (`947ffb0`)
- style(profile): update buttons to use brand-primary color (`5c07e10`)
- style(import): update feedback to top-right notification with actions below text (`fd0c593`)
- refactor(nav): move admin and import links to user dropdown menu (`357283f`)
- refactor(nav): refactor User Menu to Popover style (`bb7306f`)
- refactor(nav): mobile overlay and user avatar (`9abade1`)
- Refactor: Feature-based architecture and strict typing (`33d3ee3`)

## [0.4.0] - 2025-12-23

### Added
- feat(calendar): implement calendar page & optimize GPX (`6006da2`)
- feat(calendar): add page header (`f1073f1`)

### Fixed
- fix(calendar): initialize view with current month (`294f6c2`)

### Changed
- Update leaderboard and komoot files (`ba43fbc`)
- style(calendar): simplify UI controls - Remove 'Ajouter' and 'Vue mensuelle' buttons - Rename 'Aujourd'hui' to 'Ce mois-ci' (`e2f11f6`)
- style(calendar): apply brand colors to dates - Weekdays: Brand Primary (Red) - Weekends: Brand Secondary (Green) (`e234fb0`)
- style(calendar): fix color visibility and emphasis - Enable visible black dates for weekends - Add red background styling for weekday events (`84d1877`)

### Chores
- docs: add rule for committing changes after task completion (`ce0e8a9`)
- docs: update project context and README for full project scope (`056056f`)

## [0.3.0] - 2025-12-19

### Added
- feat(ui): Material UI integration, Direction field, and UX enhancements (`b162a18`)
- feat(app): localize to French and complete UI refactor (`f514415`)
- feat: enhance trace filtering with direction and improve filter UI (`d828771`)

### Changed
- bugfix(cors): fix issue with google image caused by cors (`45089be`)

## [0.2.0] - 2025-12-18

### Added
- Initial commit (`d0d8b50`)
- feat(trace-detail): implement trace detail feature (`07d4b7a`)
- feat(poll): implement poll for selecting trace (`d501def`)
- feat(trace): refactor doc and add contributor instructions (`8772502`)
- feat(filter): add filter feature to the trace page (`d23bb52`)

### Chores
- docs: refactor documentation (`6938089`)

## [0.1.0] - 2025-12-10

### Added
- Initial commit from Create Next App (`67b0ff6`)
