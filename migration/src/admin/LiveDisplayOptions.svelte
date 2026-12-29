<script lang="ts">
  // The Live display's options, in one popup (Prompt 78, Phase 3A): the room check (the checks as a short list, a mark and a word each, and
  // Refresh), the wall (Dark or Light, and Show the wall full screen), and sharing it (the wall in a new tab for a second screen, and its link).
  // These are the three step cards that were on the page, with the same controls and words. Every press hands back to LiveDisplay.svelte; the
  // popup reads nothing. A brand colour the contrast guard moved is said in one line, here and never on the wall.
  import type { ComponentProps } from 'svelte';
  import Icon from './Icon.svelte';
  import InfoPopover from './ui/InfoPopover.svelte';
  import LiveCheckCard from './LiveCheckCard.svelte';
  import LookChoice, { type Look } from './LookChoice.svelte';
  import Modal from './ui/Modal.svelte';

  let {
    meta, answers, check, newTabAddress, wallLook, contrastNote, onWallLook, onRefresh, onEnter, onClose,
  }: {
    /** "48 answers from 6 iPads · updated 11:59:18". */
    meta: string;
    /** How many answers are in: the room is ready once there are any. */
    answers: number;
    /** The confidence check, when the session asks it (LiveCheckCard's counts). */
    check: ComponentProps<typeof LiveCheckCard>['check'] | null | undefined;
    /** The wall's own address, for a second screen and for the link. */
    newTabAddress: string;
    wallLook: Look;
    /** One line on a brand colour the contrast guard moved, or '' when none moved (lib/brand/wall-brand.js). */
    contrastNote: string;
    onWallLook: (look: Look) => void;
    onRefresh: () => void;
    onEnter: () => void;
    onClose: () => void;
  } = $props();

  const ready = $derived(answers > 0);
  let copied = $state('');

  /** Copies the wall's link. A browser that will not copy says so, and the link stays selectable in the page. */
  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(newTabAddress, window.location.href).href);
      copied = 'The wall link is copied.';
    } catch {
      copied = 'The browser did not copy it. Select the address of the wall display instead.';
    }
  }
</script>

<Modal eyebrow="Live display" title="Display options" lead="Check the room, choose the wall, and share it." width={560} testid="display-options" {onClose}>
  <div class="options">
    <section class="options__part" aria-labelledby="options-check">
      <h3 id="options-check" class="options__title">Check the room is ready</h3>
      <ul class="options__checks" data-testid="room-checks">
        <li class="options__check" data-ready={ready}>
          <Icon name={ready ? 'check-circle' : 'info'} size={18} />
          <span>Answers are coming in</span>
          <strong>{ready ? 'Yes' : 'Not yet'}</strong>
        </li>
      </ul>
      <p class="options__meta live__meta" aria-live="off" data-testid="live-meta">{meta}</p>
      {#if check}<LiveCheckCard {check} />{/if}
      <div class="options__actions">
        <span class="info-pop-host"><button class="btn options__action" type="button" onclick={onRefresh} aria-describedby="live-refresh-tip"><Icon name="refresh" />Refresh</button><InfoPopover layer="anchor" id="live-refresh-tip" lines={['Read the questions and answers again now']} /></span>
      </div>
    </section>

    <section class="options__part" aria-labelledby="options-wall">
      <h3 id="options-wall" class="options__title">Show the wall</h3>
      <p class="options__why">One question at a time, with nobody's name.</p>
      <LookChoice label="Wall" value={wallLook} onChange={onWallLook} />
      <div class="options__actions">
        <button class="btn btn--primary options__action" type="button" onclick={onEnter}><Icon name="screen" />Show the wall full screen</button>
      </div>
      {#if contrastNote}<p class="options__note" role="note" data-testid="contrast-note">{contrastNote}</p>{/if}
    </section>

    <section class="options__part" aria-labelledby="options-share">
      <h3 id="options-share" class="options__title">Share the wall</h3>
      <p class="options__why">On a second screen or the room's computer.</p>
      <div class="options__actions">
        <a class="btn options__action" href={newTabAddress} target="_blank" rel="noopener"><Icon name="external" />Open the wall on a second screen<span class="sr-only"> (opens in a new tab)</span></a>
        <button class="btn options__action" type="button" onclick={() => void copyLink()}><Icon name="copy" />Copy the wall link</button>
      </div>
      {#if copied}<p class="options__why" role="status">{copied}</p>{/if}
    </section>
  </div>
  {#snippet actions()}
    <button class="btn" type="button" onclick={onClose}>Close</button>
  {/snippet}
</Modal>

<style>
  .options {
    display: grid;
    gap: 1.25rem;
  }

  .options__part {
    display: grid;
    gap: 0.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--adm-line);
  }

  .options__part:last-child {
    padding-bottom: 0;
    border-bottom: 0;
  }

  .options__title {
    margin: 0;
    color: var(--adm-ink);
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-semibold);
  }

  .options__why,
  .options__meta {
    margin: 0;
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  /* The checks as a short list: a mark, the check's words, and its answer, one line each. */
  .options__checks {
    display: grid;
    gap: 0.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .options__check {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.5rem;
    font-size: var(--adm-fs-body);
  }

  .options__check[data-ready='true'] > :global(.icon) {
    color: var(--adm-deep);
  }

  .options__actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .options__action {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .options__note {
    margin: 0;
    padding: 0.5rem 0.75rem;
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-ink);
    font-size: var(--adm-fs-small);
  }
</style>
