# Prompt 62: the 43 starter looks to the Deloitte brand and language guides

Branch `claude/prompt-62-template-brand`, from `claude/prompt-61-aop-preview` at bc4154b. 15 Dec 2026. Not pushed: the owner tests on
SharePoint. The rules to keep are in [RULES.md](RULES.md#rules-from-prompt-62-the-starter-looks-to-the-deloitte-brand-keep-them-holding), the decisions in
[DECISIONS.md](DECISIONS.md#the-starter-looks-to-the-deloitte-brand-prompt-62), the by-hand list in QA-TESTING.md (items 541 to 550).
Schema version 11; no list, column or role changed. The participant page did not change (its code, fonts and `PLATE_COLOURS`).

The two guides are internal. Neither the PDFs nor any page image of them is in the repository; this record quotes only colour values, rule
names and page numbers. "Visual guide" is the US "Brand platform guidelines" (June 2025); "language guide" is the "Deloitte Language and
Style Guide" (May 2026).

## 1. The rules, with their pages

| Rule | Where | In code |
|---|---|---|
| The palette is closed: no colour outside it | visual guide p. 40 | `PALETTE`, `ground` and `accent` findings |
| The primary colours: Deloitte Green #86BC25, black #000000, white #FFFFFF; the secondary: #86EB22, #00A3E0, #A0DCFF, #005587, #282728, #E6E6E6, #26890D, #046A38 | visual guide p. 42 | `PALETTE` |
| The three gradients, for circular motifs: G1 #B7E320 to #63C631, G2 #FCFF5D to #6BC930, G3 #86EB22 to #3FC3EC | visual guide p. 42 | `GRADIENTS`, each drawing's `gradient` |
| Deloitte Green is never low contrast or dull, and is prominent | visual guide p. 42 | `GREEN_STRENGTH` (0.85), the `green` and `green-strength` findings |
| The backgrounds: dark, light (#E2E2E2), green; built in layers with grain | visual guide pp. 43 to 46 | `GROUNDS`, `paintArt`'s three tones, glow and grain |
| Readable words (ADA) | visual guide p. 40; CLAUDE.md rule 9 | the `text`, `green-text` and `neon` findings (4.5:1) |
| The circle system: one full circle, to the right of any cut circles; no cut circle to its right; circles never overlap (they would read as another brand's mark); a circle is not cut up extensively | visual guide pp. 62 to 71 (pp. 70, 71 for the don'ts) | `drawingFindings`: `full-circle`, `cut-right`, `overlap`, `cut-up` |
| Few colours in a motif; no more than three elements a frame | visual guide pp. 64, 67 | `MOTIF_COLOURS` (3), `MOST_PIECES` (3), `motif-colours` |
| The logo on a dark ground is white with the green dot | visual guide p. 42 | the `logo` finding |
| Industry and sector names as Deloitte writes them | language guide p. 16 | `INDUSTRIES`, the sector looks' names |
| Plain, confident, human; sentence case | language guide pp. 24, 30 | every finding's words, the chip's words, Setup's new words |
| No people, likenesses, insignia or generated pictures in the drawings | language guide pp. 10, 11 | `template-scenes.js`: lines, circles and simple shapes only |

## 2. The 43 looks, before and after

Before: [design/REFACTOR-62/before-43.png](design/REFACTOR-62/before-43.png). After:
[design/REFACTOR-62/after-43.png](design/REFACTOR-62/after-43.png). Each sheet shows a look's card picture over a mock of a guest's iPad
on its side, under the page's dark layer (`npm run look:templates -- --contact <file>`).

The brand check of the looks as they were (`brandCheck` on `PREVIOUS_STARTERS`): **0 of 43 matched**. Every one failed `ground` (its page
colour was not a Deloitte colour) and `accent` (nor was its accent). After: **43 of 43 match** (`scripts/test-deloitte-brand-rules.js`).
Keys, plates and places did not change. The first finding is shown, then every rule that failed.

| Key | Before: name, page / accent, plate, drawing | Before: brand check (first finding; rules failed) | After: name | After: page / accent, plate | After |
|---|---|---|---|---|---|
| `consumer-bold-retail` | Bold Retail, `#B4232C` / `#F2A900`, light, bands | Its page colour, #B4232C, is not a Deloitte brand colour. (ground, accent) | Bold Retail | `#282728` / `#86EB22`, light | Matches |
| `consumer-fresh-green` | Fresh Green, `#1B6F47` / `#F5C242`, light, dunes | Its page colour, #1B6F47, is not a Deloitte brand colour. (ground, accent) | Fresh Green | `#046A38` / `#86EB22`, light | Matches |
| `consumer-midnight-drive` | Midnight Drive, `#1F2A44` / `#E85D2F`, dark, arcs | Its page colour, #1F2A44, is not a Deloitte brand colour. (ground, accent) | Midnight Drive | `#000000` / `#86BC25`, dark | Matches |
| `eri-industrial-steel` | Industrial Steel, `#2F4B63` / `#F59E0B`, light, lattice | Its page colour, #2F4B63, is not a Deloitte brand colour. (ground, accent) | Industrial Steel | `#282728` / `#00A3E0`, light | Matches |
| `eri-clean-energy` | Clean Energy, `#0B6D7C` / `#92C755`, light, rings | Its page colour, #0B6D7C, is not a Deloitte brand colour. (ground, accent) | Clean Energy | `#046A38` / `#A0DCFF`, light | Matches |
| `eri-deep-earth` | Deep Earth, `#3B3A36` / `#D98E04`, dark, dunes | Its page colour, #3B3A36, is not a Deloitte brand colour. (ground, accent) | Deep Earth | `#282728` / `#86BC25`, dark | Matches |
| `fs-trust-navy` | Trust Navy, `#0B3A6F` / `#2E9E8F`, light, arcs | Its page colour, #0B3A6F, is not a Deloitte brand colour. (ground, accent) | Trust Navy | `#005587` / `#A0DCFF`, light | Matches |
| `fs-ledger-green` | Ledger Green, `#14634A` / `#CBA427`, light, lattice | Its page colour, #14634A, is not a Deloitte brand colour. (ground, accent) | Ledger Green | `#046A38` / `#E6E6E6`, light | Matches |
| `fs-slate-capital` | Slate Capital, `#1E2430` / `#4FA3E0`, dark, bands | Its page colour, #1E2430, is not a Deloitte brand colour. (ground, accent) | Slate Capital | `#282728` / `#A0DCFF`, dark | Matches |
| `gps-civic-blue` | Civic Blue, `#1F4E8C` / `#D6A31B`, light, rings | Its page colour, #1F4E8C, is not a Deloitte brand colour. (ground, accent) | Civic Blue | `#005587` / `#86BC25`, light | Matches |
| `gps-public-teal` | Public Teal, `#136D71` / `#EBA97D`, light, bands | Its page colour, #136D71, is not a Deloitte brand colour. (ground, accent) | Public Teal | `#005587` / `#A0DCFF`, light | Matches |
| `gps-charcoal-service` | Charcoal Service, `#2B323B` / `#6BA3D6`, dark, dots | Its page colour, #2B323B, is not a Deloitte brand colour. (ground, accent) | Charcoal Service | `#282728` / `#A0DCFF`, dark | Matches |
| `lshc-care-blue` | Care Blue, `#0A67A3` / `#31CCB9`, light, dots | Its page colour, #0A67A3, is not a Deloitte brand colour. (ground, accent) | Care Blue | `#005587` / `#A0DCFF`, light | Matches |
| `lshc-clinical-green` | Clinical Green, `#176E50` / `#85C652`, light, arcs | Its page colour, #176E50, is not a Deloitte brand colour. (ground, accent) | Clinical Green | `#046A38` / `#A0DCFF`, light | Matches |
| `lshc-deep-science` | Deep Science, `#2A2F6B` / `#9B7BE0`, dark, rings | Its page colour, #2A2F6B, is not a Deloitte brand colour. (ground, accent) | Deep Science | `#000000` / `#00A3E0`, dark | Matches |
| `tmt-signal-violet` | Signal Violet, `#5B3FD0` / `#1ABDD2`, light, dots | Its page colour, #5B3FD0, is not a Deloitte brand colour. (ground, accent) | Signal Violet | `#000000` / `#86EB22`, light | Matches |
| `tmt-electric-blue` | Electric Blue, `#1457E0` / `#F69BC6`, light, lattice | Its page colour, #1457E0, is not a Deloitte brand colour. (ground, accent) | Electric Blue | `#005587` / `#86EB22`, light | Matches |
| `tmt-night-network` | Night Network, `#12182B` / `#2ED3B7`, dark, arcs | Its page colour, #12182B, is not a Deloitte brand colour. (ground, accent) | Night Network | `#000000` / `#00A3E0`, dark | Matches |
| `consumer-automotive` | Automotive: Open Road, `#1D2B3A` / `#E4572E`, dark, automotive | Its page colour, #1D2B3A, is not a Deloitte brand colour. (ground, accent) | Automotive: Open road | `#000000` / `#86EB22`, dark | Matches |
| `consumer-retail` | Retail: High Street, `#A62639` / `#F2B134`, light, retail | Its page colour, #A62639, is not a Deloitte brand colour. (ground, accent) | Retail, Wholesale & Distribution: High street | `#282728` / `#86BC25`, light | Matches |
| `consumer-hospitality` | Hospitality: Evening Lobby, `#5A3E36` / `#D9A441`, dark, hospitality | Its page colour, #5A3E36, is not a Deloitte brand colour. (ground, accent) | Transportation, Hospitality & Services: Evening lobby | `#000000` / `#A0DCFF`, dark | Matches |
| `consumer-transport` | Transport: Route Map, `#0F5E7A` / `#F28F3B`, light, transport | Its page colour, #0F5E7A, is not a Deloitte brand colour. (ground, accent) | Transportation, Hospitality & Services: Route map | `#005587` / `#86EB22`, light | Matches |
| `consumer-products` | Consumer products: Shelf Line, `#2E6D4E` / `#F4A45D`, light, consumer-products | Its page colour, #2E6D4E, is not a Deloitte brand colour. (ground, accent) | Consumer Products: Shelf line | `#046A38` / `#A0DCFF`, light | Matches |
| `eri-energy` | Energy: Wind and Sun, `#0B6E6E` / `#E8B923`, light, energy | Its page colour, #0B6E6E, is not a Deloitte brand colour. (ground, accent) | Power, Utilities & Renewables: Wind and sun | `#046A38` / `#86EB22`, light | Matches |
| `eri-manufacturing` | Manufacturing: Shop Floor, `#35495E` / `#F28C28`, light, manufacturing | Its page colour, #35495E, is not a Deloitte brand colour. (ground, accent) | Industrial Products & Construction: Shop floor | `#282728` / `#86BC25`, light | Matches |
| `eri-mining` | Mining: Deep Seam, `#3E3A35` / `#C98A2B`, dark, mining | Its page colour, #3E3A35, is not a Deloitte brand colour. (ground, accent) | Mining & Metals: Deep seam | `#000000` / `#86BC25`, dark | Matches |
| `eri-utilities` | Utilities: Grid and Water, `#1B5E8A` / `#61B8B7`, light, utilities | Its page colour, #1B5E8A, is not a Deloitte brand colour. (ground, accent) | Power, Utilities & Renewables: Grid and water | `#005587` / `#A0DCFF`, light | Matches |
| `eri-chemicals` | Chemicals: Lab Bench, `#4B2E83` / `#5BC0BE`, dark, chemicals | Its page colour, #4B2E83, is not a Deloitte brand colour. (ground, accent) | Energy & Chemicals: Lab bench | `#282728` / `#00A3E0`, dark | Matches |
| `fs-banking` | Banking: Stone Columns, `#12355B` / `#C9A227`, light, banking | Its page colour, #12355B, is not a Deloitte brand colour. (ground, accent) | Banking & Capital Markets: Stone columns | `#005587` / `#E6E6E6`, light | Matches |
| `fs-insurance` | Insurance: Safe Harbour, `#1F4D4A` / `#E2A03F`, light, insurance | Its page colour, #1F4D4A, is not a Deloitte brand colour. (ground, accent) | Insurance: Safe harbour | `#005587` / `#86BC25`, light | Matches |
| `fs-investment-management` | Investment management: Rising Line, `#17202E` / `#3FB68B`, dark, investment-management | Its page colour, #17202E, is not a Deloitte brand colour. (ground, accent) | Investment Management: Rising line | `#000000` / `#86EB22`, dark | Matches |
| `fs-real-estate` | Real estate: City Skyline, `#7A3B2E` / `#E0B15C`, light, real-estate | Its page colour, #7A3B2E, is not a Deloitte brand colour. (ground, accent) | Real Estate: City skyline | `#000000` / `#A0DCFF`, light | Matches |
| `gps-defence` | Defence: Radar Watch, `#2B3A2F` / `#B9A05A`, dark, defence | Its page colour, #2B3A2F, is not a Deloitte brand colour. (ground, accent) | Defense, Security & Justice: Radar watch | `#000000` / `#86BC25`, dark | Matches |
| `gps-justice` | Justice: Fair Scales, `#3B2F4A` / `#C7A44C`, dark, justice | Its page colour, #3B2F4A, is not a Deloitte brand colour. (ground, accent) | Defense, Security & Justice: Fair scales | `#282728` / `#E6E6E6`, dark | Matches |
| `gps-healthcare-services` | Healthcare services: Steady Pulse, `#0F6B73` / `#EE9FA2`, light, healthcare-services | Its page colour, #0F6B73, is not a Deloitte brand colour. (ground, accent) | Health & Human Services: Steady pulse | `#046A38` / `#A0DCFF`, light | Matches |
| `gps-public-infrastructure` | Public infrastructure: Long Span, `#2D4F73` / `#E9A23B`, light, public-infrastructure | Its page colour, #2D4F73, is not a Deloitte brand colour. (ground, accent) | Infrastructure, Transport & Regional Government: Long span | `#005587` / `#E6E6E6`, light | Matches |
| `lshc-pharmaceuticals` | Pharmaceuticals: Helix, `#5B2A86` / `#3DBE9E`, dark, pharmaceuticals | Its page colour, #5B2A86, is not a Deloitte brand colour. (ground, accent) | Life Sciences: Helix | `#282728` / `#00A3E0`, dark | Matches |
| `lshc-medical-technology` | Medical technology: Clear Signal, `#0A4F8F` / `#2EC4B6`, light, medical-technology | Its page colour, #0A4F8F, is not a Deloitte brand colour. (ground, accent) | Life Sciences: Clear signal | `#005587` / `#86BC25`, light | Matches |
| `lshc-healthcare-providers` | Healthcare providers: Care Ward, `#0C6E6D` / `#F2A75B`, light, healthcare-providers | Its page colour, #0C6E6D, is not a Deloitte brand colour. (ground, accent) | Health Care: Care ward | `#046A38` / `#E6E6E6`, light | Matches |
| `tmt-tech` | Tech: Circuit Board, `#1F2A5A` / `#38D5E6`, dark, tech | Its page colour, #1F2A5A, is not a Deloitte brand colour. (ground, accent) | Technology: Circuit board | `#000000` / `#86EB22`, dark | Matches |
| `tmt-entertainment` | Entertainment: Spotlight, `#4A1F5E` / `#F25C54`, dark, entertainment | Its page colour, #4A1F5E, is not a Deloitte brand colour. (ground, accent) | Telecom, Media & Entertainment: Spotlight | `#282728` / `#86EB22`, dark | Matches |
| `tmt-telecom` | Telecom: Open Signal, `#0B4F9C` / `#1ED0C0`, light, telecom | Its page colour, #0B4F9C, is not a Deloitte brand colour. (ground, accent) | Telecom, Media & Entertainment: Open signal | `#000000` / `#A0DCFF`, light | Matches |
| `tmt-digital-media` | Digital media: Play Screen, `#14213D` / `#FCA311`, dark, digital-media | Its page colour, #14213D, is not a Deloitte brand colour. (ground, accent) | Telecom, Media & Entertainment: Play screen | `#282728` / `#00A3E0`, dark | Matches |

The Templates tab after: [the overview at 1440 px](design/REFACTOR-62/shots/templates-1440.png), [Consumer's page at 1440 px](design/REFACTOR-62/shots/templates-industry-1440.png), [the overview at 768 px](design/REFACTOR-62/shots/templates-768.png), and [the Use an industry template dialog](design/REFACTOR-62/shots/dialog-1280.png) (from `template-sectors.spec.ts` with `PMS_SHOOT`). A guest's view of each look is the lower half of each pair on the after sheet; the participant page itself did not change.

## 3. The sector names

The sector looks are named for Deloitte's official sectors (language guide p. 16), the title after the colon in sentence case. The keys did not
change, so Setup and every site still tell each look by its key. Two sectors hold two looks each where Prompt 57 had split them (Power,
Utilities & Renewables; Defense, Security & Justice), and Telecom, Media & Entertainment holds three. Central Government has no look of its own.

| Key | Name before | Official sector | Title |
|---|---|---|---|
| `consumer-automotive` | Automotive: Open Road | Automotive | Open road |
| `consumer-retail` | Retail: High Street | Retail, Wholesale & Distribution | High street |
| `consumer-hospitality` | Hospitality: Evening Lobby | Transportation, Hospitality & Services | Evening lobby |
| `consumer-transport` | Transport: Route Map | Transportation, Hospitality & Services | Route map |
| `consumer-products` | Consumer products: Shelf Line | Consumer Products | Shelf line |
| `eri-energy` | Energy: Wind and Sun | Power, Utilities & Renewables | Wind and sun |
| `eri-manufacturing` | Manufacturing: Shop Floor | Industrial Products & Construction | Shop floor |
| `eri-mining` | Mining: Deep Seam | Mining & Metals | Deep seam |
| `eri-utilities` | Utilities: Grid and Water | Power, Utilities & Renewables | Grid and water |
| `eri-chemicals` | Chemicals: Lab Bench | Energy & Chemicals | Lab bench |
| `fs-banking` | Banking: Stone Columns | Banking & Capital Markets | Stone columns |
| `fs-insurance` | Insurance: Safe Harbour | Insurance | Safe harbour |
| `fs-investment-management` | Investment management: Rising Line | Investment Management | Rising line |
| `fs-real-estate` | Real estate: City Skyline | Real Estate | City skyline |
| `gps-defence` | Defence: Radar Watch | Defense, Security & Justice | Radar watch |
| `gps-justice` | Justice: Fair Scales | Defense, Security & Justice | Fair scales |
| `gps-healthcare-services` | Healthcare services: Steady Pulse | Health & Human Services | Steady pulse |
| `gps-public-infrastructure` | Public infrastructure: Long Span | Infrastructure, Transport & Regional Government | Long span |
| `lshc-pharmaceuticals` | Pharmaceuticals: Helix | Life Sciences | Helix |
| `lshc-medical-technology` | Medical technology: Clear Signal | Life Sciences | Clear signal |
| `lshc-healthcare-providers` | Healthcare providers: Care Ward | Health Care | Care ward |
| `tmt-tech` | Tech: Circuit Board | Technology | Circuit board |
| `tmt-entertainment` | Entertainment: Spotlight | Telecom, Media & Entertainment | Spotlight |
| `tmt-telecom` | Telecom: Open Signal | Telecom, Media & Entertainment | Open signal |
| `tmt-digital-media` | Digital media: Play Screen | Telecom, Media & Entertainment | Play screen |

The industry `Technology, Media & Telecommunications` is now `Technology, Media & Telecom`, the guide's name (`INDUSTRIES`). The old spelling is
still read as the new one wherever an industry is matched (`officialIndustry`, `RETIRED_INDUSTRY_NAMES` in `lib/schema/industries.js`: the
Templates sections, the Clients filter, the address `#templates/industry/technology-media-telecommunications`, the template a client's brand
opens on). Nothing stored is rewritten for it: a client's or guest's Industry keeps the word it was saved with; the dashboard's industry filter
is not mapped (it shows what is stored).

## 4. The drawings

`lib/brand/template-scenes.js` is rewritten to the circle system: each drawing is data (`compositionOf(kind, width, height)`), one full circle on
the right in Deloitte Green, at full strength, with rings, orbits, arcs, lines and dots that never overlap it or one another; at most three inks
(Deloitte Green, the look's accent, white, or one official gradient). Each industry has its own way with the full circle (Consumer a G2 disc,
Energy a ring in rings, Financial Services a fine ring with a dotted orbit, Government a disc in even rings, Life Sciences a soft disc with a
white core, Technology a gradient disc with orbits). At the owner's word during this prompt, every look carries a line glyph of its industry or
sector in the upper left (a bag, a factory, a bar chart, a dome, a cross, a network; a car, a turbine, a bank front, a shield, a capsule, a chip,
and so on: 31 in all), drawn in white or the accent, with no person, likeness or insignia. The generic looks' art keys are now
`<base>-<industry>` (such as `bands-consumer`), so the glyph follows the industry; the 25 sector kinds kept their names. `paintArt` paints the
page's three tones, a soft glow from the circle's gradient, a fine grain (p. 43), then the drawing. The middle of a portrait picture stays calm
for the welcome words. A card paints its picture at its own shape (16:9 and the band), so nothing is cropped from a 3:4 painting.

`brandCheck` reads the same data, at the saved picture's size (1536 x 2048) and a card's (1280 x 720): every one of the 43 keeps the circle
rules at both.

## 5. The derived colours (`theme.js`)

A look's page is not its colours alone: `deriveTheme` turns the page colour and the accent into the page's tokens. For the 21 pairs the 43 use,
the tokens outside the palette are shades of the look's own page colour, or the page's fixed colours:

| Page colour | Shades it gives (bottom, button, disabled, its words) | White on the page, on the button |
|---|---|---|
| #000000 | none: black stays black | 15.5:1, 21:1 |
| #282728 | #212021, #303030, #232223, #373636 | 9.5:1, 13.2:1 |
| #046A38 | #045732, #176F48, #035E34, #217650 | 4.9:1, 6.2:1 |
| #005587 | #00416F, #185C8C, #004877, #246694 | 5.7:1, 7.1:1 |

On a light plate the accent's ring is moved for 3:1 against the plate (`--accent-ring`); the page's rule under a heading keeps the accent. No
look's page colour is darkened (#26890D would be, to #20720B, and #00A3E0 to #006991, which is why neither is a ground).

**Fixed colours of the page, outside the palette** (not the looks'; the participant page's own, and not changed here):

| Colour | Where | Note |
|---|---|---|
| #000102 | the top of every page's gradient, and the dark layer over a picture (`SCRIM_COLOUR`, at 63%) | black in all but name |
| #09FF53 | `--success` (a right answer) | a mark and a word go with it |
| #E00000 | `--danger` (a wrong answer) | a mark and a word go with it |
| #4F3982 | `--danger-tint` | |
| #D6E4FA | the soft words over a picture (`SOFT_TEXT`, `lib/brand/scrim.js`) | |
| #0B1F3A | the dark logo plate (`PLATE_COLOURS.dark`) | decision 2 below |

## 6. Setup: Refresh starter looks

A site that installed the looks before this prompt keeps the old ones: Install only adds what is missing. **Refresh starter looks** (Setup,
Set up, Starter templates) reads the templates once, then for each starter look: one nobody edited (name, industry and colours still those of
`PREVIOUS_STARTERS`, the old definition, frozen in `lib/setup/starter-templates.js`) is rewritten to the new look, its status and place kept, its
theme version up by one; one someone edited is kept and named; one that is current is left; one that is missing is added. An admin's own looks
and the clients are never touched. Its words follow the language guide (one to nine in words):
"43 starter looks: 40 refreshed, one added, two kept because someone edited them (Our Green, Ledger Green). Custom templates and clients were
not touched." A second press: "43 starter looks: 41 already current, two kept because someone edited them (Our Green, Ledger Green). Nothing was
changed." **Requests**, on the mocked SharePoint: one read of the list; each rewrite is a find and a write (the data layer's update), each add a
write. All 43 untouched: 44 reads and 43 writes; a second press: one read, no write. A write that fails stops the run and says how far it got;
pressing it again carries on. A client that used a look before keeps its own copy of the old colours.

## 7. The brand check chip and the Templates words

Each card of the Templates tab, and the template editor (Brand Studio in its template mode), carries the Deloitte brand check: a mark and
"Matches the Deloitte brand", or "Needs a look: " and the first thing found (`BrandCheck.svelte`, `brandVerdict`). The card checks the stored
look; the editor the draft as it is now, a picture chosen but not saved included. Both give the same verdict for the same look
(`draftBrandCheck`, `templateBrandCheck`). It informs and never stops a save. axe runs on both in the specs.

The Templates tab's words were read against the language guide: they are plain, in sentence case and US spelling, and none was changed. The
differences between the Figma design and the guide, for the owner: the design calls a client a "project" in the Templates words ("reusable looks
for your projects", "Applying a template copies its look to the project"), where the rest of the admin page says client; "Brand customization"
is capitalized as a screen's name. The 18 generic looks keep their names (keys and names in title case, such as "Bold Retail"); some no longer
match their colours ("Signal Violet" is black and neon green, "Public Teal" navy, "Deep Earth" charcoal, "Bold Retail" charcoal). Renaming them
is the owner's call: a rename makes every site's untouched record an edited one for the refresh, unless `PREVIOUS_STARTERS` learns both.

## 8. Pins that moved, and why

The owner overrode Prompt 57's "the first 18 do not move" for this prompt (DECISIONS.md). Every pin below moved for that reason or for the
official names:

- `scripts/test-template-starters.js`: the table of the 18 and of the 25 (colours, names; plates and keys unchanged); the list of looks that pass
  every row on a dark plate (now the 17 dark-plate looks; Trust Navy left it); the inks (white and accent became the palette's inks); the
  drawing's strength (12 to 48% became at least 12%, with the full circle at full strength); the first fills (the glow and the grain follow the page's tones);
  the calm middle (now all 43, full-picture fills skipped); `ART_KINDS` 31 to 49; the `starterTemplate` fixtures; the Life Sciences install
  names; a new test that every look has its glyph.
- `scripts/test-setup-starters.js`, `scripts/migration-tests/setup-starters.spec.ts`: "Automotive: Open Road" is "Automotive: Open road";
  "Digital media: Play Screen" is "Telecom, Media & Entertainment: Play screen".
- `scripts/migration-tests/template-sectors.spec.ts`: "Consumer products: Shelf Line" is "Consumer Products: Shelf line"; the longest name is
  read from `STARTERS` as before (now "Infrastructure, Transport & Regional Government: Long span", 58 characters).
- `scripts/test-bundle-budget.js`: the sector names it looks for ("Open road", "Stone columns", "Radar watch").
- `scripts/test-clients-list.js`, `scripts/test-schema-10.js`: the Technology, Media & Telecom spelling.
- `server/data/brandtemplates.json` (the local server's seed) is the new 43, as Install writes them.
- `scripts/test-seeds.js`: the files that read a theme's accent now include `lib/brand/deloitte-brand-rules.js` (it checks the accent against the
  palette) and `lib/setup/starter-templates.js` (Refresh compares a stored accent with the old one). Both are the admin's or Setup's; the
  pin that no participant screen or component reads an accent is unchanged.
- `scripts/test-package-scripts.js`: the new suite, `scripts/test-deloitte-brand-rules.js`, in the list of what `npm test` runs.

No request baseline was re-recorded. No test was loosened that guards live behaviour.

## 9. Size

| Page | Before (Prompt 61) | After | |
|---|---|---|---|
| Participant | 195,220 B | 195,220 B | byte for byte; its Tailwind rules unchanged |
| Admin | 884,011 B | 884,186 B | +175 B (17 B of it the chip on a client's look), inside the 886,621 B budget, which is not raised (`PHASE_62`) |
| Setup | not measured | 946,709 B | no budget of its own |

The new drawings, glyphs, rules and chip replace the old colours and scenes, so the admin page grew by little. One trap met on the way: the
word "table" in a comment of `lib/setup/starter-templates.js` added Tailwind's `table` rule to the participant page (CLAUDE.md rule 3); it was
reworded before the build that was measured.

## 10. Tests

Run on this machine, 15 Dec 2026, on the last commit's tree (Node 22):

| Check | Result |
|---|---|
| `npm test` | 3,013 of 3,013 pass; after the owner's answers (section 13), 3,015 of 3,015 |
| `npm run check:svelte` | 618 files, 0 errors, 0 warnings |
| `npm run docs:check` | the documents name only what is there; no unused export outside the baseline |
| `npm run test:bundle` (after `build:svelte:release`) | 77 of 77 pass, `PHASE_62` among them |
| `npm run console:errors` | the console is clean on all three pages |
| `npm run test:refactor` | 8 of 8 pass |
| `test:a11y`'s specs, Chromium (a11y, keyboard, aria, reflow, contrast, motion, unsupported, client-sessions, role-scoping, leader-dashboard, users, access-email, templates, template-use, setup-starters) | 127 of 127 pass |
| `template-sectors.spec.ts`, `setup-starters.spec.ts`, `templates.spec.ts`, `template-use.spec.ts`, Chromium | 20 of 20 pass |
| After the answers, Chromium: template-use, templates, template-sectors, setup-starters, brand-smoke, brand-studio, content-brand, a11y | 82 of 82 pass; `npm run test:bundle` 77 of 77 |

**Not run:** WebKit and Firefox (Firefox does not start on this machine), the full `npm run test:migration` (about 45 minutes), `npm run perf`,
and anything on the real site, an iPad or a projector (QA-TESTING.md, items 541 to 548).

## 11. Decisions for the owner, and the owner's answers (15 Dec 2026)

1. **The tagline lockup.** The guide's logo with its tagline is not used anywhere; the header keeps the wordmark (white with the green dot,
   `DeloitteWordmark.svelte`). **Answer: no lockup.** Nothing changes.
2. **The dark plate #0B1F3A.** The client-logo plate on dark looks is a navy outside the palette (`PLATE_COLOURS.dark`, the participant page's
   own constant, which this prompt was told not to touch). The palette's #000000 or #282728 would match the brand; it is a participant-page change.
   **Answer: ok**, taken as agreement with the plan: it stays as it is here and goes to a later prompt, which may change the participant page.
3. **Legal language.** **Answer: check and review.** Done: section 12.
4. **The typeface.** Inter on the admin page and Setup (Prompt 52), Open Sans on the participant page. **Answer: keep it as it is.**
5. **Client colours.** **Answer: yes**, the chip shows on a client's Brand customization too: a client visit is a mixed brand, the client's and
   Deloitte's, and it changes with each session's deal. So a client's look in its own colours reads **"Mixed brand: "** and the first finding,
   with an (i) in the information colours, and one in the palette "Matches the Deloitte brand". It informs and never stops a save; a client's
   colours, logo and pictures are never changed by it (`brandVerdict(findings, { client: true })`, `BrandStudio.svelte`). A client on the
   standard blue look reads "Mixed brand" too: the standard blue (#045BCC) is the app's, not the palette's.

## 12. The legal-language review

The language guide's required legal language (pp. 5 and 6), its table of where each element is required (p. 8), confidentiality (p. 10),
"partner" and the industry names (pp. 16 to 18), and client names, logos and endorsements (p. 19), read against every word the app shows by
default: the participant page's screens (welcome, activities, the confidence check, feedback, thank-you, the errors), the new words of this
prompt on the admin page and Setup, and the files the app makes (the leader report, the summary pack as PDF and PowerPoint, the CSVs).

**What holds.** No default word uses "partner", "partnership" or "partnering"; none speaks for Deloitte Global, the network or a member firm;
none promises, guarantees or endorses; none names a third party's product. "Deloitte" appears only as the wordmark (its label "Deloitte"); the
product name is `APP_NAME` ("Pursuit Managed Services"). The industry and sector names are the guide's, capitalized with ampersands (p. 16).
The default welcome line, "Welcome to the [client] experience.", and the thank-you, "Thank you, [name]!", are plain and claim nothing.
Nothing was changed for this review.

**What the guide asks that the app does not have**, each for the owner to take to the US firm's Legal, Risk, OGC or Privacy teams. The guide
says the wording of each comes from them, so this review adds no legal text of its own:

| Finding | The guide | Who decides |
|---|---|---|
| The participant page shows no standard legal description. | p. 8: "iPhone/iPad or other mobile apps" need the standard legal description (S); the guide sends app owners to their firm's OGC (its note 1). | The US firm's OGC: whether this in-room tool counts as an app under the table, and the exact line (for example on the welcome screen, or behind a link). |
| The activities are a survey of the client's people, and the app keeps their names, their answers and, where uploaded, their pictures. | p. 8: surveys need S, D and C, and whether a privacy notice or consent language is needed for surveys is for Privacy to say (its note 4 adds China, Hong Kong SAR and Macau SAR). | The firm's Privacy team: whether a privacy notice or a consent line is needed before a guest's first answer. **The finding most likely to matter.** |
| The leader report says "Confidential – internal" (`CONFIDENTIAL`, `lib/exports/leader-report-frame.js`) and has no copyright; the summary pack (PDF and PowerPoint) and the CSVs carry neither. | p. 8: internal PowerPoints need S, D and C, external ones S, P, D and C; p. 6: most communications should have a copyright, its wording from the firm's Legal or Risk team. | The firm's Legal or Risk team: the confidentiality and copyright lines for the report and the pack, and whether the pack, which may go to the client, is internal or external. |
| The participant page, the wall display and the files show the client's name and logo next to the Deloitte wordmark. | p. 19: written permission of the lead client service partner before using a client's name or logo, and the client's permission for its logo; a third party shown with the Deloitte logo can be read as an implicit endorsement. | The engagement team, per client, before the visit (QA item 549). The app cannot check it. |

## 13. After the answers

`scripts/test-deloitte-brand-rules.js` holds the client's words and the chip's colours (two tests, shown failing first);
`template-use.spec.ts` holds the chip on a client's Brand customization ("Mixed brand: Its page colour, #5B3A99, is not a Deloitte brand
colour.") and the save going ahead. One more pin moved for it: `scripts/brand-studio-markup.html`, the recorded markup of Brand
Studio on its own (`scripts/test-brand-studio-embedded.js`), was recorded again; the one difference is the chip under the heading ("Mixed brand:
Its page colour, #0F6E3A, is not a Deloitte brand colour."), compared before the file was written.
