<script lang="ts">
  // Setup's Lists card (moved out of SetupApp.svelte by Prompt 50, its words and ids as they were): the version of the lists, Show the plan, Create
  // (which only adds), Check Lists and Mark the site as ready, with what the check found and what to fix.
  import SetupCard from './SetupCard.svelte';
  import { ask } from '../lib/setup/ask.svelte.js';
  import { createFromPlan, installStarterTemplates, planSite, replan, type CreateResult, type SiteRead, type SitePlan } from '../lib/setup/setupData.js';
  import { STARTER_TEMPLATES, installsWithCreate } from '../lib/setup/starter-templates.js';
  import { BUSY_LISTS } from '../lib/setup/provision.js';
  import { backupFirstWords } from '../lib/setup/backup-note.js';
  import { checkLists, markReadyNow, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import PlanView from './PlanView.svelte';
  import SetupStatus from './SetupStatus.svelte';

  let { local, blocked, titles }: { local: boolean; blocked: boolean; titles: Record<string, string> | null } = $props();

  // The plan (Phase 10c-3): what Create would make, worked out from one read of the site's lists and one of each list's columns. Reads only.
  let plan = $state<SitePlan | null>(null);
  let planStatus = $state('');
  let site = $state<SiteRead | null>(null);
  // Version history off on the four busy lists (schema v2 change 8): only if the organisation's policy allows, so unticked unless the deployer ticks it.
  let versioning = $state(false);
  const busyTitles = $derived(titles ? BUSY_LISTS.map((key) => titles[key]) : []);
  // (Prompt 54) When Create makes the templates list (a new site, or the upgrade to version 11), the starter looks follow it, unless unticked.
  let withStarters = $state(true);
  let startersStatus = $state('');
  // Create: what it is doing, and what it did.
  let progress = $state('');
  let created = $state<CreateResult | null>(null);
  // (Prompt 73, Phase 5) How many of the plan's lists are made so far, said while Create runs: a slow site is seen to move.
  let listsMade = $state<{ done: number; total: number } | null>(null);

  const statusKind = $derived(page.status.startsWith('List configuration') || page.status.startsWith('Could not') ? 'error' : page.status.startsWith('All list schemas') ? 'success' : 'info');
  const kindOf = (text: string) => (/stopped|failed|could not/i.test(text) ? 'error' : /^(complete|passed|done)/i.test(text) ? 'success' : 'info');
  const missing = $derived(page.checks.flatMap((check) => check.problems.map((problem) => ({ list: check.list, ...problem }))));

  /** Reads the site and works out the plan; `after` is what is said once it is shown (Create says the plan was read again). */
  async function readPlan(after = 'Nothing on the site was changed.') {
    plan = null;
    site = null;
    planStatus = 'Reading the site...';
    try {
      const found = await planSite({ versioning });
      site = found.site;
      plan = found.plan;
      planStatus = after;
    } catch (cause) {
      planStatus = `The plan could not be worked out: ${message(cause)}`;
    }
  }

  async function showThePlan() {
    if (page.busy || blocked || local) return;
    page.busy = true;
    created = null;
    progress = '';
    try { await readPlan(); } finally { page.busy = false; }
  }

  /** The version-history choice changes the plan; it is worked out again from the same reads, with no request. */
  function chooseVersioning(event: Event) {
    versioning = (event.currentTarget as HTMLInputElement).checked;
    if (site) plan = replan(site, { versioning });
  }

  /** Carries out the plan as it is shown, then reads the site again and shows what is left (nothing, after a clean run). */
  async function createLists() {
    if (page.busy || blocked || local || !plan || plan.empty) return;
    // (Prompt 73, Phase 6) Lists that are in use are about to change: the question says to take a backup first, and when the last one was.
    const inUse = Boolean(site?.lists.has(String(titles?.clients ?? '').toLowerCase()));
    const backupFirst = inUse ? ` ${backupFirstWords(page.notes?.backup ?? null, page.backupAt !== null)}` : '';
    if (!await ask({ title: 'Create what the plan shows?', lead: `It creates on this site what the plan shows (${plan.summary}). It only adds: nothing that exists is deleted, renamed or changed in type.${backupFirst}`, confirm: 'Create' })) return;
    page.busy = true;
    created = null;
    page.readied = null;
    try {
      const planned = plan.summary;
      const starters = installsWithCreate(plan, withStarters);
      startersStatus = '';
      listsMade = plan.lists.length ? { done: 0, total: plan.lists.length } : null;
      created = await createFromPlan(plan, (line) => { progress = line; }, (done, total) => { listsMade = { done, total }; });
      record('Create', created.ok ? `Created ${planned}. ${progress}` : progress, created.ok ? 'ok' : 'stopped');
      await readPlan(created.ok ? 'The site was read again after Create.' : 'The site was read again after Create stopped.');
      // A clean Create marks the site as ready by itself; the check decides, as it does for the button.
      if (created.ok) await markReadyNow();
      if (created.ok && starters && (page.readied as { ready: boolean } | null)?.ready) await installTheStarters();
    } finally {
      page.busy = false;
    }
  }

  /** The starter looks, after a clean Create that made their list and a site marked ready: what is missing is added, and it is said. */
  async function installTheStarters() {
    try {
      const done = await installStarterTemplates(null, () => {});
      startersStatus = `${STARTER_TEMPLATES.title}: ${done.words}`;
      record(STARTER_TEMPLATES.title, done.words, done.state === 'done' ? 'ok' : 'stopped');
      if (done.state !== 'no-list') page.templates = { state: 'read', present: done.present + done.added, custom: done.custom };
    } catch (cause) {
      startersStatus = `${STARTER_TEMPLATES.title} could not be installed: ${message(cause)} Install them from ${STARTER_TEMPLATES.title}, below.`;
      record(STARTER_TEMPLATES.title, startersStatus, 'failed');
    }
  }

  async function markTheSiteReady() {
    if (page.busy || blocked || local) return;
    page.busy = true;
    try { await markReadyNow(); } finally { page.busy = false; }
  }
</script>

<SetupCard id="lists-heading" title="Lists">
  <p class="setup-lead">
    Make the lists and the picture library this copy needs, then mark the site as ready: until it is, the participant and admin pages stop and send
    people here. {local ? 'The local server keeps its lists as files: there is nothing to make here.' : ''}
  </p>
  {#if !local && !blocked}
    <SetupStatus text={page.version.state === 'reading' ? 'Reading the version of the lists...' : page.version.words} kind={page.version.state === 'ok' ? 'success' : page.version.state === 'reading' ? 'info' : 'error'} role="none" testid="lists-version" />
  {/if}

  <h3>Show the plan</h3>
  <p class="muted">Reads the site and says which lists, columns and settings are still needed, and what it found that it will not touch. It changes nothing.</p>
  <button class="btn" type="button" onclick={() => void showThePlan()} disabled={page.busy || blocked || local}>Show the plan</button>
  {#if planStatus}<SetupStatus text={planStatus} kind={kindOf(planStatus)} testid="plan-status" />{/if}
  {#if plan}<PlanView {plan} />{/if}

  <h3>Create</h3>
  <p class="muted">
    Carries out the plan as it is shown, and only adds: it never deletes, renames or changes the type of anything. It reads back each column it makes and
    stops, saying which, if SharePoint made something else. Running it again carries on from wherever it stopped.
  </p>
  {#if !local}
    <label class="setup-check">
      <input type="checkbox" checked={versioning} onchange={chooseVersioning} disabled={page.busy || blocked} />
      Turn off version history on {busyTitles.slice(0, -1).join(', ')} and {busyTitles.at(-1)} (if your organisation's policy allows)
    </label>
    <label class="setup-check">
      <input type="checkbox" bind:checked={withStarters} disabled={page.busy || blocked} data-testid="create-starters" />
      Install the starter templates when Create makes the templates list (a look that is already there is never changed)
    </label>
  {/if}
  <button class="btn btn--primary" type="button" onclick={() => void createLists()} disabled={page.busy || blocked || local || !plan || plan.empty}>
    {page.busy && progress && !created ? 'Creating...' : 'Create'}
  </button>
  {#if progress}<SetupStatus text={progress} kind={created ? (created.ok ? 'success' : 'error') : 'info'} testid="create-progress" />{/if}
  {#if listsMade && page.busy && !created}<p class="muted" data-testid="create-lists">{listsMade.done} of {listsMade.total} lists made. A list can take a minute on a slow site: Setup waits, and checks before it sends anything twice.</p>{/if}
  {#if startersStatus}<SetupStatus text={startersStatus} kind={kindOf(startersStatus)} testid="create-starters-status" />{/if}
  {#if created?.failure}
    <p data-testid="create-made">{created.failure.created}</p>
    <p class="muted small" data-testid="create-technical">Technical: {created.failure.technical}</p>
  {/if}

  <h3>Check Lists</h3>
  <p class="muted">Checks every list and column the app needs, by internal name and type. It only reads: it creates nothing.</p>
  <button class="btn" type="button" onclick={() => void checkLists()} disabled={page.busy || blocked}>Check Lists</button>
  <SetupStatus text={page.status} kind={statusKind} testid="lists-status" />

  <h3>Mark the site as ready</h3>
  <p class="muted">
    Runs the same check, looks for the picture library, and only when nothing is wrong writes the version of the lists, the last thing Setup writes (on
    lists of an earlier version, it raises theirs). It runs by itself after a clean Create.
  </p>
  <button class="btn" type="button" onclick={() => void markTheSiteReady()} disabled={page.busy || blocked || local}>Mark the site as ready</button>
  {#if page.readied}<SetupStatus text={page.readied.words} kind={page.readied.ready ? 'success' : 'error'} testid="ready-status" />{/if}
  {#if page.checks.length > 0}
    <table>
      <thead><tr><th scope="col">List</th><th scope="col">Status</th></tr></thead>
      <tbody>
        {#each page.checks as check (check.list)}
          <tr><td>{check.list}</td><td>{check.ready ? 'Ready' : `${check.problems.length} ${check.problems.length === 1 ? 'problem' : 'problems'}`}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#if missing.length > 0}
    <h4 id="fix-heading">What to fix</h4>
    <p class="muted">Create each column with exactly this internal name and type, then check again. Make none of them required but AppId.</p>
    <table aria-labelledby="fix-heading">
      <thead><tr><th scope="col">List</th><th scope="col">Internal column name</th><th scope="col">Type</th><th scope="col">Problem</th></tr></thead>
      <tbody>
        {#each missing as problem, index (`${problem.list}-${problem.column}-${index}`)}
          <tr><td>{problem.list}</td><td>{problem.column ?? '(the list)'}</td><td>{problem.type ?? ''}</td><td>{problem.problem}</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
</SetupCard>
