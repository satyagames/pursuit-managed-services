<script lang="ts">
  // The v2 design's side panel (Prompt 52; design pages 13, 15, 18, 19, 24, 30, 39 and 41): a real <dialog> opened with showModal(), held to
  // the window's right edge under the bar, 490 px wide. Its head is an eyebrow, a 24 px title, a sentence and the close button; its body
  // scrolls; its foot keeps the actions at the bottom, the main one last. The page behind is inert and dimmed (the bar at 38%), Escape and
  // the close button call onClose unless busy, and a press on the dimmed page does nothing (a half-filled form is never lost to a stray
  // click). Focus starts on the first field of the body, else on the close button, and goes back where it was when the drawer closes.
  import { onMount, type Snippet } from 'svelte';
  import Icon from '../Icon.svelte';

  let { eyebrow = '', title, lead = '', busy = false, testid = '', children, footer, onClose }: {
    eyebrow?: string;
    title: string;
    lead?: string;
    busy?: boolean;
    testid?: string;
    children: Snippet;
    footer?: Snippet;
    onClose: () => void;
  } = $props();

  const titleId = `drawer-${Math.random().toString(36).slice(2, 9)}`;
  let dialog = $state<HTMLDialogElement>();
  let body = $state<HTMLDivElement>();
  let closer = $state<HTMLButtonElement>();

  onMount(() => {
    const before = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    const first = body?.querySelector<HTMLElement>('input:not([disabled]), select:not([disabled]), textarea:not([disabled])');
    (first ?? closer)?.focus();
    return () => {
      if (dialog?.open) dialog.close();
      before?.focus?.();
    };
  });
</script>

<dialog bind:this={dialog} class="drawer" aria-labelledby={titleId} data-testid={testid || undefined}
  oncancel={(event) => { event.preventDefault(); if (!busy) onClose(); }}>
  <div class="drawer__head">
    <div class="drawer__words">
      {#if eyebrow}<p class="drawer__eyebrow">{eyebrow}</p>{/if}
      <h2 id={titleId} class="drawer__title">{title}</h2>
      {#if lead}<p class="drawer__lead">{lead}</p>{/if}
    </div>
    <button bind:this={closer} class="drawer__close" type="button" aria-label={`Close ${title}`} title="Close" onclick={onClose} disabled={busy}><Icon name="close" /></button>
  </div>
  <div bind:this={body} class="drawer__body">{@render children()}</div>
  {#if footer}<div class="drawer__foot">{@render footer()}</div>{/if}
</dialog>

<style>
  .drawer {
    position: fixed;
    inset: var(--adm-bar-h) 0 0 auto;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    width: min(var(--adm-drawer-w), 100vw);
    max-width: 100vw;
    height: calc(100dvh - var(--adm-bar-h));
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    border-left: 1px solid var(--adm-line);
    background: var(--adm-surface);
    color: var(--adm-ink);
    box-shadow: var(--adm-shadow-dialog);
  }

  .drawer::backdrop {
    inset: var(--adm-bar-h) 0 0 0;
    background: var(--adm-scrim);
  }

  .drawer__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s4);
    padding: var(--adm-s5);
    border-bottom: 1px solid var(--adm-line);
  }

  .drawer__words {
    display: grid;
    gap: var(--adm-s2);
    min-width: 0;
  }

  .drawer__eyebrow {
    margin: 0;
    color: var(--adm-primary);
    font-size: var(--adm-fs-label);
    line-height: var(--adm-lh-label);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .drawer__title {
    margin: 0;
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
    font-weight: var(--fw-bold);
    letter-spacing: -0.01em;
  }

  .drawer__lead {
    margin: 0;
    color: var(--adm-neutral-strong);
    font-size: var(--adm-fs-row);
    line-height: var(--adm-lh-row);
  }

  .drawer__close {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    color: var(--adm-ink);
    cursor: pointer;
  }

  .drawer__close:hover:not(:disabled) {
    background: var(--adm-surface-2);
  }

  .drawer__body {
    display: grid;
    flex: 1;
    align-content: start;
    gap: var(--adm-s5);
    padding: var(--adm-s5);
    overflow: auto;
  }

  .drawer__foot {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--adm-s3);
    padding: var(--adm-s4) var(--adm-s5);
    border-top: 1px solid var(--adm-line);
  }
</style>
