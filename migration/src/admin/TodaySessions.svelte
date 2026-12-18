<script lang="ts">
  // The body of Today's Previous sessions card (Prompt 52, v2 design pages 3 to 5): today's sessions that have ended, by time, each with its title,
  // "Client · 8:00–8:30 AM", View session (its Live display in Results), Copy participant link and Copy display link, and Reopen for a person
  // who may run it (Prompt 45's Reopen, kept: the design does not draw it). Another day's sessions are in the Day schedule itself (its date
  // navigator). The participant link is read when it is first copied. What View session and Reopen do is AdminToday's.
  import { copyText, sessionPageUrl } from '../lib/admin/admin-links.js';
  import { sessionName } from '../lib/admin/today-sessions.js';
  import { timeRange } from '../lib/admin/today-day.js';
  import Icon from './Icon.svelte';

  type Session = { id: string; clientId: string; date?: string; status?: string; startTime?: string; endTime?: string; title?: string };
  type Item = { session: Session; clientName: string };

  let { items, busy, mayReopen, onView, onReopen, onToast }: {
    items: Item[];
    busy: boolean;
    /** Whether the person may reopen this session (events.run). */
    mayReopen: (session: Session) => boolean;
    onView: (session: Session) => void;
    onReopen: (session: Session) => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  const wallOf = (session: Session) => new URL(`${window.location.pathname}#live-display/${encodeURIComponent(session.id)}/wall`, window.location.href).href;

  async function copy(text: string | Promise<string>, words: string) {
    await copyText(await text);
    onToast(words, 'success');
  }
</script>

<ul class="previous">
  {#each items as { session, clientName } (session.id)}
    {@const name = sessionName(session, clientName)}
    <li class="previous__row" data-session={session.id}>
      <div class="previous__what">
        <strong>{name}</strong>
        <span class="muted small">{[clientName, timeRange(session)].filter(Boolean).join(' · ')}</span>
        <span class="previous__links">
          <button class="previous__link" type="button" onclick={() => void copy(sessionPageUrl(session.id), 'Link copied')}>Copy participant link<span class="sr-only">: {name}</span></button>
          <button class="previous__link" type="button" onclick={() => void copy(wallOf(session), 'Display link copied')}>Copy display link<span class="sr-only">: {name}</span></button>
          {#if mayReopen(session)}<button class="previous__link" type="button" onclick={() => onReopen(session)} disabled={busy}>Reopen<span class="sr-only">: {name}</span></button>{/if}
        </span>
      </div>
      <button class="btn" type="button" onclick={() => onView(session)} aria-label="View session: {name}">View session<Icon name="external" size={16} /></button>
    </li>
  {/each}
</ul>

<style>
  .previous {
    display: grid;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .previous__row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s4) 0;
    border-top: 1px solid var(--adm-line);
  }

  .previous__row:last-child {
    padding-bottom: 0;
  }

  .previous__what {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .previous__links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--adm-s4);
  }

  /* (Prompt 52, Phase 8: D7's 32 px least, the 4 px above folded into it, so the row keeps its height.) */
  .previous__link {
    min-height: 32px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .previous__row .btn {
    gap: var(--adm-s2);
  }
</style>
