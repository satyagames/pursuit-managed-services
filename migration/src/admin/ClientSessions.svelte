<script lang="ts">
  import Icon from './Icon.svelte';
  // The Sessions part of a client's page (Prompt 21, Phase 3; board 5): every session of the client with its date and time, title, period, label
  // (Upcoming, Live, In progress, Ended; Prompt 47) and team, upcoming first, then the newest; and New session (the date, the start time, a
  // title when the client has another session that day, and whether the client's team runs it). Rules in lib/admin/session-plan.js; the write is the data layer's planSession(), which takes
  // the next free id (-2, -3) when SharePoint refuses one. Only a person who may create clients and sessions (clients.manage) sees the form.
  // Prompt 49: each row has Edit, in the same form: the date, start time and title of an upcoming or ended session (an ended one's new date or time
  // is confirmed), the title only of one that runs; the id never changes (lib/admin/session-edit.js writes). One form is open at a time, and one with
  // changes asks before it is left. An archived client's sessions are not edited.
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { can } from '../lib/access/can.js';
  import { sessionTeamWords } from '../lib/access/team.js';
  import { dayWords, sessionLabel, sessionTitle } from '../lib/access/people.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import { localDate } from '../lib/admin/admin-today.js';
  import { editProblems, editableFields, needsConfirm, periodChange, planProblems, planSessionFor, sessionRows, stageOf } from '../lib/admin/session-plan.js';
  import { saveSessionEdit, sessionChanges } from '../lib/admin/session-edit.js';
  import { mayLeave, setLeaveGuard } from '../lib/admin/unsaved.js';
  import { nextFreeDate, pageStorage, prefsKeyOf, recall, remember } from '../lib/admin/admin-defaults.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import StickyBar from './ui/StickyBar.svelte';

  let { open = $bindable(false), client, access = null, sessions, settings, users, assignments, fiscalStartMonth, onPlanned, onSaved, onStale, onEditing, onReveal, onToast }: {
    client: { id: string; name: string; slug?: string; status?: string };
    access?: any;
    /** The client's sessions. */
    sessions: any[];
    settings: any;
    users: any[];
    assignments: any[];
    fiscalStartMonth: unknown;
    /** A session was planned: the words to say, its id, and whether it has a team of its own (the team panel opens on it). */
    onPlanned: (words: string, sessionId: string, ownTeam: boolean) => void;
    /** (Prompt 49) A session was changed: read again, then say the words. */
    onSaved: (words: string) => Promise<void>;
    /** What the page holds is out of date (the session started, or is gone): read again. */
    onStale: () => Promise<void>;
    /** Whether Edit session is open: the client's breadcrumb names it. */
    onEditing?: (editing: boolean) => void;
    /** Brings this tab of the workspace into sight, before something is asked. */
    onReveal?: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    /** (Prompt 33) Whether Add session is open: the client's breadcrumb names it. */
    open?: boolean;
  } = $props();
  /** (Prompt 33) The session just added, marked in the list for this visit. */
  let fresh = $state<string | null>(null);
  let planForm = $state<HTMLFormElement>();
  let formHeading = $state<HTMLElement>();
  let sessionsList = $state<HTMLTableElement>();
  /** (Prompt 49) The session being edited, the one just saved (marked for this visit), and what is being asked. */
  let editingId = $state<string | null>(null);
  let updated = $state<string | null>(null);
  let leaving = $state<((go: boolean) => void) | null>(null);
  let confirming = $state<string[] | null>(null);

  const mayPlan = $derived(!access || can(access, 'clients.manage', { clientId: client.id }));
  const rows = $derived(sessionRows(sessions, { clientId: client.id, settings, fiscalStartMonth }));
  const archived = $derived(client.status === 'archived');
  const mayEdit = $derived(mayPlan && !archived);
  const editing = $derived(editingId ? sessions.find((each) => each.id === editingId) ?? null : null);
  const stage = $derived(editing ? stageOf(editing, settings) : '');
  const editable = $derived(editing ? editableFields(stage) : ['date', 'startTime', 'title']);
  const formOpen = $derived(open || Boolean(editing));

  let date = $state(localDate());
  let startTime = $state('');
  let title = $state('');
  let clientTeam = $state(true);
  let submitted = $state(false);
  let busy = $state(false);
  let formError = $state('');
  /** The form as it was opened: Save, and the question before leaving, go by what differs from it. */
  let initial = $state({ date: '', startTime: '', title: '', clientTeam: true });
  const problems = $derived(editing
    ? editProblems({ date, startTime, title }, { sessions, session: editing, clientId: client.id })
    : planProblems({ date, startTime, title }, { sessions, clientId: client.id }));
  const dirty = $derived(formOpen && (date !== initial.date || startTime !== initial.startTime || title.trim() !== initial.title || clientTeam !== initial.clientTeam));
  $effect(() => { onEditing?.(Boolean(editing)); return () => onEditing?.(false); });

  onMount(() => setLeaveGuard(() => {
    if (!dirty) return true;
    onReveal?.();
    return new Promise<boolean>((resolve) => { leaving = resolve; });
  }, () => dirty));
  const answer = (go: boolean) => { const done = leaving; leaving = null; done?.(go); };

  function reset(values: { date: string; startTime: string; title: string }) {
    ({ date, startTime, title } = values);
    clientTeam = true;
    initial = { ...values, clientTeam: true };
    submitted = false;
    formError = '';
  }

  // (Prompt 38: the form starts filled in: the next day the client has no session and the start time this person used last. Prompt 47: the title
  // starts empty, its placeholder the name Today gives a session without one, "<Client> session". All of it can be changed.)
  const prefsKey = $derived(prefsKeyOf(access?.person ?? null));

  async function openForm() {
    if (dirty && !(await mayLeave())) return;
    editingId = null;
    open = true;
    reset({ date: nextFreeDate(sessions, client.id, localDate()), startTime: String(recall(pageStorage(), prefsKey, 'startTime')), title: '' });
  }

  async function openEdit(session: any) {
    if (editingId !== session.id) {
      if (dirty && !(await mayLeave())) return;
      open = false;
      editingId = session.id;
      reset({ date: session.date ?? '', startTime: session.startTime ?? '', title: sessionTitle(session) });
    }
    await tick();
    formHeading?.scrollIntoView({ block: 'nearest' });
    focusHeading(formHeading);
  }

  /** Back to the row's Edit button, brought into sight if the row has left the screen. */
  async function toRow(id: string) {
    await tick();
    const button = sessionsList?.querySelector<HTMLButtonElement>(`tr[data-session-id="${CSS.escape(id)}"] button`);
    button?.scrollIntoView({ block: 'nearest' });
    button?.focus({ preventScroll: true });
  }

  function cancel() {
    const id = editingId;
    open = false;
    editingId = null;
    if (id) void toRow(id);
  }

  function toTeam() {
    const heading = document.getElementById('team-heading');
    heading?.scrollIntoView({ block: 'start' });
    focusHeading(heading);
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !editing) return;
    if (Object.keys(sessionChanges({ session: editing, form: { date, startTime, title }, sessions, fiscalStartMonth })).length === 0) return;
    submitted = true;
    const first = problems.date ?? problems.startTime ?? problems.title;
    if (first) { formError = first; return; }
    if (needsConfirm(stage, editing, { date, startTime })) {
      const period = periodChange(editing.date ?? '', date, fiscalStartMonth, editing.period ?? '');
      confirming = period ? [period] : [];
      return;
    }
    void write();
  }

  async function write() {
    const session = editing;
    if (!session) return;
    confirming = null;
    busy = true;
    formError = '';
    try {
      const { renumbered } = await saveSessionEdit(dataService, { session, stage, form: { date, startTime, title }, sessions, fiscalStartMonth });
      const words = `Session updated: ${date}${startTime ? ` at ${startTime}` : ''}`;
      editingId = null;
      fresh = null;
      updated = session.id;
      await onSaved(words);
      if (!renumbered) onToast('The session is saved. The order numbers of that day could not all be updated.', 'error');
      busy = false;
      await toRow(session.id);
    } catch (cause) {
      const code = (cause as { code?: string })?.code;
      if (code === 'session-running' || code === 'session-missing') {
        await onStale().catch(() => {});
        if (editing) { date = editing.date ?? ''; startTime = editing.startTime ?? ''; }
      }
      formError = errorText(cause, 'Could not save this session.');
      onToast(formError, 'error');
    } finally {
      busy = false;
    }
  }

  async function plan(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    submitted = true;
    const first = problems.date ?? problems.startTime ?? problems.title;
    if (first) { formError = first; return; }
    busy = true;
    formError = '';
    try {
      const fields = planSessionFor(dataService, client, { date, startTime, title }, { sessions, fiscalStartMonth });
      const made = await dataService.planSession(fields) as { id: string };
      remember(pageStorage(), prefsKey, 'startTime', startTime);
      open = false;
      fresh = made.id;
      onPlanned(`Session added to ${client.name}: ${date} at ${startTime}`, made.id, !clientTeam);
    } catch (cause) {
      formError = errorText(cause, 'Could not plan this session.');
      onToast(formError, 'error');
    } finally {
      busy = false;
    }
  }
