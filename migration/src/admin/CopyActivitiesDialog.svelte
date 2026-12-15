<script lang="ts">
  // "Copy from existing client" (Prompt 58, Phase 5; design page 39; the owner's decisions 2 and 3; the button in the Activities header and the
  // dialog's layers mark, X and step connectors since Prompt 63, the 15 Dec design). Three steps: choose a source client and
  // tick its activities (its latest session's; its own set when it has no session), review what will be added and what will be updated, copy.
  // The copy goes into what the Activities page shows: the session in its picker, or the client's own set. The rules, the plan, the paced
  // write and the words are lib/admin/copy-into.js; this draws them. A live, started or ended session is refused in words, and so is a role
  // that cannot edit: the first step then only shows why.
  import { onMount, tick, untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { copyInto, copyIntoWords, copyRefusal, planCopyInto, readCopySource, titleKey } from '../lib/admin/copy-into.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { dayWords } from '../lib/access/people.js';
  import { focusHeading } from '../lib/common/focus.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import Modal from './ui/Modal.svelte';
  import Select from './ui/Select.svelte';
  import Icon from './Icon.svelte';

  type Client = { id: string; name: string; status?: string };
  type Section = { id: string; title: string; order?: number; enabled?: boolean; questionIds?: string[]; clientId?: string | null; sessionId?: string | null; kind?: string | null };
  type Session = { id: string; clientId?: string; date?: string; startTime?: string; status?: string; sectionIds?: string[] };
  type Held = { questions: { id: string; optionIds?: string[] }[]; options: { id: string; questionId: string }[] };
  type Source = Held & { session: Session | null; fromTemplate: boolean; sections: Section[] };
  type Row = { source: Section; kind: 'added' | 'updated' | 'skipped'; target: Section | null; questions: unknown[]; options: unknown[]; was: { questions: number; options: number } | null; message: string };
  type Plan = { rows: Row[]; notices: string[]; totals: { activities: number; questions: number; options: number; added: number; updated: number; skipped: number } };
  type Progress = { written: number; total: number; activity: string; activityIndex: number; activities: number };
  type Result = Parameters<typeof copyIntoWords>[0] & { added: { source: Section; section: Section }[]; updated: { source: Section; section: Section }[] };

  let { target, clients, sections, session = null, owned, where, hint = '', liveSessionId = null, access = null, onDone, onClose }: {
    target: Client;
    clients: Client[];
    /** Every activity the page holds: which clients have any. */
    sections: Section[];
    /** The session the copy goes into; null is the client's own set. */
    session?: Session | null;
    /** What the target owns now: the activities of that session, or of the client's own set. */
    owned: Section[];
    /** The target in words: "the 12 Dec 2026 session". */
    where: string;
    /** A line under it (a client with no session yet). */
    hint?: string;
    liveSessionId?: string | null;
    access?: unknown;
    /** The target's activities changed: the page reads them again and opens the first of these. */
    onDone: (ids: string[]) => void;
    onClose: () => void;
  } = $props();

  const STEPS = ['Choose source & activities', 'Review', 'Copy'];
  const sources = $derived(clients.filter((client) => client.id !== target.id && client.status !== 'archived' && sections.some((section) => section.clientId === client.id)));
  const refusal = $derived(copyRefusal({ client: target, session, settings: { activeSessionId: liveSessionId }, access }));

  let sourceId = $state(untrack(() => sources[0]?.id ?? ''));
  let source = $state<Source | null>(null);
  let held = $state<Held | null>(null);
  let picked = $state<string[]>([]);
  let query = $state('');
  let step = $state<1 | 2 | 3>(1);
  let running = $state(false);
  let stopping = $state(false);
  let progress = $state<Progress | null>(null);
  let result = $state<Result | null>(null);
  let failure = $state('');
  let reviewHead = $state<HTMLElement>();
  let controller: AbortController | null = null;

  const loader = createLoader({
    read: async () => {
      const id = sourceId;
      if (!id) return { id, source: null, held: null };
      const read = await readCopySource(dataService, id) as unknown as Source;
      // What the target holds is read only for the activities it already has by name: the Review step says what an update replaces.
      const names = new Set(read.sections.map((section) => titleKey(section.title)));
      const same = owned.filter((section) => names.has(titleKey(section.title)));
      return { id, source: read, held: (same.length ? await dataService.readActivityContent(same as never) : { questions: [], options: [] }) as unknown as Held };
    },
    adopt: (read) => {
      if (read.id !== sourceId) return;
      source = read.source;
      held = read.held;
      picked = (read.source?.sections ?? []).map((section) => section.id);
    },
    words: 'Could not read that client\'s activities.',
  });

  const from = $derived(clients.find((client) => client.id === sourceId) ?? null);
  const planOf = (ids: string[]) => (source && held ? planCopyInto(dataService, {
    source, picked: ids, target: { sections: owned, ...held }, toClientId: target.id, toSessionId: session?.id ?? '', fromClientName: from?.name ?? '', toClientName: target.name,
  }) as unknown as Plan : null);
  const everything = $derived(planOf((source?.sections ?? []).map((section) => section.id)));
  const kindOf = $derived(new Map((everything?.rows ?? []).map((row) => [row.source.id, row])));
  const free = $derived((source?.sections ?? []).filter((section) => kindOf.get(section.id)?.kind !== 'skipped'));
  const chosen = $derived(free.filter((section) => picked.includes(section.id)));
  const plan = $derived(planOf(chosen.map((section) => section.id)));
  const shown = $derived((source?.sections ?? []).filter((section) => section.title.toLowerCase().includes(query.trim().toLowerCase())));
  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const counts = (row: { questions: unknown[]; options: unknown[] } | undefined) => `${plural(row?.questions.length ?? 0, 'question', 'questions')} · ${plural(row?.options.length ?? 0, 'option', 'options')}`;
  const outcome = $derived(result ? copyIntoWords(result, where) : null);
  const already = $derived.by(() => {
    const totals = plan?.totals;
    if (!totals || !totals.updated) return '';
    const all = totals.updated === totals.activities;
    return `${all ? (totals.updated === 1 ? 'The selected activity already exists' : `All ${totals.updated} selected activities already exist`) : `${totals.updated} of the ${totals.activities} selected activities already ${totals.updated === 1 ? 'exists' : 'exist'}`} in ${where}. Copying will update ${totals.updated === 1 ? 'it' : 'them'} with the latest content from ${from?.name ?? 'the other client'}.`;
  });

  // The dialog opens on its first field (the shared dialog would start on Cancel).
  onMount(() => { document.getElementById('copy-source')?.focus(); });

  function choose(id: string) {
    sourceId = id;
    source = null;
    query = '';
    void loader.load();
  }
  const toggle = (id: string, on: boolean) => { picked = on ? [...picked, id] : picked.filter((entry) => entry !== id); };
  const toggleAll = (on: boolean) => { picked = on ? free.map((section) => section.id) : []; };

  async function review() {
    step = 2;
    await tick();
    focusHeading(reviewHead);
  }

  async function run() {
    if (!source || !plan || running || plan.totals.activities === 0) return;
    step = 3;
    running = true;
    stopping = false;
    failure = '';
    result = null;
    controller = new AbortController();
    progress = { written: 0, total: plan.totals.activities + plan.totals.questions + plan.totals.options, activity: '', activityIndex: 0, activities: plan.totals.activities };
    try {
      const done = await copyInto(dataService, {
        from: { id: sourceId, name: from?.name ?? '' }, toClientId: target.id, toSessionId: session?.id ?? '', content: source, picked: chosen.map((section) => section.id), access,
        onProgress: (now: Progress) => { progress = now; }, signal: controller.signal,
      }) as unknown as Result;
      result = done;
      // What was copied is done with: a second run takes up what is missing.
      const settled = new Set([...done.added, ...done.updated].map((entry) => entry.source.id));
      picked = picked.filter((id) => !settled.has(id));
      onDone([...done.added, ...done.updated].map((entry) => entry.section.id));
    } catch (cause) {
      failure = cause instanceof Error ? cause.message : 'The copy failed.';
    } finally {
      controller = null;
      running = false;
    }
  }

  function stop() {
    stopping = true;
    controller?.abort();
  }
</script>

<Modal title="Copy activities from another client" mark="layers" closable width={1000} testid="copy-activities" busy={running} {onClose}
  lead={`Bring in activities from another client to ${target.name}. You can choose what to copy and review before confirming.`}>
  <ol class="copy__steps" aria-label="Steps">
    {#each STEPS as label, at (label)}
      <li class="copy__step" aria-current={step === at + 1 ? 'step' : undefined} data-done={step > at + 1 || undefined}><span class="copy__num" aria-hidden="true">{at + 1}</span>{label}</li>
    {/each}
  </ol>
  <p class="copy__where" data-testid="copy-where">Copying into {where}.{#if hint}{' '}<span class="copy__hint">{hint}</span>{/if}</p>

  {#if refusal}
    <p class="notice" role="note" data-testid="copy-refusal">{refusal}</p>
  {:else if sources.length === 0}
    <p class="muted" data-testid="copy-none">No other client has activities to copy.</p>
  {:else if step === 1}
    <div class="copy__cols">
      <div class="copy__main">
        <label class="copy__label" for="copy-source">Copy from client</label>
        <Select id="copy-source" icon="building" value={sourceId} options={sources.map((client) => ({ value: client.id, label: client.name }))} onchange={(value) => choose(value)} testid="copy-source" />
        <AsyncPanel {loader} label={`Reading ${from?.name ?? 'the client'}'s activities...`}>
          {#snippet content()}{#if source}
            <p class="muted small" data-testid="copy-origin">{source.fromTemplate
              ? `${from?.name} has no session yet: these are the activities of its client template.`
              : `These are the activities of ${from?.name}'s latest session, ${dayWords(source.session?.date)}.`}</p>
            {#if source.sections.length === 0}
              <p class="muted" data-testid="copy-empty">{source.fromTemplate ? `${from?.name}'s client template has no activities.` : `${from?.name}'s latest session has no activities.`}</p>
            {:else}
              <div class="copy__head"><h3 id="copy-pick">Select activities to copy</h3><span class="muted" data-testid="copy-count">{chosen.length} of {source.sections.length} selected</span></div>
              <div class="copy__search"><Icon name="search" size={16} /><input type="search" aria-label="Search activities" placeholder="Search activities..." bind:value={query} /></div>
              <ul class="copy__list" aria-labelledby="copy-pick">
                <li class="copy__row copy__row--all">
                  <label class="tick"><input type="checkbox" checked={chosen.length > 0 && chosen.length === free.length} indeterminate={chosen.length > 0 && chosen.length < free.length}
                    onchange={(event) => toggleAll(event.currentTarget.checked)} /><span class="copy__name">Select all</span></label>
                  <span class="muted">{plural(source.sections.length, 'activity', 'activities')}</span>
                </li>
                {#each shown as section (section.id)}
                  {@const row = kindOf.get(section.id)}
                  <li class="copy__row">
                    <label class="tick">
                      <input type="checkbox" checked={row?.kind !== 'skipped' && picked.includes(section.id)} disabled={row?.kind === 'skipped'} onchange={(event) => toggle(section.id, event.currentTarget.checked)} />
                      <span class="copy__text">
                        <span class="copy__name">{section.title}</span>
                        <span class="muted small">{counts(row)}{#if row?.kind === 'updated'} · <span class="chip" data-testid="copy-already">Already in {target.name}</span>{:else if row?.kind === 'skipped'} · <span class="chip">Copied before, renamed since</span>{/if}</span>
                      </span>
                    </label>
                  </li>
                {/each}
                {#if shown.length === 0}<li class="copy__row muted" data-testid="copy-nomatch">No activity matches "{query.trim()}".</li>{/if}
              </ul>
            {/if}
          {/if}{/snippet}
        </AsyncPanel>
      </div>
      <aside class="copy__summary" aria-labelledby="copy-sum" data-testid="copy-summary">
        <h3 id="copy-sum">Copy summary</h3>
        <div role="status"><ul class="copy__totals">
          <li><Icon name="grid" size={16} />{plural(plan?.totals.activities ?? 0, 'activity', 'activities')}</li>
          <li><Icon name="message" size={16} />{plural(plan?.totals.questions ?? 0, 'question', 'questions')}</li>
          <li><Icon name="list" size={16} />{plural(plan?.totals.options ?? 0, 'option', 'options')}</li>
        </ul></div>
        {#if already}
          <div class="copy__info" role="note" data-testid="copy-update-note"><Icon name="info" size={20} /><div><strong>Activities already in {target.name}</strong><p>{already}</p></div></div>
          <details class="copy__details">
            <summary>View details</summary>
            <ul>{#each (plan?.rows ?? []).filter((row) => row.kind === 'updated') as row (row.source.id)}<li>{row.source.title}</li>{/each}</ul>
          </details>
        {/if}
      </aside>
    </div>
  {:else if step === 2 && plan}
    <div class="copy__review" data-testid="copy-review">
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <h3 bind:this={reviewHead} tabindex="-1">Review what will change in {where}</h3>
      {#if plan.totals.added}
        <section data-testid="copy-adds">
          <h4>Added ({plan.totals.added})</h4>
          <ul>{#each plan.rows.filter((row) => row.kind === 'added') as row (row.source.id)}<li><strong>{row.source.title}</strong> <span class="muted">{counts(row)}</span></li>{/each}</ul>
          <p class="muted small">New activities come last and are switched off: no guest sees them until you set them live.</p>
        </section>
      {/if}
      {#if plan.totals.updated}
        <section data-testid="copy-updates">
          <h4>Updated ({plan.totals.updated})</h4>
          <ul>{#each plan.rows.filter((row) => row.kind === 'updated') as row (row.source.id)}
            <li><strong>{row.target?.title}</strong> <span class="muted">{counts(row)} replace {plural(row.was?.questions ?? 0, 'question', 'questions')} · {plural(row.was?.options ?? 0, 'option', 'options')}</span></li>
          {/each}</ul>
          <p class="notice small" role="note">An updated activity keeps its place, its name and its live switch. Its questions and options are replaced by {from?.name}'s, and this cannot be undone.</p>
        </section>
      {/if}
      {#each plan.notices as notice}<p class="notice small" role="note" data-testid="copy-notice">{notice}</p>{/each}
    </div>
  {:else if step === 3}
    {#if running && progress}
      <div role="status" data-testid="copy-progress">
        <p><strong>{progress.activity ? `Copying "${progress.activity}"` : 'Starting...'}</strong>{progress.activityIndex ? ` (activity ${progress.activityIndex} of ${progress.activities})` : ''}</p>
        <progress class="copy-progress" max={progress.total} value={progress.written} aria-label="Copy progress"></progress>
        <p class="muted small">{progress.written} of {progress.total} rows written. {stopping ? 'Stopping: the activity being written is put back as it was.' : 'An activity that cannot be finished is left as it was, so nothing half-made shows.'}</p>
      </div>
    {:else}
      {#if failure}<p class="error" role="alert" data-testid="copy-failure">{failure}</p>{/if}
      {#if outcome}
        <div class="copy-result copy-result--{outcome.level}" role="status" data-testid="copy-result">
          <strong>{outcome.headline}</strong>
          {#if outcome.lines.length}<ul>{#each outcome.lines as line}<li>{line}</li>{/each}</ul>{/if}
          {#if outcome.rerun}<p class="small">Run it again to copy what is missing.</p>{/if}
        </div>
      {/if}
    {/if}
  {/if}

  {#snippet actions()}
    {#if running}
      <button class="btn" type="button" onclick={stop} disabled={stopping}>{stopping ? 'Stopping...' : 'Stop'}</button>
    {:else if step === 3}
      {#if outcome?.rerun || failure}<button class="btn" type="button" onclick={() => void run()} disabled={chosen.length === 0}>Run it again</button>{/if}
      <button class="btn btn--primary" type="button" data-autofocus onclick={onClose}>Close</button>
    {:else if step === 2}
      <button class="btn" type="button" onclick={onClose}>Cancel</button>
      <button class="btn" type="button" onclick={() => { step = 1; }}>Back</button>
      <button class="btn btn--primary" type="button" onclick={() => void run()} disabled={!plan || plan.totals.activities === 0}>Copy {plural(plan?.totals.activities ?? 0, 'activity', 'activities')}</button>
    {:else}
      <button class="btn" type="button" onclick={onClose}>Cancel</button>
      <button class="btn btn--primary btn--with-icon" type="button" onclick={() => void review()} disabled={Boolean(refusal) || !plan || plan.totals.activities === 0}>Review &amp; copy<Icon name="arrow-right" size={16} /></button>
    {/if}
  {/snippet}
</Modal>

<style>
  .copy__steps {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2) var(--adm-s5);
    margin: 0 0 var(--adm-s3);
    padding: 0 0 var(--adm-s3);
    border-bottom: 1px solid var(--adm-line);
    list-style: none;
  }

  /* (Prompt 63, page 39: the steps across the dialog, joined by a rule that is green up to the step reached.) */
  .copy__step {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--adm-s2);
    color: var(--adm-neutral-strong);
  }

  .copy__step:last-child { flex: none; }

  .copy__step:not(:last-child)::after {
    content: '';
    flex: 1;
    min-width: var(--adm-s4);
    height: 1px;
    margin-inline-start: var(--adm-s2);
    background: var(--adm-line);
  }

  .copy__step[data-done]::after { background: var(--adm-primary); }

  .copy__num {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    background: var(--adm-chip);
    font-size: var(--adm-fs-small);
    font-weight: 700;
  }

  .copy__step[aria-current] {
    color: var(--adm-ink);
    font-weight: 700;
  }

  .copy__step:is([aria-current], [data-done]) .copy__num {
    background: var(--adm-primary);
    color: var(--adm-on-primary);
  }

  .copy__where {
    margin: 0 0 var(--adm-s4);
    font-weight: 600;
  }

  .copy__hint {
    font-weight: 400;
  }

  .copy__cols {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 17.5rem;
    gap: var(--adm-s5);
    align-items: start;
  }

  .copy__main {
    display: grid;
    gap: var(--adm-s3);
    min-width: 0;
  }

  .copy__label,
  .copy__head h3,
  .copy__summary h3,
  .copy__review h3 {
    margin: 0;
    font-size: var(--adm-fs-body);
    font-weight: 700;
  }

  .copy__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  .copy__search {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: 2.25rem;
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-line-strong);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .copy__search:focus-within {
    border-color: var(--adm-primary);
    box-shadow: 0 0 0 3px var(--adm-accent-glow);
  }

  .copy__search input {
    flex: 1;
    min-width: 0;
    min-height: 2rem;
    border: 0;
    outline: 0;
    background: none;
    font: inherit;
    color: inherit;
  }

  .copy__list {
    max-height: 19rem;
    margin: 0;
    padding: 0;
    overflow-y: auto;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    list-style: none;
  }

  .copy__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s2) var(--adm-s3);
  }

  .copy__row + .copy__row {
    border-top: 1px solid var(--adm-line);
  }

  .copy__row--all {
    background: var(--adm-primary-wash);
  }

  .copy__text {
    display: grid;
    gap: 2px;
  }

  .copy__name {
    font-weight: 600;
  }

  .copy__summary {
    display: grid;
    gap: var(--adm-s3);
    padding: var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .copy__totals {
    display: grid;
    gap: var(--adm-s3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .copy__totals li {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
  }

  .copy__info {
    display: flex;
    gap: var(--adm-s2);
    padding: var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-info-wash);
    font-size: var(--adm-fs-small);
  }

  .copy__info p {
    margin: 2px 0 0;
  }

  .copy__details summary {
    color: var(--adm-primary);
    font-weight: 600;
    cursor: pointer;
  }

  .copy__details ul,
  .copy__review ul {
    margin: var(--adm-s2) 0 0;
    padding-left: var(--adm-s4);
  }

  .copy__review {
    display: grid;
    gap: var(--adm-s4);
  }

  .copy__review h4 {
    margin: 0;
    font-size: var(--adm-fs-body);
  }

  .copy__review p {
    margin: var(--adm-s2) 0 0;
  }

  @media (max-width: 800px) {
    .copy__cols {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
