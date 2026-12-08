// Prompt 46: soft line endings on the admin page. nb() (lib/admin/text-wrap.js) keeps a number with its unit or noun and the parts of a date or
// a size on one line with non-breaking spaces; toLines() turns PageHead's `lines` (an array, or a string with \n) into sentences; todayLines() is
// Today's description, one sentence per line as the design draws it. PageHead and Lines (admin/ui/) are rendered on the server (Svelte's own
// `render`, through Vite) to check the markup: one paragraph, each sentence in its own span.line, a plain space between them so the text reads
// as one run. Run alone: node --test scripts/test-text-wrap.js
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { NBSP, nb, toLines } from '../migration/src/lib/admin/text-wrap.js';
import { todayLines } from '../migration/src/lib/admin/today-view.js';

const spaced = (text) => text.replaceAll(NBSP, ' ');

describe('nb(): a number keeps its unit, a date and a size stay whole (Prompt 46)', () => {
  const cases = [
    ['390 × 844 px', `390${NBSP}×${NBSP}844${NBSP}px`],
    ['1200 × 1200 px', `1200${NBSP}×${NBSP}1200${NBSP}px`],
    ['4 Dec 2026', `4${NBSP}Dec${NBSP}2026`],
    ['5 questions', `5${NBSP}questions`],
    ['Showing 1 to 5 of 16', `Showing${NBSP}1${NBSP}to${NBSP}5${NBSP}of${NBSP}16`],
    ['1 of 1', `1${NBSP}of${NBSP}1`],
    ['Page 1 of 4', `Page${NBSP}1${NBSP}of${NBSP}4`],
    ['Up to 300 KB', `Up to${NBSP}300${NBSP}KB`],
    ['5 live', `5${NBSP}live`],
  ];
  for (const [plain, kept] of cases) {
    it(`"${plain}"`, () => {
      assert.equal(nb(plain), kept);
      assert.equal(spaced(nb(plain)), plain, 'no visible word changes');
    });
  }
  it('words with no number are left alone, and so are other values', () => {
    assert.equal(nb('Changes are saved as you make them.'), 'Changes are saved as you make them.');
    assert.equal(nb('FY27-Q2'), 'FY27-Q2');
    assert.equal(nb(''), '');
    assert.equal(nb(null), '');
    assert.equal(nb(5), '5');
  });
  it('a long sentence still has places to break', () => {
    const out = nb('Live session: Kroger, 4 Dec 2026. Only this session is offered on participant devices.');
    assert.match(out, /Kroger, 4\u00a0Dec\u00a02026\. Only this/);
  });
});

describe('toLines(): sentences for PageHead and Lines', () => {
  it('an array, a string with \\n, a plain string, nothing', () => {
    assert.deepEqual(toLines(['One.', 'Two.']), ['One.', 'Two.']);
    assert.deepEqual(toLines('One.\nTwo.'), ['One.', 'Two.']);
    assert.deepEqual(toLines('One. Two.'), ['One. Two.']);
    assert.deepEqual(toLines(undefined), []);
    assert.deepEqual(toLines(['One.', '', '  ', 'Two.']), ['One.', 'Two.'], 'empty lines are dropped');
  });
});

describe('Today: the description, one sentence per line', () => {
  it('live and not live', () => {
    assert.deepEqual(todayLines(true), ['The session is running.', 'Changes apply to everyone straight away.']);
    assert.deepEqual(todayLines(false), ['Nothing is live yet.', 'Pick the client and session, check it is ready, then go live.']);
  });
});

describe('PageHead and Lines markup', () => {
  /** @type {import('vite').ViteDevServer} */
  let server;
  /** @type {(component: string, props: Record<string, unknown>) => string} */
  let draw;

  before(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('../migration', import.meta.url)), configFile: false, logLevel: 'error',
      plugins: [svelte({ configFile: 'svelte.config.js' })], server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom',
    });
    const { render } = await server.ssrLoadModule('svelte/server');
    const components = {
      PageHead: (await server.ssrLoadModule('/src/admin/ui/PageHead.svelte')).default,
      Lines: (await server.ssrLoadModule('/src/admin/ui/Lines.svelte')).default,
    };
    draw = (name, props) => render(components[name], { props }).body.replace(/<!--[^>]*-->/g, '').replace(/ class="([^"]*?)\s*svelte-[a-z0-9]+"/g, ' class="$1"');
  });
  after(async () => { await server?.close(); });

  /** The text of a fragment, as textContent would read it. */
  const textOf = (html) => html.replace(/<[^>]+>/g, '');

  it('lines: one p.page-desc, one span.line per sentence, a space between them', () => {
    const html = draw('PageHead', { title: 'People', lines: ['First sentence.', 'Second sentence.'] });
    const para = html.match(/<p class="([^"]*)">(.*?)<\/p>/);
    assert.ok(para, html);
    assert.match(para[1], /\bpage-desc\b/);
    assert.equal((para[2].match(/<span class="line">/g) ?? []).length, 2);
    assert.equal(textOf(para[2]), 'First sentence. Second sentence.');
  });

  it('a string with \\n works the same; a plain description is one line', () => {
    const html = draw('PageHead', { title: 'Today', lines: 'One.\nTwo.' });
    assert.equal((html.match(/<span class="line">/g) ?? []).length, 2);
    const plain = draw('PageHead', { title: 'Clients', description: 'The clients you visit.' });
    assert.match(plain, /<p class="[^"]*\bpage-desc\b[^"]*"><span class="line">The clients you visit\.<\/span><\/p>/);
  });

  it('Lines alone: spans only, for a paragraph the screen owns', () => {
    const html = draw('Lines', { lines: ['A.', 'B.', 'C.'] });
    assert.equal(html, '<span class="line">A.</span> <span class="line">B.</span> <span class="line">C.</span>');
  });
});
