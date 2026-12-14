// Prompt 59: what the Results tab costs, journey by journey, measured on the BUILT admin page in Chromium against the local PCOE site
// (scripts/local-site/server.js: the mocked SharePoint behind real HTTP), with `--delay` milliseconds added to every REST request (400 ms, what
// `npm run perf` uses for a call on the real site). scripts/perf-journeys.js measures the data layer's calls written out in Node; this one
// measures the page itself, so the order the screen really reads in, what it draws and when are all in the numbers.
//
//   npm run build:svelte:release && npm run perf:results          prints the tables
//   npm run perf:results -- --write RESULTS-BEFORE                and writes docs/perf/RESULTS-BEFORE.md (RESULTS-AFTER likewise)
//   npm run perf:results -- --delay 0 --only render               one part: journeys, render
//   npm run perf:results -- --package build-svelte/package/pms-xxxxxxx   the pages of a package (Prompt 60; the default is build-svelte/release, the working tree's build)
//
// For each journey: the requests the page sent, the longest chain of requests that waited for each other (a request's depth is one more than
// the deepest request that had finished before it started), the bytes received (as sent, compressed), the time to the first card and to the
// first chart, and the time until the network was quiet. Then, with no delay and the CPU slowed four times (the DevTools protocol, as
// motion-perf.spec.ts), what drawing the charts costs (the middle of three runs): script, style and layout time from Performance.getMetrics, for the design's session
// (8 questions) and a long one (36 questions, 60 guests). It is the fake, not SharePoint: docs/perf/RESULTS-HOWTO.md says how to read the real site.
import './fresh-page.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { startLocalSite } from './local-site/server.js';
import { ADMIN, HOST, NOW, pageUrl } from './local-site/site-shape.js';

const args = process.argv.slice(2);
const option = (name, fallback = null) => { const at = args.indexOf(`--${name}`); return at === -1 ? fallback : args[at + 1]; };
const DELAY = Number(option('delay', '400'));
const ONLY = option('only');
const QUIET_MS = Math.max(1200, DELAY * 3);

const running = await startLocalSite({ port: 0, scenario: 'results-design', latency: 'none', persist: false, fresh: true, packageDir: path.resolve(option('package', 'build-svelte/release')) });
const browser = await chromium.launch({ args: running.browserArgs });

/** The lists a request reads: one for a plain read, each part's for a $batch. */
function listsOf(request) {
  const titles = (text) => [...String(text).matchAll(/getbytitle\('([^']+)'\)/gi)].map((found) => decodeURIComponent(found[1]).replace(/^PMS/, ''));
  const url = decodeURIComponent(request.url());
  if (url.endsWith('/$batch')) return titles(request.postData() ?? '');
  if (/\/contextinfo$/.test(url)) return ['(write token)'];
  const own = titles(url);
  return own.length ? own : [url.split('/_api/')[1]?.split('?')[0] ?? url];
}

/** A page signed in on Today, its REST requests delayed and logged. */
async function openPage({ delay = DELAY } = {}) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, ignoreHTTPSErrors: true, timezoneId: 'America/Chicago', locale: 'en-US' });
  await context.addCookies([{ name: 'pms-local-persona', value: 'admin', domain: HOST, path: '/', secure: true }]);
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW)); // (the scenario's day: only Date is held, timers and performance.now() run)
  const log = [];
  if (delay) await context.route('**/_api/**', async (route) => { await new Promise((resolve) => { setTimeout(resolve, delay); }); await route.continue(); });
  page.on('request', (request) => { if (request.url().includes('/_api/')) log.push({ request, started: performance.now(), finished: null, bytes: 0, lists: listsOf(request) }); });
  page.on('requestfinished', async (request) => {
    const entry = log.find((each) => each.request === request);
    if (!entry) return;
    entry.finished = performance.now();
    entry.bytes = (await request.sizes().catch(() => null))?.responseBodySize ?? 0;
  });
  await page.goto(pageUrl('admin.html'));
  await page.getByRole('textbox', { name: 'PIN' }).fill(ADMIN.pin);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.getByRole('tab', { name: 'Today' }).waitFor({ timeout: 30_000 });
  const quiet = async () => {
    for (;;) {
      await page.waitForTimeout(QUIET_MS);
      const last = Math.max(0, ...log.map((entry) => entry.finished ?? Infinity));
      if (log.every((entry) => entry.finished !== null) && performance.now() - last >= QUIET_MS) return;
    }
  };
  await quiet();
  return { page, log, quiet };
}

