<script lang="ts">
  // The body of Today's Previous sessions card, inside AdminToday.svelte's details and under its summary (Prompt 45, design pages 1 and 2): every
  // other session, newest first, as "Client | date | state" with its one button (Reopen an ended one, Continue one in progress, Make live one
  // planned; lib/admin/today-view.js sessionRowWords), eight at a time until Show all. What each button does is AdminToday's.
  import { sessionRowWords } from '../lib/admin/today-view.js';

  type Session = { id: string; clientId: string; date?: string; status?: string };

  let { sessions, all, busy, nameOf, canMakeLive, onReopen, onMakeLive, onShowAll }: {
    /** The other sessions, in their order (lib/admin/today-view.js otherSessionsOf). */
    sessions: Session[];
    /** Every one is shown, not only the first eight. */
    all: boolean;
    busy: boolean;
    nameOf: (clientId: string) => string;
    /** Whether the session's client is known, so it can be made live. */
    canMakeLive: (session: Session) => boolean;
    onReopen: (session: Session) => void;
    onMakeLive: (session: Session) => void;
    onShowAll: () => void;
  } = $props();
</script>

<ul class="previous">
  {#each (all ? sessions : sessions.slice(0, 8)) as session (session.id)}
    {@const words = sessionRowWords(session)}
    <li class="previous__row">
      <span class="previous__what" title={session.id}>{nameOf(session.clientId)}<span class="previous__bar" aria-hidden="true"></span>{session.date ?? 'Undated'}<span class="previous__bar" aria-hidden="true"></span>{words.state}</span>
      {#if session.status === 'completed'}
        <button class="btn" type="button" onclick={() => onReopen(session)} disabled={busy}>{words.action}<span class="sr-only">: {nameOf(session.clientId)}, {session.date ?? 'undated'}</span></button>
      {:else}
        <button class="btn" type="button" onclick={() => onMakeLive(session)} disabled={busy || !canMakeLive(session)}>{words.action}<span class="sr-only">: {nameOf(session.clientId)}, {session.date ?? 'undated'}</span></button>
      {/if}
    </li>
  {/each}
</ul>
{#if sessions.length > 8 && !all}<button class="btn btn--small" type="button" onclick={onShowAll}>Show all</button>{/if}

<style>
  .previous {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .previous__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s4) 0;
  }

  .previous__row + .previous__row {
    border-top: 1px solid var(--adm-line);
  }

  .previous__what {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s2);
    min-width: 0;
  }

  .previous__bar {
    width: 1px;
    height: 1rem;
    background: var(--adm-ink);
  }

  .previous__row .btn {
    min-width: 8rem;
  }
</style>
