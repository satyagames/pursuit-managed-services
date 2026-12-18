<script lang="ts">
  // A client's page (Prompt 21, Phase 3; wireframe boards 5 and 6), opened from Clients: its sessions, planned ahead and several a day
  // (ClientSessions.svelte: the list and New session), and its team (ClientTeam.svelte: who may run, design or look at its sessions). It reads, once
  // and again after each change, the settings item and the client's sessions (one request on SharePoint), and the people and their roles (read
  // whole, as People does). What may be done here is the role matrix's (can(), lib/access): an Admin plans and picks the team, a Producer starts a
  // session on Today. The data layer asks the same before every write. Prompt 22: About this client (ClientAbout.svelte), its Industry and Region,
  // shown as labels under its name. Prompt 45: the Session and team tab of the client's workspace (AdminClients.svelte draws its header, tab
  // cards and way back): Industry and region, the Live now line (Prompt 72), Sessions, Team.
  // Prompt 52, Phase 4 (design page 17): two counts (past sessions, the client's team), the live line, then Sessions and Team access, each a
  // card. Industry and Region are set in Clients' drawer now (Add client, Edit client details), and shown under the client's name.
  import { countsBySession, liveTrackQueries } from '../lib/admin/admin-today.js';
  import { heldLive } from '../lib/admin/today-sessions.js';
  import * as dataService from '../lib/data/dataService.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { DEFAULT_FISCAL_START, liveLine, workspaceCounts } from '../lib/admin/session-plan.js';
  import Icon from './Icon.svelte';
  import ClientSessions from './ClientSessions.svelte';
  import ClientTeam from './ClientTeam.svelte';

  type Client = { id: string; name: string; slug?: string; status?: string; logoUrl?: string | null; industry?: string | null; region?: string | null };

  let { client, clients = [], others = [], access = null, onToast, onEditingSession, onReveal, onActivities, onSessions = () => {} }: {
    /** (Prompt 52, Phase 5) The client's sessions as this page last read them: Activities' session picker lists them. */
    onSessions?: (sessions: any[]) => void;
    client: Client;
    /** Every client Clients read: the live line names another client's live session by its name. */
    clients?: Client[];
    /** (Prompt 71) The sessions Clients read, every client's it may see: the live line names a live session only when it is held and has not ended. */
    others?: any[];
    /** The signed-in person's access (lib/access); null where nobody is signed in (the local server's PIN gives a legacy admin's). */
    access?: any;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    /** (Prompt 49) Edit session opened or closed, for the breadcrumb; and this tab brought into sight before the form asks something. */
    onEditingSession?: (editing: boolean) => void;
    onReveal?: () => void;
    /** (Prompt 52, Phase 4) A session's View activities; absent when the person's role does not reach Activities. */
    onActivities?: (sessionId: string) => void;
  } = $props();

  let settings = $state<any>(null);
  /** (Prompt 72) How many joined each of this client's live sessions: read in the batch the page already sends, for the ones known to be live. */
  let joined = $state<Record<string, number> | null>(null);
  let asked: string[] = [];
  const liveKnown = () => heldLive([...sessions, ...others].filter((row) => row.clientId === client.id)).map((row) => row.id);
  let sessions = $state<any[]>([]);
  let users = $state<any[]>([]);
  let assignments = $state<any[]>([]);
  /** A session just planned with its own team: the team panel opens on it. */
  let teamFor = $state<string | null>(null);
  /** (Prompt 33) Whether Add session or Add team member is open. */
  let planning = $state(false);
  let teaming = $state(false);
  const counts = $derived(workspaceCounts({ sessions, assignments, clientId: client.id }));
  const two = (count: number) => String(count).padStart(2, '0');

  const fiscalStartMonth = $derived(settings?.fiscalYearStartMonth ?? DEFAULT_FISCAL_START);

  const loader = createLoader({
    read: () => Promise.all([
      dataService.readLists([{ list: 'appsettings' }, { list: 'sessions', where: { clientId: client.id } }, ...liveTrackQueries(asked = liveKnown())]),
      dataService.listAccessRecords('users'),
      dataService.listAccessRecords('roleassignments'),
    ]),
    adopt: ([[settingRows, sessionRows, ...trackRows], people, roles]) => {
      const found = countsBySession(trackRows.flat() as any[]);
      joined = Object.fromEntries(asked.map((id) => [id, found[id] ?? 0]));
      settings = (settingRows as any[]).find((row) => row.id === 'default') ?? null;
      sessions = sessionRows as any[];
      onSessions(sessions);
      users = [...(people as any[])].sort((a, b) => String(a.fullName || a.email || a.id).localeCompare(String(b.fullName || b.email || b.id)));
      assignments = roles as any[];
    },
    isEmpty: ([[, sessionRows]]) => (sessionRows as any[]).length === 0,
    words: 'Could not load this client\'s sessions and team.',
  });

  /** After a change: read again, then say what was done. */
  async function changed(words: string) {
    try {
      await loader.refresh();
      onToast(words, 'success');
    } catch (cause) {
      loader.fail(cause, 'Could not read this client again.');
    }
  }

  async function planned(words: string, sessionId: string, ownTeam: boolean) {
    await changed(words);
    if (ownTeam) teamFor = sessionId; // (the team panel opens its form on it, and takes the focus)
  }
</script>

<section class="workspace" aria-label="Session and team" aria-busy={loader.loading}>
  <AsyncPanel {loader}>
  {#snippet skeleton()}<p class="muted" role="status">Loading sessions and team...</p>{/snippet}
  {#snippet content()}
    <dl class="ws-stats">
      <div class="ws-stat"><dt>Past sessions</dt><dd data-testid="past-sessions">{two(counts.past)}</dd></div>
      <div class="ws-stat"><dt>Client team members</dt><dd data-testid="team-members">{two(counts.team)}</dd></div>
    </dl>
    <p class="ws-live" data-testid="live-line"><Icon name="info" size={16} />{liveLine({ sessions: [...sessions, ...others.filter((other) => other.clientId !== client.id)], client })}</p>
    <ClientSessions {client} {access} {sessions} {joined} {users} {assignments} {fiscalStartMonth} bind:open={planning} onPlanned={(words, id, ownTeam) => void planned(words, id, ownTeam)}
      onSaved={changed} onStale={loader.refresh} onEditing={onEditingSession} {onReveal} {onToast} {onActivities} />
    <ClientTeam {client} {access} {sessions} {users} {assignments} preset={teamFor} bind:open={teaming} onChanged={(words) => void changed(words)} {onToast} />
  {/snippet}
  </AsyncPanel>
</section>

<style>
  .workspace {
    display: grid;
    gap: var(--adm-s5);
  }

  .workspace > :global(*) {
    margin: 0;
  }

  /* (Prompt 52, Phase 4; design page 17) Sessions and Team access each on a card; the two counts on cards of their own, figure over words; the
     live line on the green wash across the page. */
  .workspace > :global(.part) {
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
  }

  .ws-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--adm-s4);
  }

  .ws-stat {
    display: flex;
    flex-direction: column-reverse;
    gap: 0.35rem;
    padding: var(--adm-s5);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
  }

  .ws-stat dt {
    color: var(--adm-text-2);
  }

  .ws-stat dd {
    margin: 0;
    font-size: var(--adm-fs-figure);
    font-weight: var(--fw-bold);
    line-height: 1.2;
  }

  /* (Across the page: the page's measure for running text, .shell__body p, is not for a line on a band.) */
  .workspace > p.ws-live {
    display: flex;
    max-width: none;
    align-items: center;
    gap: 0.5rem;
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
  }
</style>
