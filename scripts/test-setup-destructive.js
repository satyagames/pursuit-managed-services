// Prompt 50, Phase B: the one safety pattern every delete on Setup goes through (lib/setup/destructive.js), as plain rules: preview, then the backup
// nudge or the backup it needs, then the typed phrase, then the recheck, then the paced run that can be stopped and run again, then the report. And who
// may use the Manage tools at all (a site owner; on the local server, the developer). No DOM.
// Run: node --test scripts/test-setup-destructive.js (also part of npm test).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CLEAR_LIVE_PHRASE, DANGER, backupRule, deleteLabel, gate, initial, manageGate, next, phraseMatches, previewWords, progressWords, sessionsPhrase,
} from '../migration/src/lib/setup/destructive.js';

const PREVIEW = { count: 3, words: '3 sessions: 41 answers, 6 iPads, 120 guest codes, 14 pictures', refused: '' };

describe('the words of the danger zone (Prompt 50)', () => {
  it('says what it is, that there is no undo, and asks for a backup first', () => {
    assert.equal(DANGER.heading, 'Deletes data for good');
    assert.equal(DANGER.line, 'There is no undo. Take a backup first.');
    assert.equal(DANGER.nudge, 'Download a backup first.');
  });

  it('the phrases to type are exact and in capitals; a delete button says what it deletes, never OK', () => {
    assert.equal(sessionsPhrase(1), 'DELETE 1 SESSION');
    assert.equal(sessionsPhrase(3), 'DELETE 3 SESSIONS');
    assert.equal(CLEAR_LIVE_PHRASE, 'CLEAR LIVE SESSION');
    assert.equal(deleteLabel(1), 'Delete 1 session');
    assert.equal(deleteLabel(3), 'Delete 3 sessions');
  });

  it('a preview counts what goes, list by list, in words', () => {
    assert.equal(previewWords({ sessions: 3, answers: 41, ipads: 6, codes: 120, pictures: 14 }), '3 sessions: 41 answers, 6 iPads, 120 guest codes, 14 pictures');
    assert.equal(previewWords({ sessions: 1, answers: 1, ipads: 1, codes: 0, pictures: 0 }), '1 session: 1 answer, 1 iPad, 0 guest codes, 0 pictures');
  });

  it('progress is a number, not only a bar', () => {
    assert.equal(progressWords({ done: 12, total: 40 }), '12 of 40');
  });
});

describe('the typed phrase (Prompt 50)', () => {
  it('matches only exactly: case-sensitive, no trimming of the person\'s typing', () => {
    assert.equal(phraseMatches('DELETE 3 SESSIONS', 'DELETE 3 SESSIONS'), true);
    assert.equal(phraseMatches('delete 3 sessions', 'DELETE 3 SESSIONS'), false);
    assert.equal(phraseMatches('DELETE 3 SESSIONS ', 'DELETE 3 SESSIONS'), false);
    assert.equal(phraseMatches('', 'DELETE 3 SESSIONS'), false);
  });

  it('a tool with no phrase (it deletes nothing) needs none', () => {
    assert.equal(phraseMatches('', null), true);
  });
});

describe('the backup a delete needs (Prompt 50, decision 3)', () => {
  it('a client, or more than one session: required; one session: the nudge; a tool that deletes nothing: none', () => {
    assert.equal(backupRule({ kind: 'client', count: 1 }), 'required');
    assert.equal(backupRule({ kind: 'sessions', count: 2 }), 'required');
    assert.equal(backupRule({ kind: 'sessions', count: 1 }), 'nudge');
    assert.equal(backupRule({ kind: 'expire', count: 300 }), 'none');
    assert.equal(backupRule({ kind: 'clear-live', count: 1 }), 'none');
    assert.equal(backupRule({ kind: 'orphans', count: 40 }), 'nudge', 'orphans point to nothing that is there: a backup is offered, not required (owner decision 3 names clients and sessions)');
  });
});

