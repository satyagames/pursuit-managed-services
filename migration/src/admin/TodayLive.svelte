<script lang="ts">
  // Today's Live now panel (Prompt 72): one compact card for every session that is live, or was left open, whatever day the page shows. A card
  // says the client, the session, since when and how many joined; Open selects it on Today, Live display opens its results, End ends it for a
  // person who may run it. More than six: six, then "Show all (N)". The cards and their words are lib/admin/live-now.js; this file draws them.
  import Icon from './Icon.svelte';
  import { shownCards } from '../lib/admin/live-now.js';

  type Card = { id: string; session: { id: string; clientId: string }; clientName: string; title: string; leftOpen: boolean; state: string; since: string; joined: string; mayEnd: boolean };
  let { cards, all = false, selectedId = '', busy = false, onAll, onOpen, onDisplay, onEnd }: {
    cards: Card[];
    /** Every card is drawn. */
    all?: boolean;
    /** The session selected on Today. */
    selectedId?: string;
    busy?: boolean;
    onAll: () => void;
    onOpen: (card: Card) => void;
    onDisplay: (card: Card) => void;
    onEnd: (card: Card) => void;
  } = $props();

  const view = $derived(shownCards(cards, all));
</script>

<section class="card-panel livenow" aria-labelledby="livenow-heading" data-testid="live-now">
  <div class="livenow__head">
    <h3 id="livenow-heading">Live now</h3>
    <span class="chip" data-kind="live">{cards.filter((card) => !card.leftOpen).length} live</span>
  </div>
  <ul class="livenow__list">
    {#each view.cards as card (card.id)}
      <li class="livenow__card" class:livenow__card--selected={card.id === selectedId} data-session={card.id} data-state={card.leftOpen ? 'left-open' : 'live'}>
        <div class="livenow__what">
          <strong>{card.clientName}</strong>
          <span class="small">{card.title}</span>
          <span class="muted small"><span class="chip" data-kind={card.leftOpen ? 'warning' : 'live'}>{card.state}</span> {card.since} · {card.joined}</span>
        </div>
        <div class="livenow__actions">
          <button class="btn" type="button" onclick={() => onOpen(card)} aria-current={card.id === selectedId ? 'true' : undefined}>Open<span class="sr-only">: {card.clientName}, {card.title}</span></button>
          <button class="btn" type="button" onclick={() => onDisplay(card)}><Icon name="bar-chart" size={16} />Live display<span class="sr-only">: {card.clientName}, {card.title}</span></button>
          {#if card.mayEnd}<button class="btn btn--danger" type="button" onclick={() => onEnd(card)} disabled={busy}>End<span class="sr-only">: {card.clientName}, {card.title}</span></button>{/if}
        </div>
      </li>
    {/each}
  </ul>
  {#if view.more}<button class="link" type="button" data-testid="live-now-all" onclick={onAll}>{view.more}</button>{/if}
</section>

<style>
  .livenow__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }
  .livenow__list {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 12px;
    margin: 12px 0 0;
    padding: 0;
    list-style: none;
  }
  .livenow__card {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 12px;
    border: 1px solid var(--adm-line);
    border-radius: 10px;
  }
  .livenow__card--selected {
    border-color: var(--adm-link);
  }
  .livenow__what {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .livenow__actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
</style>
