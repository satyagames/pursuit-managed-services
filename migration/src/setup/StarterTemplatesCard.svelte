<script lang="ts">
  // Setup's Starter templates (Prompt 54, Phase 5; Set up): the starter looks (43 since Prompt 57) the Templates tab of the admin page starts with. Check reads the
  // templates and says what Install would add (the dry run, nothing written); Install adds the looks that are missing, each under its key, and
  // never writes to one that is there, however an admin changed it. Running it again adds nothing. The Overview's Templates line is this card's
  // check. Refresh starter looks (Prompt 62) rewrites each starter look nobody edited to the current Deloitte brand look, keeps and names each one
  // someone edited, and adds what is missing. The rules are lib/setup/starter-templates.js; the looks lib/brand/template-starters.js.
  import { STARTERS } from '../lib/brand/template-starters.js';
  import { STARTER_TEMPLATES } from '../lib/setup/starter-templates.js';
  import { checkStarterTemplates, installStarterTemplates, refreshStarterTemplates, type StartersFound } from '../lib/setup/setupData.js';
  import { message, page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { blocked }: { blocked: boolean } = $props();

  let found = $state<StartersFound | null>(null);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let installing = $state(false);
  let refreshing = $state(false);

  async function check() {
    if (page.busy || blocked) return;
    page.busy = true;
    kind = 'info';
    status = 'Reading the templates...';
    try {
      found = await checkStarterTemplates();
      page.templates = found;
      kind = found.state === 'no-list' ? 'error' : 'info';
      status = found.words;
    } catch (cause) {
      kind = 'error';
      status = `Could not check: ${message(cause)}`;
    } finally {
      page.busy = false;
    }
  }

  async function install() {
    if (page.busy || blocked) return;
    page.busy = true;
    installing = true;
    kind = 'info';
    status = 'Installing...';
    try {
      // (Always from a fresh read: what Check found may be minutes old.)
      const done = await installStarterTemplates(null, (step) => { status = `Installing: ${step.done} of ${step.total}`; });
      kind = done.state === 'done' ? 'success' : 'error';
      status = done.words;
      record(STARTER_TEMPLATES.title, done.words, done.state === 'done' ? 'ok' : 'stopped');
      found = null;
      page.templates = done.state === 'no-list' ? { state: 'no-list', present: 0, custom: 0 } : { state: 'read', present: done.present + done.added, custom: done.custom };
    } catch (cause) {
      kind = 'error';
      status = `Not finished: ${message(cause)} Running it again carries on from there.`;
      record(STARTER_TEMPLATES.title, status, 'failed');
    } finally {
      installing = false;
      page.busy = false;
    }
  }

  async function refresh() {
    if (page.busy || blocked) return;
    page.busy = true;
    refreshing = true;
    kind = 'info';
    status = 'Refreshing...';
    try {
      const done = await refreshStarterTemplates((step) => { status = `Refreshing: ${step.done} of ${step.total}`; });
      kind = done.state === 'done' ? 'success' : 'error';
      status = done.words;
      record('Refresh starter looks', done.words, done.state === 'done' ? 'ok' : 'stopped');
      found = null;
      page.templates = done.state === 'no-list' ? { state: 'no-list', present: 0, custom: 0 }
        : { state: 'read', present: done.current + done.refreshed + done.added + done.kept.length, custom: done.custom };
    } catch (cause) {
      kind = 'error';
      status = `Not finished: ${message(cause)} Pressing Refresh again carries on from there.`;
      record('Refresh starter looks', status, 'failed');
    } finally {
      refreshing = false;
      page.busy = false;
    }
  }
</script>

<SetupCard id="templates-heading" title="{STARTER_TEMPLATES.title} (optional)">
  <p class="setup-lead">
    Adds the {STARTERS.length} starter looks, three for each industry and one for each of its sectors, that the admin page's Templates screen starts with: colours and a background
    drawn by the page, with no client's name, logo or colours. Install only adds what is missing: a look that is here is never changed, however it was
    edited, and a look an admin made is never touched. Safe to run again. Refresh starter looks brings each starter look nobody has edited to the
    current Deloitte brand look, keeps each one someone edited and names it, and adds any that is missing; clients are never changed.
  </p>
  <div class="setup-actions">
    <button class="btn" type="button" onclick={() => void check()} disabled={page.busy || blocked} data-testid="starters-check">Check</button>
    <button class="btn btn--primary" type="button" onclick={() => void install()} disabled={page.busy || blocked} data-testid="starters-install">
      {installing ? 'Installing...' : 'Install starter templates'}
    </button>
    <button class="btn" type="button" onclick={() => void refresh()} disabled={page.busy || blocked} data-testid="starters-refresh">
      {refreshing ? 'Refreshing...' : 'Refresh starter looks'}
    </button>
  </div>
  {#if status}<SetupStatus text={status} {kind} testid="starters-status" />{/if}
  {#if found?.add.length}
    <ul class="setup-activity" aria-label="Starter looks Install would add" data-testid="starters-missing">
      {#each found.add as template (template.id)}
        <li>{template.industry}: {template.name}</li>
      {/each}
    </ul>
  {/if}
</SetupCard>
