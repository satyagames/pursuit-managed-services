// The page-size budgets and the "no export libraries on the participant page" rule, as data and one checking function, so
// scripts/test-bundle-budget.js can hold the real builds to them AND prove (negative controls) that the check can fail.
//
// Sizes are gzip -9 of the finished standalone page, in decimal kilobytes (1 kB = 1,000 B), the way PMS-IMPLEMENTATION-PLAN.md 4.3 (in git history at 7347c72) counts.

export const BUDGET = Object.freeze({
  /** The participant page's target. Over it is reported, not failed: the ceiling below is what fails. */
  participantTarget: 400_000,
  /** The participant page's hard ceiling. */
  participantCeiling: 450_000,
  /**
   * The admin page, which carries the Live display, the CSV, PDF and PowerPoint exports and (Phase 7b) the leader report with its two
   * embedded Open Sans faces. It is a facilitator's page and loads once a session; the page that matters is the participant page, which
   * stays at about 153.5 kB against its 400 kB target. Phase 7b left the admin page 1.1 kB under 600,000 B, which is inside the noise of
   * measuring gzip (the same file is about 599.6 kB with the system gzip and about 601.6 kB with another machine's zlib, so the old
   * budget could fail on a teammate's machine with no code change), and Phase 8 (accessibility fixes) needs room. Raised to 700,000 B in
   * Phase 7c. PowerPoint, both report faces and the jsPDF stubs are exactly as they were, and so is the way size is measured. Raised to
   * 710,000 B by the site owner for Prompt 34 (5 Nov 2026: the Live display, the PDF and the PowerPoint in one look, dark and light), when
   * the admin page stood at 698,147 B; the way size is measured is unchanged. Raised to 720,000 B by the site owner for Prompt 38 (9 Nov 2026:
   * the admin redesign), when the admin page stood at 714,365 B; the way size is measured is unchanged. Raised to 730,000 B by the site owner for
   * Prompt 47 (7 Dec 2026: Today's Client and Session listboxes), when the admin page stood at 722,668 B; the way size is measured is unchanged.
   * Raised to 830,000 B by the site owner for Prompt 52 (9 Dec 2026: the Figma admin v2 set, with Inter embedded as the admin's and Setup's face),
   * when the admin page stood at 729,071 B: Inter's four faces are about 67 KB of it (PHASE_52); the way size is measured is unchanged.
   * PROPOSED at 840,000 B for Prompt 54 (10 Dec 2026: the Templates tab, its editor, the "Use an industry template" dialog and the eighteen
   * starter looks, which the prompt says the admin page may grow by), when the admin page stood at 823,411 B with 6,589 B left. Every earlier
   * raise was the site owner's; the owner confirmed this one on 14 Dec 2026 (docs/DECISIONS.md); the way size is measured is unchanged.
   * Raised to 860,000 B for Prompt 56 (12 Dec 2026: the Figma Dec 11 update; the owner's answer to Q13 of docs/REFACTOR-56.md was "You can raise
   * the budget"), when the admin page stood at 845,879 B after Phase 5 (PHASE_56 says what the bytes are); the way size is measured is unchanged.
   * Raised to 875,000 B for Prompt 58 (13 Dec 2026: the second 11 Dec design set; the owner let question 8 of docs/REFACTOR-58.md stand:
   * "the budget is raised by what each phase measures"), when the admin page stood at 861,629 B after Phase 3 (PHASE_58 says what the bytes
   * are); the owner confirmed the raise on 14 Dec 2026; the way size is measured is unchanged.
   * Raised to 886,621 B by the site owner for Prompt 61, 14 Dec 2026, so the activity preview can show the Art of the Possible grid, when the
   * admin page stood at 872,390 B: by what Prompt 61 measured, and no more (PHASE_61 says what the bytes are); the way size is measured is unchanged.
   * PROPOSED at 891,051 B for Prompt 63 (15 Dec 2026: the Dec 15 design, drag to rank, the calendar's counts), when the admin page stood at
   * 884,186 B: by what Prompt 63 measured, 4,430 B, and no more (PHASE_63 says what the bytes are); for the owner to confirm. The way size is
   * measured is unchanged.
   * Raised to 892,860 B for Prompt 66 (16 Dec 2026: a Super admin can always Go live; guests and QR codes before going live, with Guests &
   * QR's session picker; settings editable while live), when the admin page stood at 892,147 B: by what Prompt 66 measured, 1,809 B, and no
   * more (PHASE_66 says what the bytes are); the owner confirmed the raise on 16 Dec 2026. The way size is measured is unchanged.
   * Raised to 895,005 B for Prompt 68 (16 Dec 2026: planning a session, no past dates or times, no clashes, Not held, Go live on another day,
   * Give access's end date), when the admin page stood at 894,722 B: by what Prompt 68 measured, 2,145 B, and no more (PHASE_68 says what the
   * bytes are); the owner said to raise it on 16 Dec 2026 ("Go ahead and increase the budget"). The way size is measured is unchanged.
   * Raised to 915,000 B by the site owner on 22 Dec 2026, when the admin page stood at 912,805 B: Prompts 69 to 77 had grown it by 18,083 B since
   * Prompt 68 with no raise (PHASE_77 says which prompt added what). The way size is measured is unchanged.
   * Raised to 916,000 B by the site owner on 29 Dec 2026, for Prompt 80 on top of Prompts 78 and 79 (PHASE_80 says what the bytes are). The way
   * size is measured is unchanged.
   */
  admin: 916_000,
});

/**
 * Phase 8 may add to the participant page the unsupported-browser notice and its script, and nothing else: at most 2,048 B gzip on top of
 * what the page was when Phase 7c ended. This is a separate rule from the ceiling above (which is not raised), checked by
 * scripts/test-bundle-budget.js on its own so that the negative controls for the ceiling stay what they were.
 */
export const PHASE_8 = Object.freeze({ participantBefore: 153_512, allowance: 2_048, participantAfter: 155_394 });

/**
 * Phase 9a (the independent review's fixes) may add to the participant page at most 2,048 B gzip on top of what it was when Phase 8
 * ended (155,394 B). What it adds: a way to begin a visit that makes one visit however often it is pressed (in the data service,
 * all of which the participant page carries), the removal of a cut-off QR try's track, the message for an expired sign-in and for
 * a page opened at the wrong address, an answer tile that falls back to its words, and sending unsaved answers again once the
 * server answers. Nothing was taken out to make room, and the ceiling above is not raised. The Phase 8 rule is kept as the record
 * of what that phase added (1,882 B); it can no longer be measured on its own, because the page has grown since.
 */
export const PHASE_9A = Object.freeze({ participantBefore: 155_394, allowance: 2_048, participantAfter: 156_606 });

/**
 * Phase 9b (the decided fixes) may add to the participant page at most 1,500 B gzip on top of where Phase 9a ended (156,606 B). What it adds: the
 * words for a damaged answer item and for a visit that is no longer on record, the tolerant answer readers and `removeEmptyVisit` in the data
 * service (all of which the participant page carries), and short reads; what it takes out: the drawn Kroger stand-in logo, which no Svelte page embeds
 * any more. The ceiling above is not raised, and the Phase 9a line is kept as the record of that phase (it can no longer be measured on its own).
 */
export const PHASE_9B = Object.freeze({ participantBefore: 156_606, allowance: 1_500, participantAfter: 157_359 });

/**
 * Phase 10b (deployment settings and the list namespace) may add to the participant page at most 1,500 B gzip on top of where Phase 9b
 * ended (157,359 B). What it adds: reading the settings file beside the page before anything else (one small request), deciding
 * which site and lists are this copy's (the rules of every setting, as yes or no), a short stop screen for a page that cannot tell,
 * the guard that refuses a request made before the page is set up, and the prefix and per-list titles in the data service (all of
 * which the participant page carries). What it takes out: public/config.js and the Phase 9a message for a page opened at an address
 * it was not built for, which the page's own address now settles. The six-part wording of each problem and the rules in words are
 * Setup's alone (lib/settings/deploy-problems.js, lib/settings/deploy-rules.js): they would not fit here. The ceiling above is not raised, and the
 * Phase 9b line is kept as the record of that phase (753 B; it can no longer be measured on its own). It ended at 158,807 B
 * (1,448 B; the assign fix that followed added nothing to this page).
 */
export const PHASE_10B = Object.freeze({ participantBefore: 157_359, allowance: 1_500, participantAfter: 158_807 });

/**
 * Phase 10c-1 (the clean break) may add NOTHING to the participant page: it only removes. It starts from where Phase 10b ended
 * (158,807 B) and ended at 157,460 B, 1,347 B smaller. What it took out: the three modules that inlined starter pictures from
 * public/assets/images (106 B), and, in the data service (all of which this page carries), the 16 exports that only the legacy pages
 * or nothing called, with the legacy upload and the several-answers writer only they reached (1,241 B). Seven more exports that no
 * page calls are still here, because tests of the pages use them (CLEAN-BREAK-10C1.md, part 5, in git history at 7347c72).
 * The next phase starts from `participantAfter`: its allowance is counted from the smaller page, not from the one before the break.
 */
