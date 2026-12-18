<script lang="ts">
  import Select from './ui/Select.svelte';
  import { livePointer } from '../lib/admin/today-sessions.js';
  import { tick, untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { activitiesOfClient, defaultClientId, lastClientId, rememberClient } from '../lib/admin/admin-content.js';
  import { CONTENT_VIEWS, DEFAULT_VIEW, lookWord, viewById } from '../lib/admin/admin-content-views.js';
  import { focusHeading } from '../lib/common/focus.js';
  import ActivityPreview from './ActivityPreview.svelte';
  import BrandStudio from './BrandStudio.svelte';
  import ContentActivities from './ContentActivities.svelte';
  import ContentView from './ContentView.svelte';
  import ViewOnly from './ViewOnly.svelte';
  import { contentModes, readQueries, reachOf } from '../lib/access/scope.js';
  import { can } from '../lib/access/can.js';

  type Client = { id: string; name: string; status?: string; theme?: unknown; themeVersion?: number | null; logoUrl?: string | null };
  type Section = { id: string; title: string; enabled: boolean; order?: number; questionIds?: string[]; clientId?: string | null; description?: string | null };
  type Settings = { id: string; activeSessionId?: string | null; activeClientId?: string | null };

  let { access = null, onToast, adminName = '', view = DEFAULT_VIEW, clientRequest = null, rows = null, onView = () => {}, onBrandDirty = () => {}, sessions = [], sessionRequest = null, onSession = () => {} }: {
    /** (Prompt 52, Phase 5) The client's sessions as Clients read them, for Activities' session picker. */
    sessions?: { id: string; clientId?: string; date?: string; startTime?: string; status?: string }[];
    /** The session the address names (?session=; 'template' for the client's template), or null. */
    sessionRequest?: string | null;
    /** The person chose another session in Activities: the address keeps it. */
    onSession?: (id: string) => void;
    /** (Prompt 45) Always drawn inside a client's workspace (AdminClients.svelte), whose tab cards are its strip. */
    embedded?: boolean;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    adminName?: string;
    /** The view showing (CONTENT_VIEWS); the shell keeps it in the address. */
    view?: string;
    /** A client to open on, once (Clients' Brand button), before the one remembered. */
    clientRequest?: string | null;
    /**
     * The rows of the three lists Content reads, as Clients has just read them (its Brand button): taken instead of reading them again, so
     * opening a client's Brand from Clients costs no request, as Brand Studio on Clients did not (brand-studio-sharepoint.spec.ts).
     */
    rows?: { settings: unknown[]; clients: unknown[]; sections: unknown[] } | null;
    /** The person chose another view on the strip. */
    onView?: (view: string) => void;
    /** Brand holds unsaved changes, or no longer does: the workspace's Brand card says so while another tab shows. */
    onBrandDirty?: (dirty: boolean) => void;
    /** The signed-in person's access (Phase 4): which clients Content lists, and which of its two views they may change (lib/access/scope.js). */
    access?: any;
  } = $props();

  // A client's Activities and Brand (Phase 18; inside the client's workspace since Prompt 45, whose tab cards and header replace the old picker
  // and strip): the views of CONTENT_VIEWS, Activities (ContentActivities.svelte) and Brand (BrandStudio.svelte). A view is made the first time it
  // is opened and then kept, out of sight, while another one shows, so a switch loses nothing and asks nothing. The rows come from the clients'
  // list (Clients has just read them), so opening a client's Activities or Brand reads nothing more.
  let clients = $state<Client[]>([]);
  let sections = $state<Section[]>([]);
  let liveClientId = $state<string | null>(null);
  /** The session AppSettings names live, for the session picker's "Live session". */
  let liveSessionId = $state<string | null>(null);
  let clientId = $state('');
  /** The Activities view is changing something: the picker waits. */
  let busy = $state(false);
  /** Brand holds unsaved changes (its strip tab says so while another view shows). */
  let brandDirty = $state(false);
  /** The views made for this client so far. */
  let opened = $state<string[]>([]);
  /** Where the page was scrolled to in each view, to come back to it. */
  const scrolled: Record<string, number> = {};
  /** "Preview an activity in this look...", from the Brand view: the activity chosen, and the preview open. */
  let bridgeId = $state('');
  let bridgePreview = $state<Section | null>(null);

  const client = $derived(clients.find((entry) => entry.id === clientId) ?? null);
  /** Which views of this client the person may change; the rest are shown to read (a role with no access sees every client's content as 'edit': the page had no roles). */
  const modes = $derived(access && clientId ? contentModes(access, clientId) : { activities: 'edit', brand: 'edit' });
  const mayUse = $derived(Boolean(access && clientId) && can(access, 'templates.use', { clientId }));
  const owned = $derived(activitiesOfClient(sections, clientId));
  const look = $derived(lookWord(client));
  const bridgeSection = $derived(owned.find((section) => section.id === bridgeId) ?? owned[0] ?? null);

  const byName = (a: Client, b: Client) => a.name.localeCompare(b.name);
  const panelId = (id: string) => `content-view-${id}`;

  // The view showing is one of the views made.
  $effect(() => {
    const current = view;
    if (!untrack(() => opened).includes(current)) opened = [...untrack(() => opened), current];
  });

  type ContentRead = [Settings[], Client[], Section[]];

  // (Phase 4: a role that holds some clients reads those clients and their activities; a global role sends the three plain reads, as always.)
  const given = untrack(() => rows);
  const reach = untrack(() => (access ? reachOf(access) : null));
  const scoped = Boolean(reach && !reach.all);

  /** (Prompt 72, Phase 2) The settings rows with live read off the sessions marked live, as the screens below still take it. */
  const pointerRows = (settingRows: unknown, liveRows: unknown) => [livePointer((settingRows as { id: string }[]).find((row) => row.id === 'default') ?? null, liveRows as never[])];

  /** One batch on SharePoint: who is live, the clients, and every activity (or the same three as Clients has just read them). */
  async function read(): Promise<ContentRead> {
    if (given) return [given.settings, given.clients, given.sections] as unknown as ContentRead;
    if (scoped) {
      const wanted = [{ list: 'clients' }, { list: 'sections' }].map(({ list }) => readQueries(reach!, list as 'clients' | 'sections'));
      const live = readQueries(reach!, 'sessions').map((query) => ({ ...query, where: { ...(query.where ?? {}), isLive: true } }));
      const answers = await dataService.readLists([{ list: 'appsettings' }, ...wanted.flat(), ...live]) as unknown as unknown[][];
      const after = 1 + wanted[0].length + wanted[1].length;
      return [pointerRows(answers[0], answers.slice(after).flat()), answers.slice(1, 1 + wanted[0].length).flat(), answers.slice(1 + wanted[0].length, after).flat()] as unknown as ContentRead;
    }
    const [settingRows, clientRows, sectionRows, liveRows] = await dataService.readLists([{ list: 'appsettings' }, { list: 'clients' }, { list: 'sections' }, { list: 'sessions', where: { isLive: true } }]) as unknown as unknown[][];
    return [pointerRows(settingRows, liveRows), clientRows, sectionRows] as unknown as ContentRead;
  }

  // Through the one loader (Prompt 51, lib/admin/loader.svelte.ts). (Prompt 26: a global role's three reads are drawn at once from what this page
  // last read, and read again behind, lib/admin/list-cache.js; a read behind them that fails says nothing, as what is held stands. Prompt 48: no
  // clients, for a global role, is read once more before it is believed.)
  const loader = createLoader({
    read,
    adopt: adoptRows,
    key: given || scoped ? undefined : 'content',
    writes: () => dataService.writesSent() as number,
    quiet: true,
    isEmpty: given || scoped ? undefined : ([, clientRows]) => clientRows.length === 0,
    words: 'Could not load content.',
  });

  function adoptRows([settingRows, clientRows, sectionRows]: ContentRead) {
    const settings = settingRows.find((row) => row.id === 'default');
    // (The live client is the one AppSettings names: Go live writes it beside the session.)
    const live = settings?.activeSessionId ? settings.activeClientId ?? null : null;
    clients = [...clientRows].sort(byName);
    sections = sectionRows;
    liveClientId = live;
    liveSessionId = settings?.activeSessionId ?? null;
    const asked = untrack(() => clientRequest);
    clientId = asked && clients.some((entry) => entry.id === asked) ? asked : defaultClientId({ clients, liveClientId: live, last: lastClientId(live) });
    rememberClient(clientId, live);
  }

  /**
   * Shows a view. The page comes back to where it was in that view; a view not seen yet starts where the page is, moved only if its heading is
   * out of sight. `focus` 'heading' moves focus there (a click or Enter on the strip); the arrow keys keep it on the strip.
   */
  async function show(id: string, focus: 'heading' | 'none' = 'heading') {
    if (id !== view) {
      scrolled[view] = window.scrollY;
      onView(id);
      await tick();
      const back = scrolled[id];
      if (back !== undefined) window.scrollTo({ top: back });
    }
    const heading = document.getElementById(viewById(id).heading);
    if (heading && scrolled[id] === undefined) {
      const box = heading.getBoundingClientRect();
      if (box.top < 0 || box.bottom > window.innerHeight) heading.scrollIntoView({ block: 'nearest' });
    }
    if (focus === 'heading' && heading) {
      heading.tabIndex = -1;
      focusHeading(heading);
    }
  }

  /** A guard in a view out of sight is about to ask: show that view first. */
  async function reveal(id: string) {
    if (id !== view) await show(id, 'none');
  }
</script>

<section class="content-panel" aria-busy={loader.loading || busy}>
  <AsyncPanel {loader} label="Loading content..." none={!client}>
  {#snippet failed(words)}<div class="panel-error" role="alert"><h2>Could not load content</h2><p class="muted">{words}</p></div>{/snippet}
  {#snippet empty()}<p class="muted">There are no clients yet. Add one on Clients.</p>{/snippet}
  {#snippet content()}{#if client}
    {#key clientId}
      {#each CONTENT_VIEWS as entry (entry.id)}
        <ContentView id={panelId(entry.id)} labelledBy={`ws-tab-${entry.id}`} shown={view === entry.id} onReveal={() => reveal(entry.id)}>
          {#if opened.includes(entry.id) || view === entry.id}
            {#if entry.component === 'activities'}
              <ViewOnly readOnly={modes.activities !== 'edit'} words={`Your role can look at ${client.name}'s activities but not change them. Ask an admin if you need to.`}>
                <ContentActivities bind:clients bind:sections bind:busy {client} shown={view === entry.id} {look} {onToast} {adminName} {access} {sessions} {sessionRequest} {onSession} {liveSessionId}
                  onEditBrand={() => void show('brand')} />
              </ViewOnly>
            {:else if entry.component === 'brand'}
              <!-- (Prompt 54) Whoever may use a template but not edit the brand (a Producer) gets the screen with its two copy buttons alone. -->
              <ViewOnly readOnly={modes.brand !== 'edit' && !mayUse} words={`Your role can look at ${client.name}'s look but not change it. Ask an admin if you need to.`}>
                <BrandStudio embedded client={client as never} clients={clients as never} {access} applyOnly={modes.brand !== 'edit' && mayUse} {onToast} onDirty={(dirty) => { brandDirty = dirty; onBrandDirty(dirty); }}
                  onSaved={(record) => { clients = clients.map((item) => (item.id === record.id ? { ...item, ...record } : item)); }} />
              </ViewOnly>
              <section class="card content-bridge" aria-labelledby="content-bridge-title">
                <h3 id="content-bridge-title">Preview an activity in this look...</h3>
                {#if owned.length === 0}
                  <p class="muted">{client.name} has no activities yet. Add one under {viewById('activities').label}.</p>
                {:else}
                  <div class="content-bridge__pick">
                    <label class="field__label" for="content-bridge-activity">Activity</label>
                    <Select id="content-bridge-activity" wide={false} value={bridgeSection?.id ?? ''} options={owned.map((section) => ({ value: section.id, label: section.title }))} onchange={(value) => { bridgeId = value; }} describedby="content-bridge-why" />
                    <button class="btn" type="button" disabled={brandDirty || !bridgeSection} aria-describedby="content-bridge-why" onclick={() => { bridgePreview = bridgeSection; }}>Preview</button>
                  </div>
                  <p id="content-bridge-why" class="muted" data-testid="content-bridge-why">{brandDirty ? 'Save to preview your activities in this look.' : 'Opens the activity with its real questions, in the saved look (not unsaved changes).'}</p>
                {/if}
              </section>
            {/if}
          {/if}
        </ContentView>
      {/each}
    {/key}
  {/if}{/snippet}
  </AsyncPanel>

  {#if bridgePreview && client}
    <ActivityPreview section={bridgePreview} {client} onClose={() => { bridgePreview = null; }} {onToast}
      onChange={() => { void dataService.readLists(access ? readQueries(reachOf(access), 'sections') : [{ list: 'sections' }]).then((result) => { sections = (result as unknown as Section[][]).flat(); }).catch(() => {}); }} />
  {/if}
</section>

<style>
  .content-bridge {
    display: grid;
    gap: 0.6rem;
    margin-top: 1.5rem;
    padding: 1rem;
  }

  .content-bridge h3,
  .content-bridge p {
    margin: 0;
  }

  .content-bridge__pick {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 0.6rem;
  }

  .content-bridge__pick .field__label {
    flex: 1 0 100%;
  }

  .content-bridge__pick :global(.fld) {
    min-width: 12rem;
  }

</style>
