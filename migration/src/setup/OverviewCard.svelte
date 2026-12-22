<script lang="ts">
  // Setup's Overview (Prompt 50, Phase A): how this site stands, read from what the page already read as it opened (the version and the live session
  // in one read, the admins in one). How full each list is and whether the picture library is there are read only when Read sizes is pressed, so the
  // page asks nothing more as it opens. Refresh reads the Overview again and nothing else. On the local server it says what it can, and the
  // SharePoint-only parts say so. Above it, until dismissed for this visit, the reminder to lock this page.
  import SetupCard from './SetupCard.svelte';
  import { BUILD } from '../lib/settings/built-settings.js';
  import { VERSION } from '../lib/schema/pms-schema.js';
  import { liveLine } from '../lib/setup/live-sessions.js';
  import { LOCK_LINE, checkSummary, ownActivitiesLine, sizeRows, type areaStatuses } from '../lib/setup/overview.js';
  import { CHECK_OWN_ACTIVITIES } from '../lib/setup/setup-checks.js';
  import { templatesLine } from '../lib/setup/starter-templates.js';
  import { lastBackupLine, noteRestore } from '../lib/setup/backup-note.js';
  import { NEXT_STEPS } from '../lib/setup/restore-card.js';
  import * as dataService from '../lib/data/dataService.js';
  import { message, page, readBackupNotes, readTheSizes, refreshOverview } from '../lib/setup/setup-state.svelte.js';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked, folder, facts, steps, onGo }: {
    local: boolean;
    blocked: boolean;
    /** This page's folder, as an address to copy. */
    folder: string;
    facts: Parameters<typeof areaStatuses>[0];
    steps: { text: string; target: string }[];
    onGo: (target: string) => void;
  } = $props();

  let lockShown = $state(true);
  let copied = $state('');
  let sizing = $state(false);

  const ONLY_SHAREPOINT = 'Not available on the local server.';
  const versionWords = $derived(local ? 'The local server keeps its lists as files: there is no version to read.'
    : blocked ? 'Not read: this copy\'s settings need putting right first.'
      : page.version.state === 'reading' ? 'Reading the version of the lists...'
        : page.version.state === 'ok' ? `Version ${VERSION}, ready.` : page.version.words);
  const admins = $derived(page.admins === null ? 'Not read yet.' : page.admins.length === 0 ? 'None yet.' : `${page.admins.length} ${page.admins.length === 1 ? 'admin' : 'admins'}.`);
  const live = $derived(liveLine(page.live));
  const rows = $derived(page.sizes ? sizeRows(page.sizes.lists) : []);
  // (Prompt 73, Phase 6) The last backup, from the note the settings list holds; in amber, with why, when it is old or the site has grown since.
  const backupLine = $derived(lastBackupLine(page.notes?.backup ?? null, { sizes: page.sizes?.lists ?? null }));
  // ... and, after a restore (in this visit, or noted on the site and not put away), what is left to do by hand.
  const restoreNote = $derived(page.notes?.restore && !page.notes.restore.done ? page.notes.restore : null);
  let putAway = $state(false);
  const afterRestore = $derived(Boolean(restoreNote) || (page.restoredAt !== null && !putAway));

  async function putAwayNow() {
    putAway = true;
    if (!restoreNote || page.busy) return;
    page.busy = true;
    try {
      await noteRestore(dataService, { takenAt: restoreNote.takenAt, site: restoreNote.site, created: restoreNote.created, done: true });
      await readBackupNotes();
    } catch (cause) {
      page.overviewStatus = `Could not put the list away: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  async function copyFolder() {
    try {
      await navigator.clipboard.writeText(folder);
      copied = 'Copied.';
    } catch {
      copied = 'Could not copy: select the address and copy it.';
    }
  }

  async function readSizesNow() {
    if (page.busy || local || blocked) return;
    page.busy = true;
    sizing = true;
    page.overviewStatus = 'Reading how full each list is...';
    try {
      await readTheSizes();
      page.overviewStatus = `Read ${rows.length} lists. Nothing on the site was changed.`;
    } catch (cause) {
      page.overviewStatus = `Could not read the sizes: ${message(cause)}`;
    } finally {
      sizing = false;
      page.busy = false;
    }
  }
</script>

<SetupCard id="overview-heading" title="Overview">
  <p class="setup-lead">How this site stands today. It only reads: nothing here changes the site.</p>

  {#if lockShown}
    <div class="setup-lock" data-testid="lock-card">
      <h3 id="lock-heading">Lock this page</h3>
      <p>{LOCK_LINE}</p>
      <p class="setup-lock__folder">The folder:{' '}<code data-testid="lock-folder">{folder}</code></p>
      <div class="setup-actions">
        <button class="btn" type="button" onclick={() => void copyFolder()}>Copy the address</button>
        <button class="btn" type="button" onclick={() => { lockShown = false; }}>Dismiss for this visit</button>
      </div>
      {#if copied}<SetupStatus text={copied} kind={copied === 'Copied.' ? 'success' : 'error'} />{/if}
    </div>
  {/if}

  {#if afterRestore}
    <div class="setup-lock" data-testid="after-restore">
      <h3 id="after-restore-heading">After the restore</h3>
      <p>{restoreNote ? `A backup of ${String(restoreNote.takenAt).slice(0, 10)} was restored on this site.` : 'A backup was restored on this site in this visit.'} A restore cannot do these: do them by hand, in this order.</p>
      <ol aria-labelledby="after-restore-heading">
        {#each NEXT_STEPS as step (step)}<li>{step}</li>{/each}
      </ol>
      <div class="setup-actions">
        <button class="btn" type="button" onclick={() => void putAwayNow()} disabled={page.busy}>Done: put this list away</button>
      </div>
    </div>
  {/if}

  <h3 id="steps-heading">Next steps</h3>
  {#if steps.length}
    <ol class="setup-steps" aria-labelledby="steps-heading" data-testid="next-steps">
      {#each steps as step (step.text)}
        <li><a href="#{step.target}" onclick={(event) => { event.preventDefault(); onGo(step.target); }}>{step.text}</a></li>
      {/each}
    </ol>
  {:else}
    <p data-testid="next-steps">Nothing needs doing.</p>
  {/if}

  <dl class="setup-facts">
    <div><dt>Lists</dt><dd data-testid="overview-version">{versionWords}</dd></div>
    <div><dt>Check Lists</dt><dd data-testid="overview-check">{checkSummary(facts.check)}{#if facts.check?.problems}{' '}<a href="#lists-heading" onclick={(event) => { event.preventDefault(); onGo('lists-heading'); }}>See Lists</a>{/if}</dd></div>
    <div><dt>Picture library</dt><dd data-testid="overview-library">{local ? ONLY_SHAREPOINT : page.sizes?.library?.words ?? 'Not read yet: press Read sizes.'}</dd></div>
    <div><dt>Report library</dt><dd data-testid="overview-reports">{local ? ONLY_SHAREPOINT : page.sizes?.reports?.words ?? 'Not read yet: press Read sizes.'}</dd></div>
    <div><dt>Backup</dt><dd data-testid="overview-backup" data-state={backupLine.attention ? 'attention' : 'fine'}>{#if local}{ONLY_SHAREPOINT}{:else if page.notes === null}Not read yet.{:else}{backupLine.words}{#if backupLine.attention}{' '}<span class="setup-size setup-size--warn"><span class="setup-dot setup-dot--warn" aria-hidden="true"></span>Needs attention</span>{' '}{backupLine.why}{/if}{#if page.notes.words}{' '}{page.notes.words}{/if}{' '}<a href="#backup-heading" onclick={(event) => { event.preventDefault(); onGo('backup-heading'); }}>Backup</a>{/if}</dd></div>
    <div><dt>Build</dt><dd data-testid="overview-build">{BUILD}</dd></div>
    <div><dt>Admins</dt><dd data-testid="overview-admins">{admins}</dd></div>
    <div><dt>Live sessions</dt><dd data-testid="overview-live">{live}</dd></div>
    <div><dt>Templates</dt><dd data-testid="overview-templates">{templatesLine(page.templates)}</dd></div>
    <div><dt>{CHECK_OWN_ACTIVITIES}</dt><dd data-testid="overview-own-activities">{ownActivitiesLine(page.ownActivities)}</dd></div>
  </dl>

  <h3 id="sizes-heading">How full each list is</h3>
  {#if local}
    <p data-testid="overview-sizes">{ONLY_SHAREPOINT}</p>
  {:else if !page.sizes}
    <p data-testid="overview-sizes">Not read yet. Read sizes asks SharePoint for each list's count: one small read each.</p>
  {:else}
    <table aria-labelledby="sizes-heading" data-testid="overview-sizes">
      <thead><tr><th scope="col">List</th><th scope="col">Items</th><th scope="col">State</th></tr></thead>
      <tbody>
        {#each rows as row (row.key)}
          <tr data-state={row.state}>
            <td>{row.title}</td>
            <td>{row.items}</td>
            <td><span class="setup-size setup-size--{row.tone}"><span class="setup-dot setup-dot--{row.tone}" aria-hidden="true"></span>{row.word}</span>{#if row.note}<span class="setup-size__note">{row.note}</span>{/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}

  <div class="setup-actions">
    <button class="btn" type="button" onclick={() => void refreshOverview(local)} disabled={page.busy || blocked}>Refresh</button>
    <button class="btn" type="button" onclick={() => void readSizesNow()} disabled={page.busy || blocked || local}>{sizing ? 'Reading...' : 'Read sizes'}</button>
  </div>
  {#if page.overviewStatus}<SetupStatus text={page.overviewStatus} kind={/^Could not/.test(page.overviewStatus) ? 'error' : /^Reading/.test(page.overviewStatus) ? 'info' : 'success'} testid="overview-status" />{/if}
</SetupCard>