export const PHASE_10C1 = Object.freeze({ participantBefore: 158_807, allowance: 0, participantAfter: 157_460 });

/**
 * Phase 10c-2a (what the new project no longer has) may add NOTHING to the participant page either. It starts from where Phase
 * 10c-1 ended (157,460 B) and ended at 155,669 B, 1,791 B smaller. What it took out of the data service (all of which this page
 * carries), as measured after each part: the seven exports that no page called (981 B), everything that read or cleared a
 * session's own answer item (548 B), ThemeConfig (151 B), and finding the live client through its session with the activities
 * that have no client (144 B). The query fixes then put 38 B back (a session's codes are read whole and `used` is tested in the
 * page, where the list used to be asked for `Used eq 'false'`), and the self-test's corrected sentence is 5 B shorter
 * (DROPS-10C2A.md, in git history at 7347c72). The next phase starts from `participantAfter`.
 */
export const PHASE_10C2A = Object.freeze({ participantBefore: 157_460, allowance: 0, participantAfter: 155_669 });

/**
 * Phase 10c-2b (one schema file, the PMS list names and schema v2) may add to the participant page at most 600 B gzip NET over where Phase
 * 10c-2a ended (155,669 B): the schema file (migration/src/lib/schema/pms-schema.js, which every page carries; pms-schema-meta.js is Setup's alone and a test
 * holds it out of this page) and the check of the lists' version on the AppSettings item. What it took out of the data layer, which this page
 * carries: the hand-kept maps (spLists, spAdded, the four kind sets, spBaseTypes, spBaseSpec, spTypeLabel), the optional-column code
 * (spRequireColumns), addedSharePointColumns and deleteClientTrack. It ended at 155,574 B, 95 B smaller (as measured after each part: C -110,
 * D -241, E +319, F -5, G -58). The next phase starts from `participantAfter`.
 */
export const PHASE_10C2B = Object.freeze({ participantBefore: 155_669, allowance: 600, participantAfter: 155_574 });

/**
 * Phase 10c-3 (Setup prepares a new site: the plan, Create, the version written last, Add an admin, the 255-character limit) may add NOTHING to the
 * participant page: it starts from where Phase 10c-2b ended (155,574 B). Everything that makes lists, marks a site ready, adds an admin or imports a
 * seed file is Setup's alone (lib/setup/provision.js, lib/setup/setup-admins.js, lib/setup/setup-import.js; scripts/test-bundle-budget.js holds them out of this page).
 * What it put in the data layer, which this page carries: sendToSharePoint (Setup's one way to write to the site, +49 B), the check that leaves
 * SharePoint's own Title alone (+6 B), addAdminUser, and the refusal of a single line over 255 characters before it is written (+133 B); what it took
 * out: the seed-file import, which moved to Setup (-442 B with addAdminUser). It ended at 155,320 B, 254 B smaller. The next phase starts from
 * `participantAfter`.
 */
export const PHASE_10C3 = Object.freeze({ participantBefore: 155_574, allowance: 0, participantAfter: 155_320 });

/**
 * Phase 10f (the sample clients get VJR's pictures; Design-Docs removed; the release package) may add NOTHING to the participant page or to the
 * admin page. It starts from where Phase 10c-3 ended (participant 155,320 B; admin 605,064 B, both measured in this checkout). The six pictures
 * and the seeding that uploads them are Setup's alone (lib/setup/sample-seed.js, lib/setup/sample-pictures.js, src/setup/sample-picture-data.ts;
 * scripts/test-bundle-budget.js holds them, and the bytes of every picture, out of the other two pages): a participant or a facilitator loads a
 * client's pictures from the picture library, as for any client. Setup grows by what the pictures weigh (they are already compressed, so gzip
 * gains little on them); `setupPictures` is the most that may be (about 1 MB, the brief's limit). The next phase starts from `participantAfter`.
 */
export const PHASE_10F = Object.freeze({ participantBefore: 155_320, adminBefore: 605_064, allowance: 0, participantAfter: 155_320, adminAfter: 605_064, setupPictures: 1_000_000 });

/**
 * Phase 10g (the settings file is `pms-config.txt`, the first finding from the real site) may add at most 100 B gzip to the participant page. It starts
 * from where Phase 10f ended (participant 155,320 B; admin 605,064 B, both measured in this checkout: a fresh checkout measures 11 B less, so the
 * allowance holds in both). The name is the one constant `SETTINGS_FILE`, three characters different and the same length as before; what the pages
 * gained is the HTTP status that goes with a web page, or text that is not JSON, found in the file's place (lib/settings/settings-file.js), so that Setup's
 * Details line can say what the site answered. The admin page carries the same reader and is held to the same allowance. The next phase starts from
 * `participantAfter`.
 */
export const PHASE_10G = Object.freeze({ participantBefore: 155_320, adminBefore: 605_064, allowance: 100, participantAfter: 155_328, adminAfter: 605_066 });

/**
 * Phase 10h (three fixes from the first real-site run) may add at most 300 B gzip to the participant page in its parts A and B together, and the admin
 * page is held to the same: every item read names its columns (pms-schema.js `selectOf`, used by every address of an item read in dataService.js),
 * a create's reply is completed from what was written, and a duplicate refused with 500 is still a duplicate. It starts from where Phase 10g ended
 * (participant 155,328 B, admin 605,066 B, in this checkout). Its parts C to F add nothing to the participant page; part D adds 8 B to the admin page
 * (two sentences that named the lists of before take their titles from the schema file). `participantAfter` and `adminAfter` are the pages as
 * measured when the phase ended; the next phase starts from them.
 */
export const PHASE_10H = Object.freeze({ participantBefore: 155_328, adminBefore: 605_066, allowance: 300, participantAfter: 155_495, adminAfter: 605_202 });

/**
 * Phase 10i (a column SharePoint will not return by name: schema version 3, GuestName and SignedInName in place of DisplayName) may add at most
 * 100 B gzip to the participant page, and the admin page is held to the same. The pages carry the new column names and the version (pms-schema.js);
 * everything else of the phase (Setup raising a version-2 site, the self-test's probe) is Setup's alone. It starts from where Phase 10h ended
 * (participant 155,495 B, admin 605,202 B, in this checkout). `participantAfter` and `adminAfter` are the pages as measured when the phase ended;
 * the next phase starts from them.
 */
export const PHASE_10I = Object.freeze({ participantBefore: 155_495, adminBefore: 605_202, allowance: 100, participantAfter: 155_503, adminAfter: 605_208 });

/**
 * Phase 10j (fewer waits on the participant page: the column check names its properties, a visit begins in two rounds, the first screen waits for
 * two, and the hub and the activities open from what the page holds) may add at most 2,000 B gzip to the participant page, and the admin page is
 * held to the same. It starts from where Phase 10i ended (participant 155,503 B, admin 605,208 B, in this checkout). `participantAfter` and
 * `adminAfter` are the pages as measured when the phase ended; the next phase starts from them.
 */
export const PHASE_10J = Object.freeze({ participantBefore: 155_503, adminBefore: 605_208, allowance: 2_000, participantAfter: 156_710, adminAfter: 606_141 });

/**
 * Phase 11a (the Results charts, drawn by hand in Deloitte's colours, with names on the admin view) may not change the participant page at all:
 * allowance 0, and the page's Tailwind utility rules are exactly the ones it had (`participantUtilities`). Tailwind reads every file under
 * migration/ for class names, comments and words a page shows included, so a word in a new admin file could add a rule to the participant page, and
 * removing a file could take one away (the Live display's old card held "container"): the list catches both, whatever the line endings of the
 * checkout. The admin page may not grow past where Phase 10j left it: the charts replaced Chart.js, and it is about 54 kB smaller. It starts from
 * where Phase 10j ended (participant 156,710 B, admin 606,141 B, in this checkout); `participantAfter` and `adminAfter` are the pages when 11a ended.
 */
export const PHASE_11A = Object.freeze({
  participantBefore: 156_710, adminBefore: 606_141, allowance: 0, participantAfter: 156_710, adminAfter: 552_083,
  participantUtilities: Object.freeze(['backdrop-filter', 'block', 'border', 'border-collapse', 'collapse', 'container', 'contents', 'filter', 'fixed', 'flex', 'flex-wrap', 'grid', 'hidden', 'inline', 'invert', 'italic', 'outline', 'relative', 'resize', 'ring', 'rounded', 'shadow', 'shrink', 'sr-only', 'static', 'sticky', 'text-wrap', 'transform', 'transition', 'visible']),
});