describe('when the delete button is on (Prompt 50)', () => {
  const base = { preview: PREVIEW, typed: 'DELETE 3 SESSIONS', phrase: 'DELETE 3 SESSIONS', backup: 'required', backupTaken: true, running: false };

  it('on only with a preview, the backup it needs, the exact phrase, and nothing running', () => {
    assert.deepEqual(gate(base), { allowed: true, why: '' });
    assert.deepEqual(gate({ ...base, preview: null }), { allowed: false, why: 'Show what would go first.' });
    assert.deepEqual(gate({ ...base, backupTaken: false }), { allowed: false, why: 'Download a backup first. This delete needs one, taken in this visit.' });
    assert.deepEqual(gate({ ...base, typed: 'DELETE 3' }), { allowed: false, why: 'Type DELETE 3 SESSIONS to go on.' });
    assert.equal(gate({ ...base, running: true }).allowed, false);
  });

  it('the nudge never holds the button; a refused preview always does, with its words', () => {
    assert.equal(gate({ ...base, backup: 'nudge', backupTaken: false }).allowed, true);
    assert.deepEqual(gate({ ...base, preview: { ...PREVIEW, refused: 'This session is live. End it in Today first.' } }), { allowed: false, why: 'This session is live. End it in Today first.' });
  });

  it('nothing to do is not a delete', () => {
    assert.deepEqual(gate({ ...base, preview: { ...PREVIEW, count: 0 } }), { allowed: false, why: 'There is nothing to do.' });
  });
});

describe('the steps, in order (Prompt 50): preview, type, run, then done, stopped, refused or changed', () => {
  it('preview, then the phrase, then a run that finishes', () => {
    let state = initial();
    assert.equal(state.step, 'idle');
    state = next(state, { type: 'preview' });
    assert.equal(state.step, 'previewing');
    state = next(state, { type: 'previewed', preview: PREVIEW });
    assert.equal(state.step, 'ready');
    state = next(state, { type: 'type', typed: 'DELETE 3 SESSIONS' });
    assert.equal(state.typed, 'DELETE 3 SESSIONS');
    state = next(state, { type: 'run' });
    assert.equal(state.step, 'running');
    state = next(state, { type: 'progress', done: 12, total: 40 });
    assert.deepEqual(state.progress, { done: 12, total: 40 });
    state = next(state, { type: 'finished', outcome: { state: 'done', words: 'Deleted 3 sessions.' } });
    assert.equal(state.step, 'done');
    assert.equal(state.words, 'Deleted 3 sessions.');
  });

  it('a recheck that finds other numbers stops before writing, shows the new numbers and asks for the phrase again', () => {
    let state = next(next(next(initial(), { type: 'preview' }), { type: 'previewed', preview: PREVIEW }), { type: 'type', typed: 'DELETE 3 SESSIONS' });
    state = next(next(state, { type: 'run' }), { type: 'finished', outcome: { state: 'changed', words: 'Something changed.', preview: { ...PREVIEW, words: 'new numbers' } } });
    assert.equal(state.step, 'ready');
    assert.equal(state.preview.words, 'new numbers');
    assert.equal(state.typed, '', 'the phrase is typed again for the new numbers');
    assert.equal(state.words, 'Something changed.');
  });

  it('a stopped or refused run says so and can be run again: it previews what is left', () => {
    for (const outcome of ['stopped', 'refused']) {
      let state = next(next(next(initial(), { type: 'preview' }), { type: 'previewed', preview: PREVIEW }), { type: 'run' });
      state = next(state, { type: 'finished', outcome: { state: outcome, words: `${outcome} words` } });
      assert.equal(state.step, outcome);
      assert.equal(state.words, `${outcome} words`);
      state = next(state, { type: 'preview' });
      assert.equal(state.step, 'previewing');
      assert.equal(state.typed, '');
    }
  });

  it('a failed preview or run says why and goes back to the start', () => {
    assert.deepEqual(next(next(initial(), { type: 'preview' }), { type: 'failed', words: 'Could not read.' }), { ...initial(), step: 'failed', words: 'Could not read.' });
  });
});

describe('who may use the Manage tools (Prompt 50, decision 2)', () => {
  it('a site owner; nobody else; on the local server the developer', () => {
    assert.deepEqual(manageGate({ local: false, owner: true }), { allowed: true, known: true, words: '' });
    assert.deepEqual(manageGate({ local: false, owner: false }), { allowed: false, known: true, words: 'Ask a site owner. These tools delete data.' });
    assert.deepEqual(manageGate({ local: true, owner: null }), { allowed: true, known: true, words: '' });
  });

  it('not known yet: asked with the first Manage read, and nothing is deleted before', () => {
    assert.deepEqual(manageGate({ local: false, owner: null }), { allowed: true, known: false, words: '' });
  });
});
