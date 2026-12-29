<script lang="ts">
  // The v2 design's centred dialog (Prompt 52; design pages 7, 26, 28, 31, 43 and 44): a real <dialog> opened with showModal(), 520 px wide
  // unless the screen asks otherwise, 24 px inside, the corners 12 px. An eyebrow, a 24 px title, a short line, the body, and the actions
  // at the bottom right, the main one last. The page behind is inert and dimmed (the bar at 52%); Escape calls onClose unless busy. Focus
  // starts on the element marked data-autofocus, else on the first button of the actions (never the main one by accident: a screen puts
  // Cancel first), and goes back where it was when the dialog closes. ConfirmDialog keeps its own markup and takes the same look.
  // Prompt 56: `focusTitle` puts the focus on the title instead (History of changes, which opens to be read, not to choose).
  // Prompt 63 (the 15 Dec design, pages 38 and 39): `mark` draws an icon on a green wash before the title, and `closable` an X at the top right
  // ("Close <title>", off while busy), as those two dialogs draw them; a dialog with neither is drawn as before.
  // Prompt 80 (Send by email): `tight` is the compact dialog, 20 px inside with less between its parts and 16 px words; `back` a link with a left
  // arrow at the top left; `closeName` an X that is the dialog's only Close, so it has that name and the keyboard reaches it (`closable`'s is for a
  // pointer, beside a Close of the dialog's own).
  import { onMount, type Snippet } from 'svelte';
  import { focusHeading } from '../../lib/common/focus.js';
  import Icon, { type IconName } from '../Icon.svelte';

  let { eyebrow = '', title, lead = '', busy = false, width = 0, testid = '', focusTitle = false, mark, closable = false, tight = false, back, closeName = '', side, children, actions, onClose }: {
    mark?: IconName;
    closable?: boolean;
    tight?: boolean;
    back?: { label: string; onBack: () => void };
    closeName?: string;
    /** (Prompt 58, design page 38) A panel down the dialog's left side (the steps of "Apply an industry template"); above the rest when narrow. */
    side?: Snippet;
    focusTitle?: boolean;
    eyebrow?: string;
    title: string;
    lead?: string;
    busy?: boolean;
    /** The dialog's width in px (the design draws 440, 520, 610 and 670); 0 is the token's 520. */
    width?: number;
    testid?: string;
    children?: Snippet;
    actions?: Snippet;
    onClose: () => void;
  } = $props();

  const titleId = `modal-${Math.random().toString(36).slice(2, 9)}`;
  let dialog = $state<HTMLDialogElement>();
  let heading = $state<HTMLElement>();

  onMount(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    const start = dialog?.querySelector<HTMLElement>('[data-autofocus]') ?? dialog?.querySelector<HTMLElement>('.modal__actions button');
    if (focusTitle) focusHeading(heading); else start?.focus();
    return () => {
      if (dialog?.open) dialog.close();
      before?.focus?.();
    };
  });
</script>

