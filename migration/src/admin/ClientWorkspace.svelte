<script lang="ts">
  // A client's page (Prompt 21, Phase 3; wireframe boards 5 and 6), opened from Clients: its sessions, planned ahead and several a day
  // (ClientSessions.svelte: the list and New session), and its team (ClientTeam.svelte: who may run, design or look at its sessions). It reads, once
  // and again after each change, the settings item and the client's sessions (one request on SharePoint), and the people and their roles (read
  // whole, as People does). What may be done here is the role matrix's (can(), lib/access): an Admin plans and picks the team, a Producer starts a
  // session on Today. The data layer asks the same before every write. Prompt 22: About this client (ClientAbout.svelte), its Industry and Region,
  // shown as labels under its name. Prompt 45: the Session and team tab of the client's workspace (AdminClients.svelte draws its header, tab
  // cards and way back): Industry and region, the one-live note, Sessions, Team.
  import { onMount, type Snippet } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import { DEFAULT_FISCAL_START, ONE_LIVE_LIMIT } from '../lib/admin/session-plan.js';
  import ClientAbout from './ClientAbout.svelte';
  import ClientSessions from './ClientSessions.svelte';
  import ClientTeam from './ClientTeam.svelte';

  type Client = { id: string; name: string; slug?: string; status?: string; logoUrl?: string | null; industry?: string | null; region?: string | null };

  let { client, clients = [], access = null, onEdit, editor, onToast, onTags, onEditingSession, onReveal }: {
    client: Client;
    /** Every client Clients read: the suggestions for Industry and Region. */
    clients?: Client[];
    /** The signed-in person's access (lib/access); null where nobody is signed in (the local server's PIN gives a legacy admin's). */
    access?: any;
    /** (Prompt 33) Opens Clients' own editor of this client's details; `editor` is that form, drawn in Client details when it is open. */
    onEdit?: () => void;
    editor?: Snippet;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    /** (Prompt 45) Its Industry and Region as just saved, for the clients list it goes back to. */
    onTags?: (tags: { industry: string; region: string }) => void;
    /** (Prompt 49) Edit session opened or closed, for the breadcrumb; and this tab brought into sight before the form asks something. */
    onEditingSession?: (editing: boolean) => void;
    onReveal?: () => void;
  } = $props();

  let settings = $state<any>(null);
  let sessions = $state<any[]>([]);
  let users = $state<any[]>([]);
  let assignments = $state<any[]>([]);
  let loading = $state(true);
  let error = $state('');
  /** A session just planned with its own team: the team panel opens on it. */
  let teamFor = $state<string | null>(null);
  /** (Prompt 33) Whether Add session or Add team member is open. */
  let planning = $state(false);
  let teaming = $state(false);
  /** Its Industry and Region as saved here (Prompt 45: Clients' list takes them through onTags). */
  let tags = $state<{ industry: string; region: string } | null>(null);
  const shown = $derived({ ...client, ...(tags ?? {}) });

  const fiscalStartMonth = $derived(settings?.fiscalYearStartMonth ?? DEFAULT_FISCAL_START);

  async function load() {
    const [[settingRows, sessionRows], people, roles] = await Promise.all([
      dataService.readLists([{ list: 'appsettings' }, { list: 'sessions', where: { clientId: client.id } }]),
      dataService.listAccessRecords('users'),
      dataService.listAccessRecords('roleassignments'),
    ]);
    settings = (settingRows as any[]).find((row) => row.id === 'default') ?? null;
    sessions = sessionRows as any[];
    users = [...(people as any[])].sort((a, b) => String(a.fullName || a.email || a.id).localeCompare(String(b.fullName || b.email || b.id)));
    assignments = roles as any[];
    error = '';
  }

  onMount(() => {
    void load().catch((cause) => { error = errorText(cause, 'Could not load this client\'s sessions and team.'); })
      .finally(() => { loading = false; });
  });

  /** After a change: read again, then say what was done. */
  async function changed(words: string) {
    try {
      await load();
      onToast(words, 'success');
    } catch (cause) {
      error = errorText(cause, 'Could not read this client again.');
    }
  }

  async function planned(words: string, sessionId: string, ownTeam: boolean) {
    await changed(words);
    if (ownTeam) teamFor = sessionId; // (the team panel opens its form on it, and takes the focus)
  }
</script>

<section class="workspace" aria-label="Session and team" aria-busy={loading}>
  {#if loading}<p class="muted" role="status">Loading sessions and team...</p>
  {:else if error}<p class="error" role="alert">{error}</p>
  {:else}
    <ClientAbout client={shown} {clients} {access} onSaved={(saved) => { tags = saved; onTags?.(saved); }} {onToast} {onEdit} />
    {@render editor?.()}
    <p class="adm-message" data-testid="one-live-limit">{ONE_LIVE_LIMIT}</p>
    <ClientSessions {client} {access} {sessions} {settings} {users} {assignments} {fiscalStartMonth} bind:open={planning} onPlanned={(words, id, ownTeam) => void planned(words, id, ownTeam)}
      onSaved={changed} onStale={load} onEditing={onEditingSession} {onReveal} {onToast} />
    <ClientTeam {client} {access} {sessions} {users} {assignments} preset={teamFor} bind:open={teaming} onChanged={(words) => void changed(words)} {onToast} />
  {/if}
</section>

<style>
  .workspace {
    display: grid;
    gap: var(--adm-s5);
  }

  .workspace > :global(*) {
    margin: 0;
  }

  /* (Prompt 45, design page 5) Sessions and Team each on a card; the one-live note across the page. */
  .workspace > :global(.part) {
    padding: var(--adm-s5);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    background: var(--adm-surface);
  }
</style>
