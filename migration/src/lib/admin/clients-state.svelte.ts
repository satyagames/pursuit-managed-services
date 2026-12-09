// Admin → Clients, its state and actions (Prompt 51, Phase D: they were admin/AdminClients.svelte's script, moved unchanged). The list of
// clients through the one loader (lib/admin/loader.svelte.ts), the address it follows into a client's workspace and its tabs, the add and edit
// form, archive, restore and delete, and the staff check-in codes; each write goes through the data layer. Its words and rules are
// lib/admin/admin-clients.js. A factory with its state in local runes, handed to the markup as getters (and setters for what the markup binds or
// sets): see lib/admin/today-state.svelte.ts for why not a class.

import { tick, untrack } from 'svelte';
import * as dataService from '../data/dataService.js';
import { PER_PAGE, hashWithPage, pageOfHash, pageRows, pagerState } from '../common/paging.js';
import { focusHeading } from '../common/focus.js';
import { readsEmptyAgain, watchForBatch } from './list-cache.js';
import { createLoader, shortWait } from './loader.svelte.js';
import { mayLeave } from './unsaved.js';
import { defaultClientId, lastClientId, rememberClient } from './admin-content.js';
import { LAST, LIVE, WORKSPACE_TABS, clientKey, clientOfKey, sessionOfHash, workspaceHash, workspaceOfHash, workspaceTabsFor, workspaceView } from './workspace.js';
import { tabKeyTarget } from './router.js';
import { reachOf, readQueries, tabAllowed } from '../access/scope.js';
import { confirmSampleClient, readSessionResponses } from './adminData.js';
import {
  archiveConfirm, clientProblems, clientRows, clientUsage, clientUsedBy, createClientRecord, defaultEventTitle, formOf, isClientLive, qrAddress,
  qrFailureText, recentCodes, setClientStatus, slugProblem, statusToast, tabHeadingId, updateClientRecord, usedByText,
} from './admin-clients.js';
import { liveStatus } from './admin-today.js';
import { copyText, participantPageUrl, qrImage } from './admin-links.js';
import { filterRows } from './clients-list.js';
import { cleanTag, saveClientTags } from './client-tags.js';

export type Client = {
  id: string; name: string; slug?: string; status?: string; logoUrl?: string | null; primaryColor?: string; secondaryColor?: string; createdAt?: string;
  theme?: unknown; themeVersion?: number; industry?: string | null; region?: string | null;
};
export type Session = { id: string; clientId: string; date?: string; status?: string };
export type Section = { id: string; clientId?: string | null; enabled?: boolean };
export type Track = { clientId: string };
export type Token = { id: string; clientId: string; sessionId: string; used?: boolean; expiredAt?: string | null; createdAt?: string };
export type CreatedToken = { id: string; sessionId: string };
export type ClientRead = [{ id: string; activeSessionId?: string; activeClientId?: string }[], Client[], Session[], Section[]];

export type ClientsProps = {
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
};

