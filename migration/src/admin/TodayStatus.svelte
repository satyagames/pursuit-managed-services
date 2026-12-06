<script lang="ts">
  // Today's status, in the page's head (Prompt 45, design pages 1 and 2: the design has no status card): while a session is live, one line of
  // its facts (the client, the date, the session, how many have joined, since when); and a refresh that failed. The Live / Not live yet chip is
  // AdminToday's, beside the session picker.
  import { notLiveText, type liveStatus } from '../lib/admin/admin-today.js';

  let { status, participants, since, pollError }: {
    status: ReturnType<typeof liveStatus>;
    participants: number;
    /** "Live since", in words (lib/admin/today-view.js sinceText). */
    since: string;
    pollError: string;
  } = $props();
</script>

{#if status.live && status.session}
  <dl class="facts" aria-label="The live session">
    <div><dt>Client</dt><dd>{status.client?.name ?? status.session.clientId}</dd></div>
    <div><dt>Date</dt><dd>{status.session.date ?? 'Undated'}</dd></div>
    <div><dt>Session</dt><dd class="mono">{status.session.id}</dd></div>
    <div><dt>Participants</dt><dd data-testid="participants">{participants}</dd></div>
    <div><dt>Live since</dt><dd>{since}</dd></div>
  </dl>
{:else}
  <p class="muted small status__text">{notLiveText(status)}</p>
{/if}
{#if pollError}<p class="muted small" role="status">Could not refresh just now ({pollError}). Trying again in a few seconds.</p>{/if}

<style>
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2) var(--adm-s5);
    margin: 0;
  }

  dt {
    color: var(--adm-muted);
    font-size: var(--adm-fs-label);
  }

  dd {
    margin: 0;
    font-weight: var(--fw-semibold);
    overflow-wrap: anywhere;
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 0.95em;
  }

  .status__text {
    margin: 0;
  }
</style>
