<script lang="ts">
  import { mount, onMount, unmount } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import tokensCss from '../styles/tokens.css?inline';
  import baseCss from '../styles/base.css?inline';
  import { Quiz } from '../preview/index.js';
  import { resolveClientTheme } from '../lib/brand/client-theme.js';
  import { applyTheme } from '../lib/brand/theme.js';
  import { stageRequest } from '../lib/participant/stage.svelte.js';

  type Section = { id: string; title: string; enabled: boolean; questionIds?: string[] };
  type PreviewClient = { id: string; name?: string; theme?: unknown; themeVersion?: number | null; logoUrl?: string | null };
  let { section, client = null, onClose, onChange, onToast }: {
    section: Section;
    /** Whose look the participant page is drawn in: the activity's client. Without one, the standard look. */
    client?: PreviewClient | null;
    onClose: () => void;
    onChange: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let frame = $state<HTMLDivElement>();
  let live = $state(false);
  let busy = $state(false);
  let error = $state('');
  let quizInstance: ReturnType<typeof mount> | undefined;
  /** (Prompt 61) An Art of Possibility grid has shown in this preview: the dialog is wide from then on, so it does not jump at Back and Next. */
  let wide = $state(false);
  /** Escape was pressed while something inside the guest's screen was open (a box's levels, a criterion's note, More choices). */
  let closingInside = false;

  onMount(() => {
    if (!dialog || !frame) return;
    live = section.enabled;
    const shadow = frame.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    // The page's own stylesheets stop at the shadow root, so the participant tokens and base rules
    // come along (:root becomes :host); each component brings its own CSS (see svelte.config.js).
    style.textContent = (tokensCss + baseCss).replace(/:root\b/g, ':host')
      + `
        :host { display: block; color: var(--text); font-family: var(--font-sans); font-size: var(--fs-body); line-height: 1.45; }
        *, *::before, *::after { box-sizing: border-box; }
        #app { min-height: 0; }
        /* (Prompt 61) The frame scrolls, as the window does on a guest's page, so what a guest's screen pins (the rating grid's progress
           strip and its header row) pins to the frame: the framed shell is not a scroller of its own. */
        #app > .shell { overflow: visible; }
      `;
    const app = document.createElement('div');
    app.id = 'app';
    shadow.append(style, app);
    // (Prompt 61) Past the shadow root a press's target is the frame itself, so the rating grid's "a press outside closes it" (on the document)
    // would take every press in the preview for one outside, a choice in a box's levels included. A press inside what the grid spares (a box,
    // its levels, a criterion's note, More choices: MatrixRating.svelte's onDocumentDown) goes no further than the shadow root; any other
    // press reaches the document, and closes them, as on a guest's page.
    shadow.addEventListener('pointerdown', (event) => {
      if ((event.target as Element | null)?.closest?.('[data-menu], [data-cell], [data-about], [data-more]')) event.stopPropagation();
    });
    // The client's own palette goes on the frame itself, as a participant's page has it on <html>: custom
    // properties inherit into the shadow root and win over the :host defaults above.
    const theme = resolveClientTheme(client);
    const own = client !== null && theme.source !== 'default';
    if (own) applyTheme(theme.tokens, frame);
    frame.dataset.client = client?.id ?? '';
    frame.dataset.themeSource = own ? theme.source : 'default';
    quizInstance = mount(Quiz, { target: app, props: { params: { sectionId: section.id }, preview: true, showKey: true } });
    dialog.showModal();

    return () => {
      stageRequest.full = false;
      if (dialog?.open) dialog.close();
      if (quizInstance) void unmount(quizInstance);
      quizInstance = undefined;
    };
  });

  // (Prompt 61) A guest's page gives the rating grid the full stage (App.svelte, from the pager's stageRequest); the preview's shell takes the same
  // stage, by the participant's own rule (AppShell's data-stage), so the grid is drawn at the width a guest's laptop gives it.
  $effect(() => {
    const full = stageRequest.full;
    const shell = frame?.shadowRoot?.querySelector<HTMLElement>('.shell');
    if (shell) shell.dataset.stage = full ? 'full' : 'narrow';
    if (full) wide = true;
  });

  /** Escape closes what is open inside the guest's screen first (or puts back a ranked row the keys picked up, Prompt 63), as it does on an iPad, and the preview at the next Escape. */
  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') closingInside = !!frame?.shadowRoot?.querySelector('[aria-expanded="true"], [data-lifted="true"]');
  }
  function onCancel(event: Event) {
    if (closingInside) event.preventDefault();
    closingInside = false;
  }

  async function toggleLive() {
    if (busy) return;
    const next = !live;
    if (next && !(section.questionIds?.length) && !window.confirm(`"${section.title}" has no questions. Go live anyway?`)) return;
    busy = true;
    error = '';
    // Taken now: the dialog can be closed before the write comes back, and then `section` (which reads the screen's
    // state) is gone and throws. The screen behind it must still hear of the change.
    const { id, title } = section;
    const toast = onToast;
    const changed = onChange;
    try {
      await dataService.updateSection(id, { enabled: next });
      live = next;
      toast(`${title} is ${next ? 'live' : 'off'}`, 'success');
      changed();
    } catch (cause) {
      error = cause instanceof Error ? cause.message : 'Could not update this activity.';
      toast(error, 'error');
    } finally {
      busy = false;
    }
  }
</script>

<dialog bind:this={dialog} class="dialog dialog--wide preview-dialog" class:preview-dialog--grid={wide} onclose={onClose} oncancel={onCancel} onkeydowncapture={onKeydown}>
  <div class="preview__banner">
    <strong>PREVIEW</strong>
    <span>Read-only. Client iPads can't see this.</span>
    <span data-testid="preview-look">{client?.name ? `Look: ${client.name}` : 'Look: standard'}</span>
    <span class="pill">{live ? 'Live for clients' : 'Not live'}</span>
  </div>
  <div class="preview__frame" bind:this={frame}></div>
  <footer class="preview__foot">
    <div><span class="muted">{section.title}</span>{#if error}<p class="error" role="alert">{error}</p>{/if}</div>
    <div class="preview__actions">
      <button class="btn" type="button" onclick={() => dialog?.close()}>Close</button>
      <button class="btn btn--primary" type="button" onclick={() => void toggleLive()} disabled={busy}>{busy ? 'Saving...' : live ? 'Take offline' : 'Go live'}</button>
    </div>
  </footer>
</dialog>