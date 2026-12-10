<script lang="ts">
  import { tick, untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { answersToQuestions, orphanNote } from '../lib/admin/adminData.js';
  import { layoutApplies, orderedContent } from '../lib/admin/admin-content.js';
  import { revealer, setLeaveGuard } from '../lib/admin/unsaved.js';
  import { questionLayout } from '../lib/participant/pager-logic.js';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import Icon, { type IconName } from './Icon.svelte';
  import { TYPE_ICON } from './icons.js';
  import QuestionEditor, { QUESTION_SPECS, type Draft, type Option, type Question, type QuestionType } from './QuestionEditor.svelte';
  import Drawer from './ui/Drawer.svelte';

  type Section = { id: string; title: string; clientId?: string | null; questionIds?: string[] };

  let { section, clientName = '', live = false, clientSlug, onToast, onChanged }: {
    section: Section;
    /** (Prompt 52, Phase 5) The client's name, for the drawer's eyebrow. */
    clientName?: string;
    /** The activity is live: the drawer and the delete dialog say so. */
    live?: boolean;
    /** The activity's client's slug, for the name a picture is stored under. */
    clientSlug: string;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    /** The activity's list of questions changed: the left-hand list shows the new count. */
    onChanged: (sectionId: string, questionIds: string[]) => void;
  } = $props();

  // This instance belongs to one activity (the screen keys it by id). `section` reads the screen's selection, which is
  // another activity once the facilitator clicks elsewhere, even while a save of this one is still on its way: every
  // write and every callback below uses the id it was opened with, never what `section` says by then.
  const sectionId = untrack(() => section.id);

  const specs = QUESTION_SPECS;

  let questions = $state<Question[]>([]);
  let optionsByQuestion = $state<Record<string, Option[]>>({});
  let busy = $state(false);

  // ---- The editor (Phase 16; in the v2 design's drawer since Prompt 52, Phase 5) ---------------------------------------------------
  // Edit opens the question's editor in the drawer, and Add question a new one there: one at a time. The draft is the editor's (QuestionEditor.svelte), so a refresh of the list never resets it.
  /** The new question's slot. */
  const NEW = 'new';
  /** Which question is being edited: its id, NEW, or nothing. */
  let editingId = $state<string | null>(null);
  let editorBusy = $state(false);
  let dirty = $state(false);
  let editor = $state<QuestionEditor>();
  /** What was typed, last time the editor said: offered back if its question is deleted elsewhere. */
  let typed: Draft | null = null;
  /** A new question's starting point: a draft offered back. */
  let seed = $state<Draft | null>(null);
  /** The text of a question that was deleted elsewhere while it was being edited, until the person takes it or dismisses it. */
  let gone = $state<Draft | null>(null);
  /** A switch or close that waits for "keep editing" or "discard": where the person wanted to go. */
  let asking = $state<{ next: string | null } | null>(null);
  /** Leaving the tab (or locking the page) with unsaved changes: the shell waits for the answer. */
  let leaving = $state<((go: boolean) => void) | null>(null);

  const editorId = (id: string) => `question-editor-${id}`;
  /** Brings this screen into sight before it asks to leave (Content's Activities view may be out of sight then: Phase 18). */
  const reveal = revealer();

  /** One read for the activity's questions and options (one $batch on SharePoint), of the activity as it was when the read began. */
  const loader = createLoader({
    read: async () => {
      const held = section;
      return { held, content: await dataService.readActivityContent([held]) as { questions: Question[]; options: Option[] } };
    },
    adopt: ({ held, content }) => {
      const ordered = orderedContent(held, content.questions, content.options) as (Question & { options: Option[] })[];
      questions = ordered.map(({ options: _options, ...question }) => question);
      optionsByQuestion = Object.fromEntries(ordered.map((question) => [question.id, question.options]));
      // The question being edited was deleted elsewhere: say so, and keep what was typed.
      if (editingId && editingId !== NEW && !questions.some((question) => question.id === editingId)) questionGone(typed);
    },
    isEmpty: ({ content }) => content.questions.length === 0,
    words: 'Could not load the questions.',
  });
  const refresh = () => loader.refresh();

  // Unsaved changes, as Brand Studio: the shell asks before it switches tab or locks, and the browser before the page is closed.
  $effect(() => {
    if (!dirty) return;
    const remove = setLeaveGuard(() => reveal().then(() => new Promise<boolean>((resolve) => { leaving = resolve; })));
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => { remove(); window.removeEventListener('beforeunload', warn); };
  });

  function questionKind(question: Question): string {
    const questionOptions = optionsByQuestion[question.id] ?? [];
    if (question.type === 'art-of-the-possible') return `Art of the Possible: ${questionOptions.length} sub-processes by ${question.criteria?.length ?? 0} criteria`;
    if (question.type === 'single-select') return questionOptions.some((option) => option.correct === true) ? 'MCQ' : 'Poll';
    return specs[question.type as QuestionType]?.label ?? question.type;
  }

  /** Focus back on what opened the editor: the row's Edit button, or Add question. */
  async function focusOpener(id: string) {
    await tick();
    document.querySelector<HTMLElement>(id === NEW ? '[data-add-question]' : `[data-edit-question="${CSS.escape(id)}"]`)?.focus();
  }

  function forgetEditor() {
    editingId = null;
    dirty = false;
    typed = null;
    seed = null;
  }

  /** Edit (or Add question) pressed: open that editor, close it when it is the one open, and ask first when the open one has changes. */
  function request(next: string) {
    if (editorBusy) return;
    const target = next === editingId ? null : next;
    if (editingId && dirty) { asking = { next: target }; return; }
    go(target);
  }

  /** Closes the open editor (the pictures it uploaded and nobody saved are tidied) and opens `next`, or none. */
  function go(next: string | null) {
    const was = editingId;
    if (was) editor?.discard();
    const keep = next === NEW ? seed : null;
    forgetEditor();
    seed = keep;
    editingId = next;
    if (next === null && was) void focusOpener(was);
  }

  async function saved(id: string) {
    forgetEditor();
    await refresh();
    await focusOpener(id);
  }

  function cancelled(ask: boolean) {
    if (ask) { asking = { next: null }; return; }
    const was = editingId;
    forgetEditor();
    if (was) void focusOpener(was);
  }

  function questionGone(draft: Draft | null) {
    forgetEditor();
    gone = draft;
    if (!draft) onToast('That question was deleted by someone else.', 'info');
  }

  /** (Prompt 52, Phase 5; design page 31) Delete: the answers it holds are read, then the dialog asks. */
  let deleting = $state<{ question: Question; warning: string } | null>(null);
  async function askDelete(question: Question) {
    if (busy) return;
    busy = true;
    try {
      const answers = await answersToQuestions({ id: sectionId, clientId: section.clientId }, [question.id]);
      deleting = { question, warning: orphanNote(answers).trim() };
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete this question.', 'error');
    } finally {
      busy = false;
    }
  }

  async function deleteQuestion(question: Question) {
    if (busy) return;
    busy = true;
    try {
      const options = optionsByQuestion[question.id] ?? [];
      const current = await dataService.getSection(question.sectionId) as Section | null;
      const questionIds = (current?.questionIds ?? []).filter((id) => id !== question.id);
      if (current) await dataService.updateSection(current.id, { questionIds });
      await dataService.deleteQuestion(question.id);
      for (const option of options) await dataService.deleteOption(option.id);
      deleting = null;
      onToast('Question deleted', 'success');
      onChanged(sectionId, questionIds);
      await refresh();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete this question.', 'error');
    } finally {
      busy = false;
    }
  }
</script>

{#snippet editorFor(question: Question | null)}
  {@const key = question?.id ?? NEW}
  <QuestionEditor bind:this={editor} bind:busy={editorBusy} framed {question} held={question ? optionsByQuestion[question.id] ?? [] : []} {sectionId} clientId={section.clientId ?? null} siblings={questions.filter((other) => other.id !== question?.id).length} {clientSlug}
    id={editorId(key)} labelledBy={`${editorId(key)}-heading`} seed={question ? null : seed}
    {onToast} {onChanged} onSaved={saved} onCancel={cancelled} onDirty={(now, draft) => { dirty = now; typed = draft; }} onGone={questionGone} />
{/snippet}

<!-- (Prompt 52, Phase 5; design pages 22 and 30) The questions under a bar with their count and Add question; each row its place, its words, its
     kind, Edit and Delete. Add and Edit open the editor in the drawer, one at a time. -->
<div class="questions" aria-busy={loader.loading || busy || editorBusy}>
  <div class="questions__bar">
    <h4 id="questions-heading">Questions ({questions.length})</h4>
    <button class="btn btn--primary btn--with-icon" type="button" data-add-question aria-expanded={editingId === NEW} onclick={() => request(NEW)} disabled={busy || loader.loading || editorBusy}><Icon name="plus" />Add question</button>
  </div>

  {#if gone}
    <div class="notice questions__gone" role="status" data-testid="question-gone">
      <p>This question was deleted by someone else while you were editing it, so your changes were not saved{gone.prompt.trim() ? `. You wrote: "${gone.prompt.trim()}"` : ''}.</p>
      <div class="dialog__actions"><button class="btn" type="button" onclick={() => { gone = null; }}>Dismiss</button><button class="btn btn--primary" type="button" onclick={() => { const draft = gone; gone = null; seed = draft; request(NEW); }} disabled={busy || editorBusy}>Add it as a new question</button></div>
    </div>
  {/if}

  <AsyncPanel {loader} none={questions.length === 0}>
  {#snippet skeleton()}<p role="status" class="questions__pad">Loading content...</p>{/snippet}
  {#snippet empty()}<p class="muted questions__pad">This activity has no questions yet.</p>{/snippet}
  {#snippet content()}
    <ol class="questions__rows" aria-labelledby="questions-heading">
      {#each questions as question, at (question.id)}
        {@const questionOptions = optionsByQuestion[question.id] ?? []}
        <li class="questions__row" data-question={question.id}>
          <span class="questions__place" aria-hidden="true">{at + 1}</span>
          <div class="questions__words">
            <span class="questions__prompt" id={`question-title-${question.id}`}>{question.prompt}</span>
            <span class="muted small questions__kind"><Icon name={(TYPE_ICON[question.type as keyof typeof TYPE_ICON] ?? 'info') as IconName} size={14} />{[questionKind(question), specs[question.type as QuestionType]?.options === 'none' || question.type === 'art-of-the-possible' ? '' : `${questionOptions.length} options`, questionLayout({ ...question, options: questionOptions } as never) === 'image-grid' && layoutApplies(question.type) ? 'picture tiles' : ''].filter(Boolean).join(' · ')}</span>
          </div>
          <button class="btn" type="button" data-edit-question={question.id} aria-label={`Edit question ${at + 1}`} aria-expanded={editingId === question.id} onclick={() => request(question.id)} disabled={busy || editorBusy}>Edit</button>
          <button class="btn btn--danger" type="button" aria-label={`Delete question ${at + 1}`} onclick={() => void askDelete(question)} disabled={busy || editorBusy}>Delete</button>
        </li>
      {/each}
    </ol>
  {/snippet}
  </AsyncPanel>
</div>

{#if editingId}
  {@const editing = editingId === NEW ? null : questions.find((question) => question.id === editingId) ?? null}
  <Drawer eyebrow="{clientName} / Activities" title={editing ? 'Edit question' : 'Add question'} busy={editorBusy} testid="question-drawer" onClose={() => { if (editingId) request(editingId); }}
    lead={`${editing ? 'Change a question of' : 'Add a question to'} ${section.title}.${live ? ' This activity is live.' : ''}`}>
    {@render editorFor(editing)}
  </Drawer>
{/if}

{#if deleting}
  <ConfirmDialog title="Delete this question?" lead={live ? 'This activity is live, so participants will see the change straight away.' : 'Its options go with it.'}
    points={deleting.warning ? [deleting.warning] : []} confirmLabel="Delete question" tone="danger" {busy}
    onConfirm={() => void deleteQuestion(deleting!.question)} onCancel={() => { deleting = null; }}>
    <p class="questions__what">{deleting.question.prompt}</p>
  </ConfirmDialog>
{/if}

{#if asking}
  <ConfirmDialog
    title="Discard your changes to this question?"
    lead="You have changes that are not saved."
    points={['Discarding them closes the editor. Nothing has been changed for participants.']}
    confirmLabel="Discard changes"
    cancelLabel="Keep editing"
    onConfirm={() => { const next = asking?.next ?? null; asking = null; go(next); }}
    onCancel={() => { asking = null; void tick().then(() => editor?.focusField()); }}
  />
{/if}

{#if leaving}
  <ConfirmDialog
    title="Leave without saving this question?"
    lead="You have changes that are not saved."
    points={['Leaving now discards them. Nothing has been changed for participants.']}
    confirmLabel="Leave without saving"
    cancelLabel="Keep editing"
    onConfirm={() => { const done = leaving; leaving = null; go(null); done?.(true); }}
    onCancel={() => { const done = leaving; leaving = null; done?.(false); void tick().then(() => editor?.focusField()); }}
  />
{/if}

<style>
  .questions__bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s2) var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
    background: var(--adm-surface-2);
  }

  .questions__bar h4 {
    margin: 0;
    color: var(--adm-muted);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .questions__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .questions__row {
    display: grid;
    grid-template-columns: auto 1fr auto auto;
    align-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
  }

  .questions__row + .questions__row {
    border-top: 1px solid var(--adm-line);
  }

  .questions__place {
    display: inline-grid;
    place-items: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 999px;
    background: var(--adm-surface-2);
    font-size: var(--adm-fs-small);
  }

  .questions__words {
    display: grid;
    gap: 0.125rem;
    min-width: 0;
  }

  .questions__kind {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
  }

  .questions__prompt {
    font-weight: var(--fw-bold);
  }

  .questions__pad {
    margin: 0;
    padding: var(--adm-s4);
  }

  .questions__what {
    margin: 0;
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
    font-weight: var(--fw-bold);
  }

  .questions__gone {
    display: grid;
    gap: 0.5rem;
    margin: var(--adm-s3) var(--adm-s4);
  }

  .questions__gone p {
    margin: 0;
  }
</style>
