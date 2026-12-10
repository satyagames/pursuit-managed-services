<script lang="ts">
  // Setup's Backup (Prompt 50, Phase D; Manage): Download a backup reads the site's content (and, with "Include answers", its iPads and answers), counts
  // each list, reads the file back, and only then downloads it as pms-backup-<site>-<yyyy-mm-dd-hhmm>.json. It is the seed file Moving content imports;
  // the admins' PINs are never in it. A backup taken in this visit opens the deletes that need one (page.backupAt; in memory only). A site owner's
  // only (decision 2). The rules are lib/setup/backup.js, the reads lib/setup/backup-tools.js.
  import { manageGate } from '../lib/setup/destructive.js';
  import { backupFileName, backupText, readBack } from '../lib/setup/backup.js';
  import { takeBackup } from '../lib/setup/backup-tools.js';
  import { ensureOwner, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupCard from './SetupCard.svelte';
  import SetupProgress from './SetupProgress.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked, siteUrl = null }: { local: boolean; blocked: boolean; siteUrl?: string | null } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);

  let includeAnswers = $state(true);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let running = $state(false);
  let progress = $state({ done: 0, total: 1 });
  let stopper: AbortController | null = null;
  let stopping = $state(false);

  function download(text: string, name: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function backUp() {
    if (page.busy || !allowed) return;
    page.busy = true;
    running = true;
    stopping = false;
    stopper = new AbortController();
    kind = 'info';
    status = 'Reading the lists...';
    try {
      if (!(await ensureOwner(local))) { status = ''; return; }
      const taken = await takeBackup({ includeAnswers, signal: stopper.signal, onProgress: (step) => { progress = step; } });
      if (taken.state === 'stopped') {
        status = 'Stopped: no file was made.';
        record('Backup', status, 'stopped');
        return;
      }
      const name = backupFileName(siteUrl, new Date());
      const text = backupText(taken.backup);
      const check = readBack(text, taken.counts);
      if (!check.ok) {
        kind = 'error';
        status = check.words;
        record('Backup', check.words, 'failed');
        return;
      }
      download(text, name);
      page.backupAt = new Date().toISOString();
      kind = 'success';
      status = `Backup ready: ${check.words}. Saved as ${name}.`;
      record('Backup', status, 'ok');
    } catch (cause) {
      kind = 'error';
      status = `No backup: ${message(cause)}`;
      record('Backup', status, 'failed');
    } finally {
      running = false;
      stopper = null;
      page.busy = false;
    }
  }
</script>

<SetupCard id="backup-heading" title="Backup" lead="Download the site's clients, activities, sessions and brand templates, with the answers, as one file that Moving content can bring back.">
  {#if gateNow.words}
    <p class="setup-status setup-status--error" data-testid="manage-refused">{gateNow.words}</p>
  {/if}
  <p>The file holds no admin and no PIN, and none of the pictures in the library. Keep it as private as the answers in it.</p>
  <label class="setup-check">
    <input type="checkbox" bind:checked={includeAnswers} disabled={!allowed || page.busy} data-testid="backup-answers" />
    Include answers
  </label>
  <div class="setup-actions">
    <button class="btn btn--primary" type="button" onclick={() => void backUp()} disabled={!allowed || page.busy} data-testid="backup-run">Download a backup</button>
  </div>
  {#if page.backupAt}<p class="setup-backup-taken" data-testid="backup-taken">A backup was taken in this visit, so the deletes that need one can run.</p>{/if}
  <SetupStatus {kind} text={status} testid="backup-status" />
  {#if running}
    <SetupProgress what="Backup" done={progress.done} total={progress.total} {stopping} onStop={() => { stopping = true; stopper?.abort(); }} />
  {/if}
</SetupCard>
