<script lang="ts">
  import { onMount, type Snippet } from 'svelte';

  // A confirmation the facilitator reads before anything changes. A real <dialog> opened with
  // showModal(): the page behind is inert, Escape cancels, and focus starts on Cancel so that Enter
  // never confirms by accident. Prompt 52: the v2 design's dialog look (Modal.svelte's), 520 px, the corners 12 px, the bar at 52% behind it. Phase 16 (Delete session... on Results) added what an action with no undo needs, each optional so the
  // other uses are as they were: `tone` 'danger' for the confirming button, `status` (progress, in a status region), `error` (in an alert),
  // and `children`, shown under the points (Results puts the leader report's buttons there). `confirmText`, when given, must be typed
  // before the confirming button works: more friction for an action with no undo, off unless a screen asks for it (DECISIONS.md).
  // Prompt 56, Phase 5: `eyebrow`, the design's small capitals over the title ("People", and "Danger" in the danger colour).
  // Prompt 68: `otherLabel` and `onOther`, a second way to confirm, drawn between Cancel and the confirming button (Today's "Go live, keep the
  // planned date"); off unless a screen gives both.
  let { eyebrow = '', title, lead, points = [], confirmLabel, cancelLabel = 'Cancel', busy = false, tone = 'primary', status = '', error = '', confirmText = '', otherLabel = '', onOther, children, onConfirm, onCancel }: {
    eyebrow?: string;
    title: string;
    lead: string;
    points?: string[];
    confirmLabel: string;
    cancelLabel?: string;
    busy?: boolean;
    tone?: 'primary' | 'danger';
    status?: string;
    error?: string;
    children?: Snippet;
    confirmText?: string;
    otherLabel?: string;
    onOther?: () => void;
    onConfirm: () => void;
    onCancel: () => void;
  } = $props();

  let dialog = $state<HTMLDialogElement>();
  let cancel = $state<HTMLButtonElement>();
  let typed = $state('');
  const typedOk = $derived(!confirmText || typed.trim() === confirmText);

  onMount(() => {
    dialog?.showModal();
    cancel?.focus();
    return () => { if (dialog?.open) dialog.close(); };
  });
</script>

<dialog bind:this={dialog} class="confirm" aria-labelledby="confirm-title" oncancel={(event) => { event.preventDefault(); if (!busy) onCancel(); }}>
  <div class="confirm__body">
    {#if eyebrow}<p class="confirm__eyebrow" class:confirm__eyebrow--danger={tone === 'danger'}>{eyebrow}</p>{/if}
    <h2 id="confirm-title">{title}</h2>
    <p class="confirm__lead">{lead}</p>
    {#if points.length > 0}
      <ul class="confirm__points">
        {#each points as point}<li>{point}</li>{/each}
      </ul>
    {/if}
    {@render children?.()}
    {#if confirmText}<label class="field"><span class="field__label">Type {confirmText} to confirm</span><input class="input" bind:value={typed} autocomplete="off" disabled={busy} /></label>{/if}
    {#if error}<p class="confirm__error" role="alert">{error}</p>{/if}
    {#if status}<p class="confirm__status" role="status">{status}</p>{/if}
    <div class="confirm__actions">
      <button bind:this={cancel} class="btn" type="button" onclick={onCancel} disabled={busy}>{cancelLabel}</button>
      {#if otherLabel && onOther}<button class="btn" type="button" onclick={onOther} disabled={busy}>{otherLabel}</button>{/if}
      <button class={tone === 'danger' ? 'btn btn--danger-solid' : 'btn btn--primary'} type="button" onclick={onConfirm} disabled={busy || !typedOk}>{busy ? 'Working...' : confirmLabel}</button>
    </div>
  </div>
</dialog>

<style>
  .confirm__eyebrow {
    margin: 0;
    color: var(--adm-primary);
    font-size: var(--adm-fs-label);
    line-height: var(--adm-lh-label);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }

  .confirm__eyebrow--danger {
    color: var(--adm-danger);
  }

  .confirm {
    width: min(var(--adm-dialog-w), calc(100vw - 2rem));
    max-height: calc(100dvh - 2rem);
    padding: 0;
    overflow: auto;
    border: 0;
    border-radius: var(--adm-radius);
    color: var(--adm-ink);
    background: var(--adm-card);
    box-shadow: var(--adm-shadow-dialog);
  }

  .confirm::backdrop {
    background: var(--adm-scrim-dialog);
  }

  .confirm__body {
    display: grid;
    gap: var(--adm-s4);
    padding: var(--adm-s5);
  }

  h2 {
    margin: 0;
    font-size: var(--adm-fs-title);
    font-weight: var(--fw-bold);
    line-height: var(--adm-lh-title);
    letter-spacing: -0.01em;
  }

  .confirm__lead {
    margin: 0;
    font-weight: var(--fw-semibold);
  }

  .confirm__points {
    display: grid;
    gap: 0.6rem;
    margin: 0;
    padding-left: 1.25rem;
    color: var(--adm-muted);
    line-height: 1.45;
  }

  /* The button of an action that cannot be undone: white on the admin's danger red, 7.0:1 (Prompt 52, v2 design pages 28, 31 and 44 draw
     this darker red, not the participant's "wrong" red). */
  .btn--danger-solid {
    border-color: var(--adm-danger);
    background: var(--adm-danger);
    color: var(--adm-on-primary);
  }

  .btn--danger-solid:hover:not(:disabled) {
    filter: brightness(0.93);
  }

  .confirm__error {
    margin: 0;
    color: var(--danger);
    font-weight: var(--fw-semibold);
  }

  .confirm__status {
    margin: 0;
  }

  .confirm__actions {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--adm-s3);
    margin-top: var(--adm-s2);
  }
</style>
