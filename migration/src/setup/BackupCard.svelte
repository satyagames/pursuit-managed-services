<script lang="ts">
  // Setup's Backup (Prompt 50, Phase D; Prompt 73: a full backup; Manage): Download a backup reads every list a backup holds, a page at a time (the
  // content, the people and the site's settings; with "Include answers" the guests, their codes, the iPads, the answers, the visit log and the
  // sessions' summaries; the email log only when ticked), reads the file back, and only then downloads it as
  // pms-backup-<site>-<yyyy-mm-dd-hhmm>.json, in parts of 40 MB when it is large. It is version 2 of the file, which Restore a backup puts on
  // another site; the admins' PINs are never in it, nor the pictures (it names them). It works on lists one version older, without Apply. A backup
  // taken in this visit opens the deletes that need one (page.backupAt; in memory only). A site owner's only (decision 2). The rules are
  // lib/setup/backup.js, the reads lib/setup/backup-tools.js.
  import { manageGate } from '../lib/setup/destructive.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { namedMany } from '../lib/setup/backup.js';
  import { takeBackup } from '../lib/setup/backup-tools.js';
  import * as dataService from '../lib/data/dataService.js';
  import { resolveAccess } from '../lib/access/resolve.js';
  import { lastBackupLine, noteBackup } from '../lib/setup/backup-note.js';
  import { ensureOwner, message, page, readBackupNotes, record } from '../lib/setup/setup-state.svelte.js';
  import SetupCard from './SetupCard.svelte';
  import SetupProgress from './SetupProgress.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked, siteUrl = null }: { local: boolean; blocked: boolean; siteUrl?: string | null } = $props();

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);

  let includeAnswers = $state(true);
  let includeMail = $state(false);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let running = $state(false);
  let progress = $state({ done: 0, total: 1 });
  let reading = $state('');
  let stopper: AbortController | null = null;
  let stopping = $state(false);

  function download(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
      const taken = await takeBackup({
        app: APP_NAME, includeAnswers, includeMail, siteUrl, signal: stopper.signal,
        onProgress: (step) => { progress = { done: step.done, total: step.total }; reading = step.records ? `${namedMany(step.list)}: ${step.records.toLocaleString('en-US')} read` : namedMany(step.list); },
      });
      if (taken.state === 'stopped') {
        status = 'Stopped: no file was made.';
        record('Backup', status, 'stopped');
        return;
      }
      if (taken.state === 'failed') {
        kind = 'error';
        status = taken.words;
        record('Backup', taken.words, 'failed');
        return;
      }
      // (The file was read back, every part of it, before anything is downloaded.)
      for (const part of taken.parts) download(part.blob, part.name);
      page.backupAt = new Date().toISOString();
      // (Phase 6) The site is told that a backup was downloaded: one audit line, and the note the Overview reads. The backup itself is only the download.
      const actor = await resolveAccess(dataService).then((access: any) => access?.person?.key ?? null, () => null);
      const untold = await noteBackup(dataService, { counts: taken.counts, parts: taken.parts.length, includes: Object.keys(taken.counts), actor });
      await readBackupNotes();
      kind = 'success';
      status = `Backup ready: ${taken.words} Saved as ${taken.parts.length === 1 ? taken.parts[0].name : `${taken.parts.length} files, ${taken.parts[0].name} to ${taken.parts.at(-1)?.name}: keep them together`}.${untold ? ` ${untold}` : ''}`;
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

<SetupCard id="backup-heading" title="Backup" lead="Download everything this site holds as a file that Restore a backup can put on another site: the clients, activities, sessions and brand templates, the people and their roles, the site's settings, and with the answers the guests, iPads and answers.">
  {#if gateNow.words}
    <SetupStatus text={gateNow.words} kind="error" role="none" testid="manage-refused" />
  {/if}
  <p data-testid="backup-holds">
    The file never holds: an admin or a PIN (add the admins again on a new site); the pictures in the library (it names them: copy the library's files
    yourself); the settings file pms-config.txt; SharePoint's own groups and permissions. It only reads this site, and it works on lists one version
    older than this page, without Apply. A large site downloads as several files of 40 MB. Keep them as private as the answers in them, and not on
    this SharePoint site.
  </p>
  <label class="setup-check">
    <input type="checkbox" bind:checked={includeAnswers} disabled={!allowed || page.busy} data-testid="backup-answers" />
    Include answers
  </label>
  <label class="setup-check">
    <input type="checkbox" bind:checked={includeMail} disabled={!allowed || page.busy} data-testid="backup-mail" />
    Include the email log (the emails this site sent, with their text)
  </label>
  <div class="setup-actions">
    <button class="btn btn--primary" type="button" onclick={() => void backUp()} disabled={!allowed || page.busy} data-testid="backup-run">Download a backup</button>
  </div>
  <p data-testid="backup-last">{lastBackupLine(page.notes?.backup ?? null).words} The app cannot take a backup by itself: it is a file you download, so take one before a session day and before the lists are changed.</p>
  {#if page.backupAt}<p class="setup-backup-taken" data-testid="backup-taken">A backup was taken in this visit, so the deletes that need one can run.</p>{/if}
  <SetupStatus {kind} text={status} testid="backup-status" />
  {#if running}
    <SetupProgress what={reading ? `Backup (${reading})` : 'Backup'} done={progress.done} total={progress.total} {stopping} onStop={() => { stopping = true; stopper?.abort(); }} />
  {/if}
</SetupCard>