/**
 * Waits until `locator` is on the screen, looking every 15 ms. (Playwright's own waitFor looks again after 0, 20, 100, 100 and then every
 * 500 ms: a time read from it is right to half a second only, which is what the first BEFORE table had. Both tables are measured with this.)
 */
async function seen(page, locator, timeout = 120_000) {
  const until = performance.now() + timeout;
  while (!(await locator.isVisible().catch(() => false))) {
    if (performance.now() > until) throw new Error('not on the screen in time');
    await page.waitForTimeout(15);
  }
}

/** Runs `act` and reports what the page sent from then until it was quiet. `marks` are locators timed from the act. */
async function measure(view, name, act, marks, { whole = false } = {}) {
  const { page, log, quiet } = view;
  const from = log.length;
  const started = performance.now();
  const times = {};
  const waits = Object.entries(marks).map(async ([key, locator]) => { await seen(page, locator(page).first()); times[key] = Math.round(performance.now() - started); });
  await act(page);
  await Promise.all(waits);
  await quiet();
  const sent = log.slice(from);
  const depth = new Map();
  for (const entry of sent) depth.set(entry, 1 + Math.max(0, ...sent.filter((other) => other.finished !== null && other.finished <= entry.started).map((other) => depth.get(other) ?? 0)));
  const usableAt = started + Math.max(0, ...Object.values(times));
  // (`whole`: a journey that keeps what it shows on the screen while it reads, as Refresh does: every request counts, and it is done when the network is quiet.)
  const before = whole ? sent : sent.filter((entry) => entry.started <= usableAt);
  if (whole) for (const key of Object.keys(times)) delete times[key];
  return {
    name, requests: sent.length, parts: sent.reduce((sum, entry) => sum + entry.lists.length, 0), chain: Math.max(0, ...before.map((entry) => depth.get(entry))),
    bytes: sent.reduce((sum, entry) => sum + entry.bytes, 0), ...times, quietMs: Math.round(Math.max(0, ...sent.map((entry) => entry.finished)) - started) || 0,
    waterfall: sent.map((entry) => `${depth.get(entry)}: ${entry.lists.join(' + ')}`),
  };
}

const tab = (name) => (page) => page.getByRole('tab', { name, exact: true }).click();
const card = (page) => page.locator('article[data-session] .chosen');
const chart = (page) => page.locator('article[data-session] .result-card, article[data-session] .shift');
const list = (page) => page.locator('[data-open-session]');
const dashCard = (page) => page.locator('.dash__headline');
const dashChart = (page) => page.locator('.dash__bar-row');
const viewButton = (name) => (page) => page.locator('.results-views').getByRole('button', { name, exact: true }).click();

async function journeys() {
  const rows = [];
  // (a) Results opened for the first time, on Sessions: the list, the newest session's card and the live one's.
  let view = await openPage();
  rows.push(await measure(view, '(a) Open Results (Sessions)', tab('Results'), { list, card, chart }));
  // (d) A second session's card: an ended one, not read yet.
  rows.push(await measure(view, '(d) Open a second session (ended)', (page) => page.locator('[data-open-session]', { hasText: 'Ended' }).first().click(),
    { card: (page) => page.locator('article[data-session] .chosen__status', { hasText: 'Ended' }), chart: (page) => page.locator('article[data-session]', { has: page.locator('.chosen__status', { hasText: 'Ended' }) }).locator('.result-card, .shift') }));
  // (e) Refresh, with two cards open.
  rows.push(await measure(view, '(e) Refresh', (page) => page.getByRole('button', { name: 'Refresh' }).click(), { card }, { whole: true }));
  // (c) Sessions to the Dashboard and back.
  rows.push(await measure(view, '(c) Sessions to Dashboard', viewButton('Dashboard'), { card: dashCard, chart: dashChart }));
  rows.push(await measure(view, '(c) Dashboard back to Sessions', viewButton('Sessions'), { list, card, chart }));
  // (f) Leave Results and come back.
  await view.page.getByRole('tab', { name: 'Today', exact: true }).click();
  await view.quiet();
  rows.push(await measure(view, '(f) Leave Results and come back', tab('Results'), { list, card, chart }));
  await view.page.context().close();
  // (b) The Dashboard opened first (a page that has read nothing of Results).
  view = await openPage();
  await view.page.evaluate(() => { window.location.hash = '#results'; });
  await view.page.locator('.results-views').waitFor({ timeout: 30_000 });
  await view.quiet();
  rows.push(await measure(view, '(b) Open the Dashboard', viewButton('Dashboard'), { card: dashCard, chart: dashChart }));
  await view.page.context().close();
  const order = ['(a)', '(b)', '(c)', '(d)', '(e)', '(f)'];
  return rows.sort((one, two) => order.indexOf(one.name.slice(0, 3)) - order.indexOf(two.name.slice(0, 3)));
}

