<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { moveInOrder, movedWords, place } from '../lib/admin/activities-view.js';
  import Icon from './Icon.svelte';
  import Modal from './ui/Modal.svelte';

  type Activity = { id: string; title: string; order?: number; enabled?: boolean; questionIds?: string[] };

  // Reorder activities (Prompt 52, Phase 5; design pages 26 and 27): Move up and Move down change a draft of the order, and Save order sends it
  // once, the activities whose place changed and no others (lib/admin/activities-view.js orderChanges). Nothing is written until then, so a
  // live session keeps its order while the dialog is open. The line under the lead says where the last activity moved went.
  let { activities, owner, live = false, busy = false, onSave, onClose }: {
    activities: Activity[];
    /** The eyebrow: the session ("4 Dec 2026 · Live session") or "Client template". */
    owner: string;
    /** The session is live. */
    live?: boolean;
    busy?: boolean;
    /** Save order, with the new order of ids. */
    onSave: (ids: string[]) => void;
    onClose: () => void;
  } = $props();

  const start = untrack(() => activities.map((activity) => activity.id));
  let ids = $state([...start]);
  let moved = $state('');
  const changed = $derived(ids.some((id, at) => id !== start[at]));
  const line = $derived((moved && movedWords(activities, start, ids, moved)) || (live ? 'The live session keeps its current order until you save.' : 'Nothing changes until you save.'));
  const byId = (id: string) => activities.find((activity) => activity.id === id)!;
  const count = (activity: Activity) => { const n = activity.questionIds?.length ?? 0; return `${n} question${n === 1 ? '' : 's'}`; };

  function move(id: string, direction: -1 | 1) {
    const next = moveInOrder(ids, id, direction);
    if (!next) return;
    ids = next;
    moved = id;
    // (The button pressed may now be at an end and disabled: focus stays on the activity, on its other button then.)
    void tick().then(() => {
      const same = document.getElementById(`reorder-${direction}-${id}`) as HTMLButtonElement | null;
      (same && !same.disabled ? same : document.getElementById(`reorder-${-direction}-${id}`))?.focus();
    });
  }
</script>

<Modal eyebrow={owner} title="Reorder activities" lead="Use Move up or Move down to change the order, then save it." {busy} width={626} testid="reorder-dialog" {onClose}>
  <p class="reorder__line" class:reorder__line--moved={Boolean(moved && movedWords(activities, start, ids, moved))} role="status">{line}</p>
  <div class="reorder__card">
    <div class="reorder__head" aria-hidden="true"><span>Order</span><span>Activity</span><span>Move</span></div>
    <ol class="reorder__rows" aria-label="Activities in order">
      {#each ids as id, at (id)}
        {@const activity = byId(id)}
        <li class="reorder__row" class:reorder__row--moved={id === moved && start.indexOf(id) !== at}>
          <span class="reorder__place">{place(at + 1)}</span>
          <span class="reorder__words"><span class="reorder__title">{activity.title}</span><span class="muted small">{count(activity)} · {activity.enabled ? 'Live' : 'Off'}</span></span>
          <button class="btn" id={`reorder--1-${id}`} type="button" aria-label={`Move ${activity.title} up`} disabled={busy || at === 0} onclick={() => move(id, -1)}><Icon name="arrow-up" size={16} />Move up</button>
          <button class="btn" id={`reorder-1-${id}`} type="button" aria-label={`Move ${activity.title} down`} disabled={busy || at === ids.length - 1} onclick={() => move(id, 1)}><Icon name="arrow-down" size={16} />Move down</button>
        </li>
      {/each}
    </ol>
  </div>
  {#snippet actions()}
    <span class="reorder__state muted small" data-testid="reorder-state">{changed ? 'Unsaved changes' : 'No changes yet'}</span>
    <button class="btn" type="button" onclick={onClose} disabled={busy}>Cancel</button>
    <button class="btn btn--primary" type="button" onclick={() => onSave(ids)} disabled={busy || !changed}>{busy ? 'Saving...' : 'Save order'}</button>
  {/snippet}
</Modal>

<style>
  .reorder__line {
    margin: 0 0 var(--adm-s4);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .reorder__line--moved {
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .reorder__card {
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    overflow: auto;
    max-height: 22rem;
  }

  .reorder__head,
  .reorder__row {
    display: grid;
    grid-template-columns: 2.75rem 1fr auto auto;
    align-items: center;
    gap: var(--adm-s2) var(--adm-s3);
    padding: var(--adm-s2) var(--adm-s3);
  }

  .reorder__head {
    grid-template-columns: 2.75rem 1fr auto;
    background: var(--adm-surface-2);
    color: var(--adm-muted);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .reorder__rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .reorder__row {
    border-top: 1px solid var(--adm-line);
  }

  .reorder__row--moved {
    background: var(--adm-primary-wash);
  }

  .reorder__place {
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 1.75rem;
    border-radius: 999px;
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-bold);
  }

  .reorder__words {
    display: grid;
    min-width: 0;
  }

  .reorder__title {
    font-weight: var(--fw-bold);
  }

  .reorder__state {
    margin-right: auto;
  }
</style>