{#snippet name()}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <h2 id={titleId} class="modal__title" bind:this={heading} tabindex={focusTitle ? -1 : undefined}>{title}</h2>
{/snippet}

{#snippet words()}
  {#if eyebrow}<p class="modal__eyebrow">{eyebrow}</p>{/if}
  {@render name()}
  {#if lead}<p class="modal__lead">{lead}</p>{/if}
{/snippet}

{#snippet main()}
  {#if tight}
    <div class="modal__top">
      {#if back}<button class="modal__back" type="button" disabled={busy} onclick={back.onBack}><Icon name="arrow-left" size={18} />{back.label}</button>{/if}
      {@render name()}
      {#if closeName}<button class="modal__close modal__close--named" type="button" aria-label={closeName} disabled={busy} onclick={onClose}><Icon name="close" size={20} /></button>{/if}
    </div>
    {#if lead}<p class="modal__lead">{lead}</p>{/if}
  {:else if mark || closable}
    <div class="modal__head">
      {#if mark}<span class="modal__mark" aria-hidden="true"><Icon name={mark} /></span>{/if}
      <div class="modal__words">{@render words()}</div>
      {#if closable}<button class="modal__close" type="button" tabindex="-1" aria-hidden="true" disabled={busy} onclick={onClose}><Icon name="close" size={20} /></button>{/if}
    </div>
  {:else}{@render words()}{/if}
  {#if children}<div class="modal__body">{@render children()}</div>{/if}
  {#if actions}<div class="modal__actions">{@render actions()}</div>{/if}
{/snippet}

<dialog bind:this={dialog} class="modal" class:modal--split={!!side} class:modal--tight={tight} aria-labelledby={titleId} data-testid={testid || undefined} style:--modal-w={width ? `${width}px` : undefined}
  oncancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
  {#if side}<div class="modal__side">{@render side()}</div><div class="modal__main">{@render main()}</div>{:else}{@render main()}{/if}
</dialog>

<style>
  .modal {
    box-sizing: border-box;
    width: min(var(--modal-w, var(--adm-dialog-w)), calc(100vw - 2 * var(--adm-s4)));
    max-height: calc(100dvh - 2 * var(--adm-s4));
    padding: var(--adm-s5);
    overflow: auto;
    border: 0;
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
    color: var(--adm-ink);
    box-shadow: var(--adm-shadow-dialog);
  }

  /* The compact dialog (Prompt 80): 20 px inside; 8 px of the page above and below it, so that it is whole in a 768 px window. */
  .modal--tight {
    max-height: calc(100dvh - 2 * var(--adm-s2));
    padding: 1.25rem;
  }

  .modal__top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 var(--adm-s3);
  }

  .modal__top .modal__title {
    flex: 1;
    font-size: var(--adm-fs-h2);
    line-height: var(--adm-lh-h2);
  }

  /* A text link with a finger's room round it. */
  .modal__back {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    min-height: var(--target-min);
    padding: 0;
    border: 0;
    border-radius: var(--adm-radius-sm);
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-size: var(--adm-fs-h3);
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .modal__back:hover:not(:disabled) {
    text-decoration: underline;
  }

  .modal__back:disabled {
    color: var(--adm-disabled-text);
    cursor: not-allowed;
  }

  .modal--tight .modal__lead {
    max-width: none;
    margin: 0;
    font-size: var(--adm-fs-h3);
    line-height: var(--adm-lh-h3);
    font-weight: var(--fw-regular);
  }

  .modal--tight .modal__body {
    margin-top: var(--adm-s2);
  }

  .modal--split[open] {
    display: grid;
    grid-template-columns: 17.5rem minmax(0, 1fr);
    padding: 0;
  }

  .modal__side {
    padding: var(--adm-s5);
    background: var(--adm-surface-2);
  }

  .modal__main {
    min-width: 0;
    padding: var(--adm-s5);
  }

  @media (max-width: 899px) {
    .modal--split[open] {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .modal::backdrop {
    background: var(--adm-scrim-dialog);
  }

  .modal__eyebrow {
    margin: 0 0 var(--adm-s2);
    color: var(--adm-primary);
    font-size: var(--adm-fs-label);
    line-height: var(--adm-lh-label);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .modal__title {
    margin: 0;
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
    font-weight: var(--fw-bold);
    letter-spacing: -0.01em;
  }

  .modal__head {
    display: flex;
    align-items: flex-start;
    gap: var(--adm-s3);
  }

  .modal__words {
    flex: 1;
    min-width: 0;
  }

  .modal__mark {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border: 1px solid var(--adm-primary-wash-2);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .modal__close {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: var(--adm-control-h);
    height: var(--adm-control-h);
    margin: calc(-1 * var(--adm-s2)) calc(-1 * var(--adm-s2)) 0 0;
    padding: 0;
    border: 0;
    border-radius: var(--adm-radius-sm);
    background: transparent;
    color: var(--adm-ink);
    cursor: pointer;
  }

  .modal__close--named {
    width: var(--target-min);
    height: var(--target-min);
    margin: 0;
    border: 1px solid var(--adm-line);
  }

  .modal__close:hover:not(:disabled) {
    background: var(--adm-surface-2);
  }

  .modal__close:disabled {
    color: var(--adm-disabled-text);
    cursor: not-allowed;
  }

  .modal__lead {
    margin: var(--adm-s2) 0 0;
    color: var(--adm-neutral-strong);
    font-size: var(--adm-fs-small);
    line-height: var(--adm-lh-small);
    font-weight: var(--fw-semibold);
  }

  .modal__body {
    display: grid;
    gap: var(--adm-s4);
    margin-top: var(--adm-s4);
  }

  .modal__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--adm-s3);
    margin-top: var(--adm-s5);
  }
</style>