export function createClients(props: ClientsProps) {
  const onToast = $derived(props.onToast);
  const adminName = $derived(props.adminName ?? '');
  const access = $derived(props.access ?? null);
  const address = $derived(props.address ?? '#clients');
  const onAddress = $derived(props.onAddress ?? (() => {}));
  const onNavigate = $derived(props.onNavigate ?? (() => {}));
  const onPrint = $derived(props.onPrint ?? (() => {}));

  let clients = $state<Client[]>([]);
  let clientsHeading = $state<HTMLElement>();
  let page = $state(pageOfHash(window.location.hash));
  let sessions = $state<Session[]>([]);
  let sections = $state<Section[]>([]);
  let liveClientId = $state<string | null>(null);
  /** AppSettings as last read: handed to Content with the clients and the activities when Brand opens a client there. */
  let settingsRows = $state<unknown[]>([]);
  /** Brand holds unsaved changes (its tab card says so while another tab shows). */
  let brandUnsaved = $state(false);
  let busy = $state(false);
  let editorOpen = $state(false);
  let editing = $state<Client | null>(null);
  let name = $state('');
  let slug = $state('');
  let eventTitle = $state('');
  let eventSubtitle = $state('');
  let welcomeLine = $state('');
  /** (Prompt 52) The drawer's Industry and Region, saved as the client's tags (lib/admin/client-tags.js, with its audit line). */
  let industry = $state('');
  let region = $state('');
  /** (Prompt 52, design page 14) The list's search and its two filters, in the page only. */
  let query = $state('');
  let industryFilter = $state('');
  let statusFilter = $state('');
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
    const read = loader.settled;
    if (loader.loading) return;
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
    // (Prompt 52, Phase 5: the session Activities shows stays in the address.)
    write(workspaceHash(clientKey(next), view, want.activity, sessionOfHash(hash)));
    if (entering) void tick().then(() => { window.scrollTo({ top: 0 }); if (workspaceHeading) focusHeading(workspaceHeading); });
  }
  /** Opens a client on a tab (View details, its "···" menu, a new client). */
  const openClient = (client: Client, tab = 'team') => write(workspaceHash(clientKey(client), tab));
  /** A tab card pressed: its tab, and the focus on Activities' or Brand's heading (as Content's strip did), the page where it was. */
  /** Where the page was in each tab of this client, so a tab comes back where it was left (as Content's strip did; follow() keeps it). */
  let scrolledAt: Record<string, number> = {};
  function openTab(id: string) {
    write(workspaceHash(clientKey(workspace!), id));
    const heading = tabHeadingId(id);
    if (heading) void tick().then(() => { const element = document.getElementById(heading); if (element && document.activeElement !== element) { element.tabIndex = -1; focusHeading(element); } });
  }
  function onTabKey(event: KeyboardEvent, index: number) {
    const next = tabKeyTarget(event.key, index, tabsOf.length, true); // (Prompt 52, Phase 4: the tabs go down a sidebar)
    if (next === null) return;
    event.preventDefault();
    write(workspaceHash(clientKey(workspace!), tabsOf[next].id));
    void tick().then(() => document.getElementById(`ws-tab-${tabsOf[next].id}`)?.focus({ preventScroll: true }));
  }

  const rows = $derived(clientRows({ clients, sessions, sections, liveClientId }));
  /** Whether the role adds, edits and archives clients (the old Clients tab's action); a Designer or a Producer opens their clients' workspaces only. */
  const tabAllowedHere = $derived(!access || tabAllowed(access, 'clients'));
  /** (Prompt 52) The rows the search and the filters leave; the pager pages them. */
  const listRows = $derived(filterRows(rows, { query: query, industry: industryFilter, status: statusFilter }));
  const where = $derived(pagerState({ total: listRows.length, pageSize: PER_PAGE.clients, page }));
  const shownRows = $derived(pageRows(listRows, where));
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

  /** The signed-in person's reach as it is now (a role may change while the page is open). */
  const reachNow = () => (access ? reachOf(access) : null);
  /** Whether the last read went out in a $batch (Prompt 48's warning). */
  let batched: boolean | undefined;

  /** One batch on SharePoint: the clients, who is live, and what the derived columns are made from. */
  async function readOnce(): Promise<ClientRead> {
    // (Each client's counts come from these two grouped reads, never one read a client. The sessions are an index since Prompt 26.)
    // (Prompt 45: a role that holds some clients reads those clients, their sessions and their activities, as Content did; a global role the four.)
    const reach = reachNow();
    const columns = ['clientId', 'date', 'status', 'endedAt'];
    const parts = reach && !reach.all
      ? [readQueries(reach, 'clients'), readQueries(reach, 'sessions').map((query) => ({ ...query, columns })), readQueries(reach, 'sections')]
      : [[{ list: 'clients' }], [{ list: 'sessions', columns }], [{ list: 'sections' }]];
    const wasBatched = watchForBatch();
    try {
      const answers = await dataService.readLists([{ list: 'appsettings' }, ...parts.flat()] as never) as unknown as unknown[][];
      let at = 1;
      return [answers[0], ...parts.map((part) => answers.slice(at, (at += part.length)).flat())] as unknown as ClientRead;
    } finally {
      batched = wasBatched();
    }
  }

  // Through the one loader (Prompt 51, lib/admin/loader.svelte.ts). (Prompt 26: drawn at once from what this page last read, while the read goes on
  // behind; lib/admin/list-cache.js. A write this page sent means it is not held.) (Prompt 48: one empty read does not make the list empty, for a
  // role that reaches every client: it is read once more after a short wait, and never held. The warning is the evidence of it; the skeleton stays
  // meanwhile.)
  const loader = createLoader({
    read: readOnce,
    adopt,
    key: 'clients',
    writes: () => dataService.writesSent() as number,
    isEmpty: ([, clientRows]) => clientRows.length === 0,
    again: () => readsEmptyAgain(reachNow()),
    pause: () => {
      console.warn('PMS clients read: 0 clients', { reach: reachNow() ? 'global' : 'unknown', batched, retry: 1 });
      return shortWait();
    },
    words: 'Could not load clients.',
  });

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
      await loader.refresh();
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
    industry = cleanTag(client?.industry);
    region = cleanTag(client?.region);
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
      const saved = editing ? (await updateClientRecord(dataService, editing, form, { slugLocked }), editing) : ((await createClientRecord(dataService, form)) as Client | null) ?? null;
      // (Prompt 52: the drawer's Industry and Region are the client's tags, saved as ClientAbout saved them until Phase 4 removed it, with their audit line.)
      const tags = { industry: cleanTag(industry), region: cleanTag(region) };
      if (saved && (tags.industry !== cleanTag(saved.industry) || tags.region !== cleanTag(saved.region))) await saveClientTags(dataService, access, { id: saved.id, industry: saved.industry ?? undefined, region: saved.region ?? undefined }, tags);
      editorOpen = false;
      onToast(`Saved ${form.name}`, 'success');
      await loader.refresh();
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
    if (status === 'archived' && !window.confirm(archiveConfirm(client.name))) return;
    busy = true;
    try {
      await setClientStatus(dataService, client, status);
      onToast(statusToast(client.name, status), 'success');
      await loader.refresh();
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
      const usedBy = clientUsedBy({ sessions: usage.sessions.length, tracks: usage.tracks.length, tokens: usage.tokens.length, live: usage.live, activities, answers });
      if (usedBy.length) {
        onToast(usedByText(client.name, usedBy), 'error');
        return;
      }
      if (!window.confirm(`Delete ${client.name}?`)) return;
      await dataService.deleteClient(client.id);
      onToast('Client deleted', 'success');
      await loader.refresh();
    } catch (cause) {
      onToast(cause instanceof Error ? cause.message : 'Could not delete this client.', 'error');
    } finally {
      busy = false;
    }
  }

  // ---- Check-in codes for iPads (staff sign-in). Guests with personal codes are under Guests and QR. ----

  async function generateQr(client: Client) {
    busy = true;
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
      onToast(qrFailureText(cause, client.name), 'error');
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
    const address = qrAddress(qrBase);
    if (address.warning) qrWarning = address.warning;
    if (address.ok) {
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
      onToast(qrFailureText(cause, qrClient.name), 'error');
    } finally {
      busy = false;
    }
  }

  async function copyQrLink() {
    await copyText(qrUrl, document.querySelector<HTMLInputElement>('#qr-url'));
    onToast('Link copied', 'success');
  }

  function statusOf(token: Token) { return dataService.qrTokenStatus(token); }

  // What the markup reads (and sets), and the actions it calls.
  return {
    get clients() { return clients; }, set clients(value) { clients = value; },
    get clientsHeading() { return clientsHeading; }, set clientsHeading(value) { clientsHeading = value; },
    get sections() { return sections; }, get sessions() { return sessions; }, get liveClientId() { return liveClientId; },
    get settingsRows() { return settingsRows; }, get brandUnsaved() { return brandUnsaved; }, set brandUnsaved(value) { brandUnsaved = value; },
    get busy() { return busy; }, get editorOpen() { return editorOpen; }, set editorOpen(value) { editorOpen = value; },
    get editing() { return editing; }, get name() { return name; }, set name(value) { name = value; },
    get slug() { return slug; }, set slug(value) { slug = value; },
    get eventTitle() { return eventTitle; }, set eventTitle(value) { eventTitle = value; },
    get eventSubtitle() { return eventSubtitle; }, set eventSubtitle(value) { eventSubtitle = value; },
    get welcomeLine() { return welcomeLine; }, set welcomeLine(value) { welcomeLine = value; },
    get slugTouched() { return slugTouched; }, set slugTouched(value) { slugTouched = value; },
    get titleTouched() { return titleTouched; }, set titleTouched(value) { titleTouched = value; },
    get moreOpen() { return moreOpen; }, set moreOpen(value) { moreOpen = value; }, get submitted() { return submitted; },
    get formError() { return formError; }, get qrClient() { return qrClient; }, set qrClient(value) { qrClient = value; },
    get qrToken() { return qrToken; }, set qrToken(value) { qrToken = value; },
    get qrBase() { return qrBase; }, set qrBase(value) { qrBase = value; }, get qrUrl() { return qrUrl; }, get qrSvg() { return qrSvg; },
    get qrWarning() { return qrWarning; }, get qrSessionDate() { return qrSessionDate; }, get qrCodes() { return qrCodes; },
    get editingSession() { return editingSession; }, set editingSession(value) { editingSession = value; }, get workspace() { return workspace; },
    get view() { return view; }, set view(value) { view = value; }, get opened() { return opened; },
    /** (Prompt 52, Phase 5) The session the address names for Activities (?session=, View activities), or null. */
    get session() { return sessionOfHash(address); },
    get workspaceHeading() { return workspaceHeading; }, set workspaceHeading(value) { workspaceHeading = value; }, get notice() { return notice; },
    get inWorkspace() { return inWorkspace; }, get tabsOf() { return tabsOf; }, write, openClient, openTab, onTabKey, get rows() { return rows; },
    get tabAllowedHere() { return tabAllowedHere; }, get where() { return where; }, get shownRows() { return shownRows; }, goToPage,
    get listRows() { return listRows; }, get query() { return query; }, set query(value) { query = value; page = 1; },
    get industryFilter() { return industryFilter; }, set industryFilter(value) { industryFilter = value; page = 1; },
    get statusFilter() { return statusFilter; }, set statusFilter(value) { statusFilter = value; page = 1; },
    get industry() { return industry; }, set industry(value) { industry = value; }, get region() { return region; }, set region(value) { region = value; },
    get slugLocked() { return slugLocked; }, get slugText() { return slugText; }, get problems() { return problems; },
    get loader() { return loader; }, confirmSample, openEditor, nameChanged, saveClient, changeStatus, removeClient, generateQr, paintQr,
    createNewToken, copyQrLink, statusOf, get onToast() { return onToast; }, get adminName() { return adminName; }, get access() { return access; },
    get onNavigate() { return onNavigate; }, get onPrint() { return onPrint; },
  };
}
