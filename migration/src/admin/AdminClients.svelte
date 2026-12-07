<script lang="ts">
  import { errorText } from '../lib/admin/session-notice.js';
  import { onMount, tick, untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { PER_PAGE, hashWithPage, pageOfHash, pageRows, pagerState } from '../lib/common/paging.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { heldRead, holdRead, readClientsAgain, watchForBatch } from '../lib/admin/list-cache.js';
  import { createPageWatcher } from '../lib/common/page-watch.js';
  import Pager from './ui/Pager.svelte';
  import Icon from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';
  import MoreMenu from './MoreMenu.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import AdminContent from './AdminContent.svelte';
  import AdminGuests from './AdminGuests.svelte';
  import { mayLeave } from '../lib/admin/unsaved.js';
  import { defaultClientId, lastClientId, rememberClient } from '../lib/admin/admin-content.js';
  import { LAST, LIVE, WORKSPACE_TABS, clientKey, clientOfKey, workspaceHash, workspaceOfHash, workspaceTabsFor, workspaceView } from '../lib/admin/workspace.js';
  import { tabKeyTarget } from '../lib/admin/router.js';
  import { reachOf, readQueries, tabAllowed } from '../lib/access/scope.js';
  import SampleNotice from './SampleNotice.svelte';
  import ClientTagChips from './ClientTagChips.svelte';
  import ClientWorkspace from './ClientWorkspace.svelte';
  import { confirmSampleClient, readSessionResponses } from '../lib/admin/adminData.js';
  import {
    MAX_CLIENT_NAME, clientProblems, clientRows, clientUsage, createClientRecord, defaultEventTitle, formOf, isClientLive, recentCodes, setClientStatus, slugProblem,
    updateClientRecord,
  } from '../lib/admin/admin-clients.js';
  import { liveStatus } from '../lib/admin/admin-today.js';
  import { copyText, participantPageUrl, qrImage } from '../lib/admin/admin-links.js';

  type Client = {
    id: string; name: string; slug?: string; status?: string; logoUrl?: string | null; primaryColor?: string; secondaryColor?: string; createdAt?: string;
    theme?: unknown; themeVersion?: number; industry?: string | null; region?: string | null;
  };
  type Session = { id: string; clientId: string; date?: string; status?: string };
  type Section = { id: string; clientId?: string | null; enabled?: boolean };
  type Track = { clientId: string };
  type Token = { id: string; clientId: string; sessionId: string; used?: boolean; expiredAt?: string | null; createdAt?: string };
  type CreatedToken = { id: string; sessionId: string };

  let { onToast, adminName = '', access = null, address = '#clients', onAddress = () => {}, onNavigate = () => {}, onPrint = () => {} }: {
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    adminName?: string;
    /** The signed-in person's access (lib/access): which clients are listed, which workspace tabs are drawn, who may plan and pick the team. */
    access?: any;
    /** Prompt 45: the address (#clients, or a client's workspace, lib/admin/workspace.js); the screen follows it and writes it with onAddress. */
    address?: string;
    onAddress?: (hash: string) => void;
    /** Opens another tab (Today, from Guests & QR). */
    onNavigate?: (tab: string) => void;
    /** Opens the guests' QR sheet. */
    onPrint?: () => void;
  } = $props();
  type ClientRead = [{ id: string; activeSessionId?: string; activeClientId?: string }[], Client[], Session[], Section[]];
  const localHosts = ['localhost', '127.0.0.1', '[::1]'];

  let clients = $state<Client[]>([]);
  let clientsHeading = $state<HTMLElement>();
  let page = $state(pageOfHash(window.location.hash));
  let sessions = $state<Session[]>([]);
  let sections = $state<Section[]>([]);
  let liveClientId = $state<string | null>(null);
  /** AppSettings as last read: handed to Content with the clients and the activities when Brand opens a client there. */
  let settingsRows = $state<unknown[]>([]);
  let loading = $state(true);
  /** This visit's own read has come back (or failed): not only the one held from earlier. */
  let fresh = $state(false);
  /** Brand holds unsaved changes (its tab card says so while another tab shows). */
  let brandUnsaved = $state(false);
  let busy = $state(false);
  let error = $state('');
  let editorOpen = $state(false);
  let editing = $state<Client | null>(null);
  let name = $state('');
  let slug = $state('');
  let eventTitle = $state('');
  let eventSubtitle = $state('');
  let welcomeLine = $state('');
  let slugTouched = $state(false);
  let titleTouched = $state(false);
  /** More details: open when editing, shut for a new client; after that the person decides (an expression here was re-applied on each key). */
  let moreOpen = $state(false);
  let submitted = $state(false);
  let formError = $state('');
  let qrClient = $state<Client | null>(null);
  let qrToken = $state<CreatedToken | null>(null);
  let qrBase = $state('');
  let qrUrl = $state('');
  let qrSvg = $state('');
  let qrWarning = $state('');
  let qrSessionDate = $state('');
  let qrCodes = $state<Token[]>([]);
  /** (Prompt 49) Whether the workspace's Edit session form is open. */
  let editingSession = $state(false);
  /** The client whose workspace is open (Prompt 45, design pages 5 to 17): a page of its own in the list's place, with four tab cards. */
  let workspace = $state<Client | null>(null);
  /** Its tab showing, and the tabs made so far: a tab is made the first time it is opened and kept, out of sight, while another shows. */
  let view = $state('team');
  let opened = $state<string[]>([]);
  let workspaceHeading = $state<HTMLElement>();
  /** "Open a client, then Guests & QR.": an old #guests address with nothing live. */
  let notice = $state('');
  /** (Prompt 33) The client's own details are being edited from its page: the editor is drawn there, by Industry and region. */
  const inWorkspace = $derived(Boolean(workspace && editing && editing.id === workspace.id));
  const shownTabs = $derived(workspace ? workspaceTabsFor(access, workspace.id) : []);
  const tabsOf = $derived(WORKSPACE_TABS.filter((tab) => shownTabs.includes(tab.id)));

  /** Writes the address (and the shell's copy of it). */
  function write(hash: string) {
    if (window.location.hash !== hash) try { window.history.replaceState(window.history.state, '', hash); } catch { /* the screen still follows */ }
    onAddress(hash);
  }
  const here = () => (workspace ? workspaceHash(clientKey(workspace), view) : '#clients');

  // The screen follows the address once the clients are read: the list, or a client's workspace on one of its tabs. Leaving a client asks first
  // when a tab holds unsaved changes (Brand), and the address goes back when the person stays. @last and @live wait for this visit's own read:
  // the read held from earlier may name a client that is no longer live.
  $effect(() => {
    const hash = address;
    const read = fresh;
    if (loading) return;
    const key = workspaceOfHash(hash)?.key;
    if (read || (key !== LAST && key !== LIVE)) untrack(() => void follow(hash));
  });
  async function follow(hash: string) {
    const want = workspaceOfHash(hash);
    let next: Client | null = null;
    if (want) {
      const id = want.key === LIVE ? liveClientId : want.key === LAST ? defaultClientId({ clients, liveClientId, last: lastClientId(liveClientId) }) : null;
      next = want.key === LIVE || want.key === LAST ? clients.find((client) => client.id === id) ?? null : clientOfKey(clients, want.key);
      notice = !next && want.key === LIVE ? 'Open a client, then Guests & QR.' : '';
    }
    if (workspace && next?.id !== workspace.id) {
      if (!(await mayLeave())) { write(here()); return; }
      workspace = null;
      opened = [];
      brandUnsaved = false;
    }
    if (!next || !want) { write('#clients'); return; }
    const entering = !workspace || workspace.id !== next.id;
    if (entering) scrolledAt = {};
    workspace = next;
    rememberClient(next.id, liveClientId);
    const was = view;
    view = workspaceView(workspaceTabsFor(access, next.id), want.view);
    if (!entering && was !== view) {
      scrolledAt[was] = window.scrollY;
      const back = scrolledAt[view];
      // (The tab may still be growing as it is drawn: try again over a few frames until the page reaches that place.)
      if (back !== undefined) void tick().then(() => { let tries = 0; const go = () => { window.scrollTo({ top: back }); if (Math.abs(window.scrollY - back) > 1 && ++tries < 20) requestAnimationFrame(go); }; go(); });
    }
    if (!opened.includes(view)) opened = [...opened, view];
    write(workspaceHash(clientKey(next), view, want.activity));
    if (entering) void tick().then(() => { window.scrollTo({ top: 0 }); if (workspaceHeading) focusHeading(workspaceHeading); });
  }
  /** Opens a client on a tab (View details, its "···" menu, a new client). */
  const openClient = (client: Client, tab = 'team') => write(workspaceHash(clientKey(client), tab));
  /** A tab card pressed: its tab, and the focus on Activities' or Brand's heading (as Content's strip did), the page where it was. */
  /** Where the page was in each tab of this client, so a tab comes back where it was left (as Content's strip did; follow() keeps it). */
  let scrolledAt: Record<string, number> = {};
  function openTab(id: string) {
    write(workspaceHash(clientKey(workspace!), id));
    const heading = id === 'brand' ? 'brand-title' : id === 'activities' ? 'activities-heading' : '';
    if (heading) void tick().then(() => { const element = document.getElementById(heading); if (element && document.activeElement !== element) { element.tabIndex = -1; focusHeading(element); } });
  }
  function onTabKey(event: KeyboardEvent, index: number) {
    const next = tabKeyTarget(event.key, index, tabsOf.length);
    if (next === null) return;
    event.preventDefault();
    write(workspaceHash(clientKey(workspace!), tabsOf[next].id));
    void tick().then(() => document.getElementById(`ws-tab-${tabsOf[next].id}`)?.focus({ preventScroll: true }));
  }

  const rows = $derived(clientRows({ clients, sessions, sections, liveClientId }));
  /** Whether the role adds, edits and archives clients (the old Clients tab's action); a Designer or a Producer opens their clients' workspaces only. */
  const tabAllowedHere = $derived(!access || tabAllowed(access, 'clients'));
  const where = $derived(pagerState({ total: rows.length, pageSize: PER_PAGE.clients, page }));
  const shownRows = $derived(pageRows(rows, where));
  /** A change of page: kept in the address, so a reload comes back to it. */
  function goToPage(next: number) {
    page = next;
    try { window.history.replaceState(window.history.state, '', hashWithPage(window.location.hash, next)); } catch { /* the page still changes */ }
    void tick().then(() => { if (clientsHeading) focusHeading(clientsHeading); });
  }
  const editingRow = $derived(editing ? rows.find((row) => row.client.id === editing!.id) ?? null : null);
  const slugLocked = $derived(Boolean(editingRow?.slugLocked));
  const slugText = $derived(slugProblem(slug, { api: dataService, clients, editingId: editing?.id ?? null }));
  const problems = $derived(clientProblems({ name, slug, eventTitle, eventSubtitle, welcomeLine }, { api: dataService, clients, editingId: editing?.id ?? null }));

  onMount(() => {
    let active = true;
    void refresh().catch((cause) => { if (active) error = errorText(cause, 'Could not load clients.'); })
      .finally(() => { if (active) { loading = false; fresh = true; } });
    return () => { active = false; };
  });

  /** One short wait on the page's own kind of timer (a hidden tab waits until it is shown). */
  const shortWait = () => new Promise<void>((done) => {
    const timer = createPageWatcher({ wait: () => 600, check: async () => { timer.stop(); done(); } });
    timer.start();
  });

  /** One batch on SharePoint: the clients, who is live, and what the derived columns are made from. */
  async function refresh() {
    // (Prompt 26: drawn at once from what this page last read, while the read goes on behind; lib/admin/list-cache.js. A write this page sent means it is not held.)
    const held = heldRead('clients', dataService.writesSent() as number);
    if (held && (held as ClientRead)[1].length) { adopt(held as ClientRead); loading = false; }
    // (Each client's counts come from these two grouped reads, never one read a client. The sessions are an index since Prompt 26.)
    // (Prompt 45: a role that holds some clients reads those clients, their sessions and their activities, as Content did; a global role the four.)
    const reach = access ? reachOf(access) : null;
    const columns = ['clientId', 'date', 'status', 'endedAt'];
    const parts = reach && !reach.all
      ? [readQueries(reach, 'clients'), readQueries(reach, 'sessions').map((query) => ({ ...query, columns })), readQueries(reach, 'sections')]
      : [[{ list: 'clients' }], [{ list: 'sessions', columns }], [{ list: 'sections' }]];
    let batched: boolean | undefined;
    const readOnce = async () => {
      const wasBatched = watchForBatch();
      try {
        const answers = await dataService.readLists([{ list: 'appsettings' }, ...parts.flat()] as never) as unknown as unknown[][];
        let at = 1;
        return [answers[0], ...parts.map((part) => answers.slice(at, (at += part.length)).flat())] as unknown as ClientRead;
      } finally {
        const sent = wasBatched();
        batched ??= sent;
      }
    };
    // (Prompt 48: one empty read does not make the list empty. The warning is the evidence of it; the skeleton stays meanwhile.)
    const read = await readClientsAgain(readOnce, reach, () => {
      console.warn('PMS clients read: 0 clients', { reach: reach ? 'global' : 'unknown', batched, retry: 1 });
      return shortWait();
    });
    if (holdRead('clients', read, dataService.writesSent() as number, read[1].length > 0)) adopt(read);
    error = '';
  }

  function adopt([settingRows, clientRowsRead, sessionRows, sectionRows]: ClientRead) {
    clients = clientRowsRead;
    settingsRows = settingRows;
    sessions = sessionRows;
    sections = sectionRows;
    const settings = settingRows.find((row) => row.id === 'default') ?? null;
    const active = settings?.activeSessionId ? sessionRows.find((session) => session.id === settings.activeSessionId) ?? null : null;
    const status = liveStatus({ settings, session: active, clients: clientRowsRead } as never);
    liveClientId = status.live ? status.client.id : null;
  }

  /** "Mark as confirmed" on a sample client (Phase 9b, SAM-2): who and when are stored in its ThemeJson. */
  async function confirmSample(client: Client) {
    if (busy) return;
    busy = true;
    try {
      await confirmSampleClient(client.id, adminName);
      await refresh();
      onToast(`${client.name}: sample content confirmed`, 'success');
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not record the confirmation.', 'error');
    } finally {
      busy = false;
    }
  }

  function openEditor(client: Client | null) {
    editing = client;
    const form = formOf(client);
    name = form.name;
    // A client made before slugs existed has none stored; its session ids use the one its name makes.
    slug = form.slug || (client ? dataService.slugify(client.name) as string : '');
    eventTitle = form.eventTitle || (client ? '' : defaultEventTitle(form.name));
    eventSubtitle = form.eventSubtitle;
    welcomeLine = form.welcomeLine;
    slugTouched = Boolean(client);
    titleTouched = Boolean(client);
    moreOpen = Boolean(client);
    submitted = false;
    formError = '';
    editorOpen = true;
  }

  /** A new client's slug and event title follow its name until someone types in them. */
  function nameChanged() {
    if (editing) return;
    if (!slugTouched) slug = dataService.slugify(name) as string;
    if (!titleTouched) eventTitle = defaultEventTitle(name);
  }

  async function saveClient(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    submitted = true;
    if (Object.keys(problems).length > 0) {
      formError = problems.name ?? problems.slug ?? 'Check the form.';
      return;
    }
    busy = true;
    formError = '';
    const form = { name, slug, eventTitle, eventSubtitle, welcomeLine };
    try {
      const added = !editing;
      if (editing) await updateClientRecord(dataService, editing, form, { slugLocked });
      else await createClientRecord(dataService, form);
      editorOpen = false;
      onToast(`Saved ${form.name}`, 'success');
      await refresh();
      if (workspace) workspace = clients.find((each) => each.id === workspace?.id) ?? workspace;
      // (Prompt 38: a new client opens on its own page, where its sessions, team and QR check-in are the next steps.)
      else if (added) { const made = clients.find((each) => each.slug === form.slug); if (made) openClient(made); }
    } catch (cause) {
      formError = cause instanceof Error ? cause.message : 'Could not save this client.';
    } finally {
      busy = false;
    }
  }

  async function changeStatus(client: Client, status: 'active' | 'archived') {
    if (busy) return;
    if (status === 'archived' && !window.confirm(`Archive ${client.name}? It stops appearing on Today and cannot go live until you restore it. Nothing is deleted.`)) return;
    busy = true;
    try {
      await setClientStatus(dataService, client, status);
      onToast(status === 'archived' ? `${client.name} archived` : `${client.name} restored`, 'success');
      await refresh();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not change this client.', 'error');
    } finally {
      busy = false;
    }
  }

  async function removeClient(client: Client) {
    if (busy) return;
    busy = true;
    try {
      // What is live and what refers to this client, read now: a client that is live today is never deleted, whatever else is
      // true of it. Its sessions are read by the client, and the visits, codes and answers by those sessions: no whole list.
      const usage = await clientUsage(dataService, client.id) as { live: boolean; sessions: Session[]; tracks: Track[]; tokens: Token[] };
      const answers = (await Promise.all(usage.sessions.map((session) => readSessionResponses(session.id))))
        .flat().filter((response) => response.clientId === client.id).length;
      const activities = sections.filter((section) => section.clientId === client.id).length;
      const usedBy = [
        usage.sessions.length > 0 && 'a session',
        usage.tracks.length > 0 && 'a client track',
        usage.tokens.length > 0 && 'a QR token',
        usage.live && "today's live session",
        activities > 0 && `${activities} activit${activities === 1 ? 'y' : 'ies'}`,
        answers > 0 && `${answers} recorded answer${answers === 1 ? '' : 's'}`,
      ].filter(Boolean);
      if (usedBy.length) {
        onToast(`Can't delete ${client.name}: it's used by ${usedBy.join(', ')}.`, 'error');
        return;
      }
      if (!window.confirm(`Delete ${client.name}?`)) return;
      await dataService.deleteClient(client.id);
      onToast('Client deleted', 'success');
      await refresh();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete this client.', 'error');
    } finally {
      busy = false;
    }
  }

  // ---- Check-in codes for iPads (staff sign-in). Guests with personal codes are under Guests and QR. ----

  function qrFailure(cause: unknown, client: Client) {
    const code = (cause as { code?: string } | null)?.code;
    if (['session-not-active', 'session-missing', 'client-session-mismatch'].includes(code ?? '')) return `${client.name} is not live. Go live with it on Today first; a check-in code joins the live session.`;
    if (code === 'visitor-required') return 'The live session is set to guests with personal codes. Make their codes under Guests & QR, inside the client.';
    return cause instanceof Error ? cause.message : 'Could not create a check-in code.';
  }

  async function generateQr(client: Client) {
    busy = true;
    error = '';
    try {
      qrClient = client;
      if (!await isClientLive(dataService, client.id)) {
        throw Object.assign(new Error('not live'), { code: 'session-not-active' });
      }
      qrBase = await participantPageUrl();
      qrToken = await dataService.provisionQrToken(client.id) as CreatedToken;
      await paintQr();
    } catch (cause) {
      qrClient = null;
      onToast(qrFailure(cause, client), 'error');
    } finally {
      busy = false;
    }
  }

  async function paintQr() {
    if (!qrClient || !qrToken) return;
    qrWarning = '';
    qrSvg = '';
    const session = await dataService.getSession(qrToken.sessionId) as Session | null;
    qrSessionDate = session?.date ?? '';
    const base = (() => { try { const value = new URL(qrBase); return /^https?:$/.test(value.protocol) ? value : null; } catch { return null; } })();
    if (!base) qrWarning = 'Enter a full address, like https://your-site/path/index.html.';
    else if (localHosts.includes(base.hostname)) qrWarning = `Participant devices cannot open ${base.hostname}. Enter the address they use.`;
    if (base) {
      qrUrl = (dataService.qrUrl as (id: string, base: string) => string)(qrToken.id, qrBase);
      try {
        qrSvg = await qrImage(qrUrl);
      } catch (cause) {
        qrWarning = cause instanceof Error ? `Could not render the QR image: ${cause.message}` : 'Could not render the QR image.';
      }
    }
    qrCodes = await recentCodes(dataService, qrToken.sessionId, qrClient.id) as Token[];
  }

  async function createNewToken() {
    if (!qrClient || busy) return;
    busy = true;
    try {
      qrToken = await dataService.provisionQrToken(qrClient.id) as CreatedToken;
      await paintQr();
    } catch (cause) {
      onToast(qrFailure(cause, qrClient), 'error');
    } finally {
      busy = false;
    }
  }

  async function copyQrLink() {
    await copyText(qrUrl, document.querySelector<HTMLInputElement>('#qr-url'));
    onToast('Link copied', 'success');
  }

  function statusOf(token: Token) { return dataService.qrTokenStatus(token); }
</script>

{#snippet clientEditor()}
    <section class="content-editor" aria-labelledby="client-editor-heading">
      <h3 id="client-editor-heading">{editing ? `Edit client details: ${editing.name}` : 'Add a client'}</h3>
      <form class="editor-form" onsubmit={saveClient} novalidate>
        <div class="field"><span class="field__line"><label class="field__label" for="client-name">Name</label><span class="field__required">Required</span></span>
          <input id="client-name" class="input" bind:value={name} oninput={nameChanged} required maxlength={MAX_CLIENT_NAME} disabled={busy} aria-invalid={submitted && Boolean(problems.name)} aria-describedby={submitted && problems.name ? 'name-problem' : name.length >= MAX_CLIENT_NAME ? 'name-limit' : undefined} />
          {#if submitted && problems.name}<span id="name-problem" class="error small">{problems.name}</span>
          {:else if name.length >= MAX_CLIENT_NAME}<span id="name-limit" class="muted small">{MAX_CLIENT_NAME} characters: the most a client's name can hold.</span>{/if}
        </div>
        <span class="muted small" id="name-seen">Participants see this name on their screens.{editing ? '' : ' Sessions, the team and QR check-in come next, on the client\'s page.'}</span>
        <!-- (Prompt 38: a new client needs its name only; the rest is folded, with a line of what it holds now. Editing shows it open.) -->
        <details class="adm-fold client-more" bind:open={moreOpen}>
          <summary><Icon name="chevron-right" />More details <span class="adm-fold__summary">Short name {slug || 'from the name'} · title {eventTitle || defaultEventTitle(name) || 'from the name'}</span></summary>
          <div class="editor-form">
        <div class="field"><label class="field__label" for="client-slug">Short name in session ids</label>
          <input id="client-slug" class="input mono" bind:value={slug} oninput={() => { slugTouched = true; }} disabled={busy || slugLocked} autocapitalize="off" autocorrect="off" spellcheck="false" aria-invalid={Boolean(slug) && Boolean(slugText)} aria-describedby="slug-help" />
          <span id="slug-help" class="small" class:muted={!slugText || !slug} class:error={Boolean(slug) && Boolean(slugText)}>
            {#if slugLocked}Locked: this client already has sessions, and their ids start with the slug.
            {:else if slug && slugText}{slugText}
            {:else}Session ids are the slug, the date and the start time, like {slug || 'kroger'}-2026-10-11-0930. a to z, 0 to 9 and hyphens.{/if}
          </span>
        </div>
        <label class="field"><span class="field__label">Event title</span><input class="input" bind:value={eventTitle} oninput={() => { titleTouched = true; }} disabled={busy} placeholder={defaultEventTitle(name) || 'KROGER TRIVIA NIGHT'} /></label>
        <label class="field"><span class="field__label">Subtitle</span><input class="input" bind:value={eventSubtitle} disabled={busy} placeholder="One line under the title on the activities screen" /></label>
        <label class="field"><span class="field__label">Welcome line</span><input class="input" bind:value={welcomeLine} disabled={busy} placeholder={`Welcome to the ${name.trim() || 'Kroger'} experience.`} /></label>
          </div>
        </details>
        <p class="muted small">Colours, the logo, hero art and the background are set in Brand Studio{editing ? '' : ' once the client is added'}.</p>
        {#if formError}<p class="error" role="alert">{formError}</p>{/if}
        <div class="dialog__actions"><button class="btn" type="button" onclick={() => { editorOpen = false; }} disabled={busy}>Cancel</button><button class="btn btn--primary" type="submit" disabled={busy}>{busy ? 'Saving...' : editing ? 'Save client' : 'Add client'}</button></div>
      </form>
    </section>
{/snippet}

{#if workspace}
  {@const client = workspace}
  {@const counts = rows.find((row) => row.client.id === client.id)}
  <!-- Prompt 45 (design pages 5 to 17): a client's workspace, a page of its own: the way back, where it is, its name, and four tab cards. -->
  <section class="panel ws" aria-labelledby="workspace-heading">
    <div class="ws__top">
      <button class="link ws__back" type="button" onclick={() => write('#clients')}><Icon name="arrow-left" size={16} />Back to clients</button>
      <Breadcrumb parts={[{ label: 'Clients', onclick: () => write('#clients') }, { label: client.name }, ...(editingSession && view === 'team' ? [{ label: 'Edit session' }] : [])]} />
    </div>
    <PageHead id="workspace-heading" headClass="ws__head" title={client.name} focusable bind:heading={workspaceHeading}
      description="Plan this client's sessions and choose who runs them; a Producer starts a session on Today.">
      {#snippet extra()}{#if client.id === liveClientId}<span class="chip chip--live" data-testid="ws-state">Live now</span>{:else if client.status === 'archived'}<span class="chip chip--amber" data-testid="ws-state">Archived</span>{/if}{/snippet}
    </PageHead>
    <div class="ws__tabs" role="tablist" aria-label="{client.name}">
      {#each tabsOf as tab, index (tab.id)}
        <button id="ws-tab-{tab.id}" class="ws__tab" type="button" role="tab" aria-selected={view === tab.id} tabindex={view === tab.id ? 0 : -1}
          aria-controls={tab.id === 'activities' || tab.id === 'brand' ? `content-view-${tab.id}` : `ws-panel-${tab.id}`} data-view={tab.id}
          onkeydown={(event) => onTabKey(event, index)} onclick={() => openTab(tab.id)}>
          <span class="ws__name">{tab.label}{#if tab.id === 'activities' && counts}<span>{counts.activities}</span><span class="ws__live">{counts.liveActivities} live</span>{/if}{#if tab.id === 'brand' && brandUnsaved}<span class="ws__flag" data-testid="content-flag-brand"><span class="ws__dot" aria-hidden="true"></span>Unsaved changes</span>{/if}</span>
          <span class="ws__meaning">{tab.meaning}</span>
        </button>
      {/each}
    </div>
    {#key client.id}
      {#if opened.includes('team')}
        <div id="ws-panel-team" role="tabpanel" aria-labelledby="ws-tab-team" hidden={view !== 'team'}>
          <ClientWorkspace {client} {clients} {access} {onToast} onEditingSession={(on) => { editingSession = on; }} onReveal={() => { view = 'team'; }} onTags={(saved) => { clients = clients.map((one) => one.id === client.id ? { ...one, ...saved } : one); }} onEdit={() => openEditor(client)} editor={editorOpen && inWorkspace ? clientEditor : undefined} />
        </div>
      {/if}
      {#if opened.includes('activities') || opened.includes('brand')}
        <div hidden={view !== 'activities' && view !== 'brand'}>
          <AdminContent embedded {access} {onToast} {adminName} view={view === 'brand' ? 'brand' : 'activities'} clientRequest={client.id}
            rows={{ settings: settingsRows, clients, sections }} onView={(next) => write(workspaceHash(clientKey(client), next))} onBrandDirty={(dirty) => { brandUnsaved = dirty; }} />
        </div>
      {/if}
      {#if opened.includes('guests')}
        <div id="ws-panel-guests" role="tabpanel" aria-labelledby="ws-tab-guests" hidden={view !== 'guests'}>
          <AdminGuests embedded clientId={client.id} {access} {onToast} {onNavigate} {onPrint} />
        </div>
      {/if}
    {/key}
  </section>
{:else}
<div class="clients">
  <PageHead headClass="clients__head" title="Clients" focusable bind:heading={clientsHeading}
    description="The clients you visit: open one to plan its sessions and choose its team, or open its Brand to set its look.">
    {#snippet actions()}{#if tabAllowedHere}<button class="btn btn--primary" type="button" onclick={() => openEditor(null)} disabled={busy}>Add client</button>{/if}{/snippet}
  </PageHead>
{#if notice}<p class="adm-message" role="status">{notice}</p>{/if}
<section class="panel clients-panel" aria-busy={loading || busy} aria-label="Clients">
  {#if loading}<div class="adm-card adm-skeleton" aria-hidden="true"><span></span><span></span><span></span><span></span></div><p class="sr-only" role="status">Loading clients...</p>
  {:else if error}<p class="error" role="alert">{error}</p>
  {:else if rows.length === 0}<div class="adm-card adm-empty"><h3>No clients yet</h3><p>Add the first client you visit, then plan its sessions and team.</p>{#if tabAllowedHere}<button class="btn btn--primary" type="button" onclick={() => openEditor(null)} disabled={busy}>Add client</button>{/if}</div>
  {:else}
    <ul class="clients__cards">
      {#each shownRows as row (row.client.id)}
        {@const client = row.client}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <li class="adm-card client-card" class:client-card--live={row.liveNow} class:client-card--archived={row.archived}
          onclick={(event) => { if (!(event.target as HTMLElement).closest('button, a, input, details')) openClient(client); }}>
          <div class="client-card__main">
            <h3 class="client-card__title">{client.name}
              <span class="chip" class:chip--amber={row.archived}>{row.archived ? 'Archived' : 'Active'}</span>
              {#if row.liveNow}<span class="chip chip--live">Live now</span>{/if}
            </h3>
            <ClientTagChips {client} />
            <span class="client-card__meta">{row.activities} activit{row.activities === 1 ? 'y' : 'ies'} ({row.liveActivities} live) | Last live {row.lastLive ?? 'never'}{client.slug ? ` | ${client.slug}` : ''}</span>
            <SampleNotice {client} {busy} onConfirm={() => void confirmSample(client)} />
          </div>
          <div class="client-card__actions">
            <button class="btn" id="sessions-{client.id}" type="button" onclick={() => openClient(client)} disabled={busy} aria-label="View details: {client.name}">View details</button>
            <!-- (Prompt 45: what the old row's buttons did is in the "···" menu; Archive, Restore and Delete still ask first.) -->
            <MoreMenu label="More actions for {client.name}" items={[
              ...workspaceTabsFor(access, client.id).map((id) => ({ label: WORKSPACE_TABS.find((tab) => tab.id === id)!.label, icon: 'chevron-right' as const, onclick: () => openClient(client, id) })),
              { label: 'Generate QR', icon: 'qr', onclick: () => void generateQr(client), disabled: busy || row.archived },
              ...(tabAllowedHere ? [{ label: 'Edit', icon: 'pencil' as const, onclick: () => openEditor(client), disabled: busy },
                row.archived
                  ? { label: 'Restore', icon: 'refresh' as const, onclick: () => void changeStatus(client, 'active'), disabled: busy }
                  : { label: row.liveNow ? 'Archive (not while live)' : 'Archive', icon: 'eye-off' as const, onclick: () => void changeStatus(client, 'archived'), disabled: busy || row.liveNow },
                { label: 'Delete', icon: 'trash' as const, danger: true, onclick: () => void removeClient(client), disabled: busy }] : []),
            ]} />
          </div>
        </li>
      {/each}
    </ul>
    <Pager state={where} label="Pages of clients" onPage={goToPage} />
  {/if}

  {#if editorOpen && !inWorkspace}{@render clientEditor()}{/if}

  {#if qrClient && qrToken}
    <section class="content-editor qr-editor" aria-labelledby="qr-title">
      <h3 id="qr-title">QR check-in · {qrClient.name}</h3>
      <p class="muted">Joins the {qrSessionDate} session. One code per iPad.</p>
      {#if qrSvg}<img class="qr__image" src={qrSvg} alt="QR code that checks an iPad in" />{/if}
      {#if qrWarning}<p class="qr__warn" role="alert">{qrWarning}</p>{/if}
      <label class="field"><span class="field__label">Address the iPads use</span><input class="input" bind:value={qrBase} oninput={() => void paintQr()} inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" /></label>
      <div class="qr__url"><input id="qr-url" class="input" value={qrUrl} readonly aria-label="Check-in link" /><button class="btn" type="button" onclick={() => void copyQrLink()}>Copy</button><a class="btn" href={qrUrl} target="_blank" rel="noopener">Open</a></div>
      <ul class="rows rows--flat">
        {#each qrCodes as token (token.id)}
          <li class="row"><span>...{token.id.slice(-8)}{token.id === qrToken.id ? ' (showing)' : ''}</span><span class="pill pill--{statusOf(token)}">{statusOf(token)}</span>{#if statusOf(token) === 'unused' && token.id !== qrToken.id}<button class="btn btn--small" type="button" onclick={() => { qrToken = { id: token.id, sessionId: token.sessionId }; void paintQr(); }}>Show</button>{/if}</li>
        {/each}
      </ul>
      <div class="dialog__actions"><button class="btn" type="button" onclick={() => void createNewToken()} disabled={busy}>New code</button><button class="btn btn--primary" type="button" onclick={() => { qrClient = null; qrToken = null; }}>Done</button></div>
    </section>
  {/if}
</section>
</div>
{/if}

<style>
  .clients__cards {
    display: grid;
    gap: var(--adm-s4);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* (A narrow window: the buttons go under the words rather than out of the card.) */
  .client-card {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s4);
    min-width: 0;
    cursor: pointer;
  }

  .client-card--live {
    border-color: var(--adm-primary);
  }

  .client-card__main {
    display: grid;
    flex: 1 1 16rem;
    gap: var(--adm-s2);
    min-width: 0;
  }

  .client-card__title {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s2);
    margin: 0;
    font-size: 1.25rem;
  }

  .client-card--archived .client-card__title {
    color: var(--adm-muted);
  }

  .client-card__meta {
    color: var(--adm-text-2);
  }

  .client-card__actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--adm-s2);
  }

  .ws {
    display: grid;
    gap: var(--adm-s5);
  }

  .ws__top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s5);
  }

  /* (Design page 5: a green link, no box; 44 px high as a target.) */
  .ws__back {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    gap: var(--adm-s1);
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-primary);
    font: inherit;
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .ws__back:hover {
    text-decoration: underline;
  }

  /* (Prompt 45 recheck, design page 5: the trail on the Back link's line; the head's own 32 px under it is the grid's gap here.) */
  .ws__top :global(.crumbs__list) {
    margin: 0;
  }

  .ws :global(.ws__head) {
    margin-bottom: 0;
  }

  /* (Prompt 45 recheck, design page 5: the name, with its Live now or Archived chip beside it, and the line of words under both.) */
  .ws :global(.ws__head > div:first-child) {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: var(--adm-s1) var(--adm-s3);
  }

  .ws :global(.ws__head > div:first-child > p) {
    grid-column: 1 / -1;
    grid-row: 2;
  }

  .ws :global(.ws__head > div:first-child > .chip) {
    grid-row: 1;
    grid-column: 2;
    justify-self: start;
  }

  .ws__tabs {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    border-bottom: 1px solid var(--adm-primary);
  }

  .ws__tab {
    display: grid;
    gap: var(--adm-s1);
    margin-bottom: -1px;
    padding: var(--adm-s3) var(--adm-s4);
    border: 0;
    border-bottom: 2px solid transparent;
    border-radius: var(--adm-radius) var(--adm-radius) 0 0;
    background: transparent;
    color: var(--adm-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .ws__tab + .ws__tab {
    box-shadow: -1px 0 0 var(--adm-line-soft);
  }

  .ws__tab:hover {
    background: linear-gradient(var(--adm-primary-wash-2), transparent);
  }

  .ws__tab[aria-selected='true'] {
    border-bottom-color: var(--adm-primary);
    background: linear-gradient(var(--adm-surface), var(--adm-bg));
  }

  .ws__name {
    display: flex;
    gap: var(--adm-s2);
    font-weight: var(--fw-semibold);
  }

  .ws__tab[aria-selected='true'] .ws__name {
    color: var(--adm-primary);
  }

  .ws__live {
    margin-left: auto;
    color: var(--adm-primary);
  }

  .ws__meaning {
    color: var(--adm-text-2);
  }

  .ws__flag {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    color: var(--adm-warn-ink);
    font-size: var(--adm-fs-label);
  }

  .ws__dot {
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: currentColor;
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
</style>
