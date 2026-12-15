<script lang="ts">
  import Select from './ui/Select.svelte';
  import { onMount, untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { answersToQuestions, confirmSampleClient, orphanNote } from '../lib/admin/adminData.js';
  import { checkDeleteRefusal } from '../lib/admin/admin-content.js';
  import {
    TEMPLATE, deleteActivityLead, orderChanges, orderSummary, ownedActivities, ownedCheck, pickSession, place, savedOrderWords, sessionChoices, templateSavedWords,
  } from '../lib/admin/activities-view.js';
  import { addCheckActivity, addSessionActivity, copyTemplateToSession, saveSessionAsTemplate } from '../lib/admin/session-activities.js';
  import { CHECK_TITLE } from '../lib/participant/confidence-check.js';
  import { readQueries, reachOf } from '../lib/access/scope.js';
  import ActivityFormDialog from './ActivityFormDialog.svelte';
  import ActivityPreview from './ActivityPreview.svelte';
  import { effectiveSlug } from '../lib/admin/admin-clients.js';
  import ContentQuestions from './ContentQuestions.svelte';
  import SampleNotice from './SampleNotice.svelte';
  import CopyActivitiesDialog from './CopyActivitiesDialog.svelte';
  import ReorderActivities from './ReorderActivities.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import Icon from './Icon.svelte';
  import MoreMenu from './MoreMenu.svelte';

  type Client = { id: string; name: string; status?: string; theme?: unknown; themeVersion?: number | null; logoUrl?: string | null };
  type Section = { id: string; title: string; enabled: boolean; order?: number; questionIds?: string[]; clientId?: string | null; sessionId?: string | null; description?: string | null; kind?: string | null };
  type Session = { id: string; clientId?: string; date?: string; startTime?: string; status?: string };

  // Content's Activities view (Phase 18), for one session (Prompt 52, Phase 5; design pages 21 to 31). The picker in the head chooses whose
  // activities are shown: one of the client's sessions (each owns its activities, Phase 3) or the client's template, which a new session copies.
  // Under it, the choice's confidence check (on, or the amber card that adds one); then the Activity order card on the left (the activities in
  // order, each with its place, its question count, its description and Live, and Reorder) and the selected activity on the right (Preview,
  // Edit activity, Delete activity, its Live switch, and its questions, ContentQuestions.svelte). Add and Edit activity are a drawer, Reorder a
  // dialog that saves once, Delete a dialog; Save to client template writes the session's activities as the template, after a dialog. Every
  // write goes through the data layer, and to the choice's own rows only. Content makes this view afresh for each client and keeps it while
  // another view shows (`shown` false).
  let { clients = $bindable(), sections = $bindable(), client, busy = $bindable(false), shown, look, onEditBrand, onToast, adminName = '', access = null,
    sessions = [], sessionRequest = null, onSession = () => {}, liveSessionId = null }: {
    /** The signed-in person's access (Phase 4): the activities are read for the places it holds. */
    access?: any;
    /** Every client, read by Content (the copy dialog lists them; a confirmed sample is written back). */
    clients: Client[];
    /** Every activity, read by Content. */
    sections: Section[];
    client: Client;
    /** Something is being changed here: Content holds its client picker while it is. */
    busy?: boolean;
    /** This view is the one showing. */
    shown: boolean;
    /** The client's look in a word ("Standard", "Custom"), for the line that leads to the Brand view. */
    look: string;
    onEditBrand: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    adminName?: string;
    /** (Prompt 52, Phase 5) The client's sessions, for the picker. */
    sessions?: Session[];
    /** The session the address names ('template' for the client's template), or null. */
    sessionRequest?: string | null;
    onSession?: (id: string) => void;
    /** The session AppSettings names live. */
    liveSessionId?: string | null;
  } = $props();

  const clientId = untrack(() => client.id);
  const settings = $derived({ activeSessionId: liveSessionId });
  const choices = $derived(sessionChoices(sessions, { clientId, settings }));
  const askedOf = (request: string | null) => (request === 'template' ? TEMPLATE : request);
  let sessionId = $state(untrack(() => pickSession(choices, { asked: askedOf(sessionRequest) })));
  let selectedId = $state(untrack(() => ownedActivities(sections, clientId, sessionId)[0]?.id ?? ''));
  let working = $state('');
  let pendingIds = $state<string[]>([]);
  let preview = $state<{ section: Section; client: Client | null } | null>(null);
  let form = $state<{ mode: 'add' } | { mode: 'edit'; section: Section } | null>(null);
  let copyOpen = $state(false);
  let reordering = $state(false);
  let deleting = $state<{ section: Section; questions: number; warning: string } | null>(null);
  let saving = $state<'ask' | 'saving' | null>(null);

  const inSession = $derived(sessionId !== TEMPLATE);
  const choice = $derived(choices.find((entry) => entry.value === sessionId) ?? null);
  const owned = $derived(ownedActivities(sections, clientId, sessionId) as Section[]);
  const check = $derived(ownedCheck(sections, clientId, sessionId) as Section | null);
  const selected = $derived(owned.find((section) => section.id === selectedId) ?? (check && check.id === selectedId ? check : null));
  const selectedPlace = $derived(owned.findIndex((section) => section.id === selectedId) + 1);
  const archived = $derived(client.status === 'archived');
  const ended = $derived(choice?.stage === 'Ended');
  const sessionLive = $derived(choice?.stage === 'Live');
  /** The client's template: a session that owns no activity (planned before it had one, or before version 10) may take a copy of it. */
  const template = $derived(inSession ? ownedActivities(sections, clientId, TEMPLATE) : []);

  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;
  const questionCount = (section: Section) => section.questionIds?.length ?? 0;

  // The address names another session (a session's View activities, while this view is kept): show it.
  $effect(() => {
    const asked = askedOf(sessionRequest);
    if (asked !== null && asked !== untrack(() => sessionId) && untrack(() => choices).some((entry) => entry.value === asked)) untrack(() => choose(asked, false));
  });

  onMount(() => {
    let active = true;
    let polling = false;
    // The live switches follow what another admin does: one read of the activities every 15 s while
    // this view is on show, and not while something is being changed here.
    const timer = window.setInterval(() => {
      if (document.hidden || !shown || polling || busy || pendingIds.length > 0 || form || copyOpen || preview || reordering || deleting || saving) return;
      polling = true;
      void readSections().then((next) => { if (active && !busy && pendingIds.length === 0) adopt(next); }).catch(() => {}).finally(() => { polling = false; });
    }, 15_000);
    return () => { active = false; window.clearInterval(timer); };
  });

  async function readSections(): Promise<Section[]> {
    // (Phase 4: a role that holds some clients reads their activities only; a global role reads the one plain list, as always.)
    const queries = access ? readQueries(reachOf(access), 'sections') : [{ list: 'sections' }];
    return (await dataService.readLists(queries) as unknown as Section[][]).flat();
  }

  /** Takes a fresh list of activities; the selection stays unless that activity is gone. */
  function adopt(next: Section[]) {
    sections = next;
    if (!next.some((section) => section.id === selectedId)) selectedId = owned[0]?.id ?? '';
  }

  /** Another choice in the picker: its activities, read again (a session planned since this view opened has rows Content did not read). */
  function choose(id: string, write = true) {
    if (busy) return;
    sessionId = id;
    selectedId = owned[0]?.id ?? '';
    if (write) onSession(id === TEMPLATE ? 'template' : id);
    void readSections().then((next) => { if (sessionId === id) { sections = next; if (!owned.some((section) => section.id === selectedId)) selectedId = owned[0]?.id ?? ''; } }).catch(() => {});
  }

  /** "Mark as confirmed" on a sample client (Phase 9b, SAM-2): who and when are stored in its ThemeJson; the client is read again to show it. */
  async function confirmSample() {
    if (busy) return;
    const target = client;
    busy = true;
    try {
      await confirmSampleClient(target.id, adminName);
      const [fresh] = await dataService.readLists([{ list: 'clients', where: { id: target.id } }]) as unknown as [Client[]];
      if (fresh[0]) clients = clients.map((entry) => (entry.id === target.id ? fresh[0] : entry));
      onToast(`${target.name}: sample content confirmed`, 'success');
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not record the confirmation.', 'error');
    } finally {
      busy = false;
    }
  }

  async function setEnabled(section: Section, event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const enabled = input.checked;
    if (enabled && !questionCount(section)) {
      if (!window.confirm(`"${section.title}" has no questions. Enable it anyway?`)) {
        input.checked = false;
        return;
      }
    }
    pendingIds = [...pendingIds, section.id];
    sections = sections.map((item) => item.id === section.id ? { ...item, enabled } : item);
    try {
      await dataService.updateSection(section.id, { enabled });
      onToast(`${section.title} is ${enabled ? 'live' : 'off'}`, 'success');
    } catch (cause) {
      sections = sections.map((item) => item.id === section.id ? { ...item, enabled: !enabled } : item);
      onToast(cause instanceof Error ? cause.message : 'Could not update this activity.', 'error');
    } finally {
      pendingIds = pendingIds.filter((id) => id !== section.id);
    }
  }

  // ---- Add, rename, describe -------------------------------------------------------------------------

  async function saveForm(title: string, description: string) {
    if (!form || busy) return;
    busy = true;
    try {
      if (form.mode === 'add') {
        const fields = { title, enabled: false, industryTags: [], questionIds: [], ...(description ? { description } : {}) };
        // (A session's activity is that session's alone, and the session lists it; the template's goes to sessions planned from now on.)
        const created = (inSession
          ? await addSessionActivity(dataService, sessionId, fields)
          : await dataService.createSection({ ...fields, order: Math.max(0, ...owned.map((section) => Number(section.order) || 0)) + 1, clientId })) as Section;
        sections = [...sections, created];
        selectedId = created.id;
        onToast(`Added "${created.title}". It is not live yet.`, 'success');
      } else {
        const target = form.section;
        const changes: Record<string, string> = {};
        if (title !== target.title) changes.title = title;
        if (description !== (target.description ?? '')) changes.description = description;
        if (Object.keys(changes).length) {
          await dataService.updateSection(target.id, changes);
          sections = sections.map((item) => item.id === target.id ? { ...item, ...changes } : item);
        }
        onToast('Saved', 'success');
      }
      form = null;
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not save this activity.', 'error');
    } finally {
      busy = false;
    }
  }

  // ---- The confidence check (Phase 20) ----------------------------------------------------------------

  /** Makes the choice's check (lib/admin/session-activities.js addCheckActivity): a session's is listed and asked by that session alone. */
  async function addCheck() {
    if (busy || check) return;
    busy = true;
    working = 'Adding the confidence check...';
    try {
      const made = await addCheckActivity(dataService, { clientId, sessionId }) as Section;
      sections = [...sections, made];
      selectedId = made.id;
      onToast(inSession ? 'Added the confidence check to this session.' : 'Added the confidence check. Sessions planned from now on ask it.', 'success');
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not add the confidence check.', 'error');
    } finally {
      working = '';
      busy = false;
    }
  }

  /** Deletes the choice's check, unless an open session asks it (the template's: any of the client's; a session's: that one). */
  async function removeCheck(section: Section) {
    if (busy) return;
    busy = true;
    working = 'Checking the confidence check...';
    try {
      // (Every session of the client: since Prompt 21, Phase 3 it may have several open, and any one that asks the check refuses.)
      const [own] = await dataService.readLists([{ list: 'sessions', where: { clientId } }]) as unknown as [Session[]];
      const refusal = checkDeleteRefusal((inSession ? own.filter((entry) => entry.id === sessionId) : own) as never);
      if (refusal) { onToast(refusal, 'error'); return; }
      busy = false;
      working = '';
      await askDelete(section);
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete the confidence check.', 'error');
    } finally {
      working = '';
      busy = false;
    }
  }

  // ---- Duplicate, delete, reorder ---------------------------------------------------------------------

  async function duplicate(section: Section) {
    if (busy) return;
    busy = true;
    working = `Duplicating "${section.title}"...`;
    try {
      const result = await dataService.duplicateActivity(section.id) as unknown as { copied: { section: Section }[]; failed: { error: Error }[] };
      adopt(await readSections());
      if (result.copied[0]) {
        selectedId = result.copied[0].section.id;
        onToast(`Duplicated as "${result.copied[0].section.title}". It is not live yet.`, 'success');
      } else {
        onToast(result.failed[0]?.error.message ?? 'Could not duplicate this activity.', 'error');
      }
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not duplicate this activity.', 'error');
    } finally {
      working = '';
      busy = false;
    }
  }

  /** Delete activity: what answers it holds is read first, then the dialog asks (design page 28). */
  async function askDelete(section: Section) {
    if (busy) return;
    busy = true;
    working = `Checking "${section.title}"...`;
    try {
      const answers = await answersToQuestions(section, section.questionIds ?? []);
      deleting = { section, questions: questionCount(section), warning: orphanNote(answers).trim() };
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete this activity.', 'error');
    } finally {
      working = '';
      busy = false;
    }
  }

  async function remove(section: Section) {
    if (busy) return;
    busy = true;
    try {
      const result = await dataService.deleteActivity(section.id) as { leftovers: unknown[] };
      sections = sections.filter((item) => item.id !== section.id);
      if (selectedId === section.id) selectedId = owned[0]?.id ?? '';
      deleting = null;
      onToast(result.leftovers.length ? `"${section.title}" is deleted; ${plural(result.leftovers.length, 'record', 'records')} could not be removed and are harmless.` : `"${section.title}" is deleted`, 'success');
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete this activity.', 'error');
    } finally {
      busy = false;
    }
  }

  /** Save order, once: the activities whose place changed (lib/admin/activities-view.js orderChanges). */
  async function saveOrder(ids: string[]) {
    if (busy) return;
    const changes = orderChanges(owned, ids);
    const list = owned;
    busy = true;
    try {
      for (const change of changes) await dataService.updateSection(change.id, { order: change.order });
      sections = sections.map((item) => { const change = changes.find((entry) => entry.id === item.id); return change ? { ...item, order: change.order } : item; });
      reordering = false;
      onToast(savedOrderWords(list, ids), 'success');
    } catch (cause) {
      adopt(await readSections().catch(() => sections));
      onToast(cause instanceof Error ? cause.message : 'Could not change the order.', 'error');
    } finally {
      busy = false;
    }
  }

  /** Save to client template (the owner's decision 5): the session's activities become the client's template. */
  async function saveTemplate() {
    if (busy) return;
    busy = true;
    saving = 'saving';
    try {
      const result = await saveSessionAsTemplate(dataService, sessionId);
      saving = null;
      onToast(templateSavedWords(result, client.name), result.leftovers.length ? 'info' : 'success');
      adopt(await readSections());
    } catch (cause) {
      saving = 'ask';
      onToast(cause instanceof Error ? cause.message : 'Could not save the template.', 'error');
    } finally {
      busy = false;
    }
  }

  /** Copy the client template into a session that owns no activity (lib/admin/session-activities.js copyTemplateToSession). */
  async function copyTemplate() {
    if (busy) return;
    busy = true;
    working = 'Copying the client template...';
    try {
      const result = await copyTemplateToSession(dataService, sessionId);
      adopt(await readSections());
      selectedId = owned[0]?.id ?? '';
      onToast(result.skipped ? 'This session already has activities of its own.' : `Copied ${plural(result.copied.activities, 'activity', 'activities')} of the client template into this session.`, result.skipped ? 'info' : 'success');
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not copy the client template.', 'error');
    } finally {
      working = '';
      busy = false;
    }
  }

  /** A copy finished (or part of one did): read the activities again and open the first one it made. */
  function copied(ids: string[]) {
    void readSections().then((next) => {
      adopt(next);
      const first = owned.find((section) => ids.includes(section.id));
      if (first) selectedId = first.id;
    }).catch(() => {});
  }
</script>

<div class="acts__head">
  <div class="acts__words">
    <h2 id="activities-heading">Activities</h2>
    <p class="muted">{inSession ? 'Manage what guests see and answer during this session.' : `The activities each new session of ${client.name} starts with.`}</p>
  </div>
  <div class="acts__tools">
    <div class="acts__pick">
      <label class="acts__label" for="acts-session">Session</label>
      <Select id="acts-session" size={36} wide={false} value={sessionId} options={choices} onchange={(value) => choose(value)} disabled={busy} testid="activities-session" />
    </div>
    <!-- (Prompt 63, A1; the 15 Dec design, pages 22, 23 and 28: Copy is in the header beside the session, no longer in the bar under the cards.) -->
    <button class="btn" type="button" onclick={() => { copyOpen = true; }} disabled={archived || busy} title={archived ? 'Restore this client on Clients to add activities' : undefined} data-testid="copy-from-client">Copy from existing client</button>
    {#if owned.length > 0}
      <button class="btn btn--primary btn--with-icon" type="button" onclick={() => { form = { mode: 'add' }; }} disabled={archived || busy} title={archived ? 'Restore this client on Clients to add activities' : undefined}><Icon name="plus" />Add activity</button>
    {/if}
  </div>
</div>

{#if working}<p role="status" class="content-working">{working}</p>{/if}
<SampleNotice client={client as never} {busy} onConfirm={() => void confirmSample()} />

{#if check}
  <div class="acts__check" data-testid="content-check">
    <div><h3>Confidence check is on</h3><p>{inSession ? 'Guests answer before the first activity and after the last.' : 'Sessions planned from now on ask it before the first activity and after the last.'}</p></div>
    <div class="acts__check-tools">
      <button class="btn" type="button" aria-current={check.id === selectedId ? 'true' : undefined} onclick={() => { selectedId = check!.id; }}>Open its question</button>
      <MoreMenu label="More actions for the confidence check" items={[
        { label: 'Preview', icon: 'eye', onclick: () => { preview = { section: check!, client }; } },
        { label: 'Delete', icon: 'trash', danger: true, onclick: () => void removeCheck(check!), disabled: busy },
      ]} />
    </div>
  </div>
{:else}
  <!-- (Prompt 45, design page 8; Prompt 52, page 23) No check yet: the amber card, and its one button. -->
  <div class="acts__check acts__check--none" data-testid="content-check">
    <div><h3>No confidence check</h3><p>Ask the same question before and after the activities to measure the change.</p></div>
    <button class="btn btn--with-icon" type="button" onclick={() => void addCheck()} disabled={archived || busy || ended}><Icon name="plus" />Add confidence check</button>
  </div>
{/if}

<div class="acts__layout">
  <section class="acts__card acts__order" aria-labelledby="order-heading">
    <div class="acts__card-head">
      <div><h3 id="order-heading">Activity order</h3><p class="muted small" data-testid="order-summary">{orderSummary(owned)}</p></div>
      {#if owned.length > 1}<button class="btn" type="button" onclick={() => { reordering = true; }} disabled={busy}>Reorder</button>{/if}
    </div>
    {#if owned.length === 0}
      <div class="acts__empty">
        <h4>No activities yet</h4>
        <p class="muted">{inSession ? `Add your first activity for this session${template.length && !ended ? ', or copy the client template' : ''}.` : `Add the first activity of ${client.name}'s template, or copy some from another client.`}</p>
        <div class="acts__empty-tools">
          <button class="btn btn--primary btn--with-icon" type="button" onclick={() => { form = { mode: 'add' }; }} disabled={archived || busy}><Icon name="plus" />Add activity</button>
          {#if template.length && !ended}<button class="btn" type="button" onclick={() => void copyTemplate()} disabled={archived || busy} data-testid="copy-template">Copy the client template</button>{/if}
        </div>
      </div>
    {:else}
      <ul class="acts__rows" aria-labelledby="order-heading">
        {#each owned as section, at (section.id)}
          <li class="acts__row" class:acts__row--selected={section.id === selectedId} data-activity={section.id}>
            <button class="acts__select" type="button" aria-current={section.id === selectedId ? 'true' : undefined} onclick={() => { selectedId = section.id; }}>
              <span class="acts__place" aria-hidden="true">{place(at + 1)}</span>
              <span class="acts__words-row">
                <span class="acts__title">{section.title}</span>
                <span class="muted small">{plural(questionCount(section), 'question', 'questions')}</span>
                {#if section.description}<span class="muted small acts__about">{section.description}</span>{/if}
              </span>
              <span class="chip acts__state" data-on={section.enabled ? 'true' : 'false'}>{section.enabled ? 'Live' : 'Off'}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </section>

  <section class="acts__card acts__detail" aria-label="The selected activity">
    {#if selected}
      {@const isCheck = check?.id === selected.id}
      <div class="acts__detail-head">
        <div class="acts__detail-words">
          <p class="acts__eyebrow">{isCheck ? 'Confidence check' : `Activity ${place(selectedPlace)}`}</p>
          <h3 data-testid="questions-title">{isCheck ? CHECK_TITLE : selected.title}</h3>
        </div>
        <div class="acts__detail-tools">
          <button class="btn" type="button" aria-label={`Preview ${selected.title}`} onclick={() => { preview = { section: selected!, client }; }}>Preview</button>
          {#if !isCheck}
            <button class="btn" type="button" onclick={() => { form = { mode: 'edit', section: selected! }; }} disabled={busy}>Edit activity</button>
            <button class="btn btn--danger" type="button" onclick={() => void askDelete(selected!)} disabled={busy}>Delete activity</button>
            <MoreMenu label={`More actions for ${selected.title}`} items={[{ label: 'Duplicate', icon: 'copy', onclick: () => void duplicate(selected!), disabled: busy }]} />
          {/if}
        </div>
        {#if !isCheck}
          <label class="switch acts__live">
            <input type="checkbox" aria-label={`Set ${selected.title} live`} checked={selected.enabled === true} disabled={pendingIds.includes(selected.id)} onchange={(event) => void setEnabled(selected!, event)} />
            <span class="switch__track" aria-hidden="true"></span>
            <span class="switch__text">{selected.enabled ? 'Live' : 'Off'}</span>
            <span class="muted small">{selected.enabled ? 'Changes are visible to participants immediately.' : 'Participants do not see this activity.'}</span>
          </label>
        {/if}
      </div>
      {#key selected.id}
        <ContentQuestions section={selected} clientName={client.name} live={selected.enabled === true} clientSlug={effectiveSlug(dataService, client)} {onToast}
          onChanged={(changedId, questionIds) => { sections = sections.map((item) => item.id === changedId ? { ...item, questionIds } : item); }} />
      {/key}
    {:else}
      <div class="acts__empty">
        <h4>No questions yet</h4>
        <p class="muted">{owned.length ? 'Choose an activity to see and edit its questions.' : 'Create an activity before adding questions.'}</p>
      </div>
    {/if}
  </section>
</div>

<div class="acts__foot">
  <p class="content-look" data-testid="content-look">Participant look: {look} <button class="btn btn--with-icon content-look__edit" type="button" onclick={onEditBrand}>Open brand<Icon name="arrow-right" size={16} /></button></p>
  <div class="acts__foot-tools">
    {#if inSession}<button class="btn" type="button" onclick={() => { saving = 'ask'; }} disabled={busy || owned.length === 0} data-testid="save-template">Save to client template</button>{/if}
  </div>
</div>

{#if preview}
  <ActivityPreview section={preview.section} client={preview.client} onClose={() => { preview = null; }} onToast={onToast}
    onChange={() => { void readSections().then(adopt).catch(() => {}); }} />
{/if}
{#if form}
  <ActivityFormDialog
    mode={form.mode}
    title={form.mode === 'edit' ? form.section.title : ''}
    description={form.mode === 'edit' ? form.section.description ?? '' : ''}
    siblings={owned}
    ignoreId={form.mode === 'edit' ? form.section.id : null}
    clientName={client.name}
    forSession={inSession}
    live={form.mode === 'edit' && form.section.enabled === true}
    {busy}
    onSave={(title, description) => void saveForm(title, description)}
    onCancel={() => { form = null; }}
  />
{/if}
{#if reordering}
  <ReorderActivities activities={owned} owner={choice?.label ?? 'Client template'} live={sessionLive} {busy} onSave={(ids) => void saveOrder(ids)} onClose={() => { reordering = false; }} />
{/if}
{#if deleting}
  <ConfirmDialog title={deleting.section.id === check?.id ? 'Delete the confidence check?' : 'Delete this activity?'} lead={deleteActivityLead(deleting.section, { session: inSession })}
    points={deleting.warning ? [deleting.warning] : []} confirmLabel={deleting.section.id === check?.id ? 'Delete check' : 'Delete activity'} tone="danger" {busy}
    onConfirm={() => void remove(deleting!.section)} onCancel={() => { deleting = null; }}>
    <div class="acts__what"><strong>{deleting.section.title}</strong><span class="muted small">{plural(deleting.questions, 'question', 'questions')} in this activity</span></div>
  </ConfirmDialog>
{/if}
{#if saving}
  <ConfirmDialog title="Save these activities as the client template?" lead={`The client template is what each new session of ${client.name} starts with.`}
    points={[`It becomes this session's ${plural(owned.length, 'activity', 'activities')}${check ? ' and its confidence check' : ''}, with their questions and options, in this order.`, 'Sessions already planned keep their own activities.', 'This session does not change.']}
    confirmLabel="Save to client template" busy={saving === 'saving'} status={saving === 'saving' ? 'Saving the template...' : ''}
    onConfirm={() => void saveTemplate()} onCancel={() => { saving = null; }} />
{/if}
{#if copyOpen}
  <CopyActivitiesDialog target={client} {clients} {sections} {owned} {access} {liveSessionId} session={inSession ? sessions.find((entry) => entry.id === sessionId) ?? null : null}
    where={inSession ? `the ${(choice?.label ?? '').split(' · ')[0]} session` : 'the client template'}
    hint={!inSession && choices.length === 1 ? `${client.name} has no session yet. Plan one on Sessions & team and it starts with these activities.` : ''} onDone={copied} onClose={() => { copyOpen = false; }} />
{/if}

<style>
  .acts__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--adm-s4);
    margin-bottom: var(--adm-s5);
  }

  .acts__words h2,
  .acts__words p {
    margin: 0;
  }

  .acts__words p {
    margin-top: var(--adm-s1);
  }

  .acts__tools {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--adm-s3);
  }

  .acts__pick {
    display: grid;
    gap: var(--adm-s1);
  }

  .acts__label {
    color: var(--adm-muted);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .acts__pick :global(.fld) {
    min-width: 12rem;
  }

  .acts__check {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    margin-bottom: var(--adm-s5);
    padding: var(--adm-s4) var(--adm-s4);
    border: 1px solid var(--adm-primary-wash-2);
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
  }

  .acts__check h3,
  .acts__check p {
    margin: 0;
    color: var(--adm-primary-deep);
    font-size: var(--adm-fs-body);
  }

  .acts__check p {
    font-size: var(--adm-fs-small);
  }

  .acts__check--none {
    border-color: var(--adm-warn-line);
    background: var(--adm-warn-wash);
  }

  .acts__check--none h3,
  .acts__check--none p {
    color: var(--adm-warn-ink);
  }

  .acts__check-tools {
    display: flex;
    gap: var(--adm-s2);
  }

  .acts__layout {
    display: grid;
    grid-template-columns: minmax(16rem, 20.5rem) minmax(0, 1fr);
    align-items: start;
    gap: var(--adm-s4);
  }

  @media (max-width: 900px) {
    .acts__layout {
      grid-template-columns: 1fr;
    }
  }

  .acts__card {
    min-width: 0;
    border: 1px solid var(--adm-card-line);
    border-radius: var(--adm-radius);
    background: var(--adm-card);
    overflow: hidden;
  }

  .acts__card-head,
  .acts__detail-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
  }

  .acts__card-head h3,
  .acts__card-head p,
  .acts__detail-head h3 {
    margin: 0;
  }

  .acts__words h2 {
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
  }

  .acts__card-head h3 {
    font-size: var(--adm-fs-h3);
    line-height: var(--adm-lh-h3);
  }

  .acts__detail-head h3 {
    font-size: var(--adm-fs-h2);
    line-height: var(--adm-lh-h2);
  }

  .acts__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .acts__row + .acts__row {
    border-top: 1px solid var(--adm-line);
  }

  .acts__select {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: start;
    gap: var(--adm-s3);
    width: 100%;
    padding: var(--adm-s4);
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .acts__select:hover {
    background: var(--adm-surface-2);
  }

  .acts__row--selected .acts__select {
    background: var(--adm-primary-wash);
  }

  .acts__row--selected .acts__title {
    color: var(--adm-primary-deep);
  }

  .acts__place {
    display: inline-grid;
    place-items: center;
    min-width: 2rem;
    height: 1.5rem;
    border-radius: 999px;
    background: var(--adm-surface-2);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-bold);
  }

  .acts__row--selected .acts__place {
    background: var(--adm-card);
  }

  .acts__words-row {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }

  .acts__title {
    font-weight: var(--fw-bold);
  }

  .acts__state[data-on='true'] {
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .acts__row--selected .acts__state[data-on='true'] {
    background: var(--adm-card);
  }

  .acts__empty {
    display: grid;
    justify-items: center;
    gap: var(--adm-s2);
    padding: var(--adm-s7) var(--adm-s4);
    text-align: center;
  }

  .acts__empty h4,
  .acts__empty p {
    margin: 0;
  }

  .acts__empty h4 {
    font-size: var(--adm-fs-h2);
  }

  .acts__empty-tools {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--adm-s2);
  }

  .acts__eyebrow {
    margin: 0 0 var(--adm-s1);
    color: var(--adm-primary-deep);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .acts__detail-tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .acts__live {
    flex-basis: 100%;
    gap: var(--adm-s2);
  }

  .acts__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    margin-top: var(--adm-s5);
  }

  .acts__foot-tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .acts__what {
    display: grid;
    gap: var(--adm-s1);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .content-look {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
  }
</style>
