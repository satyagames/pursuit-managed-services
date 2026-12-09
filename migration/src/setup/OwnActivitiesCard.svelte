<script lang="ts">
  // Setup's "Sessions' own activities" (Prompt 52, Phase 3; Manage): brings the sessions of a site from before version 10 to "each session owns its
  // activities". Check reads and lists, session by session, what the run would do and what it leaves (the dry run); Run does it, after a backup
  // downloaded in this visit, with its progress and Stop. Running it again changes nothing. The Overview's health check ("Sessions without their own
  // activities") is this card's check. A site owner's only. The rules, the reads and the run are lib/setup/own-activities.js.
  import { manageGate } from '../lib/setup/destructive.js';
  import { OWN_ACTIVITIES, ownActivitiesGate, readOwnActivities, runOwnActivities } from '../lib/setup/own-activities.js';
  import { sessionsWithout } from '../lib/setup/setup-checks.js';
  import { ensureOwner, goTo, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupCard from './SetupCard.svelte';
  import SetupProgress from './SetupProgress.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked }: { local: boolean; blocked: boolean } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);

  let plan = $state<Awaited<ReturnType<typeof readOwnActivities>> | null>(null);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let running = $state(false);
  let progress = $state({ done: 0, total: 1 });
  let stopper: AbortController | null = null;
  let stopping = $state(false);
  const gate = $derived(ownActivitiesGate({ plan, backupTaken: Boolean(page.backupAt), running }));
  const shown = $derived(plan ? plan.rows.filter((row) => row.action !== 'skip') : []);

  async function check() {
    if (page.busy || !allowed) return;
    page.busy = true;
    kind = 'info';
    status = 'Reading the sessions and the activities...';
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      plan = await readOwnActivities();
      page.ownActivities = sessionsWithout(plan);
      status = plan.summary;
    } catch (cause) {
      kind = 'error';
      status = `Could not check: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  async function run() {
    if (page.busy || !gate.ready || !plan) return;
    page.busy = true;
    running = true;
    stopping = false;
    stopper = new AbortController();
    kind = 'info';
    status = 'Running...';
    try {
      const result = await runOwnActivities(plan, { signal: stopper.signal, onProgress: (step) => { progress = step; } });
      kind = result.left.length ? 'error' : 'success';
      status = result.words;
      record(OWN_ACTIVITIES.title, result.words, result.state === 'stopped' ? 'stopped' : result.left.length ? 'failed' : 'ok');
      plan = await readOwnActivities();
      page.ownActivities = sessionsWithout(plan);
    } catch (cause) {
      kind = 'error';
      status = `Not finished: ${message(cause)} Check again to see what is left.`;
      record(OWN_ACTIVITIES.title, status, 'failed');
    } finally {
      running = false;
      stopper = null;
      page.busy = false;
    }
  }
</script>

<SetupCard id="own-activities-heading" title={OWN_ACTIVITIES.title} lead="Since version 10 each session has its own activities, copied from its client's template. This gives the sessions of an older site theirs.">
  {#if gateNow.words}
    <p class="setup-status setup-status--error" data-testid="manage-refused">{gateNow.words}</p>
  {/if}
  <p>
    Check only reads. A session that has not ended and has no answers gets its own copy. A session that has ended, or has answers, keeps the
    activities it names, because its answers point at them. Running it again changes nothing.
  </p>
  <div class="setup-actions">
    <button class="btn" type="button" onclick={() => void check()} disabled={!allowed || page.busy} data-testid="own-check">Check</button>
    <button class="btn btn--primary" type="button" onclick={() => void run()} disabled={!gate.ready || !allowed || page.busy} data-testid="own-run">Run</button>
  </div>
  {#if gate.words && plan}
    <p data-testid="own-gate">{gate.words}{#if !page.backupAt && plan.changes}{' '}<a href="#backup-heading" onclick={(event) => { event.preventDefault(); goTo('backup-heading'); }}>Go to Backup</a>{/if}</p>
  {/if}
  <SetupStatus {kind} text={status} testid="own-status" />
  {#if shown.length}
    <ul class="setup-steps" aria-label="What the run would do, session by session" data-testid="own-rows">
      {#each shown as row (row.id)}
        <li data-action={row.action}><strong>{row.name}</strong>: {row.words}</li>
      {/each}
    </ul>
  {/if}
  {#if running}
    <SetupProgress what={OWN_ACTIVITIES.title} done={progress.done} total={progress.total} {stopping} onStop={() => { stopping = true; stopper?.abort(); }} />
  {/if}
</SetupCard>