</script>

<section class="part" aria-labelledby="sessions-heading">
  <div class="part__head">
    <h3 id="sessions-heading">Sessions</h3>
    {#if mayPlan}<button class="btn btn--primary btn--with-icon" type="button" onclick={() => void openForm()} disabled={busy || open}><Icon name="plus" /> Add session</button>{/if}
  </div>
  <p class="part__intro">Sessions: each time you run the app for this client.</p>
  {#if !mayPlan}<p class="muted small">Sessions are planned by an Admin. A Producer starts them on Today.</p>{/if}

  {#if mayPlan && archived}<p class="muted small">Restore the client to edit its sessions.</p>{/if}

  {#if formOpen}
    <form bind:this={planForm} class="editor-form plan" onsubmit={editing ? save : plan} novalidate aria-labelledby="plan-heading">
      <h4 id="plan-heading" bind:this={formHeading} tabindex="-1">{editing ? `Edit session for ${client.name}` : `Add a session to ${client.name}`}</h4>
      {#if !editable.includes('date')}<p class="muted small" id="plan-fixed">The session is running, so its date and time are fixed.</p>{/if}
      <div class="plan__fields">
        {#if !editable.includes('date')}
          <div class="field"><span class="field__label">Date</span><span data-testid="fixed-date">{dayWords(date) || '-'}</span></div>
          <div class="field"><span class="field__label">Start time</span><span data-testid="fixed-time">{startTime || '-'}</span></div>
        {:else}
        <div class="field"><span class="field__line"><label class="field__label" for="plan-date">Date</label><span class="field__required">Required</span></span>
          <input id="plan-date" class="input" type="date" bind:value={date} disabled={busy} required aria-invalid={submitted && Boolean(problems.date)} aria-describedby={submitted && problems.date ? 'plan-date-problem' : undefined} />
          {#if submitted && problems.date}<span id="plan-date-problem" class="error small">{problems.date}</span>{/if}
        </div>
        <div class="field"><span class="field__line"><label class="field__label" for="plan-time">Start time</label><span class="field__required">Required</span></span>
          <input id="plan-time" class="input" type="time" bind:value={startTime} disabled={busy} required aria-invalid={submitted && Boolean(problems.startTime)} aria-describedby={submitted && problems.startTime ? 'plan-time-problem' : undefined} />
          {#if submitted && problems.startTime}<span id="plan-time-problem" class="error small">{problems.startTime}</span>{/if}
        </div>
        {/if}
        <div class="field plan__title"><label class="field__label" for="plan-title">Title</label>
          <input id="plan-title" class="input" bind:value={title} maxlength={255} disabled={busy} placeholder="{client.name} session" aria-invalid={submitted && Boolean(problems.title)} aria-describedby="plan-title-help" />
          <span id="plan-title-help" class="small" class:muted={!(submitted && problems.title)} class:error={submitted && Boolean(problems.title)}>{submitted && problems.title ? problems.title : `Optional. Without a title, Today calls it ${client.name} session.`}</span>
        </div>
      </div>
      {#if editing}
        <p class="plan__team">Team: {sessionTeamWords(assignments, users, editing)}. <button class="link plan__to-team" type="button" onclick={toTeam}>Change team below</button></p>
      {:else}
        <label class="check"><input type="checkbox" bind:checked={clientTeam} disabled={busy} /> Use the client team</label>
        <p class="muted small">{clientTeam ? 'Everyone on the client\'s team can work on this session.' : 'Once it is planned, choose who works on this session below.'}</p>
      {/if}
      {#if formError}<p class="error" role="alert">{formError}</p>{/if}
    </form>
    <StickyBar label={editing ? 'Edit session' : 'New session'} icon="calendar-check" context={`${editing ? 'Edit' : 'New'} session for ${client.name}${date ? ` on ${date}` : ''}`}
      primary={editing
        ? { label: busy ? 'Saving...' : 'Save changes', icon: 'check', onclick: () => planForm?.requestSubmit(), disabled: busy || !dirty, testid: 'save-session' }
        : { label: busy ? 'Creating...' : 'Create session', icon: 'plus', onclick: () => planForm?.requestSubmit(), disabled: busy, testid: 'create-session' }}
      secondary={{ label: 'Cancel', icon: 'close', onclick: cancel, disabled: busy }} />
  {/if}

  {#if rows.length === 0}
    <div class="adm-empty"><Icon name="calendar-check" /><p>No sessions yet. {mayPlan ? `Add the first one for ${client.name}.` : 'An Admin adds them.'}</p>{#if mayPlan && !open}<button class="btn btn--with-icon" type="button" onclick={() => void openForm()}><Icon name="plus" />Add session</button>{/if}</div>
  {:else}
    <div class="sessions__scroll">
      <table bind:this={sessionsList} class="sessions" data-testid="client-sessions">
        <caption class="sr-only">Sessions of {client.name}</caption>
        <thead><tr><th scope="col">Date and time</th><th scope="col">Title</th><th scope="col">Period</th><th scope="col">Status</th><th scope="col">Team</th>{#if mayEdit}<th class="sessions__actions" scope="col"><span class="sr-only">Actions</span></th>{/if}</tr></thead>
        <tbody>
          {#each rows as row (row.session.id)}
            {@const mark = row.session.id === editingId ? 'Editing' : row.session.id === updated ? 'Just updated' : row.session.id === fresh ? 'Just added' : ''}
            <tr data-session-id={row.session.id} class:sessions__fresh={Boolean(mark)}>
              <td>{row.when}{#if mark}<span class="sessions__new">{mark}</span>{/if}{#if row.sequence}<span class="muted small sessions__order">{row.sequence}</span>{/if}</td>
              <td>{row.title || '-'}</td>
              <td class="sessions__period">{row.period || '-'}</td>
              <td><span class="chip" data-kind={row.stage === 'Live' ? 'live' : row.stage === 'Upcoming' ? 'upcoming' : undefined}>{row.stage}</span></td>
              <td>{sessionTeamWords(assignments, users, row.session)}</td>
              {#if mayEdit}<td class="sessions__actions"><button class="btn btn--with-icon" type="button" aria-label="Edit session {row.when}" disabled={busy} onclick={() => void openEdit(row.session)}><Icon name="pencil" />Edit</button></td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

{#if leaving}
  <ConfirmDialog title="Leave without saving?" lead="You have changes that are not saved." points={['Leaving now discards them.']}
    confirmLabel="Leave without saving" cancelLabel="Keep editing" onConfirm={() => answer(true)} onCancel={() => answer(false)} />
{/if}
{#if confirming}
  <ConfirmDialog title="Change an ended session?" lead="Its date and time become {sessionLabel({ date, startTime })}." points={confirming}
    confirmLabel="Save changes" cancelLabel="Keep editing" onConfirm={() => void write()} onCancel={() => { confirming = null; }} />
{/if}

<style>
  /* Prompt 46: a period such as FY27-Q2 never breaks at its hyphen. */
  .sessions__period {
    white-space: nowrap;
  }

  .sessions__fresh td {
    background: var(--adm-green-wash);
  }

  .sessions__new {
    margin-inline-start: 0.5rem;
    font-weight: var(--fw-semibold);
  }

  .btn--with-icon {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .part {
    display: grid;
    gap: 0.9rem;
  }

  .part__head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  h3,
  h4 {
    margin: 0;
  }

  .plan {
    display: grid;
    gap: 0.75rem;
    padding: 1rem;
    border: 1px solid var(--adm-line);
    border-radius: 0.75rem;
  }

  .plan__fields {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.9rem;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 2.75rem;
  }

  .check input {
    width: 1.25rem;
    height: 1.25rem;
  }

  /* (Prompt 45, design page 5) The sessions in their own edge, the head row on the grey band, its words as written. */
  .sessions__scroll {
    overflow-x: auto;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
  }

  .sessions th {
    background: var(--adm-surface-2);
    color: var(--adm-ink);
    font-size: var(--adm-fs-label);
    font-weight: var(--fw-semibold);
    text-transform: none;
    letter-spacing: 0;
  }

  .sessions tbody tr:last-child td {
    border-bottom: 0;
  }

  .sessions td {
    vertical-align: middle;
  }

  .sessions {
    width: 100%;
    border-collapse: collapse;
  }

  .sessions th,
  .sessions td {
    padding: var(--adm-s3) var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
    text-align: left;
    vertical-align: top;
  }

  .sessions__order {
    display: block;
  }

  .sessions__actions {
    width: 1%;
    white-space: nowrap;
  }

  .sessions__actions button,
  .plan__to-team {
    min-height: 2.75rem;
  }

  .plan__team {
    margin: 0;
  }



  .error {
    color: var(--adm-bad-ink);
  }
</style>
