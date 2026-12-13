# Prompt 57: sector template looks (the plan and the record)

Twenty-five new starter looks, one for each sub-sector Deloitte lists under its six industries, each with its own colours and its own
background drawn in code: vector-style drawings of things from that sector. The eighteen generic looks stay exactly as they are. After this
the library starts with 43 looks. No screen is restyled, no list or column is added, and the schema stays at version 11.

This file is the plan (Phase 0). Each phase adds its record at the end.

## 1. Where this work sits

The prompt asks for a branch `pms-57-sector-looks` from `main`. A cloud session can push only to its own branch, and the owner asked for
this prompt in the same session as Prompt 56, so the work is on **`claude/focused-mendel-l16min`, on top of Prompt 56** (commit fbb68fd).
The prompt allows that ("if Prompt 56 is merged too, use it"). Nothing of Prompt 56's screens is changed here.

## 2. What the code does today (read, not changed)

| File | What it holds |
|---|---|
| `migration/src/lib/brand/template-starters.js` | `STARTERS` (18 looks: key, name, industry, primary, accent, plate, art), `ART_KINDS` (six kinds), `paintArt` (the page's three tones top to bottom, then the kind's shapes in white and the accent), `starterTemplate`, `startersToInstall` (by `StarterKey`; a look that is there is never written over) |
| `migration/src/lib/brand/asset-image.ts` | `artUrl` (a small picture for a card or a preview) and `preparedArt` (the picture saved as a client's or a template's own file, a JPEG at the slot's size) |
| `migration/src/lib/brand/asset-specs.js` | The background slot: 1,536 x 2,048 px, 3:4, at most 350 KB |
| `migration/src/lib/brand/scrim.js` | The dark layer the participant page puts over any background picture: 63%, worked out so that white words keep 4.5:1 even over a pure white picture |
| `migration/src/lib/brand/brand-studio.js` | `brandReport` (the contrast checks), `draftFromTemplate`, `tonesOf`, `artLookOf`; `safeArt` accepts a kind made of lower-case words and hyphens |
| `migration/src/lib/admin/templates-list.js` | `templateProblems` (what blocks a template's save: every failing check but the accent rows), `sectionsOf` |
| `migration/src/lib/setup/starter-templates.js`, `migration/src/setup/StarterTemplatesCard.svelte` | Setup's Check and Install, and their words. The counts already come from `STARTERS.length`; two header comments say "18", and the card says "three for each industry" |
| `scripts/test-template-starters.js`, `scripts/test-setup-starters.js` | The node tests that pin the 18, their colours, the drawing's rules and the install |
| `server/data/brandtemplates.json` | The local server's 18 |

**Who carries the starters.** The admin page (through `asset-image.ts`) and Setup. The participant page does not, and must not
(`npm run test:bundle` fails if it grows; `npm run analyze:bundle` shows what each page carries).

## 3. The 25 looks

The sector is the first word of the name, so the Templates tab and the apply dialog show it with no new field. The second part is a plain
description of the drawing. Keys are the industry's short name and the sector, unique and stable; a look's kind of drawing is the sector's name.

Colours are the prompt's, except the four marked, which fail the checks the existing test holds every starter to (the primary stored as
the page draws it; the accent visible as the thin rule). Each was moved the smallest step that passes, keeping its hue, as Prompt 54 did.

| # | Industry | Name | Key | Primary | Accent | Plate | Drawing (kind) |
|---|---|---|---|---|---|---|---|
| 1 | Consumer | Automotive: Open Road | `consumer-automotive` | #1D2B3A | #E4572E | dark | `automotive`: a road in perspective with a dashed centre line, speed streaks, wheel and gear arcs |
| 2 | Consumer | Retail: High Street | `consumer-retail` | #A62639 | #F2B134 | light | `retail`: shopping bags and tags, a scalloped awning edge, a barcode band |
| 3 | Consumer | Hospitality: Evening Lobby | `consumer-hospitality` | #5A3E36 | #D9A441 | dark | `hospitality`: a hotel skyline with lit windows, a service bell, wine glasses |
| 4 | Consumer | Transport: Route Map | `consumer-transport` | #0F5E7A | #F28F3B | light | `transport`: route lines with station nodes, arrows, a stack of containers |
| 5 | Consumer | Consumer products: Shelf Line | `consumer-products` | **#2E6D4E** | **#F4A45D** | light | `consumer-products`: boxes, bottles and jars on shelves |
| 6 | Energy, Resources & Industrials | Energy: Wind and Sun | `eri-energy` | #0B6E6E | #E8B923 | light | `energy`: wind turbines, power lines, a sun arc |
| 7 | Energy, Resources & Industrials | Manufacturing: Shop Floor | `eri-manufacturing` | #35495E | #F28C28 | light | `manufacturing`: interlocking gears, a conveyor, sawtooth factory roofs |
| 8 | Energy, Resources & Industrials | Mining: Deep Seam | `eri-mining` | #3E3A35 | #C98A2B | dark | `mining`: layered strata, faceted crystals and rocks, crossed tools |
| 9 | Energy, Resources & Industrials | Utilities: Grid and Water | `eri-utilities` | #1B5E8A | **#61B8B7** | light | `utilities`: pylons and cables, water drops, a pipe network |
| 10 | Energy, Resources & Industrials | Chemicals: Lab Bench | `eri-chemicals` | #4B2E83 | #5BC0BE | dark | `chemicals`: hexagonal molecules, flasks, rising bubbles |
| 11 | Financial Services | Banking: Stone Columns | `fs-banking` | #12355B | #C9A227 | light | `banking`: classical columns under a pediment, coin stacks, a fine grid |
| 12 | Financial Services | Insurance: Safe Harbour | `fs-insurance` | #1F4D4A | #E2A03F | light | `insurance`: shields, umbrella arcs, rings of protection |
| 13 | Financial Services | Investment management: Rising Line | `fs-investment-management` | #17202E | #3FB68B | dark | `investment-management`: a rising line chart, candlesticks, a pie segment |
| 14 | Financial Services | Real estate: City Skyline | `fs-real-estate` | #7A3B2E | #E0B15C | light | `real-estate`: a city skyline, rooflines, a key |
| 15 | Government & Public Services | Defence: Radar Watch | `gps-defence` | #2B3A2F | #B9A05A | dark | `defence`: radar rings and a sweep, compass lines, direction chevrons (no insignia, no weapon) |
| 16 | Government & Public Services | Justice: Fair Scales | `gps-justice` | #3B2F4A | #C7A44C | dark | `justice`: scales, columns, a gavel |
| 17 | Government & Public Services | Healthcare services: Steady Pulse | `gps-healthcare-services` | #0F6B73 | **#EE9FA2** | light | `healthcare-services`: a plain cross in white, a heartbeat line, open hands |
| 18 | Government & Public Services | Public infrastructure: Long Span | `gps-public-infrastructure` | #2D4F73 | #E9A23B | light | `public-infrastructure`: a cable-stayed bridge, a road, cranes |
| 19 | Life Sciences & Health Care | Pharmaceuticals: Helix | `lshc-pharmaceuticals` | #5B2A86 | #3DBE9E | dark | `pharmaceuticals`: capsules and pills, a DNA helix, molecule links |
| 20 | Life Sciences & Health Care | Medical technology: Clear Signal | `lshc-medical-technology` | #0A4F8F | #2EC4B6 | light | `medical-technology`: device outlines, a pulse waveform, circuit lines |
| 21 | Life Sciences & Health Care | Healthcare providers: Care Ward | `lshc-healthcare-providers` | **#0C6E6D** | **#F2A75B** | light | `healthcare-providers`: a hospital building with a plain cross, a stethoscope curve |
| 22 | Technology, Media & Telecommunications | Tech: Circuit Board | `tmt-tech` | #1F2A5A | #38D5E6 | dark | `tech`: circuit traces, nodes, code brackets |
| 23 | Technology, Media & Telecommunications | Entertainment: Spotlight | `tmt-entertainment` | #4A1F5E | #F25C54 | dark | `entertainment`: a film strip, spotlight beams, a play triangle |
| 24 | Technology, Media & Telecommunications | Telecom: Open Signal | `tmt-telecom` | #0B4F9C | #1ED0C0 | light | `telecom`: signal waves, a tower, connected nodes |
| 25 | Technology, Media & Telecommunications | Digital media: Play Screen | `tmt-digital-media` | #14213D | #FCA311 | dark | `digital-media`: a play button, a pixel grid, stacked screens, waveforms |

Counts by industry: 5, 5, 4, 4, 3, 4. With the generic three each: 8, 8, 7, 7, 6, 7, which is 43.

**The four colour moves** (checked with `brandReport` before any code):

| Look | The prompt's value | Adopted | Why |
|---|---|---|---|
| Consumer products | primary #2F6F4F, accent #F4A259 | #2E6D4E, #F4A45D | the page draws this primary a step darker for white words, and a starter stores what the page draws; the accent against the page was 2.98:1, under 3:1 |
| Utilities | accent #4FB0AE | #61B8B7 | the accent against the page was 2.70:1 |
| Healthcare services | accent #E56B6F | #EE9FA2 | the accent against the page was 1.98:1 |
| Healthcare providers | primary #0E7C7B, accent #F2A65A | #0C6E6D, #F2A75B | the primary, as for Consumer products; the accent was 2.99:1 |

The other 21 are the prompt's values. As with the first 18, on a light plate no accent that shows on the page also reaches 3:1 as the ring
round the logo plate, so the 14 light-plate looks draw no accent ring (the page's own fallback; an accent row never blocks a save). The 11
dark-plate looks pass every check.

## 4. How a drawing is organised

- A new module of scenes beside the starters in `migration/src/lib/brand/` (made in Phase 2): one small function per sector, `(pen, width, height)`, in a frozen map `SCENES`
  keyed by kind, and a handful of shared helpers on `pen` (a line or polyline, a rectangle with rounded corners drawn from arcs, a circle or
  arc, a filled shape, a row of repeats, a gear, a building with windows). `template-starters.js` imports it: `ART_KINDS` becomes the six
  generic kinds and then the 25, and `paintArt` paints the same three-tone base and then calls the scene. An unknown kind still draws the
  plain page.
- **Three layers, flat:** a large faint foreground (filled silhouettes), a mid layer (outlined objects), and fine lines. White and the
  look's accent only, each between 0.04 and 0.16 of opacity: the range the six kinds use and the existing test holds.
- **Where things go:** the scene sits in the lower third and at the sides; the middle band, where the welcome words and the button are, has
  at most faint long lines crossing it. A test holds that no filled shape lies inside the middle box.
- **Sizes:** every measure is a fraction of the picture's width and height, so the scene holds on a phone upright, an iPad either way and
  a desktop. It is the same every time: no randomness at all (positions come from small fixed tables and index arithmetic).
- **What is never drawn:** a real brand, logo or trademark, a car model, an insignia, a flag or national symbol, a weapon, a person's
  likeness. The cross on the two healthcare looks is a plain plus shape in white, never red on white. Hands are an outline of two curves.
- Only canvas calls every supported browser has: paths, arcs, curves, rectangles, dashes. No `roundRect`, no filters, no text, no fonts.

## 5. Size expected

About 25 to 30 lines of drawing a scene on shared helpers: an estimated 24,000 to 30,000 characters of source for the new file, about 8,000
to 10,000 B gzip in the admin page and the same in Setup. The admin page stands at 845,878 B of its 860,000 B (14,122 B of room), so the
budget should not need to rise; `scripts/bundle-budget.js` gets a `PHASE_57` entry with the numbers before, and the test holds the
participant page to 195,220 B, unchanged. If the scenes cost more than the room, the drawing is tightened first, and a rise is asked for
only with the measured number.

## 6. Phases and tests (each test written first and shown failing)

| Phase | Work | Tests |
|---|---|---|
| 1. The data | The 25 looks in `STARTERS` (after the 18, which do not move); Setup's words read the count; the two header comments | `scripts/test-template-starters.js`: 43 looks; the first 18 exactly as they were; 5, 5, 4, 4, 3, 4 sector looks with the table's names, colours and plates; unique keys; every colour passes the checks. `scripts/test-setup-starters.js`: a site with the 18 gets "43 looks, 25 new" and Install adds 25; a second run adds none; an edited look is never written over; a site with nothing gets 43; the Overview's line. Setup's card no longer says "three for each industry" |
| 2. The drawings | The scenes file, its 25 scenes, the contact sheet | Each scene draws something over the base at the four sizes (phone upright, iPad upright and on its side, desktop); the same calls twice; white and the accent only, 0.04 to 0.16; no filled shape in the middle box; finite coordinates at a small size; 25 kinds, each different from the others. In a browser (Chromium): the prepared picture of every look is under 350 KB, and the words over it pass. A script writes the contact sheet of all 43, plain and as a guest sees them under the scrim, to a folder `REFACTOR-57-looks` under `docs/design/` |
| 3. Show it | The Templates tab and the apply dialog with 8 looks in a section and long names; the local server's seed (43) | Browser tests: no sideways scroll at 1,024, 1,280 and 1,440 px and on a phone, names wrap inside their card, keyboard order, axe |
| 4. Sweep | All gates, the documents (README, DECISIONS, QA-TESTING, the places that say 18), the final report | |

Tests that pin "18" change only because the owner decided the count changes; the commit says so. No request baseline is expected to
change (Install writes one item a look, as before); if one does it is amended with `--amend` and an explanation.

## 7. Baseline (commit fbb68fd, this machine, Node 22.23)

| Gate | Result |
|---|---|
| `npm test` | 2,901 tests: 2,900 pass, 0 fail, 1 skipped |
| `npm run check:svelte` | 604 files, 0 errors, 0 warnings |
| `npm run test:bundle` | 73 pass. Participant 195,220 B gzip; admin 845,878 B of 860,000 B; Setup 933,965 B (no budget) |
| `npm run docs:check` | Clean; 37 unused exports, each in the baseline |

The browsers here are as `docs/REFACTOR-56.md` says: one Chromium, no WebKit or Firefox. The browser failures that are this machine's and
not the code's are listed there (section 18); none is in a Setup or Templates spec.

## 8. Open questions for the owner

Each has what will be done if there is no answer.

- **Q1. The names.** The second part of each name ("Open Road", "High Street") is mine. Without an answer: as the table has them. A name
  can be changed later on the Templates tab without harm, since a look is told by its key.
- **Q2. How strong the drawings are.** The prompt keeps the drawings in the existing faint range (at most 16% white or accent), and the
  participant page then lays its 63% dark layer over any background. That layer is what guarantees the words read, whatever the picture.
  So a scene will be quiet on a guest's screen, as the 18 are, and "this is automotive at a glance" may be weaker there than on the
  Templates tab's cards. Without an answer: the existing range is kept, the contact sheet of Phase 2 shows every look both plain and as a
  guest sees it, and I stop there for you to judge. Stronger ink (say up to 30%) would not harm readability, because the dark layer is
  worked out for a pure white picture, but it is a change to a rule the prompt set, so it is yours to decide.
- **Q3. Order within an industry.** Without an answer: the three generic looks first, then the sector looks in the prompt's order. On a
  site that already has looks, Install puts the new ones after what is there (as it does today).
- **Q4. The cross.** A plain white plus on the two healthcare looks, never red on white (a red cross on white is a protected emblem).
  Without an answer: that.
- **Q5. Defence.** Radar, compass lines and plain direction chevrons only. Without an answer: that, with no shape that reads as a rank mark.

## 9. Phase 1: the data (the record)

**The owner's answer:** "Go with Phase 1." with no answer to Q1 to Q5, so each goes as section 8 says without an answer.

**Built.** `STARTERS` holds 43 looks: the 18 of Prompt 54, unmoved, then the 25 sector looks of section 3 in the order of the industries.
A sector look's key is its industry and its sector (`consumer-automotive`; `consumer-products`, not the word twice), so its title can be
changed later; its kind of drawing is the sector's name (`automotive`, `real-estate`). `ART_KINDS` is the six generic kinds and then the 25.
Until Phase 2 a sector look draws the page's three tones alone (an unknown kind always did). `starterTemplate` and `startersToInstall` are
unchanged: a site with the 18 gets the 25, each placed after what its industry has (places 4 to 8), and no look that is there is written.

**Words.** Setup's counts already came from the number of looks, so they now say 43 with no change of code ("43 looks, 25 new: Install would
add 25 starter looks. Nothing was changed."; "18 of 43 starter looks present, 0 custom"). One sentence of the card changed: "Adds the 43
starter looks, three for each industry **and one for each of its sectors**, that the admin page's Templates screen starts with" (it said
"three for each industry").

**Moved forward from Phase 3:** the local server's seed (`server/data/brandtemplates.json`) holds the 43 now, because a test holds it to
exactly what Install writes.

**Tests, failing first** (19 of 28 failed, then all passed): `scripts/test-template-starters.js` (43 looks; the first 18 as they were; the
25 by industry with their names, keys, colours and plates; unique keys; every look passes the page's checks; 31 kinds; a site with none
gets 43 in order; a site with the 18 gets the 25) and `scripts/test-setup-starters.js` (the same on the mocked SharePoint: Check, Install,
a second run, an edited look left alone). In the browser, `setup-starters.spec.ts` gained the site-with-18 case.

**Tests amended, and why.** Every number that was 18, 17 or 3 in those two files, in `setup-starters.spec.ts` and in
`template-use.spec.ts` (the Consumer looks in the apply dialog: 3 became 8; the painted backgrounds: 18 became 43) changed for one reason:
the owner decided the library holds 43. No rule those tests guard was loosened: an edited look is still never written over, a second run
still writes nothing, the first 18 are still pinned shade by shade.

**Found on the way.** The Phase 0 commit's `npm run docs:check` was red (the plan named a file and a folder that do not exist yet); the
plan's wording is corrected. A comment's word in the starters file made Tailwind add a rule to the participant page (8 B); the comment is
reworded and the page is 195,220 B again.

**Gates.** `npm test`: 2,905 tests, 2,904 pass, 0 fail, 1 skipped. `npm run check:svelte`: 604 files, no errors. `npm run docs:check`:
clean. `npm run test:bundle`: 73 pass; participant 195,220 B (unchanged); admin 846,855 B of 860,000 B (+977 B: the 25 looks' data);
Setup 935,069 B. Chromium, the Setup starters and Templates specs: 12 pass.

## 10. Phase 2, done: the 25 drawings and the contact sheets

**The drawings** are in a new module, [template-scenes.js](../migration/src/lib/brand/template-scenes.js), beside the starters. `paintArt`
paints the page's three tones as before and then, for a sector kind, calls `paintScene`; the six generic kinds draw exactly what they drew.
A scene is one short function over a small pen (`ink`, `line`, `fill`, `box`, `ring`, `bend`, `cap`, `wedge`, and `at` to place an object
at one size both ways) and a few shared shapes (a building with lit windows, a column, a gear, a plain plus, a hexagon, a heartbeat trace,
a wave, a route with stations). Each scene has three layers: large faint filled shapes, drawn objects, fine lines. Places come from small
lists and index arithmetic: nothing is left to chance, so a look is the same picture every time. The module uses no picture, font or word
and asks for nothing.

**What each draws.** Automotive: a road to the horizon with accent lane marks, speed lines, a wheel and a gear. Retail: an awning, three
shopping bags, two price tags, a barcode. Hospitality: an evening skyline with lit windows, a service bell, two glasses, a moon and stars.
Transport: a route map with stations, direction arrows, stacked containers. Consumer products: two shelves of bottles, jars and boxes, an
unfolded carton, a pack. Energy: three wind turbines on hills, a sun, a line of poles and cables. Manufacturing: sawtooth roofs and
chimneys, a conveyor with boxes, three gears. Mining: layers of rock with one accent seam, crystals, a crossed pick and shovel, a cut
stone. Utilities: three pylons with sagging cables, water drops, a pipe with joints and a valve. Chemicals: hexagon molecules, a conical
and a round flask, test tubes, rising bubbles. Banking: a columned front with a pediment and steps, coin stacks, two coins, a fine ledger
grid. Insurance: a shield with a tick, smaller shields, an umbrella in rain, sheltering arcs. Investment management: a rising line with
points and an arrow, candlesticks, a pie, bars. Real estate: a skyline, four houses with accent roofs and doors, a key. Defence: a radar
half-dial with a sweep and contacts, a compass star, plain chevrons, contour lines, a scale: no insignia, no weapon, no vehicle. Justice:
scales between two columns, a gavel and block, an open book. Healthcare services: a heartbeat line, a plain white plus in a ring, two open
hands under a heart. Public infrastructure: a cable-stayed bridge over water, a road deck, two cranes. Pharmaceuticals: a double helix,
capsules and tablets, a molecule, a blister pack. Medical technology: a monitor with a pulse, a scanner ring, circuit lines, a gauge.
Healthcare providers: a hospital with a plain white plus and lit windows, trees, a stethoscope. Tech: a chip with circuit traces and
nodes, code brackets. Entertainment: two spotlight beams, a film strip, a play mark, sparkles, a clapper bar. Telecom: a mast with signal
arcs and two dishes, buildings, a network of nodes. Digital media: stacked screens with a play mark, pixel squares, a sound waveform, a
pointer, thumbnails. None shows a brand, logo, model, flag, national symbol or person.

**Where a scene sits.** The picture is always 3:4 and the page covers the screen with it from its middle, so a scene's main objects stand
on a line about three quarters down, its second motifs sit in the upper corners, and texture runs along the foot. The box where the welcome
words and the button are (the middle half across, 40% to 56% down) holds no corner of any filled shape; a test checks it. One thing to
know: Entertainment's two spotlight beams are large and cross that box (their corners are outside it); they are the faintest fill there
is, 5%.

**Strength (Q2; changed in Phase 4, section 12: the owner asked for stronger).** As Phase 2 left it, every mark was white or the look's accent at 4% to 16%, the range the generic looks use. Under the page's 63% dark
layer the scenes are quiet: readable on the Templates cards and in the Brand preview, and a hint behind the guest's words. The contact
sheets show both, so the owner can judge; making them stronger is one number in `ink` (the ceiling) and the test beside it.

**The contact sheets:** [the 25 sector looks](design/REFACTOR-57-looks/00-the-25-sector-looks.jpg), and one sheet for each industry
([Consumer](design/REFACTOR-57-looks/01-consumer.jpg), [Energy, Resources & Industrials](design/REFACTOR-57-looks/02-energy-resources-industrials.jpg),
[Financial Services](design/REFACTOR-57-looks/03-financial-services.jpg), [Government & Public Services](design/REFACTOR-57-looks/04-government-public-services.jpg),
[Life Sciences & Health Care](design/REFACTOR-57-looks/05-life-sciences-health-care.jpg),
[Technology, Media & Telecommunications](design/REFACTOR-57-looks/06-technology-media-telecommunications.jpg)) with every one of the 43
looks as the picture itself and as a guest sees it on an iPad upright, on its side, and on a phone. `npm run look:templates`
([scripts/shoot-templates.js](../scripts/shoot-templates.js)) draws them again with the app's own painter in Chromium. The guest's view on
a sheet is a mock made by that script (the same picture, cut as the page cuts it, under the page's own dark layer, with sample words): it
is not a screenshot of the participant page.

**Changed after looking at the sheets:** the heart of Healthcare services was drawn off the picture and is now between the hands; the
wheel of Automotive was cut by the edge and is moved in; a Hospitality building, an Energy turbine and a row of Tech's dots reached into
the calm middle and are lowered or shortened.

**Tests, failing first** (3 of 19 failed before the module existed, then all passed), in `scripts/test-template-starters.js`: every look
draws at least twelve things; at five screen sizes a sector look has outlines, filled shapes and both inks, white and its accent, and
nothing else; the same picture twice, and no two sectors alike; the module's source names no chance, clock, picture, font, word or
request; every mark between 4% and 16%; no filled corner in the calm middle. In the browser (`template-use.spec.ts`) the painted
backgrounds test now uses each look's real tones, loads the painter's two files, and adds: over the picture's brightest point, under the
dark layer, the words still reach 4.5:1 (all 43 do; each picture is under the background's 350 KB limit).

**Size.** Participant 195,220 B, unchanged: neither the looks nor the scenes are on it (a new check in `scripts/test-bundle-budget.js`,
`PHASE_57`). Admin 846,855 B to 854,112 B (+7,257 B, about 290 B a scene), under its 860,000 B budget, which is not raised (5,888 B of
room). Setup 935,096 B: it installs the looks and does not draw them.

**Gates.** `npm test`: 2,910 tests, 2,909 pass, 0 fail, 1 skipped. `npm run check:svelte`: 605 files, no errors. `npm run docs:check`:
clean. `npm run test:bundle`: 74 pass. Chromium, the Setup starters and Templates specs: 12 pass.

## 11. Phase 3, done: the Templates tab and the dialog with the whole library

**No screen changed.** With all 43 looks installed, the Templates tab and the "Use an industry template" dialog already hold six to eight
looks an industry and names as long as "Investment management: Rising Line": the cards wrap to the next row, a name wraps to two or three
lines inside its card, nothing scrolls sideways, and the dialog's two buttons stay in reach. So this phase is the test that holds it so,
and no restyle (the brief asks for none).

**The test,** [template-sectors.spec.ts](../scripts/migration-tests/template-sectors.spec.ts), in the built admin page against the mocked
SharePoint, a Super admin, the 43 looks as Install writes them:

- The Templates tab at 1440, 1024 and 768 px: each industry shows its looks in order (8, 8, 7, 7, 6, 7), the three generic first; no name
  is cut short; no card lies outside its row or over another; the page does not scroll sideways; Tab goes through the eight Consumer cards
  in the order shown; axe finds nothing.
- The dialog at 1280 and 768 px, for every industry: the same for its cards and names; Tab goes from the industry buttons through the
  eight Consumer cards in order; choosing "Consumer products: Shelf Line" shows it in the preview; no part of the dialog scrolls
  sideways; "Use this look" is whole on the screen and can be pressed; axe finds nothing.

**Shown failing.** The screens passed the new test as they stood, so it was shown to fail the other way: with the two names set to one
line with an ellipsis (a change made for the check and taken out again), it failed at every size, naming "Automotive: Open Road",
"Hospitality: Evening Lobby", "Transport: Route Map" and "Consumer products: Shelf Line".

**The local seed** was done in Phase 1 (`server/data/brandtemplates.json` holds the 43).

**Seen on the way, for the owner (nothing changed).** The dialog's preview shows the page's own advice for a look, as it does for the
generic looks. Of the 25: six have an accent near the red used for wrong answers (Automotive, Transport, Consumer products,
Manufacturing, Healthcare services, Entertainment; and three of the generic 18 already did), three have a primary near it (Retail,
Hospitality, Real estate; Bold Retail already did), and the fourteen on a light plate say the accent ring is not drawn on the white logo
plate (as the eleven generic looks on a light plate do). These are the brief's colours; the advice is not an error and no check fails
because of it. On a Templates card the picture is cut to a wide band from the middle of the drawing, so a card shows part of a scene; the
dialog's cards and the Brand preview show more.

## 12. Phase 4: stronger drawings, the sweep, and the final report

**Stronger on the guest's page (the owner's answer to Q2: "yes stronger on guest page").** A scene's marks are now three times as strong:
12% to 48% where they were 4% to 16% (`STRENGTH` in `template-scenes.js`; one number). The generic looks are as they were, 16% or less.
The test that held 4% to 16% was changed first, to 12% to 48%, and shown failing before the code changed; it changed because the owner
decided the strength, and for no other reason. What keeps the words readable is the page's dark layer over any background, which is
worked out for a pure white picture: the browser test finds each picture's brightest point and checks the words over it (all 43 pass, and
every picture is under the 350 KB limit). The contact sheets are drawn again at the new strength.

**Documents.** README (what a sector look's background is, and the contact sheets), `docs/RULES.md` (the rule for a scene),
`docs/DECISIONS.md` (the scenes' module and the new browser spec beside the starters' decision), `docs/TESTING.md`
(`npm run look:templates`), `QA-TESTING.md` (items 509 to 512 and open item 37: Install on a site with the 18, the scenes on real screens,
the tab and the dialog with 43, the advice a look draws).

## 13. Final report

**What changed.** The library of starter looks is 43: the 18 generic looks, untouched in name, key, colour, place and drawing, and 25 new
ones, one for each sub-sector (Consumer 5, Energy, Resources & Industrials 5, Financial Services 4, Government & Public Services 4, Life
Sciences & Health Care 3, Technology, Media & Telecommunications 4). Each new look has its own colours and a background drawn in code: a
scene of things from its sector (section 10 lists them). Setup's Starter templates installs them by key, so a site with the 18 gets the 25
and nothing that is there is written. No list, column or schema version changed (version 11); no screen was restyled; no dependency, picture
file, font or outside address was added.

| Phase | Commit | What |
|---|---|---|
| 0 | `7be6091` | The plan (sections 1 to 8) |
| 1 | `66e4a42` | The 25 looks as data; Setup's words and tests; the local seed |
| 2 | `5f05ae2` | The 25 scenes (`template-scenes.js`); the contact sheets; the bundle record |
| 3 | `46c81bd` | A browser test of the Templates tab and the dialog with all 43; no screen changed |
| 4 | `8694a34` and this one | Scenes three times as strong at the owner's word; rules, QA items, this report |

**Colours moved from the brief** (four, each so that the page's own checks pass as they do for the 18; pinned in
`scripts/test-template-starters.js` with the brief's shade beside it): Consumer products primary `#2F6F4F` to `#2E6D4E` and accent
`#F4A259` to `#F4A45D`; Utilities accent `#4FB0AE` to `#61B8B7`; Healthcare services accent `#E56B6F` to `#EE9FA2`; Healthcare providers
primary `#0E7C7B` to `#0C6E6D` and accent `#F2A65A` to `#F2A75B`. Every other colour is the brief's.

**Size (gzip).**

| Page | Before Prompt 57 | After | |
|---|---|---|---|
| Participant | 195,220 B | 195,220 B | unchanged: it carries neither the looks nor the scenes |
| Admin | 845,878 B | 854,126 B | +8,248 B (the looks' data 977 B, the scenes about 7,270 B); budget 860,000 B, not raised |
| Setup | 933,965 B | 935,096 B | +1,131 B: it installs the looks and does not draw them |

**Tests.** `npm test`: 2,910 tests, 2,909 pass, 0 fail, 1 skipped (2,901 before Prompt 57). `npm run check:svelte`: 605 files, no errors.
`npm run docs:check`: clean. `npm run test:bundle`: 74 pass. `npm run oracle -- --seeds 500`: 0 differences. Chromium, every spec: 863
tests, 836 pass, 5 skipped, 22 fail. Of the 22, 21 are the ones `docs/REFACTOR-56.md` (section 18) lists as this machine's and not the
code's, each of which failed the same way before Prompt 57 (the 11 of `refactor-baseline.spec.ts`, whose pictures are not in the
repository; `motion-perf`; `performance.spec.ts`; two of `sharepoint.spec.ts`; two of `participant.spec.ts`; two of
`art-of-the-possible.spec.ts`; the iPhone landscape row of `devices.spec.ts`; `results-charts-greyscale`). The other one,
`live-display-sharepoint.spec.ts` (one request every 15 seconds), counts requests against the clock: it failed once in the 45-minute run
and passed when its file was run alone (9 of 9). No Setup, Templates or brand spec failed.

**Not run here, and why.** WebKit and Firefox (this machine has Chromium alone). `npm run test:refactor` (its pictures are not in the
repository). `npm run console:errors`, `npm run test:local-site` and the rehearsal (their hosts are refused by this session's network).
Nothing was tried on a real SharePoint site, iPad, phone or projector: `QA-TESTING.md` items 509 to 512.

**The contact sheets:** [the 25 sector looks](design/REFACTOR-57-looks/00-the-25-sector-looks.jpg) and the six industry sheets beside it,
at the final strength.

**Open questions for the owner.**

1. **Names** (Q1): the 25 names are as proposed in section 3; none was changed.
2. **Strength** (Q2): answered, three times as strong. It is one number if a real iPad or projector says otherwise.
3. **The page's advice on some of the brief's colours** (section 11): an accent or primary near the red used for wrong answers on nine
   looks, and no accent ring on the fourteen light-plate looks. Nothing fails; say if a colour should move.
4. **Entertainment's spotlight beams** cross the middle of the picture, at 15% now. The words pass over them; say if they should stop short.
5. **A Templates card shows a wide band** from the middle of a drawing, so part of a scene. Showing more would be a change to the card,
   which the brief did not ask for.
