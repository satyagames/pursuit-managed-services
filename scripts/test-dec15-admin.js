// Prompt 63, Part A: what the 15 Dec design set changes on the admin page, held from the sources (the browser side is activities-header.spec.ts,
// info-popover.spec.ts and the brand and content specs).
//   A1 (design pages 22, 23, 28): "Copy from existing client" is in the Activities header, beside the SESSION picker, with the same rules as before;
//      the bottom bar keeps "Save to client template" only.
//   A2 (page 39) and A5 (page 38): the copy and the template dialogs close from an X at their top right; the copy dialog has the layers mark and
//      is titled "Copy activities from another client" (the owner's answer 3: page 39's "Copy brand from another client" is a designer's slip).
//   A3 (pages 34 to 37): one line under the three brand buttons that says what the hovered or focused one does; each button is described by its
//      own line, and the line under them is a polite live region that a hover or a focus does not change (so nothing is read twice).
// Run: node --test scripts/test-dec15-admin.js (also part of npm test)

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEAD_HELP, footNote } from '../migration/src/lib/admin/brand-studio-view.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFile(path.join(ROOT, 'migration/src', file), 'utf8');
const between = (text, start, end) => { const from = text.indexOf(start); return from < 0 ? '' : text.slice(from, text.indexOf(end, from + start.length)); };

describe('A1: Copy from existing client in the Activities header', () => {
  it('the button is in the header\'s tools, after the SESSION picker, with its old rules', async () => {
    const source = await read('admin/ContentActivities.svelte');
    const head = between(source, '<div class="acts__tools">', '{#if working}');
    assert.match(head, /acts-session[\s\S]*data-testid="copy-from-client"/, 'after the picker');
    assert.match(head, /<button class="btn" type="button" onclick=\{\(\) => \{ copyOpen = true; \}\} disabled=\{archived \|\| busy\}[^>]*data-testid="copy-from-client">Copy from existing client<\/button>/);
  });

  it('the bottom bar keeps Save to client template only', async () => {
    const source = await read('admin/ContentActivities.svelte');
    const foot = between(source, '<div class="acts__foot-tools">', '</div>');
    assert.match(foot, /data-testid="save-template"/);
    assert.doesNotMatch(foot, /copy-from-client|Copy from/);
    assert.doesNotMatch(source, /Copy from another client\.\.\./, 'the old words are gone');
  });
});

describe('A2 and A5: the dialogs as pages 38 and 39 draw them', () => {
  it('the copy dialog\'s title is the owner\'s, with the layers mark and an X', async () => {
    const source = await read('admin/CopyActivitiesDialog.svelte');
    assert.match(source, /<Modal title="Copy activities from another client"[^>]*\bmark="layers"/);
    assert.match(source, /<Modal title="Copy activities from another client"[^>]*\bclosable\b/);
    assert.doesNotMatch(source, /Copy brand from another client/);
  });

  it('the template dialog closes from an X too; the Brand page\'s copy dialog keeps its title', async () => {
    assert.match(await read('admin/UseTemplateDialog.svelte'), /<Modal [^>]*\bclosable\b/);
    assert.match(await read('admin/CopyBrandDialog.svelte'), />Copy brand from another client</);
  });

  // (The dialogs that draw it all have their own Close or Cancel, and Escape: the X is for a pointer, kept out of the tab order and the
  // accessibility tree, so a screen reader meets one Close, not two.)
  it('the X is the shared dialog\'s: for a pointer only, off while busy, and it calls onClose', async () => {
    const modal = await read('admin/ui/Modal.svelte');
    assert.match(modal, /\{#if closable\}<button class="modal__close" type="button" tabindex="-1" aria-hidden="true" disabled=\{busy\} onclick=\{onClose\}>/);
  });
});

describe('A3: the line under the brand buttons', () => {
  it('a line for each button: the design\'s words for Reset and Copy, one in the same voice for the template', () => {
    assert.equal(HEAD_HELP.reset, 'Standard blue is #045BCC. Resetting changes colors and the logo plate, not images.');
    assert.equal(HEAD_HELP.copy, 'Copy saved branding from another client.');
    assert.equal(HEAD_HELP.use, 'Start from an industry look; you can still edit every color.');
    assert.equal(HEAD_HELP.reset, footNote({ custom: true }), 'Reset\'s line is the resting line of a custom look');
  });

  it('each button is described by its own line; the shown line is aria-hidden; the resting line is the polite live region', async () => {
    const source = await read('admin/BrandStudio.svelte');
    const head = between(source, 'data-testid="brand-head-actions"', '</header>');
    assert.match(head, /Reset to standard blue[\s\S]*Copy brand from another client[\s\S]*useButtonLabel/, 'the design\'s order');
    assert.match(head, /aria-describedby="brand-head-line"[^>]*>Reset to standard blue/, 'Reset keeps the resting line, which is its own when it is on');
    assert.match(head, /aria-describedby="brand-help-copy"/);
    assert.match(head, /aria-describedby="brand-help-use"/);
    assert.match(head, /<p id="brand-head-line"[^>]*aria-live="polite"[^>]*data-testid="brand-head-line"/);
    assert.match(head, /class="muted small brand__help"[^>]*aria-hidden="true"/);
    for (const [id, key] of [['brand-help-copy', 'copy'], ['brand-help-use', 'use']]) assert.match(head, new RegExp(`<span id="${id}" class="sr-only">\\{HEAD_HELP\\.${key}\\}</span>`));
  });
});
