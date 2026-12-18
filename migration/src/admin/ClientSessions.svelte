<script lang="ts">
  import Select from './ui/Select.svelte';
  import DatePicker from './ui/DatePicker.svelte';
  import TimeSelect from './ui/TimeSelect.svelte';
  import Icon from './Icon.svelte';
  // The Sessions part of a client's page (Prompt 21, Phase 3; board 5): every session of the client with its date and time, title, period, label
  // (Upcoming, Live, In progress, Ended; Prompt 47) and team, upcoming first, then the newest; and New session (the date, the start time, a
  // title when the client has another session that day, and whether the client's team runs it). Rules in lib/admin/session-plan.js; the write is the data layer's planSession(), which takes
  // the next free id (-2, -3) when SharePoint refuses one. Only a person who may create clients and sessions (clients.manage) sees the form.
  // Prompt 49: each row has Edit, in the same form: the date, start time and title of an upcoming or ended session (an ended one's new date or time
  // is confirmed), the title only of one that runs; the id never changes (lib/admin/session-edit.js writes). One form is open at a time, and one with
  // changes asks before it is left. An archived client's sessions are not edited.
  // Prompt 52, Phase 4 (design pages 17 and 18): the list is the design's card of rows (Date & time on two lines, View activities, and Edit as a
  // column of its own, the owner's answer 6), and Add and Edit session are its drawer (admin/ui/Drawer.svelte), with the end time (optional,
  // after the start), the period the date falls in, and the team.
  // Prompt 56, Phase 2 (the 11 Dec design, page 18): View activities and Edit share one column, headed Actions; Edit is the word alone.
  // Prompt 68 (the owner, 16 Dec 2026): the date from today (the browser's day) to two years ahead, on today a start from the current quarter
  // hour (lib/admin/plan-limits.js), and no second session at the same date and time; checked again with the clock of the moment Save is pressed.
  // An Ended session keeps its freedom to correct its date; a planned one that was never run is Not held, and Edit moves it to a later day. (Prompt 71) A Left open one, started on an earlier day and never ended, keeps its date: Edit changes its title only.
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { can } from '../lib/access/can.js';
  import { sessionTeamWords } from '../lib/access/team.js';
  import { dayWords, sessionLabel, sessionTitle } from '../lib/access/people.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import { localDate } from '../lib/admin/admin-today.js';
  import { earliestDate, earliestTime, latestDate } from '../lib/admin/plan-limits.js';
  import { zoneShort } from '../lib/admin/today-day.js';
  import { editProblems, editableFields, needsConfirm, periodChange, periodOf, planProblems, planSessionFor, sessionRows, stageOf } from '../lib/admin/session-plan.js';
  import { saveSessionEdit, sessionChanges } from '../lib/admin/session-edit.js';
  import { mayLeave, setLeaveGuard } from '../lib/admin/unsaved.js';
  import { nextFreeDate, pageStorage, prefsKeyOf, recall, remember } from '../lib/admin/admin-defaults.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import Drawer from './ui/Drawer.svelte';

  let { open = $bindable(false), client, access = null, sessions, joined = null, users, assignments, fiscalStartMonth, onPlanned, onSaved, onStale, onEditing, onReveal, onToast, onActivities }: {
    client: { id: string; name: string; slug?: string; status?: string };
    access?: any;
    /** The client's sessions. */
    sessions: any[];
    /** (Prompt 72) How many joined each of its live sessions, once read. */
    joined?: Record<string, number> | null;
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
    /** (Prompt 52, Phase 4) Opens the session's activities; absent for a person whose role does not reach Activities. */
    onActivities?: (sessionId: string) => void;
  } = $props();
  /** (Prompt 33) The session just added, marked in the list for this visit. */
  let fresh = $state<string | null>(null);
  let planForm = $state<HTMLFormElement>();
  let sessionsList = $state<HTMLTableElement>();
  /** (Prompt 49) The session being edited, the one just saved (marked for this visit), and what is being asked. */
  let editingId = $state<string | null>(null);
  let updated = $state<string | null>(null);
  let leaving = $state<((go: boolean) => void) | null>(null);
  let confirming = $state<string[] | null>(null);

  const mayPlan = $derived(!access || can(access, 'clients.manage', { clientId: client.id }));
  const rows = $derived(sessionRows(sessions, { clientId: client.id, fiscalStartMonth, counts: joined }));
  const archived = $derived(client.status === 'archived');
  const mayEdit = $derived(mayPlan && !archived);
  const editing = $derived(editingId ? sessions.find((each) => each.id === editingId) ?? null : null);
  const stage = $derived(editing ? stageOf(editing) : '');
  const editable = $derived(editing ? editableFields(stage) : ['date', 'startTime', 'title']);
  const formOpen = $derived(open || Boolean(editing));

  let date = $state(localDate());
  let startTime = $state('');
  let endTime = $state('');
  let title = $state('');
  let clientTeam = $state(true);
  let submitted = $state(false);
  let busy = $state(false);
  let formError = $state('');
  /** The form as it was opened: Save, and the question before leaving, go by what differs from it. */
  let initial = $state({ date: '', startTime: '', endTime: '', title: '', clientTeam: true });
  /** (Prompt 68) The clock the form is checked against: read when it opens, and again when it is saved. */
  let clock = $state(new Date());
  /** The start time was cleared because a new date refuses it: its words show before Save. */
  let cleared = $state(false);
  const limited = $derived(stage !== 'Ended');
  const problems = $derived(editing
    ? editProblems({ date, startTime, endTime, title }, { sessions, session: editing, clientId: client.id, now: clock, stage })
    : planProblems({ date, startTime, endTime, title }, { sessions, clientId: client.id, now: clock }));
  /** The first start time the list offers on `day`: from the current quarter hour on today, else any. */
  const fromTime = (day: string) => (limited && day === earliestDate(clock) ? earliestTime(day, clock) : '');
  const zone = zoneShort();
  const dirty = $derived(formOpen && (date !== initial.date || startTime !== initial.startTime || endTime !== initial.endTime || title.trim() !== initial.title || clientTeam !== initial.clientTeam));
  /** The team Add session offers: the client's team as the Team column counts it. */
  const clientTeamWords = $derived(sessionTeamWords(assignments, users, { id: '', clientId: client.id }));
  const period = $derived(periodOf(date, fiscalStartMonth));
  $effect(() => { onEditing?.(Boolean(editing)); return () => onEditing?.(false); });

  onMount(() => setLeaveGuard(() => {
    if (!dirty) return true;
    onReveal?.();
    return new Promise<boolean>((resolve) => { leaving = resolve; });
  }, () => dirty));
  const answer = (go: boolean) => { const done = leaving; leaving = null; done?.(go); };

  function reset(values: { date: string; startTime: string; endTime: string; title: string }) {
    ({ date, startTime, endTime, title } = values);
    clientTeam = true;
    initial = { ...values, clientTeam: true };
    clock = new Date();
    cleared = false;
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
    reset({ date: nextFreeDate(sessions, client.id, localDate()), startTime: String(recall(pageStorage(), prefsKey, 'startTime')), endTime: '', title: '' });
  }

  async function openEdit(session: any) {
    if (editingId !== session.id) {
      if (dirty && !(await mayLeave())) return;
      open = false;
      editingId = session.id;
      reset({ date: session.date ?? '', startTime: session.startTime ?? '', endTime: session.endTime ?? '', title: sessionTitle(session) });
    }
  }

  /** Back to the row's Edit button (by its mark: View activities comes before it in the row), brought into sight if the row has left the screen. */
  async function toRow(id: string) {
    await tick();
    const button = sessionsList?.querySelector<HTMLButtonElement>(`tr[data-session-id="${CSS.escape(id)}"] button[data-edit-session]`);
    button?.scrollIntoView({ block: 'nearest' });
    button?.focus({ preventScroll: true });
  }

  /** Cancel, the drawer's Close and Escape: a changed form asks first (Prompt 52, Phase 8: the drawer is modal, so this is where it is left). */
  async function cancel(): Promise<boolean> {
    if (dirty && !(await mayLeave())) return false;
    const id = editingId;
    open = false;
    editingId = null;
    if (id) void toRow(id);
    return true;
  }

  async function toTeam() {
    if (!(await cancel())) return;
    const heading = document.getElementById('team-heading');
    heading?.scrollIntoView({ block: 'start' });
    focusHeading(heading);
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (busy || !editing) return;
    if (Object.keys(sessionChanges({ session: editing, form: { date, startTime, endTime, title }, sessions, fiscalStartMonth })).length === 0) return;
    clock = new Date();
    submitted = true;
    const first = problems.date ?? problems.startTime ?? problems.endTime ?? problems.title;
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
      const { renumbered } = await saveSessionEdit(dataService, { session, stage, form: { date, startTime, endTime, title }, sessions, fiscalStartMonth });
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
    clock = new Date();
    submitted = true;
    const first = problems.date ?? problems.startTime ?? problems.endTime ?? problems.title;
    if (first) { formError = first; return; }
    busy = true;
    formError = '';
    try {
      const fields = planSessionFor(dataService, client, { date, startTime, endTime, title }, { sessions, fiscalStartMonth });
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
    <div class="part__words">
      <h3 id="sessions-heading">Sessions</h3>
      <p class="part__intro">Plan and review this client’s visits.</p>
    </div>
    {#if mayPlan}<button class="btn btn--primary btn--with-icon" type="button" onclick={() => void openForm()} disabled={busy || open}><Icon name="plus" /> Add session</button>{/if}
  </div>
  {#if !mayPlan}<p class="muted small part__note">Sessions are planned by an Admin. A Producer starts them on Today.</p>{/if}
  {#if mayPlan && archived}<p class="muted small part__note">Restore the client to edit its sessions.</p>{/if}

  {#if rows.length === 0}
    <div class="adm-empty"><Icon name="calendar-check" /><p>No sessions yet. {mayPlan ? `Add the first one for ${client.name}.` : 'An Admin adds them.'}</p>{#if mayPlan && !open}<button class="btn btn--with-icon" type="button" onclick={() => void openForm()}><Icon name="plus" />Add session</button>{/if}</div>
  {:else}
    <div class="sessions__scroll">
      <table bind:this={sessionsList} class="sessions" data-testid="client-sessions">
        <caption class="sr-only">Sessions of {client.name}</caption>
        <thead><tr><th scope="col">Date &amp; time</th><th scope="col">Title</th><th scope="col">Period</th><th scope="col">Status</th><th scope="col">Team</th>{#if onActivities || mayEdit}<th scope="col">Actions</th>{/if}</tr></thead>
        <tbody>
          {#each rows as row (row.session.id)}
            {@const mark = row.session.id === editingId ? 'Editing' : row.session.id === updated ? 'Just updated' : row.session.id === fresh ? 'Just added' : ''}
            <tr data-session-id={row.session.id} class:sessions__fresh={Boolean(mark)}>
              <td><span class="sessions__day">{row.day || row.when}</span>{#if row.time}<span class="sessions__time">{row.time}</span>{/if}{#if mark}<span class="sessions__new">{mark}</span>{/if}{#if row.sequence}<span class="muted small sessions__order">{row.sequence}</span>{/if}</td>
              <td>{row.title || '—'}</td>
              <td class="sessions__period">{row.period || '—'}</td>
              <td><span class="chip" data-kind={({ Live: 'live', Upcoming: 'upcoming', Ended: 'ended', 'Not held': 'ended', 'Left open': 'warning' } as Record<string, string>)[row.stage]}>{row.stageWords}</span></td>
              <td>{sessionTeamWords(assignments, users, row.session)}</td>
              <!-- (Prompt 56, design page 18: one Actions cell, View activities then Edit, the word alone.) -->
              {#if onActivities || mayEdit}<td><div class="sessions__actions">
                {#if onActivities}<button class="btn btn--with-icon" type="button" aria-label="View activities of {row.when}" onclick={() => onActivities(row.session.id)}>View activities<Icon name="arrow-right" size={16} /></button>{/if}
                {#if mayEdit}<button class="btn" type="button" aria-label="Edit session {row.when}" data-edit-session disabled={busy} onclick={() => void openEdit(row.session)}>Edit</button>{/if}
              </div></td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</section>

{#if formOpen}
  <Drawer eyebrow="{client.name} / Sessions &amp; team" title={editing ? 'Edit session' : 'Add session'} busy={busy} testid="session-drawer"
    lead={editing ? 'Change when this visit happens and what it is called.' : 'Plan a client visit and confirm which team will run it.'} onClose={() => void cancel()}>
    <form bind:this={planForm} id="plan-form" class="editor-form drawer-form plan" onsubmit={editing ? save : plan} novalidate aria-labelledby="plan-heading">
      <h3 id="plan-heading" class="sr-only">{editing ? `Edit session for ${client.name}` : `Add a session to ${client.name}`}</h3>
      <div class="field"><label class="field__label" for="plan-title">Session title</label>
        <input id="plan-title" class="input" bind:value={title} maxlength={255} disabled={busy} placeholder="e.g. Client workshop" aria-invalid={submitted && Boolean(problems.title)} aria-describedby="plan-title-help" />
        <span id="plan-title-help" class="small" class:muted={!(submitted && problems.title)} class:error={submitted && Boolean(problems.title)}>{submitted && problems.title ? problems.title : `Optional. Without a title, Today calls it ${client.name} session.`}</span>
      </div>
      {#if !editable.includes('date')}
        <p class="muted small" id="plan-fixed">The session is running, so its date and time are fixed.</p>
        <div class="plan__pair">
          <div class="field"><span class="field__label">Visit date</span><span class="plan__value" data-testid="fixed-date">{dayWords(date) || '—'}</span></div>
          <div class="field"><span class="field__label">Start time</span><span class="plan__value" data-testid="fixed-time">{startTime || '—'}</span></div>
        </div>
        <div class="field"><span class="field__label">End time</span><span class="plan__value" data-testid="fixed-end">{endTime || '—'}</span></div>
      {:else}
        <div class="plan__pair">
          <div class="field"><label class="field__label" for="plan-date">Visit date <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
            <DatePicker id="plan-date" bind:value={date} min={limited ? earliestDate(clock) : ''} max={limited ? latestDate(clock) : ''} disabled={busy} invalid={submitted && Boolean(problems.date)} describedby={submitted && problems.date ? 'plan-date-problem' : zone ? 'plan-zone' : undefined}
              onchange={(day) => { if (startTime && startTime < fromTime(day)) { startTime = ''; cleared = true; } }} />
            {#if submitted && problems.date}<span id="plan-date-problem" class="error small">{problems.date}</span>{:else if zone}<span id="plan-zone" class="muted small">Dates and times are in your time zone ({zone}).</span>{/if}
          </div>
          <div class="field"><label class="field__label" for="plan-time">Start time <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
            <TimeSelect id="plan-time" bind:value={startTime} notBefore={fromTime(date)} disabled={busy} required invalid={(submitted || cleared) && Boolean(problems.startTime)} describedby={(submitted || cleared) && problems.startTime ? 'plan-time-problem' : undefined} />
            {#if (submitted || cleared) && problems.startTime}<span id="plan-time-problem" class="error small">{problems.startTime}</span>{/if}
          </div>
        </div>
        <div class="plan__pair">
          <div class="field"><label class="field__label" for="plan-end">End time</label>
            <TimeSelect id="plan-end" bind:value={endTime} after={startTime} none="No end time" disabled={busy} invalid={submitted && Boolean(problems.endTime)} describedby={submitted && problems.endTime ? 'plan-end-problem' : 'plan-end-help'} />
            {#if submitted && problems.endTime}<span id="plan-end-problem" class="error small">{problems.endTime}</span>{:else}<span id="plan-end-help" class="muted small">Optional. Today shows the time range.</span>{/if}
          </div>
          <div class="field"><span class="field__label">Period</span><span class="plan__value" data-testid="plan-period">{period || '—'}</span><span class="muted small">From the visit date.</span></div>
        </div>
      {/if}
      {#if editing}
        <div class="field"><span class="field__label">Team</span><span class="plan__value">{sessionTeamWords(assignments, users, editing)}</span>
          <button class="link plan__to-team" type="button" onclick={() => void toTeam()}>Change the team in Team access</button></div>
      {:else}
        <div class="field"><label class="field__label" for="plan-team">Assigned team</label>
          <Select id="plan-team" value={clientTeam ? 'client' : 'own'} options={[{ value: 'client', label: clientTeamWords === 'No team yet' ? 'Client team (nobody yet)' : clientTeamWords }, { value: 'own', label: 'Choose people once it is added' }]}
            onchange={(value) => { clientTeam = value === 'client'; }} disabled={busy} describedby="plan-team-help" />
          <span id="plan-team-help" class="muted small">{clientTeam ? 'Everyone on the client\'s team can work on this session.' : 'Once it is planned, choose who works on this session in Team access.'}</span>
        </div>
      {/if}
      <p class="muted small">A Producer starts the session from Today when the visit begins.</p>
      {#if formError}<p class="error" role="alert">{formError}</p>{/if}
    </form>
    {#snippet footer()}
      <button class="btn" type="button" onclick={() => void cancel()} disabled={busy}>Cancel</button>
      {#if editing}
        <button class="btn btn--primary" type="submit" form="plan-form" disabled={busy || !dirty} data-testid="save-session">{busy ? 'Saving...' : 'Save changes'}</button>
      {:else}
        <button class="btn btn--primary" type="submit" form="plan-form" disabled={busy} data-testid="create-session">{busy ? 'Adding...' : 'Add session'}</button>
      {/if}
    {/snippet}
  </Drawer>
{/if}

{#if leaving}
  <ConfirmDialog title="Leave without saving?" lead="You have changes that are not saved." points={['Leaving now discards them.']}
    confirmLabel="Leave without saving" cancelLabel="Keep editing" onConfirm={() => answer(true)} onCancel={() => answer(false)} />
{/if}
{#if confirming}
  <ConfirmDialog title="Change an ended session?" lead="Its date and time become {sessionLabel({ date, startTime })}." points={confirming}
    confirmLabel="Save changes" cancelLabel="Keep editing" onConfirm={() => void write()} onCancel={() => { confirming = null; }} />
{/if}

<style>
  /* (Prompt 52, Phase 4; design page 17) A card: the head with its words and the action at the right, then the rows to the card's edges, their
     head row on the grey band in small capitals. The card's own frame is ClientWorkspace.svelte's .part rule. */
  .part {
    display: grid;
    padding: 0;
    overflow: hidden;
  }

  .part__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s5) var(--adm-s5) var(--adm-s4);
  }

  .part__words {
    display: grid;
    gap: 0.25rem;
  }

  .part__words h3 {
    margin: 0;
    font-size: var(--adm-fs-h2);
    font-weight: var(--fw-semibold);
  }

  .part__intro,
  .part__note {
    margin: 0;
    color: var(--adm-text-2);
  }

  .part__note {
    padding: 0 var(--adm-s5) var(--adm-s4);
  }

  .part > .adm-empty {
    margin: 0 var(--adm-s5) var(--adm-s5);
  }

  .btn--with-icon {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .sessions__scroll {
  /* (Its own containing block, so a hidden header word stays inside the scrolled box and never widens the page.) */
  position: relative;
  overflow-x: auto;
  }

  .sessions {
    width: 100%;
    border-collapse: collapse;
  }

  .sessions th,
  .sessions td {
    padding: var(--adm-s3) var(--adm-s5);
    border-top: 1px solid var(--adm-line);
    text-align: left;
    vertical-align: middle;
  }

  .sessions th {
    background: var(--adm-surface-2);
    color: var(--adm-text-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    white-space: nowrap;
  }

  .sessions td {
    height: 3.75rem;
  }

  .sessions__day,
  .sessions__time,
  .sessions__order {
    display: block;
  }

  .sessions__time {
    color: var(--adm-text-2);
    font-size: var(--adm-fs-small);
  }

  /* Prompt 46: a period such as FY27-Q2 never breaks at its hyphen. */
  .sessions__period {
    white-space: nowrap;
  }

  .sessions__fresh td {
    background: var(--adm-primary-wash);
  }

  .sessions__new {
    display: inline-block;
    margin-top: 0.15rem;
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .sessions__actions {
    display: flex;
    gap: var(--adm-s2);
    white-space: nowrap;
  }

  /* The drawer's form: two fields a row where the design pairs them, a value that cannot be typed in on the grey field. */
  .plan {
    display: grid;
    gap: var(--adm-s4);
  }

  .plan__pair {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--adm-s3);
  }

  .plan__value {
    display: flex;
    align-items: center;
    min-height: 2.75rem;
    padding: 0 0.8rem;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
  }

  .plan__to-team {
    justify-self: start;
    margin-top: 0.25rem;
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-primary);
    font: inherit;
    font-weight: var(--fw-semibold);
    text-decoration: underline;
    cursor: pointer;
  }

  .plan p {
    margin: 0;
  }

  .error {
    color: var(--adm-bad-ink);
  }
</style>