/** With no delay and the CPU slowed four times: what opening Results and drawing its charts costs. */
async function render(label, scenario) {
  await running.site.load(scenario, { rebuild: true });
  // (Three times, and the middle one of each figure: one run alone moves by a third on a shared machine.)
  const runs = [];
  for (let at = 0; at < 3; at += 1) runs.push(await renderOnce(label));
  const middle = (key) => runs.map((run) => run[key]).sort((one, two) => one - two)[1];
  return { label, ...Object.fromEntries(Object.keys(runs[0]).filter((key) => key !== 'label').map((key) => [key, middle(key)])) };
}

async function renderOnce(label) {
  const view = await openPage({ delay: 0 });
  const client = await view.page.context().newCDPSession(view.page);
  await client.send('Performance.enable');
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  const read = async () => Object.fromEntries((await client.send('Performance.getMetrics')).metrics.map((metric) => [metric.name, metric.value]));
  const before = await read();
  const started = performance.now();
  await tab('Results')(view.page);
  await seen(view.page, chart(view.page).first());
  const firstChart = Math.round(performance.now() - started);
  await view.quiet();
  const after = await read();
  const counts = await view.page.evaluate(() => ({ cards: document.querySelectorAll('article[data-session] .result-card').length, nodes: document.querySelectorAll('article[data-session] *').length, svg: document.querySelectorAll('article[data-session] svg').length }));
  await view.page.context().close();
  const ms = (key) => Math.round((after[key] - before[key]) * 1000);
  return { label, firstChart, script: ms('ScriptDuration'), style: ms('RecalcStyleDuration'), layout: ms('LayoutDuration'), task: ms('TaskDuration'), ...counts };
}

const kb = (bytes) => (bytes / 1024).toFixed(1);
const seconds = (ms) => (ms === undefined ? '' : (ms / 1000).toFixed(2));
const out = [];
let journeyRows = [];
let renderRows = [];
if (!ONLY || ONLY === 'journeys') {
  journeyRows = await journeys();
  out.push('| Journey | Requests | Lists read | Longest chain | kB received | Session list (s) | First card (s) | First chart (s) | Network quiet (s) |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...journeyRows.map((row) => `| ${row.name} | ${row.requests} | ${row.parts} | ${row.chain} | ${kb(row.bytes)} | ${seconds(row.list)} | ${seconds(row.card)} | ${seconds(row.chart)} | ${seconds(row.quietMs)} |`), '');
  out.push('The waterfalls (each line a request: its depth in the chain, then the lists it read; a `$batch` reads several):', '');
  for (const row of journeyRows) out.push(`**${row.name}**`, '', '```', ...(row.waterfall.length ? row.waterfall : ['(no request)']), '```', '');
}
if (!ONLY || ONLY === 'render') {
  renderRows = [await render('The design\'s session: 8 questions, 9 guests', 'results-design'), await render('A long session: 36 questions, 60 guests', 'results-long')];
  out.push('| Opening Results, no delay, CPU slowed 4x | First chart (s) | Script (ms) | Style (ms) | Layout (ms) | All tasks (ms) | Chart cards | Elements | SVGs |', '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
    ...renderRows.map((row) => `| ${row.label} | ${seconds(row.firstChart)} | ${row.script} | ${row.style} | ${row.layout} | ${row.task} | ${row.cards} | ${row.nodes} | ${row.svg} |`), '');
}
console.log(out.join('\n'));
const label = option('write');
if (label) {
  const dir = path.join(import.meta.dirname, '..', 'docs', 'perf');
  mkdirSync(dir, { recursive: true });
  const data = { delay: DELAY, journeys: journeyRows.map(({ waterfall, ...row }) => row), render: renderRows };
  writeFileSync(path.join(dir, `${label}.md`), `# Results: ${label.replace(/^RESULTS-/, '')}\n\nMeasured by \`npm run perf:results\` (\`scripts/perf-results.js\`): the built admin page in Chromium on the local PCOE site (the mocked SharePoint behind real HTTP), scenario \`results-design\`, signed in with the PIN (every client), ${DELAY} ms added to every REST request. It is the fake, not the real site; times move a few hundredths of a second from run to run, the counts do not.\n\n${out.join('\n')}\n<!-- data: ${JSON.stringify(data)} -->\n`);
}
await browser.close();
await running.close();
process.exit(0);
