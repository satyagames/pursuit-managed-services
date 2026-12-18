<script lang="ts">
  // Setup's Live sessions (Prompt 72, Phase 5; a site owner's): the most sessions that can be live at once (1 to 30), every session marked live
  // with when it went live, until when and how many participants joined, and what is wrong with any of them in a sentence. Stop live takes a
  // session off live and ends nothing; End is the same End session Today has. Nothing is read until Show live sessions. The rules, the reads
  // and the writes are lib/setup/live-sessions.js; Stop live is lib/setup/session-tools.js clearLiveSession.
  import { ask } from '../lib/setup/ask.svelte.js';
  import { LIMIT_WORDS, endLiveSession, limitOf, readLive, saveLimit, stopWords, type LiveRow } from '../lib/setup/live-sessions.js';
  import { clearLiveSession } from '../lib/setup/session-tools.js';
  import { ensureOwner, message, page } from '../lib/setup/setup-state.svelte.js';
  import SetupStatus from './SetupStatus.svelte';

  let { local, allowed }: { local: boolean; allowed: boolean } = $props();

  let rows = $state<LiveRow[] | null>(null);
  let checks = $state<{ kind: string; id: string; words: string }[]>([]);
  let limit = $state('10');
  let saved = $state(10);
  let status = $state('');
  let failed = $state(false);
  const typed = $derived(limitOf(limit));

  async function load(after = '') {
    const found = await readLive();
    rows = found.rows;
    checks = found.checks;
    saved = found.limit;
    limit = String(found.limit);
    page.live = found.rows;
    const live = found.rows.filter((row) => row.kind === 'live').length;
    status = `${after}${after ? ' ' : ''}${live} of ${found.limit} live now.${after ? '' : ' Nothing on the site was changed.'}`;
  }

  async function act(work: () => Promise<void>) {
    if (page.busy) return;
    page.busy = true;
    failed = false;
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      await work();
    } catch (cause) {
      failed = true;
      status = message(cause);
    } finally {
      page.busy = false;
    }
  }

  const show = () => act(async () => { status = 'Reading...'; await load(); });

  const keep = () => act(async () => {
    if (typed.value === null) throw new Error(typed.problem);
    await saveLimit(typed.value);
    saved = typed.value;
    status = `Saved: at most ${typed.value} session${typed.value === 1 ? '' : 's'} can be live at once.`;
  });

  async function stop(row: LiveRow) {
    if (!(await ask({ title: 'Stop this session being live?', lead: stopWords(row), confirm: 'Stop live' }))) return;
    await act(async () => { await clearLiveSession(row.id); await load(`${row.name} is no longer live. Nothing was ended.`); });
  }

  async function end(row: LiveRow) {
    const lead = `${row.name} ends: it comes off live and its unused guest codes stop working. Its answers are kept.`;
    if (!(await ask({ title: 'End this session?', lead, confirm: 'End session' }))) return;
    await act(async () => { await endLiveSession(row.id); await load(`${row.name} has ended.`); });
  }
</script>

<section class="setup-subcard" aria-labelledby="live-sessions-heading" data-testid="live-sessions">
  <h3 id="live-sessions-heading">Live sessions</h3>
  <p class="setup-lead">Several sessions can be live at once, each with its own link and QR code. Stop live and End change one session and delete nothing.</p>

  <div class="setup-actions">
    <label class="setup-live__limit">Limit
      <input type="number" min="1" max="30" step="1" inputmode="numeric" bind:value={limit} disabled={!allowed || page.busy} aria-describedby="live-limit-words" data-testid="live-limit" />
    </label>
    <button class="btn" type="button" onclick={() => void keep()} disabled={!allowed || page.busy || typed.value === null || typed.value === saved && rows !== null} data-testid="live-limit-save">Save the limit</button>
    <button class="btn btn--primary" type="button" onclick={() => void show()} disabled={!allowed || page.busy} data-testid="live-sessions-read">{rows ? 'Read again' : 'Show live sessions'}</button>
  </div>
  <p id="live-limit-words" class="setup-lead">{LIMIT_WORDS} {typed.problem}</p>
  <SetupStatus kind={failed ? 'error' : 'info'} text={status} testid="live-sessions-status" />

  {#if rows}
    {#each checks as check (check.kind + check.id)}
      <SetupStatus kind="error" role="none" text={check.words} testid="live-check" />
    {/each}
    {#if rows.length}
      <ul class="setup-live" data-testid="live-sessions-rows">
        {#each rows as row (row.id)}
          <li class="setup-live__row" data-session={row.id}>
            <div class="setup-live__what">
              <strong>{row.name}</strong>
              <span><span class="setup-stage" class:setup-stage--live={row.kind === 'live'}>{row.state}</span>{row.since ? ` since ${row.since}` : ''}{row.until ? `, until ${row.until}` : ''}{row.participants ? ` · ${row.participants}` : ''}</span>
            </div>
            <div class="setup-actions">
              <button class="btn" type="button" onclick={() => void stop(row)} disabled={!allowed || page.busy} aria-label="Stop live: {row.name}">Stop live</button>
              {#if row.mayEnd}<button class="btn btn--danger" type="button" onclick={() => void end(row)} disabled={!allowed || page.busy} aria-label="End: {row.name}">End</button>{/if}
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p>No session is live.</p>
    {/if}
  {/if}
</section>