/**
 * Phase 11a-3 (the polish batch after the 11a-2 real-site checks) changes the participant page on purpose (a locked activity's title in white, and
 * what VJR decides on the greeting and the hero pictures), so it has a rule of its own rather than a looser 11a: at most 500 B gzip over where
 * Phase 11a left it, and the page's Tailwind utility rules still exactly the ones it had (`participantUtilities`, 11a's list). The admin page is
 * held to the same allowance. It starts from the pages of pms-283ad18, the package on the real site when it began (commit 3a8b32b, measured in
 * Satyadev's checkout with Node 22: participant 156,695 B, admin 553,987 B). Phase 11a-2 grew the admin page by about 2,158 B and recorded no
 * figure here (11a's 552,083 B is the admin page before 11a-2), so 11a-3 is measured from the deployed pages, not from 11a's. `participantAfter`
 * and `adminAfter` are the pages when the phase ended (+34 B and +276 B); the next phase starts from them.
 */
export const PHASE_11A3 = Object.freeze({
  participantBefore: 156_695, adminBefore: 553_987, allowance: 500, participantAfter: 156_729, adminAfter: 554_263,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Phase 11b (the leader report and the Live display's one-page PDF and PowerPoint on the chart model and the Results palette) changes the admin page
 * only: the participant page must be BYTE FOR BYTE what Phase 11a-3 left (`participantSha256`, the SHA-256 of index.html as the brief recorded it at
 * e2fbfb6, and its Tailwind rules 11a's), and the admin page may grow by at most `adminAllowance` over where 11a-3 left it (554,263 B): the files'
 * new drawing (lib/results/results-chart-figure.js, lib/results/results-palette.js and results-tokens.css as text) is the admin page's, and stays far under its
 * 700,000 B budget. `participantAfter` and `adminAfter` are the pages when the phase ended; the next phase starts from them.
 */
export const PHASE_11B = Object.freeze({
  participantBefore: PHASE_11A3.participantAfter, adminBefore: PHASE_11A3.adminAfter, participantAllowance: 0, adminAllowance: 12_000,
  participantSha256: 'f7fbfd67f27fe80da8c81746bcb3f871b09586b82cdd7f309d7c98928df75ef8',
  participantAfter: 156_729, adminAfter: 558_745,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Phase 12, Part 2 (the fixes approved from UX-REVIEW.md) changes both pages a little: the participant page gets the measured fallback face for Open Sans
 * (Open Sans stays embedded), a chosen answer's ring and badge, a plate behind tile pictures, the phone's bar, a switched-off button's edge, "Loading...",
 * clearing confetti when an activity opens and two lines in its head; the admin page the PIN screen's words, the wall's notice, Results' order, the chart
 * tags and Content's columns. Each page may grow by at most its allowance over where 11b left it, and the participant page keeps 11a's Tailwind rules.
 * `participantAfter` and `adminAfter` are the pages when the phase ended (this checkout, gzip -9); the next phase starts from them.
 */
export const PHASE_12 = Object.freeze({
  participantBefore: PHASE_11B.participantAfter, adminBefore: PHASE_11B.adminAfter, participantAllowance: 600, adminAllowance: 1_000,
  participantAfter: 156_998, adminAfter: 559_085,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Phase 13 (the Results exports redesigned for leadership, EXPORT-DESIGN.md) changes the admin page alone: the leader report's "At a glance" and activity
 * pages, the summary pack (lib/results/export-summary.js, the pack's layout and its two writers in migration/src/lib/exports/resultsExport.js) and the summary CSV. The participant
 * page does not change, byte for byte (its SHA-256 is the deployed pms-d19bd14 page's), with 11a's Tailwind rules; the admin page may grow by at most
 * its allowance over where 12 left it, and stays under its 700,000 B budget. `adminAfter` is the page when the phase ended (this checkout); the next phase
 * starts from it.
 */
export const PHASE_13 = Object.freeze({
  participantBefore: PHASE_12.participantAfter, adminBefore: PHASE_12.adminAfter, participantAllowance: 0, adminAllowance: 12_000,
  participantSha256: '9cae99e5bf091d27acabc75a4a469c6a5bc7995d6ef28237594daa5c1bca3557',
  participantAfter: PHASE_12.participantAfter, adminAfter: 562_606,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * The class names of the Tailwind utility rules in a built page (its `@layer utilities` block), sorted, each once.
 * @param {string} html
 */
export function utilityClasses(html) {
  const start = html.indexOf('@layer utilities{');
  if (start < 0) return [];
  let depth = 0;
  let end = start;
  for (let at = start + '@layer utilities'.length; at < html.length; at += 1) {
    if (html[at] === '{') depth += 1;
    else if (html[at] === '}') { depth -= 1; if (depth === 0) { end = at; break; } }
  }
  return [...new Set([...html.slice(start, end + 1).matchAll(/\.((?:\\.|[A-Za-z0-9_-])+)(?=[{:,\s])/g)].map((match) => match[1]))].sort();
}

/**
 * What must not be anywhere in the participant page. Each library has the strings that survive minification: a class or property
 * name the library keeps (jsPDF, PptxGenJS, html2canvas, Chart.js's `_chartjs` key), and the module ids the bundler reports.
 */
export const FORBIDDEN = Object.freeze([
  { library: 'jsPDF', text: /jsPDF/, module: /node_modules\/jspdf\// },
  { library: 'PptxGenJS', text: /PptxGenJS/, module: /node_modules\/pptxgenjs\// },
  { library: 'html2canvas', text: /html2canvas/, module: /node_modules\/html2canvas\// },
  { library: 'the vendored chart library (Chart.js)', text: /_chartjs|chartjs-/, module: /node_modules\/chart\.js\// },
  { library: 'the export writer (migration/src/lib/exports/resultsExport.js)', text: null, module: /migration\/src\/lib\/exports\/resultsExport\.js$/ },
  // Phase 11a: the Results charts (drawn by hand: no chart library is in any page since then) and their model are the admin page's alone. They
  // replaced public/js/resultsRenderer.js, which drew with Chart.js, and the Live display's question card that used it (ResultQuestion).
  { library: 'the Results charts (admin/charts, lib/results/results-chart-model.js)', text: /Words that came up most/, module: /migration\/src\/admin\/charts\/|migration\/src\/lib\/results\/results-chart-model\.js$/ },
  // Phase 7b: the leader report, its writer, and the TrueType faces it embeds (26 kB), are the admin page's alone.
  { library: 'the leader report (lib/exports/leader-report*.js)', text: /How the numbers are counted/, module: /migration\/src\/lib\/exports\/leader-report[^/]*\.js$/ },
  { library: 'the leader report\'s embedded fonts (report-fonts)', text: /OpenSans-Regular/, module: /report-fonts(?:\.js|\/open-sans-report\.js)$/ },
  { library: 'the leader report buttons (ReportExports)', text: null, module: /ReportExports\.svelte$/ },
]);

/**
 * @param {{ participantGzip: number, adminGzip: number, participantHtml: string, participantModules?: string[] }} measured
 * @returns {string[]} one sentence for each rule broken; empty when every budget holds
 */
export function checkBudgets({ participantGzip, adminGzip, participantHtml, participantModules = [] }) {
  const broken = [];
  if (participantGzip > BUDGET.participantCeiling) {
    broken.push(`The participant page is ${participantGzip.toLocaleString('en-US')} B gzip, over its ${BUDGET.participantCeiling.toLocaleString('en-US')} B ceiling.`);
  }
  if (adminGzip > BUDGET.admin) {
    broken.push(`The admin page is ${adminGzip.toLocaleString('en-US')} B gzip, over its ${BUDGET.admin.toLocaleString('en-US')} B budget.`);
  }
  for (const { library, text, module } of FORBIDDEN) {
    if (text && text.test(participantHtml)) broken.push(`The participant page contains ${library} (found in the page text).`);
    const found = participantModules.find((id) => module.test(id.replaceAll('\\', '/')));
    if (found) broken.push(`The participant page bundles ${library} (module ${found}).`);
  }
  return broken;
}

/**
 * Phase 14 changed the structure of the code and the documents, and no page: the participant and the admin page are byte for byte the pages
 * Phase 13 left (pms-757be5c's, as the baseline package pms-1ab63bd measured them), and neither may grow in this phase. The next phase starts
 * from participantAfter and adminAfter.
 */
export const PHASE_14 = Object.freeze({
  participantBefore: PHASE_13.participantAfter, adminBefore: PHASE_13.adminAfter, participantAllowance: 0, adminAllowance: 0,
  participantSha256: PHASE_13.participantSha256,
  adminSha256: '04e64562f598981d3ee6dc1eb846395e1cbf0432c9df69c0cd755023fb230c1b',
  participantAfter: PHASE_13.participantAfter, adminAfter: PHASE_13.adminAfter,
});

/**
 * Phase 15 (alignment, the motion system and the client's Animations switch) changed the participant page on purpose: it carries
 * lib/motion/ (the plan and the engine, about 2.2 kB gzip) and lib/motion/motion-tokens.css, and no longer the legacy motion sheet
 * (styles/legacy/vfx.css), so its CSS is smaller than before; its Tailwind rules are the ones it had. The admin page carries the same
 * motion files for Brand Studio's preview, the switch and the client writer. Measured when the phase ended; the next phase starts from
 * participantAfter and adminAfter.
 */
export const PHASE_15 = Object.freeze({
  participantBefore: PHASE_14.participantAfter, adminBefore: PHASE_14.adminAfter, participantAllowance: 2_000, adminAllowance: 8_000,
  participantAfter: 158_965, adminAfter: 569_520,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Phase 16 (Results newest first, Delete session..., questions edited in place) is admin work. The participant page carries every export of the
 * data service, which no build leaves out, so the two small generic calls Delete session needs (dataService.listItemKeys and deleteByKey) are on
 * it too, about 130 B gzip: the rules of the delete (lib/admin/session-delete.js) and every screen change are the admin page's alone. Its
 * Tailwind rules are the ones it had, and the ceiling is not raised. Measured when the phase ended; the next phase starts from participantAfter
 * and adminAfter.
 */
export const PHASE_16 = Object.freeze({
  participantBefore: PHASE_15.participantAfter, adminBefore: PHASE_15.adminAfter, participantAllowance: 200, adminAllowance: 12_000,
  participantAfter: 159_093, adminAfter: 576_279,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Phase 17 (a refactor with no change of behaviour) may not grow the participant page: its allowance is 0. lib/data/dataService.js became a facade
 * over sixteen parts, every function moved unchanged; the bundler lays the same code out in another order, which cost 40 B gzip on the
 * participant page (22 B raw: core.js's holdScan() and the seams between the parts). The 72 selectors that nothing can match left
 * styles/legacy/app.css (participant), styles/legacy/admin.css and src/admin.css (admin, Setup): with Parts 1 and 3 (pms-7417da3) the participant
 * page was 701 B smaller than Phase 16 left it, the admin page 186 B, Setup 315 B. Its Tailwind rules are the ones it had, and the ceiling is
 * not raised. Its Part 2 cut the admin's Today, Live display and Brand Studio screens into thirteen child components: each is a function of its
 * own with its own scoped styles (a few rules in two of them, word for word), 2,108 B gzip in all on the admin page, which alone carries them
 * (adminAllowance); the participant page stayed byte for byte as it was. Measured when the phase ended: participantAfter and adminAfter, where
 * the next phase starts.
 */
export const PHASE_17 = Object.freeze({
  participantBefore: PHASE_16.participantAfter, adminBefore: PHASE_16.adminAfter, participantAllowance: 0, adminAllowance: 2_000,
  participantAfter: 158_392, adminAfter: 578_201,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Phase 18 (Brand Studio moves into the Content tab: one client's workspace) is admin work, and the participant page may not change: its
 * allowance is 0, its Tailwind rules the ones it had, the ceiling not raised. The admin page carries what is new: the client header, the strip
 * of views with their words, "Preview an activity in this look..." and their styles (AdminContent.svelte), the views list
 * (lib/admin/admin-content-views.js), a view's panel (ContentView.svelte), the guards' list in lib/admin/unsaved.ts and BrandStudio's
 * embedded heading. The activities moved unchanged into ContentActivities.svelte, which costs a component's own overhead. The brief guessed a
 * few hundred bytes; measured, it is about 4.7 kB gzip, nearly all of it new markup, logic and styles, so the allowance is 5,000 B. Setup is
 * byte for byte as it was but for its build stamp. Measured when the phase ended: participantAfter and adminAfter, where the next phase starts.
 */
export const PHASE_18 = Object.freeze({
  participantBefore: PHASE_17.participantAfter, adminBefore: PHASE_17.adminAfter, participantAllowance: 0, adminAllowance: 5_000,
  participantAfter: 158_392, adminAfter: 582_903,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 19 (SharePoint session resilience) changes the one request layer every page carries, so the participant page grows, for the first time
 * since Phase 16: lib/data/session.js (the table of refusals, the ladder's single flight and cooldown, the evidence), the ladder in core.js,
 * lib/data/session-calls.js and lib/common/session-renewer.ts (Step B's hidden frame, which lib/settings/start.ts installs on every page). Its
 * Tailwind rules are the ones it had, and the ceiling is not raised. The admin page carries the same, and the banner (admin/SessionBanner.svelte,
 * which Setup shows too), lib/admin/session-notice.js and the keep-alive (lib/common/session-keepalive.ts). Measured: participantAfter and
 * adminAfter, where the next phase starts.
 */
export const PHASE_19 = Object.freeze({
  participantBefore: PHASE_18.participantAfter, adminBefore: PHASE_18.adminAfter, participantAllowance: 2_500, adminAllowance: 3_500,
  participantAfter: 160_367, adminAfter: 585_277,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 20 (the confidence check, Before and After) grows the participant page by its two screens (routes/ConfidenceCheck.svelte and the
 * golden-ratio tokens of styles/check-tokens.css), the flow's rules (lib/participant/confidence-check.js) and their use in the boot, Welcome,
 * the hub, the pager's finish and Thank you (its card). The admin page carries the same rules, the arithmetic (lib/results/confidence-shift.js),
 * Content's check row, the session's switch, the producer's card and the Results panel. Its Tailwind rules are the ones it had, and the ceiling
 * is not raised. Measured when the phase ended: participantAfter and adminAfter, where the next phase starts.
 */
export const PHASE_20 = Object.freeze({
  participantBefore: PHASE_19.participantAfter, adminBefore: PHASE_19.adminAfter, participantAllowance: 4_500, adminAllowance: 7_500,
  participantAfter: 164_582, adminAfter: 592_267,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 1 (the access engine) grows the participant page by what the data layer every page carries gained: the schema's three access
 * lists and two settings, core.js's write-guard hook (no guard is installed there), lib/data/access-reads.js and records.js's read of an older
 * site's version. None of lib/access (the role matrix, can(), the guard, the grants) is on it. The admin page carries lib/access, the No access
 * screen, the owner's banner and the sign-in step. Its Tailwind rules are the ones it had, and the ceiling is not raised. Measured when the phase
 * ended: participantAfter and adminAfter, where the next phase starts.
 */
export const PHASE_21A = Object.freeze({
  participantBefore: PHASE_20.participantAfter, adminBefore: PHASE_20.adminAfter, participantAllowance: 1_500, adminAllowance: 7_000,
  participantAfter: 165_480, adminAfter: 596_907,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 2 (Manage Users) is the admin page's: the People tab (the list, Add user with the people picker, a person's page, Give access),
 * lib/access's people rules and the picker's. The participant page carries only what the data layer every page carries gained: section 13 of the
 * data layer (a directory search, a change to a person's row, a role removed: lib/data/access-people.js) and the abort signal of the one request
 * function. None of lib/access, none of the People screens. Its Tailwind rules are the ones it had, and the ceiling is not raised. Measured when
 * the phase ended: participantAfter and adminAfter, where the next phase starts.
 */
export const PHASE_21B = Object.freeze({
  participantBefore: PHASE_21A.participantAfter, adminBefore: PHASE_21A.adminAfter, participantAllowance: 1_000, adminAllowance: 14_000,
  participantAfter: 166_085, adminAfter: 608_919,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 3 (clients, sessions several a day, the team) is the admin page's: a client's page (its sessions, New session, its team) and
 * Today's session picker and the Producer's Start, with lib/admin/session-plan.js and lib/access/team.js. The participant page carries only what the
 * data layer every page carries gained: section 14 (planSession, startSession: lib/data/planning.js) and a session's five columns of schema version 6
 * in every read of the sessions. None of lib/access, none of the client's page. Its Tailwind rules are the ones it had, and the ceiling is not
 * raised. Measured when the phase ended: participantAfter and adminAfter, where the next phase starts.
 */
export const PHASE_21C = Object.freeze({
  participantBefore: PHASE_21B.participantAfter, adminBefore: PHASE_21B.adminAfter, participantAllowance: 600, adminAllowance: 13_000,
  participantAfter: 166_497, adminAfter: 620_335,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 4 (scoping Events, Content and Guests by role) is the admin page's: the menu from the role matrix, Content's view-only mode, the
 * scoped reads of Today, Guests and Results, lib/access/scope.js and owners.js, and a guest's group in Guests. The participant page carries only what
 * the data layer every page carries gained: the read check (lib/data/read-scope.js, asked of an access guard it never has) and a guest's column of
 * schema version 7 in every read of the guest list. None of lib/access, none of the screens. Its Tailwind rules are the ones it had, and the ceiling is
 * not raised. Measured when the phase ended: participantAfter and adminAfter, where the next phase starts.
 */
export const PHASE_21D = Object.freeze({
  participantBefore: PHASE_21C.participantAfter, adminBefore: PHASE_21C.adminAfter, participantAllowance: 400, adminAllowance: 6_000,
  participantAfter: 166_683, adminAfter: 623_918,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 5 (the Leadership dashboard and its index arithmetic) is the admin page's: the dashboard in Results (lib/results/index-math.js,
 * session-summary.js, dashboard-model.js, metric-words.js, lib/admin/session-summaries.js and its screens), and a session's summary written when it ends.
 * The participant page carries only what the data layer every page carries gained: section 15 (saveSessionSummary, readSessionSummaries:
 * lib/data/summaries.js), the clients' two columns of schema version 8 in every read of the clients, and the summaries' list in the schema file. None of
 * the dashboard. Its Tailwind rules are the ones it had, and the ceiling is not raised. Measured when the phase ended: participantAfter and adminAfter,
 * where the next phase starts.
 */
export const PHASE_21E = Object.freeze({
  participantBefore: PHASE_21D.participantAfter, adminBefore: PHASE_21D.adminAfter, participantAllowance: 600, adminAllowance: 30_000,
  participantAfter: 167_081, adminAfter: 636_734,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 6 (polish) is the admin page's: Results' one Hide names switch (the Sessions view, the dashboard, the leader report and the participant
 * CSV), the dashboard's empty states and words, and the admin page reading a person's access again while it is open (lib/access/resolve.js). The
 * participant page does not change, to the byte: none of it is in the data layer every page carries, and no new word adds a Tailwind rule. The ceiling is
 * not raised. Measured when the phase ended: adminAfter, where the next phase starts.
 */
export const PHASE_21F = Object.freeze({
  participantBefore: PHASE_21E.participantAfter, adminBefore: PHASE_21E.adminAfter, participantAllowance: 0, adminAllowance: 4_000,
  participantAfter: 167_081, adminAfter: 638_134,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 21, Phase 7 (hardening) is mostly the admin page's and Setup's: People's History of changes (the audit review, read only) and Setup's check of
 * the access lists' permissions. The participant page grows by the read check the data layer's answer readers now ask (responses.js, watch.js), which
 * every page carries and which asks nothing there (no guard). The ceiling is not raised. Measured when the phase ended: adminAfter, where the next
 * phase starts.
 */
export const PHASE_21G = Object.freeze({
  participantBefore: PHASE_21F.participantAfter, adminBefore: PHASE_21F.adminAfter, participantAllowance: 100, adminAllowance: 4_000,
  participantAfter: 167_109, adminAfter: 640_183,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 22 (closing the audit of Prompts 20 and 21) is the admin page's: the shift and moved to confident by client and by session on the dashboard,
 * the Region filter, Reporting settings (a Super admin's) and a client's Industry and Region. The participant page does not change, to the byte: the
 * value checks and the column rules live in lib/access (the write guard, which only the admin page installs), not in the data layer every page carries,
 * and no new word adds a Tailwind rule. The ceiling is not raised. Measured when the prompt ended: adminAfter, where the next one starts.
 */
export const PHASE_22 = Object.freeze({
  participantBefore: PHASE_21G.participantAfter, adminBefore: PHASE_21G.adminAfter, participantAllowance: 0, adminAllowance: 10_000,
  participantAfter: 167_109, adminAfter: 646_950,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 23 (Art of the Possible, and a guest's picture). The participant page gains the rating grid (pager/MatrixRating.svelte), the answer module
 * (lib/participant/aop-answer.js), the rules the data layer asks (lib/schema/aop-rules.js) and the avatar (components/GuestAvatar.svelte): at most 12,000 B gzip on where
 * Prompt 22 left it. The numbers (lib/results/aop-math.js), the editor and the picture dialog are the admin page's: at most 35,000 B there. The ceilings are not raised.
 * Measured when the prompt ended: the after figures, where the next one starts.
 */
export const PHASE_23 = Object.freeze({
  participantBefore: PHASE_22.participantAfter, adminBefore: PHASE_22.adminAfter, participantAllowance: 12_000, adminAllowance: 35_000,
  participantAfter: 176_809, adminAfter: 670_430,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 24 (the Activities hub: four states, the moment, sound and particles). The participant page gains the moment's plan, the pill's looks and four cues,
 * no sound file and no library: at most 6,000 B gzip on where Prompt 23 left it. The admin page carries the same hub for Brand Studio's preview: at most 6,000 B
 * (ASSUMED: the brief names only the participant's). The ceilings are not raised. Measured when the prompt ended: the after figures, where the next one starts.
 */
export const PHASE_24 = Object.freeze({
  participantBefore: PHASE_23.participantAfter, adminBefore: PHASE_23.adminAfter, participantAllowance: 6_000, adminAllowance: 6_000,
  participantAfter: 181_511, adminAfter: 674_795,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 26 (speed, paging and scale). The participant page may not grow: the reply format and its reads leave it smaller, and a component style's comment no longer travels
 * in any page (migration/svelte.config.js). The admin page gains the Pager, lib/common/paging.js and the bubble's placement: at most 8,000 B gzip. The ceilings are not raised.
 * Measured when the prompt ended: the after figures, where the next one starts.
 */
export const PHASE_26 = Object.freeze({
  participantBefore: 181_605, adminBefore: 675_595, participantAllowance: 0, adminAllowance: 8_000,
  participantAfter: 180_279, adminAfter: 673_935,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 32 (your role beside your name, the admin page on the whole laptop screen), measured from where Prompt 31 left the pages (b79bf85, built
 * on 5 Nov 2026). The participant page may not change at all. The admin page gains lib/access/identity-words.js, the chip, the welcome strip and
 * the tabs' columns: at most 8,000 B gzip (ASSUMED: the brief names only the 700,000 B budget). Measured when the prompt ended: the after figures.
 */
export const PHASE_32 = Object.freeze({
  participantBefore: 180_179, adminBefore: 679_564, participantAllowance: 0, adminAllowance: 8_000,
  participantAfter: 180_179, adminAfter: 685_989,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 33 (the admin page explains itself: icons, folds, switches, breadcrumbs, steps), measured from where Prompt 32 left the pages (e53eb60,
 * built on 5 Nov 2026). The participant page may not change at all. The admin page gains admin/Icon.svelte, Fold, IconButton, RoleSwitch and
 * Breadcrumb and the tabs' new markup: at most 10,000 B gzip (ASSUMED: the brief names only the 700,000 B budget).
 */
export const PHASE_33 = Object.freeze({
  participantBefore: 180_179, adminBefore: 685_989, participantAllowance: 0, adminAllowance: 10_000,
  participantAfter: 180_179, adminAfter: 694_288,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 34 (Live results, the PDF and the PowerPoint in one look), measured from where Prompt 33 left the pages (f903716, built on 5 Nov 2026).
 * The participant page may not change at all (a word such as the one for a line under text, in any file under migration/, would add a Tailwind
 * rule to it). The admin page gains admin/LiveSteps.svelte, the wall's dark look, the headline's parts and hero figures, and the files' new look:
 * at most what is left under the budget, which the site owner raised to 710,000 B for it.
 */
export const PHASE_34 = Object.freeze({
  participantBefore: 180_179, adminBefore: 694_288, participantAllowance: 0, adminAllowance: 710_000 - 694_288,
  participantAfter: 180_179, adminAfter: 700_114,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 35 (the Art of Possibility rebuilt: one calm screen, three level colours with a shape and a letter, press and hold, motion, sound and
 * "Your ratings at a glance"), measured from where Prompt 34 left the pages (dc7a6f8, built on 5 Nov 2026). This one is the participant page's: it
 * may grow by at most 12 KB gzip in all (the brief's allowance) and stays under its ceiling. The admin page carries the participant's pager for
 * Brand Studio's preview, so it grows by what the pager grows; it stays under its budget.
 */
export const PHASE_35 = Object.freeze({
  participantBefore: 180_179, adminBefore: 700_114, participantAllowance: 12_288,
  participantAfter: 189_903, adminAfter: 700_077,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 36 (the grand finale: a petal shower from above, the medal, the name and the numbers, the afterglow), measured from where Prompt 35 left
 * the pages (ffff3b7, built on 6 Nov 2026). The participant page may grow by at most 4 KB gzip (the brief's allowance) and stays under its
 * ceiling; to fit, the shower is fired through the confetti library the page already carries, and the name rises in as one line rather than
 * letter by letter. The admin page carries the thank-you page for Brand Studio's preview, so it grows by what that page grows; it stays under
 * its budget.
 */
export const PHASE_36 = Object.freeze({
  participantBefore: 189_903, adminBefore: 700_077, participantAllowance: 4_096,
  participantAfter: 193_978,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 38 (the admin redesign, calm and premium), measured from where Prompt 36 left the pages (0478393, built on 8 Nov 2026: participant
 * 193,978 B, admin 703,193 B). The participant page may not change at all, and its Tailwind rules stay its own. The brief asked the admin page to
 * stay under 700,000 B; it already stood at 703,193 B, and the redesign adds the light shell, the sticky bar, the more menus, the folds, the QR sheet's
 * choices and the lead figures. `adminAfter` is the page when the work stopped: over the 710,000 B budget, which the site owner then raised to
 * 720,000 B (9 Nov 2026, RELEASE-38.md).
 */
export const PHASE_38 = Object.freeze({
  participantBefore: 193_978, adminBefore: 703_193, participantAllowance: 0,
  participantAfter: 193_978, adminAfter: 714_365,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 39 (the admin page on the whole width: the 56 px bar, the 12 columns, the popover, Results' charts and Art of the Possibility),
 * measured from where Prompt 38 left the pages (cb08557: participant 193,978 B, admin 714,653 B). The participant page may not change at all, and
 * its Tailwind rules stay its own (no bare "table" or "@container" in a new file: Tailwind reads every file under migration/). The brief asked the
 * admin page to stay under 700,000 B; it already stood at 714,653 B, so it is held to its 720,000 B budget. `adminAfter` is the page when the
 * work stopped.
 */
export const PHASE_39 = Object.freeze({
  participantBefore: 193_978, adminBefore: 714_653, participantAllowance: 0,
  participantAfter: 193_978, adminAfter: 717_609,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 40 (dividers between the bar's tabs, a list and its detail held side by side, Brand's controls left of its preview, field labels in line
 * with their fields), measured from where Prompt 39 left the pages (17b268c: participant 193,978 B, admin 717,588 B). The participant page
 * may not change at all, and its Tailwind rules stay its own. The brief asked the admin page to stay under 700,000 B; it already stood over it,
 * so it is held to its 720,000 B budget. `adminAfter` is the page when the work stopped.
 */
export const PHASE_40 = Object.freeze({
  participantBefore: 193_978, adminBefore: 717_588, participantAllowance: 0,
  participantAfter: 193_978, adminAfter: 718_558,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 41 (the Deloitte green palette on the whole admin page, through tokens only), measured from where Prompt 40 left the pages (873f919:
 * participant 193,978 B, admin 718,558 B). The participant page may not change at all, and its Tailwind rules stay its own. The brief asked the
 * admin page to stay under 700,000 B; it already stood over it, so it is held to its 720,000 B budget. `adminAfter` is the page when the work stopped.
 */
export const PHASE_41 = Object.freeze({
  participantBefore: 193_978, adminBefore: 718_558, participantAllowance: 0,
  participantAfter: 193_978, adminAfter: 718_972,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 42 (the Art of Possibility's participant polish: wider card margins, one tap opens the level menu, headings in two lines, a legend of colour
 * and word, no counts outside the summary, no Undo, no grid icon), measured from where Prompt 41 left the pages (b2d2ad8, built on 11 Nov 2026:
 * participant 193,978 B, admin 718,978 B). The participant page may not grow at all (CLAUDE.md rule 3; the brief expected it to shrink, and it did:
 * the press and hold, Undo, the count pills and the mosaic went). The admin page carries the hub for Brand Studio's preview, so it shrinks with it;
 * no admin file changed. `participantAfter` and `adminAfter` are the pages when the work stopped.
 */
export const PHASE_42 = Object.freeze({
  participantBefore: 193_978, adminBefore: 718_978, participantAllowance: 0,
  participantAfter: 193_942, adminAfter: 718_034,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 43 (Today, Session settings: three chips, a Change / Hide toggle that keeps its place, a panel that says changes save automatically),
 * measured from where Prompt 42 left the pages (705dd41: participant 193,942 B, admin 718,034 B). The participant page may not change at all, and its
 * Tailwind rules stay its own. The brief asked the admin page to stay under 700,000 B; it already stood over it, so it is held to its 720,000 B
 * budget. `adminAfter` is the page when the work stopped.
 */
export const PHASE_43 = Object.freeze({
  participantBefore: 193_942, adminBefore: 718_034, participantAllowance: 0,
  participantAfter: 193_942, adminAfter: 719_982,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 44 (the behaviour-preserving refactor), measured from where Prompt 43 left the pages (842d9e4: participant 193,942 B, admin 719,982 B).
 * The participant page may not change at all, and its Tailwind rules stay its own; the admin page may not grow (the brief asked it to shrink, and
 * it did; its 700,000 B wish was already passed before the work, so it is held to its 720,000 B budget). `adminAfter` is the page when the work stopped.
 */
export const PHASE_44 = Object.freeze({
  participantBefore: 193_942, adminBefore: 719_982, participantAllowance: 0,
  participantAfter: 193_942, adminAfter: 719_913,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 47 (Today picks a client and a session, with no date field: two listboxes, the pill, the default selection), measured from where Prompt 46
 * left the pages (29cb8af: participant 193,942 B, admin 719,973 B). The participant page may not change at all, and its Tailwind rules stay its own.
 * The admin page grew past its 720,000 B budget (the brief's 700,000 B was already passed before the work), and the site owner raised the budget to
 * 730,000 B. `adminAfter` is the page when the work stopped. Prompts 45 and 46 added no record: Prompt 44's held the admin page until here.
 */
export const PHASE_47 = Object.freeze({
  participantBefore: 193_942, adminBefore: 719_973, participantAllowance: 0,
  participantAfter: 193_942, adminAfter: 722_668,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 49 (Edit a session: a session's date, start time and title changed on the client's page), measured from where Prompt 48 left the pages
 * (b027d9c: participant 193,942 B, as Prompt 47 left it). Every page carries the whole data layer, so its one new call, updateSessionPlan
 * (lib/data/planning.js), is on the participant page too: the owner allowed it 262 B (7 Dec 2026). Its Tailwind rules stay its own. The admin page is
 * held to its 730,000 B budget. `participantAfter` and `adminAfter` are the pages when the work stopped.
 */
export const PHASE_49 = Object.freeze({
  participantBefore: 193_942, adminBefore: 722_891, participantAllowance: 262,
  participantAfter: 194_196, adminAfter: 725_350,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 52 (the Figma admin v2 set: Today and the Clients family, docs/REFACTOR-52.md), measured from where Prompt 51 left the pages (75111cd:
 * participant 194,196 B, admin 729,071 B). The admin page gets Inter (four subset WOFF2 faces, about 67 KB gzip, alongside the Open Sans faces the
 * participant previews still need) and the new look; the site owner raised its budget to 830,000 B. The participant page may grow by schema 10's
 * new column names alone (End time, a guest's Industry and Region, an activity's session), which every page carries in lib/schema: the owner
 * allowed "a few hundred bytes" (9 Dec 2026), held here at 600 B. Its Tailwind rules stay its own.
 */
export const PHASE_52 = Object.freeze({
  participantBefore: 194_196, adminBefore: 729_071, participantAllowance: 600,
  participantAfter: 194_782, adminAfter: 823_411,
  interFacesGzipMax: 70_000,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 54 (brand templates: industry looks a Producer can copy, docs/REFACTOR-54.md), measured from where Prompt 52 left the pages (56b94c1:
 * participant 194,782 B, admin 823,411 B). The brief asked that the participant page not grow. It cannot stay byte for byte: every page carries
 * lib/schema (schema 11's seventeenth list, PMSBrandTemplates, and its nine columns) and the whole data layer (the six calls of
 * lib/data/templates.js, and the read of a picture's bytes in core.js), as it carried schema 10's names in Prompt 52. Held here at 600 B, the
 * figure of Prompt 52, PROPOSED for the owner to confirm (docs/REFACTOR-54.md, section 3). Nothing else of the templates is on that page: not
 * their screens, their rules, the starter looks or their words. Its Tailwind rules stay its own. The admin page is held to the 840,000 B this prompt proposes (BUDGET.admin).
 */
export const PHASE_54 = Object.freeze({
  participantBefore: 194_782, adminBefore: 823_411, participantAllowance: 600,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 56 (the Figma Dec 11 update, docs/REFACTOR-56.md), measured from where Prompt 54 left the pages (participant 195,220 B, admin
 * 834,915 B). The participant page may not grow at all: nothing of this prompt is on it. The admin page grew by markup, scoped styles and a
 * few dialogs: Phases 1 to 4 (the profile menu, Sessions and team, the Brand head, People with its three dialogs) took it to about 838,900 B;
 * Phase 5 (Results as drawn: the lead strip, the session list and cards, the Download, Remove, Restart and Delete dialogs, the dashboard's
 * filter row, snapshot, strip, Comments and "How the key figures are calculated" cards, Reporting settings as a dialog, the wall's figures)
 * took it to 845,879 B. No library was added. The owner allowed the raise (Q13); the budget is 860,000 B, which leaves room for Phase 7's sweep.
 */
export const PHASE_56 = Object.freeze({
  participantBefore: 195_220, adminBefore: 834_915, adminBudgetBefore: 840_000,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 57 (the 25 sector looks, docs/REFACTOR-57.md), measured from where Prompt 56 left the pages (participant 195,220 B, admin 845,878 B).
 * The participant page may not grow at all: the looks and their drawings are the admin page's and Setup's. The admin page grew by the 25
 * looks' names and colours (Phase 1, to 846,855 B) and by the code that draws their 25 scenes (Phase 2, lib/brand/template-scenes.js, to
 * 854,112 B): about 290 B a scene. Setup installs the looks and does not draw them, so it carries no scene. No picture, font or library was added, and the budget (860,000 B) was not raised.
 */
export const PHASE_57 = Object.freeze({
  participantBefore: 195_220, adminBefore: 845_878,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 58 (the second 11 Dec design set, docs/REFACTOR-58.md), measured from where Prompt 57 left the pages (participant 195,220 B, admin
 * 854,126 B). The participant page may not grow at all: nothing of this prompt is on it. The admin page grew by the three shared fields
 * (Select, DatePicker, TimeSelect and their rules) in place of the browser's own on every screen (Phases 1 and 2, to 859,331 B), and by the
 * Templates overview, an industry's page and the editor's three cards (Phase 3, to 861,744 B), the steps and review of "Apply an industry
 * template" (Phase 4, to 864,231 B), and Copy activities' three steps, its plan and its update write (Phase 5, to 869,346 B; 869,364 B after Phase 6's two repairs). No library,
 * font or picture was added. The budget was 860,000 B and is 875,000 B.
 */
export const PHASE_58 = Object.freeze({
  participantBefore: 195_220, adminBefore: 854_126, adminBudgetBefore: 860_000,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 61 (the Art of the Possible preview, docs/REFACTOR-61.md), measured from where Prompt 60 left the pages (participant 195,220 B, admin
 * 872,390 B). Prompt 35 had put an empty stand-in (pager/MatrixRating.admin.svelte) in the rating grid's place in the admin build, so the activity
 * preview showed an Art of the Possible activity with nothing between its heading and Back / Next. The stand-in and its alias are gone and the admin
 * page carries the participant's own grid: 11,117 B (gridCost, the alias taken out and nothing else). The preview's frame for it (the stage a
 * guest's laptop gives the grid, the wider dialog, presses and Escape across the shadow root, the frame as the scroller) is 418 B, and Phase 3's
 * name fields 86 B: 884,011 B in all. Keeping the grid's sounds, confetti and wave out of the admin page would have saved at most 713 B (92 B
 * without the wave), by swapping modules in the admin build, the way the stand-in came in; it was not done. The participant page did not change,
 * byte for byte. No library, font or picture was added. Raised by the site owner for Prompt 61, 14 Dec 2026, so the activity preview can show the
 * Art of the Possible grid: the budget was 875,000 B and is 886,621 B, the same 2,610 B of room it had.
 */
export const PHASE_61 = Object.freeze({
  participantBefore: 195_220, adminBefore: 872_390, gridCost: 11_117, adminAllowance: 11_621, adminAfter: 884_011, adminBudgetBefore: 875_000,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 62 (15 Dec 2026): the 43 starter looks to the Deloitte brand: the closed palette, the circle-system drawings with an industry or sector
 * glyph, the official sector names, the brand rules as code (lib/brand/deloitte-brand-rules.js), the brand check chip on the Templates tab and in
 * the template editor and a client's Brand customization, and Setup's Refresh starter looks with its frozen PREVIOUS_STARTERS. The admin page grew by 175 B gzip (884,011 B to
 * 884,186 B): the new drawings and rules, less the old looks' colours and scenes they replace. That fits in the room Prompt 61 left, so the budget
 * is not raised. Setup is 946,709 B gzip after it (it has no budget of its own). The participant page did not change, byte for byte.
 */
export const PHASE_62 = Object.freeze({
  participantBefore: 195_220, adminBefore: 884_011, adminAllowance: 175, adminAfter: 884_186, setupAfter: 946_709,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 63 (15 Dec 2026): the Dec 15 design (Copy in the Activities header, the copy and template dialogs' mark and X, the Brand head's
 * helper line, one popover card, admin/ui/InfoPopover.svelte), Straight Talk as drag to rank (pager/RankList.svelte, lib/participant/drag-rank.js,
 * motion.ts slideRows) and the Today calendar's counts. The owner's answer 2: the participant page may grow by the measured bytes of the drag
 * code alone: 195,220 B to 197,408 B gzip, +2,188 B (the ranked list, its rules, the slide; the old ranked branch of QuestionOptions is gone).
 * Its Tailwind rules are the ones it had. The admin page carries the same list, for the activity preview, and the admin changes: 884,186 B to
 * 888,616 B, +4,430 B, 1,995 B past the 886,621 B budget, which is raised by what was measured (PROPOSED, for the owner to confirm).
 * Setup is 947,005 B gzip after it (no budget of its own).
 */
export const PHASE_63 = Object.freeze({
  participantBefore: 195_220, participantAllowance: 2_188, participantAfter: 197_408,
  adminBefore: 884_186, adminAllowance: 4_430, adminAfter: 888_616, adminBudgetBefore: 886_621, setupAfter: 947_005,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 65 (15 Dec 2026): access management on Setup. The site owner's grid of what each role may do (setup/AccessManagementCard.svelte,
 * lib/setup/access-grid.js) is Setup's alone; the admin page carries the rules that apply a stored grid (lib/access/access-overrides.js), the
 * page's one effective matrix (can.js), the settings item in its sign-in $batch, and the screens' View modes (Today's notice, Guests & QR's
 * writes off, Results' Download and Hide names by their cells): 888,616 B to 890,338 B gzip, +1,722 B, inside the 891,051 B budget, which is not
 * raised. The participant page did not grow (197,408 B gzip, 504,015 B raw, as before): its build leaves the new column out (__PMS_PARTICIPANT__
 * in migration/vite.config.ts) and no data-layer name was added; its bytes differ from Prompt 63's only in the schema version it asks for, 12 for 11. Setup is 955,772 B gzip after it (no budget of its own).
 */
export const PHASE_65 = Object.freeze({
  participantBefore: 197_408, participantAfter: 197_408,
  adminBefore: 888_616, adminAllowance: 1_722, adminAfter: 890_338, setupAfter: 955_772,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 66 (16 Dec 2026): a Super admin can always Go live (core.js's MERGE names only what changed, the guard lets the grid's stored value
 * through unchanged); guests and personal QR codes for any upcoming or live session (Guests & QR's session picker and its address, the head's
 * stage, the data layer's guestSession check); the four session settings editable while upcoming and live (Today's lines and two confirmations, a 32 px switch on a touch screen).
 * The admin page: 890,338 B to 892,147 B gzip, +1,809 B, 1,096 B past the 891,051 B budget, which is raised by what was measured (the owner
 * confirmed it on 16 Dec 2026). The participant page did not grow: 197,408 B to 197,397 B gzip, -11 B (the refusal it no longer makes, the shorter
 * MERGE, the scan's new words). Its Tailwind rules are the ones it had. Setup is 955,788 B gzip after it (no budget of its own).
 */
export const PHASE_66 = Object.freeze({
  participantBefore: 197_408, participantAfter: 197_397,
  adminBefore: 890_338, adminAllowance: 1_809, adminAfter: 892_147, adminBudgetBefore: 891_051, setupAfter: 955_788,
  participantUtilities: PHASE_11A.participantUtilities,
});

/**
 * Prompt 67 (16 Dec 2026): the dashboard's calculations. Each session's mean After as a share of its scale in every index of confidence; "The quarter
 * before" as the period before, as long as the window (a client's change likewise, and "the period before" in the headline); the baselines, the
 * change and the trend by each session's day; the person's own calendar day; the i words and the fiscal start's confirmation that say so.
 * The admin page: 892,147 B to 892,577 B gzip, +430 B, inside the 892,860 B budget, which is not raised. The participant page is byte for byte what
 * Prompt 66 left (197,397 B gzip, `participantSha256`). Setup is 955,862 B gzip after it (the fiscal start column's words; no budget of its own).
 */
export const PHASE_67 = Object.freeze({
  participantBefore: 197_397, participantAfter: 197_397, participantSha256: 'a51bd1dba43b077434d48fdd963db74e591fd7d80cb42d929bc1e5b24313901f',
  adminBefore: 892_147, adminAllowance: 430, adminAfter: 892_577, setupAfter: 955_862,
});

/**
 * Prompt 68 (16 Dec 2026): planning a session. The planning limits (lib/admin/plan-limits.js) and the form's wiring (the calendar's min and max,
 * the trimmed start times, the zone line), the clash on Add, Not held, Go live on another day (its dialog and the date move), Give access's end
 * date, the calendar's reason for a greyed day, and the write guard's backstop (the dates, and the race of two people adding one time at once).
 * The admin page: 892,577 B to 894,722 B gzip, +2,145 B, 1,862 B past the 892,860 B budget, which is raised by what was measured (the owner, 16
 * Dec 2026). The participant page is byte for byte what Prompt 67 left (197,397 B gzip, PHASE_67.participantSha256): the owner chose to keep
 * every new rule off it, so the backstop is the admin page's write guard, not the data layer. Setup is 956,107 B gzip after it (it carries
 * grants.js's end-date rule and the guard; no budget of its own).
 */
export const PHASE_68 = Object.freeze({
  participantBefore: 197_397, participantAfter: 197_397,
  adminBefore: 892_577, adminAllowance: 2_145, adminAfter: 894_722, adminBudgetBefore: 892_860, setupAfter: 956_107,
});

/**
 * Prompt 69 (16 Dec 2026): Send on the access email, through a SharePoint mail outbox (PMSMailOutbox, schema version 13) and one Power Automate
 * flow. The admin page gains Send and its state line (admin/EmailPanel.svelte, lib/access/mail-queue.js, lib/access/mail-watch.ts) and the write
 * guard's backstop for the outbox; Setup gains the Email sending card (the recipe, the test email, the tidy-up). The participant page is Prompt 68's,
 * byte for byte, but for the schema version, which it checks against its lists: four places, 12 to 13 (held byte for byte until Prompt 72
 * changed the page). The new list and its columns are left out of its build (__PMS_PARTICIPANT__).
 * Not measured in the prompt's session, whose agreement leaves the builds to the owner. Measured on 22 Dec 2026 from its last commit (b3c374b): the
 * participant page 197,397 B, as it was; the admin page 894,722 B -> 897,917 B (+3,195 B), 2,912 B past the budget it had, which the owner raised
 * on that day (BUDGET.admin); Setup 965,454 B.
 */
export const PHASE_69 = Object.freeze({
  participantBefore: 197_397, participantAfter: 197_397,
  adminBefore: 894_722, adminAllowance: 3_195, adminAfter: 897_917, adminBudgetBefore: 895_005, setupAfter: 965_454,
});

/**
 * Prompt 72 (18 Dec 2026): many sessions live at the same time. Live is the session's own row (schema version 14: IsLive, LiveSince,
 * LiveUntil), so the participant page reads by the session: the link that names one (?s=), the plain link's rule, the rule for "live now" and
 * the day's end, and the words of a page that shows no session. MEASURED in the prompt's session, on `main` (a3c63f6) and on the branch, with
 * `npm run build:svelte:release` and gzip level 9: the participant page 197,397 B -> 198,203 B, +806 B (+752 B at Phase 3;
 * +54 B in Phase 7, for the page that keeps watching a session that has ended or left live). The prompt asked for "a few hundred
 * bytes", and for the measured number to be put to the owner: it is at the top of the pull request. The ceiling (BUDGET.participantCeiling) is
 * not touched. The admin page and Setup, measured the same way at the end of the prompt (Phase 7): the admin page 899,651 B -> 899,993 B
 * (+342 B: the Live now panel in, the switch dialog and the pointer's readers out); Setup 964,306 B -> 968,298 B (+3,992 B: the Live
 * sessions card).
 */
export const PHASE_72 = Object.freeze({
  participantBefore: 197_397, participantAllowance: 806, participantAfter: 198_203,
  adminBefore: 899_651, adminAfter: 899_993, setupBefore: 964_306, setupAfter: 968_298,
});

/**
 * Prompt 73 (a full backup, and a restore that puts it all on another site). The prompt forbids touching the participant page, and
 * its file is byte for byte what it was (504,839 B; 198,203 B gzip): the reads and writes by the hundred live in lib/data/bulk.js behind a
 * door only Setup opens (lib/data/setupService.js), the two lines that let a request wait longer in lib/data/core.js are compiled out of
 * this page, and the audit lines of Backup and Restore use a word the log already had. The admin page 899,993 B -> 900,051 B (+58 B:
 * those two lines of core.js; it carries none of the bulk code); Setup 968,286 B -> 986,581 B (+18,295 B: the backup of every list, the
 * restore, its card, the Capacity card and the notes), measured in the container this prompt ran in.
 */
export const PHASE_73 = Object.freeze({
  participantBefore: 198_203, participantAllowance: 0, participantAfter: 198_203,
  adminBefore: 899_993, adminAfter: 900_051, setupBefore: 968_286, setupAfter: 986_581,
});

/**
 * Prompt 74 (who may open the participant page). Phases 1 to 4 left the participant page byte for byte what it was (504,839 B; 198,203 B
 * gzip): the card, its reads and its three tools are Setup's, the admin page's guard is the admin's, and no data call or audit word was added.
 * Phase 5's "You do not have access" screen is on the participant page and GREW it: 504,839 B -> 505,506 B raw, 198,203 B -> 198,504 B gzip
 * (+301 B: lib/participant/no-access.js, its words and the branch of App.svelte that shows them). The prompt says any growth needs the owner's
 * approval: `participantApproved` is his to set, and the older checks take these 301 B off the live page only while it is true. He gave it on
 * 22 Dec 2026. The admin page 900,051 B -> 900,504 B (+453 B: the iPad accounts' read
 * and words); Setup 986,562 B -> 998,516 B (+11,954 B: the card), measured in the container this prompt ran in.
 */
export const PHASE_74 = Object.freeze({
  participantBefore: 198_203, participantGrowth: 301, participantAfter: 198_504, participantApproved: true,
  adminBefore: 900_051, adminAfter: 900_504, setupBefore: 986_562, setupAfter: 998_516,
});

/**
 * Prompt 77 (the restored people into the site groups) and, with it, where every page stands now: all three measured on 22 Dec 2026, on `main`
 * (9d4aeec) and on the branch. The participant page did not change by a byte (participantSha256 is the page Prompt 74 left, and Prompts 75 and 76
 * kept). The admin page 912,058 B -> 912,805 B (+747 B: Re-check's and Copy emails' words); Setup 1,001,412 B -> 1,025,994 B (+24,582 B: the Site
 * groups card, Compare's pictures and Refresh summaries, with the summary builder it takes from the admin's modules; no budget of its own;
 * a few bytes either way from build to build, as the page carries its build's stamp).
 * What the admin page grew by since Prompt 68 (894,722 B): Prompt 69 +3,195 B, 70 +1,608 B, 71 +126 B, 72 +342 B, 73 +58 B, 74 +453 B,
 * 75 +10,252 B (Results by email), 76 +1,302 B, 77 +747 B: 18,083 B, for which the owner raised the budget to 915,000 B on 22 Dec 2026.
 * The next prompt that grows a page records its own phase here, and the test takes that growth off the older ones.
 */
export const PHASE_77 = Object.freeze({
  participantBefore: 198_504, participantAfter: 198_504, participantSha256: 'e1f6c50496449dc70b641a4351bd4a3195b305a983cac479c7ed266aeb7192eb',
  adminBefore: 912_058, adminAllowance: 747, adminAfter: 912_805, adminBudgetBefore: 895_005, setupBefore: 1_001_412, setupAfter: 1_025_994,
});

/**
 * Prompt 79 (the Live display's wall as one surface, and the eight faults its tests then found), measured on 23 Dec 2026 with
 * `npm run build:svelte:release` and gzip level 9. The participant page and Setup did not grow; the participant page is byte for byte Prompt 77's.
 * The admin page 912,595 B -> 913,076 B (+481 B: the wall's surface, footer line and default colours, +369 B; the short screen's edge, the page's
 * 44 px bars and Auto-advance on the page, +55 B; long answers, the scale, the phone's written answers, a chosen word and Results' tooltips, +57 B). Prompt 78 had made it 210 B smaller than Prompt 77 left it, so it is 271 B past PHASE_77.
 * The budget is not raised: 1,924 B of it are left.
 */
export const PHASE_79 = Object.freeze({
  participantBefore: 198_504, participantAfter: 198_504,
  adminBefore: 912_595, adminAllowance: 481, adminAfter: 913_076,
});

/**
 * Prompt 80 (the compact Send by email dialog, and Send by email and Open as Outlook draft in the Download dialog), measured on 29 Dec 2026 with
 * `npm run build:svelte:release` and gzip level 9, on top of Prompts 78 and 79. The participant page did not change.
 * The admin page 913,076 B -> 915,208 B (+2,132 B: the compact dialog's look, its way back and its X, the draft from the Download dialog with its
 * progress and errors, its question before guests' names, and their words). That is 208 B past the 915,000 B budget, so the owner raised it to
 * 916,000 B on 29 Dec 2026: 792 B of it are left.
 */
export const PHASE_80 = Object.freeze({
  participantBefore: 198_504, participantAfter: 198_504,
  adminBefore: 913_076, adminAllowance: 2_132, adminAfter: 915_208, adminBudgetBefore: 915_000,
});
