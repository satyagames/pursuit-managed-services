<script lang="ts">
  // Prompt 63, Part B: a ranked question as one ordered list (the owner's answer 1). Each row has a handle to drag it by (Pointer Events with
  // pointer capture; touch-action none on the handle only, so the page still scrolls under a finger anywhere else), Move up and Move down buttons,
  // and the option itself, which a tap still ranks or takes out (pager-logic.js toggleRank). The handle's keys: Space picks the row up, the arrows
  // move it, Space or Enter drops it, Escape puts it back; each step is said in the polite region under the list. A move takes the whole list, top
  // choice first, as the answer: the shape the ranked screen always saved. The rules are lib/participant/drag-rank.js; the slide is motion.ts's.
  // In a preview nothing is saved: the order is kept here, so the facilitator can try it.
  import { tick } from 'svelte';
  import { OptionPill } from '../components/index.js';
  import { arrowKeys } from '../lib/participant/roving.js';
  import { slideRows } from '../lib/motion/motion.js';
  import { toggleRank, type Question } from '../lib/participant/pager-logic.js';
  import {
    cancelWords, clampIndex, dropWords, liftCancel, liftDrop, liftMove, liftStart, liftWords, moveItem, moveWords, rankOrder, slotFor, type Lift,
  } from '../lib/participant/drag-rank.js';

  let { question, labelledby, ranked, preview = false, onrank, onorder }: {
    question: Question;
    labelledby: string;
    /** The ranking so far, top choice first. */
    ranked: string[];
    preview?: boolean;
    /** A tap on an option. */
    onrank: (optionId: string) => void;
    /** The whole list, top choice first, after a move. */
    onorder: (order: string[]) => void;
  } = $props();

  let held = $state<string[]>([]);
  let lift = $state<Lift | null>(null);
  let lifted = $state('');
  let said = $state('');
  let host = $state<HTMLElement>();
  let drag: { id: string; y: number; middles: number[]; moved: boolean } | null = null;

  const ids = $derived(question.options.map((option) => option.id));
  const order = $derived(preview ? held : ranked);
  const shown = $derived(lift ? lift.order : rankOrder(ids, order));
  const count = $derived(ids.length);
  const labelOf = (id: string) => question.options.find((option) => option.id === id)?.label ?? '';
  // (While a row is lifted the numbers follow the places; a press on a handle that has not moved yet changes nothing.)
  const rankOf = (id: string, at: number) => (lift && lifted ? at + 1 : order.indexOf(id) + 1);
  const rows = () => [...(host?.querySelectorAll<HTMLElement>('.pms-rank__row') ?? [])];
  function focusOn(id: string, part: string) {
    const target = host?.querySelector<HTMLElement>(`[data-option="${id}"] .pms-rank__${part}:not(:disabled)`);
    target?.focus();
    return Boolean(target);
  }

  /** Makes a change, then lets the rows that moved slide from where they were. */
  async function slide(change: () => void) {
    const before = new Map(rows().map((row) => [row, row.getBoundingClientRect().top] as const));
    change();
    await tick();
    slideRows(rows(), before);
  }

  const commit = (next: string[]) => slide(() => (preview ? (held = next) : onorder(next)));
  const tap = (id: string) => !lift && slide(() => (preview ? (held = toggleRank(held, id)) : onrank(id)));

  async function moveBy(id: string, by: number) {
    const from = shown.indexOf(id);
    const to = clampIndex(from + by, count);
    if (to === from || lift) return;
    await commit(moveItem(shown, from, to));
    said = moveWords(labelOf(id), to, count);
    // The button pressed keeps the focus; at the end of the list it is off, and the other one takes it.
    if (!focusOn(id, by < 0 ? 'up' : 'down')) focusOn(id, by < 0 ? 'down' : 'up');
  }

  function pickUp(id: string) {
    lift = liftStart(shown, shown.indexOf(id));
    lifted = id;
  }

  async function drop(id: string) {
    const was = lift;
    if (!was) return;
    lift = null;
    lifted = '';
    said = dropWords(labelOf(id), was.at, count);
    if (liftDrop(was).join() !== was.start.join()) await commit(liftDrop(was));
    focusOn(id, 'handle');
  }

  async function cancel(id: string) {
    const was = lift;
    if (!was) return;
    await slide(() => { lift = null; lifted = ''; });
    said = cancelWords(labelOf(id), liftCancel(was).indexOf(id), count);
    focusOn(id, 'handle');
  }

  async function onKey(event: KeyboardEvent, id: string) {
    const { key } = event;
    if (!lift) {
      if (key !== ' ') return;
      event.preventDefault();
      pickUp(id);
      said = liftWords(labelOf(id), lift!.at, count);
      return;
    }
    if (key !== 'ArrowUp' && key !== 'ArrowDown' && key !== ' ' && key !== 'Enter' && key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (key === 'Escape') return cancel(id);
    if (key === ' ' || key === 'Enter') return drop(id);
    const was = lift;
    await slide(() => (lift = liftMove(was, key === 'ArrowUp' ? -1 : 1)));
    said = moveWords(labelOf(id), lift!.at, count);
    focusOn(id, 'handle');
  }

  function onDown(event: PointerEvent, id: string) {
    if (event.button !== 0 || lift) return;
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    const middles = rows().filter((row) => row.dataset.option !== id).map((row) => {
      const box = row.getBoundingClientRect();
      return box.top + box.height / 2;
    });
    drag = { id, y: event.clientY, middles, moved: false };
    pickUp(id);
    lifted = '';
  }

  function onMove(event: PointerEvent) {
    if (!drag || !lift) return;
    if (!drag.moved && Math.abs(event.clientY - drag.y) < 6) return;
    drag.moved = true;
    lifted = drag.id;
    const to = slotFor(event.clientY, drag.middles);
    const was = lift;
    if (to !== was.at) slide(() => (lift = { ...was, order: moveItem(was.order, was.at, to), at: to }));
  }

  function onUp() {
    const was = drag;
    drag = null;
    if (!was) return;
    if (was.moved) drop(was.id);
    else { lift = null; lifted = ''; }
  }

  function onCancel() {
    if (!drag) return;
    drag = null;
    slide(() => { lift = null; lifted = ''; });
  }
</script>

<div class="pms-rank pms-options" role="group" aria-labelledby={labelledby} bind:this={host} use:arrowKeys>
  {#each shown as id, at (id)}
    {@const label = labelOf(id)}
    {@const rank = rankOf(id, at)}
    <div class="pms-rank__row" data-option={id} data-lifted={lifted === id ? 'true' : undefined}>
      <button
        type="button"
        class="pms-rank__handle"
        aria-label="Reorder {label}"
        onpointerdown={(event) => onDown(event, id)}
        onpointermove={onMove}
        onpointerup={onUp}
        onpointercancel={onCancel}
        onkeydown={(event) => onKey(event, id)}
      >
        <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" focusable="false">
          <path d="M5.5 3h.01M10.5 3h.01M5.5 8h.01M10.5 8h.01M5.5 13h.01M10.5 13h.01" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
        </svg>
      </button>
      <OptionPill
        {label}
        letter={rank ? String(rank) : '–'}
        state={order.includes(id) ? 'selected' : 'default'}
        announce={false}
        motion={{ role: 'options', type: question.type, index: at, count }}
        aria-label={rank ? `${label}, rank ${rank}` : `${label}, not ranked`}
        onclick={() => tap(id)}
      />
      <span class="pms-rank__moves">
        {#each [['up', -1], ['down', 1]] as const as [way, by] (way)}
          <button
            type="button"
            class="pms-rank__{way}"
            aria-label="Move {label} {way}"
            disabled={at + by < 0 || at + by >= count}
            onclick={() => moveBy(id, by)}
          >
            <svg viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" focusable="false">
              <path d={by < 0 ? 'm3.5 10 4.5-4.5 4.5 4.5' : 'm3.5 6 4.5 4.5 4.5-4.5'} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
            </svg>
          </button>
        {/each}
      </span>
    </div>
  {/each}
</div>
<p class="sr-only" aria-live="polite" data-testid="rank-live">{said}</p>

<style>
  .pms-rank {
    display: grid;
    gap: 0.75rem;
    margin-top: 0.75rem;
  }

  /* At a large text size on a narrow phone the two Move buttons go under the option, at the right, rather than past the screen's edge. */
  .pms-rank__row {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    align-items: center;
    border-radius: 1.25rem;
  }

  .pms-rank__row > :global(.option-pill) {
    flex: 1 1 0;
    min-width: min(100%, 9rem);
  }

  .pms-rank__moves {
    display: flex;
    gap: 0.375rem;
    margin-left: auto;
  }

  .pms-rank__row[data-lifted='true'] {
    z-index: 1;
    box-shadow: 0 0.5rem 2rem rgb(0 1 2 / 0.35);
  }

  button {
    display: grid;
    flex: none;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    padding: 0;
    color: var(--text);
    background: var(--surface);
    border: 1px solid var(--action-border);
    border-radius: 50%;
    cursor: pointer;
  }

  button:disabled {
    cursor: default;
    opacity: 0.4;
  }

  .pms-rank__handle {
    cursor: grab;
    touch-action: none;
  }

  /* The option slides in as the screen arrives; the row's own buttons stay on top of it, so a press meant for them is theirs. */
  .pms-rank__handle,
  .pms-rank__moves {
    position: relative;
    z-index: 1;
  }

  .pms-rank__row[data-lifted='true'] .pms-rank__handle {
    cursor: grabbing;
  }
</style>
