<script lang="ts">
  import Select from './ui/Select.svelte';
  import { errorText } from '../lib/admin/session-notice.js';
  import { onMount, tick, untrack } from 'svelte';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import { GuestAvatar } from '../preview/index.js';
  import GuestPicture from './GuestPicture.svelte';
  import { clearGuestPicture, picturesLine, setGuestPicture } from '../lib/admin/guest-picture.js';
  import type { Prepared } from '../lib/brand/asset-image.js';
  import * as dataService from '../lib/data/dataService.js';
  import { PER_PAGE, pageRows, pagerState } from '../lib/common/paging.js';
  import { focusHeading } from '../lib/common/focus.js';
  import Pager from './ui/Pager.svelte';
  import Icon, { type IconName } from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';
  import Fold from './ui/Fold.svelte';
  import MoreMenu from './MoreMenu.svelte';
  import Drawer from './ui/Drawer.svelte';
  import Modal from './ui/Modal.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import { INDUSTRIES } from '../lib/schema/industries.js';
  import {
    STATUS_FILTERS, chipWord, deleteCodeLead, deleteGuestCode, filterGuests, generateWords, guestChanges, guestFields, guestProblems, guestSessionChoices, liveWords, needWords,
    noSessionWords, pickGuestSession, qrLine, recallGuestPick, rememberGuestPick, showingWords, stageWords,
  } from '../lib/admin/guests-view.js';
  import { pageStorage, prefsKeyOf } from '../lib/admin/admin-defaults.js';
  import { localDate } from '../lib/admin/admin-today.js';
  import { sessionStatus } from '../lib/admin/today-sessions.js';
  import { loadGuestState, refreshGuestState, type GuestState, type GuestToken, type GuestVisitor } from '../lib/admin/adminData.js';
  import { copyText, participantPageUrl, qrImage, todayHash } from '../lib/admin/admin-links.js';
  import { isAccessDenied } from '../lib/access/access-denied.js';
  import { reachOf, readQueries } from '../lib/access/scope.js';
  import { can } from '../lib/access/can.js';
  import {
    MAX_GUEST_GROUP, MAX_GUEST_NAME, completedTrackIds, csvFileName, guestGroups, guestKey, guestRows, guestsCsv, parseGuestList, pasteSummary, printCards, statusCounts,
  } from '../lib/admin/admin-content.js';

  type QrDisplay = { visitor: GuestVisitor; url: string; image: string };
  type Progress = { label: string; done: number; total: number };
  let { access = null, onToast, onNavigate, onPrint, embedded = false, clientId = null, clientName = '', addressKey = '', sessions = [], liveSessionId = null,
    sessionRequest = null, onSession = () => {} }: {
    /** (Prompt 45) Drawn as a client's Guests & QR tab: the workspace's header stands for this screen's. */
    embedded?: boolean;
    /** The client whose workspace this is: its sessions are the picker's choices. */
    clientId?: string | null;
    /** (Prompt 66) The client's name and its key in the address (#clients/<key>), for the empty state's words and its button. */
    clientName?: string;
    addressKey?: string;
    /** (Prompt 66) The client's sessions as the workspace read them (no read of its own for the picker), and the live one as it last read it. */
    sessions?: any[];
    liveSessionId?: string | null;
    /** (Prompt 66) The session the address names (?session=), and what keeps a pick in the address. */
    sessionRequest?: string | null;
    onSession?: (id: string) => void;
    /** The signed-in person's access (Phase 4): the live session is shown only when it is one they hold. */
    access?: any;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    onNavigate: (tab: string) => void;
    /** Opens the print-optimised view of the QR cards, for the session shown. */
    onPrint: (sessionId: string) => void;
  } = $props();

  // (Prompt 52, Phase 7; design pages 38 to 44) The head with Add guest, the live banner with Export CSV and Print QR sheet, four counts, then the
  // Guest list: its line and Generate missing codes, a search and a status filter, and the rows (Guest, Group, QR status, Show or Generate QR,
  // Edit guest and "···": Copy link, Download PNG, Print, Replace code, Delete QR code, Disable). Add and Edit guest are a drawer (name, group,
  // Industry and Region, picture), the QR code a dialog, Delete QR code a dialog. Paste a list stays, in a drawer of its own.
  // (Prompt 66) Guests and QR works on the session picked in its header: any session of this client that is live or upcoming, so an organiser prints
  // the codes beforehand, or its latest ended one, read only (the data layer refuses a guest or a code for an ended session or an archived client).
  // Whether another client is live does not matter here. Every status is read from the roster, the codes, the tracks and the answers.
  let guestState = $state<GuestState | null>(null);
  /** The live session's id, as the workspace read it and then as this screen's reads find it. */
  let liveId = $state<string | null>(untrack(() => liveSessionId));
  const prefsKey = $derived(prefsKeyOf(access?.person ?? null));
  const choices = $derived(clientId ? guestSessionChoices(sessions, { clientId, liveId, today: localDate() }) : []);
  /** The session picked: '' until the first read chooses, and when the client has none to offer. */
  let pickedId = $state('');
  // (Prompt 71: the banner's stage from the one rule, lib/admin/today-sessions.js; Live, Ended, else Upcoming as Prompt 66 drew it.)
  const stage = $derived(choices.find((choice) => choice.value === pickedId)?.stage ?? ({ live: 'live', ended: 'ended' } as Record<string, 'live' | 'ended'>)[sessionStatus(guestState?.session, liveId, localDate())] ?? 'upcoming');
  /** The guest drawer: Add guest, or Edit guest of one guest; its fields. */
  let form = $state<{ mode: 'add' } | { mode: 'edit'; visitor: GuestVisitor } | null>(null);
  let visitorName = $state('');
  let visitorIndustry = $state('');
  let visitorRegion = $state('');
  /** The group select's "New group" was chosen: the field for its name shows. */
  let newGroup = $state(false);
  let submitted = $state(false);
  let pasteDrawer = $state(false);
  let statusFilter = $state('');
  let howOpen = $state(false);
  /** Delete QR code's dialog: the guest, and the code. */
  let deletingCode = $state<{ visitor: GuestVisitor; code: GuestToken } | null>(null);
  let pasted = $state('');
  /** A guest's group (Prompt 21, Phase 4): for the one added, and for each pasted line that names none; and the group the list is narrowed to. */
  let visitorGroup = $state('');
  let pasteGroup = $state('');
  let qrDisplay = $state<QrDisplay | null>(null);
  let busy = $state(false);
  // (Prompt 65: each control asks its own action, so a View cell of one leaves the other's on: guests are guests.manage's, their codes qr.manage's. With
  // neither, the workspace shows the screen to read, View only.)
  const mayGuests = $derived(!access || can(access, 'guests.manage', { clientId: clientId ?? undefined }));
  const mayQr = $derived(!access || can(access, 'qr.manage', { clientId: clientId ?? undefined }));
  let progress = $state<Progress | null>(null);
  let report = $state<{ level: 'success' | 'warning' | 'error'; text: string } | null>(null);
  let error = $state('');
  /** The session is not one this role holds (Phase 4): nothing of it is read, and the screen says so. */
  let elsewhere = $state(false);
  let controller: AbortController | null = null;
  /** A guest's picture (Prompt 23): whose dialog is open, or the form's, and the one the form holds until its guest exists. */
  let picturing = $state<GuestVisitor | 'new' | null>(null);
  let newPicture = $state<Prepared | null>(null);
  let pictureBusy = $state(false);

  const session = $derived(guestState?.session ?? null);
  const client = $derived(guestState?.client ?? null);
  const guestMode = $derived(session?.participationMode === 'client-visit');
  const ended = $derived(session?.status === 'completed');
  const completed = $derived(guestState ? completedTrackIds({ tracks: guestState.tracks, responses: guestState.responses, sections: guestState.sections }) : new Set<string>());
  const rows = $derived(guestState ? guestRows({ visitors: guestState.visitors, tokens: guestState.tokens, tracks: guestState.tracks, completed }) : []);
  const counts = $derived(statusCounts(rows));
  const parsedList = $derived(parseGuestList(pasted, { existing: (guestState?.visitors ?? []).map((visitor) => visitor.displayName), group: pasteGroup }));
  const parsed = $derived({ ...parsedList, names: parsedList.guests.map((guest) => guest.name) });
  const groups = $derived(guestGroups(guestState?.visitors ?? []));
  const problems = $derived(guestProblems({ name: visitorName, region: visitorRegion }, { visitors: guestState?.visitors ?? [], ignoreId: form?.mode === 'edit' ? form.visitor.id : null }));
  let guestSearch = $state('');
  let guestPage = $state(1);
  let rosterHeading = $state<HTMLElement>();
  const matching = $derived(filterGuests(rows, { query: guestSearch, status: statusFilter }));
  const guestPager = $derived(pagerState({ total: matching.length, pageSize: PER_PAGE.guests, page: guestPage }));
  const shownRows = $derived(pageRows(matching, guestPager));
  const cardCount = $derived(printCards(rows, (id) => id).cards.length);
  const missing = $derived(counts.none);
  /** (Prompt 33) The three steps, in the order they are done: add the guests, make their codes, print or share them. */
  const makeWhy = $derived(ended ? 'The session has ended.' : rows.length === 0 ? 'Add at least one guest first.' : missing === 0 ? 'Everyone who can scan already has a code.' : '');
  const printWhy = $derived(cardCount === 0 ? 'Make codes first: no guest has a code waiting to be scanned.' : '');
  /** Recent app entries, newest first: what the guest state already holds (nothing is read for the fold). */
  const recent = $derived((guestState?.visits ?? []).slice(-12).reverse());
  const recentSummary = $derived(recent.length === 0 ? 'none yet' : `${recent.length}, latest ${recent[0].visitedAt ? new Date(recent[0].visitedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'time unavailable'}`);

  // (A role that holds some places first reads their sessions, so that the data layer knows whose each is; the session is then read only if it is theirs.)
  const loader = createLoader({
    read: async () => {
      const reach = access ? reachOf(access) : null;
      try {
        if (reach && !reach.all) await dataService.readLists(readQueries(reach, 'sessions'));
        const id = pickedId || pickGuestSession(choices, { asked: sessionRequest, remembered: clientId ? recallGuestPick(pageStorage(), prefsKey, clientId) : null });
        pickedId = id;
        elsewhere = false;
        return clientId && !id ? null : await loadGuestState(id || null);
      } catch (cause) {
        if (!isAccessDenied(cause)) throw cause;
        elsewhere = true;
        return null;
      }
    },
    adopt: (state) => { guestState = state; if (state) liveId = state.activeSessionId; },
    words: 'Could not load Guests & QR.',
  });

  onMount(() => {
    let polling = false;

    // Who has joined, and who has finished, while the tab is on show: the roster, the codes and the
    // tracks in one request every 15 s, the answers too once a guest has joined; nothing while hidden or busy.
    const timer = window.setInterval(() => {
      if (document.hidden || polling || busy || loader.loading || !guestState) return;
      polling = true;
      void refresh().catch(() => {}).finally(() => { polling = false; });
    }, 15_000);
    return () => { window.clearInterval(timer); controller?.abort(); };
  });

  async function refresh() {
    if (!guestState) return;
    const next = await refreshGuestState(guestState);
    guestState = next ?? await loadGuestState(pickedId || null);
    if (guestState) liveId = guestState.activeSessionId;
  }

  /** (Prompt 66) Another session in the picker: its guests and codes, read again; the pick is kept in the address and for next time. */
  function choose(id: string, write = true) {
    if (busy || !id || id === pickedId) return;
    pickedId = id;
    qrDisplay = null;
    report = null;
    error = '';
    if (clientId) rememberGuestPick(pageStorage(), prefsKey, clientId, id);
    if (write) onSession(id);
    void loader.load();
  }
  // The address names another session (Today's readiness link, while this tab is kept): show it.
  $effect(() => {
    const asked = sessionRequest;
    if (asked && asked !== untrack(() => pickedId) && untrack(() => choices).some((choice) => choice.value === asked)) untrack(() => choose(asked, false));
  });

  const explain = (cause: unknown, fallback: string) => errorText(cause, fallback);

  const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

  // ---- Adding and editing a guest (the drawer) --------------------------------------------------------

  /** Focus back on a guest's row once a dialog it opened has gone (the button that opened it may have been disabled while busy, so the dialog's own
   *  return of focus finds nothing). `which` is the row's first action or its Edit guest. */
  function refocus(visitorId: string, which: 'qr' | 'edit' = 'qr') {
    void tick().then(() => document.querySelector<HTMLElement>(`tr[data-id="${CSS.escape(visitorId)}"] ${which === 'qr' ? '.guests__qr' : '.gq__edit'}`)?.focus());
  }

  /** Opens the drawer: empty for Add guest, or with the guest's details for Edit guest. */
  function openForm(next: { mode: 'add' } | { mode: 'edit'; visitor: GuestVisitor }) {
    const visitor = next.mode === 'edit' ? next.visitor : null;
    visitorName = visitor?.displayName ?? '';
    visitorGroup = visitor?.guestGroup ?? '';
    visitorIndustry = (visitor as { industry?: string } | null)?.industry ?? '';
    visitorRegion = (visitor as { region?: string } | null)?.region ?? '';
    newGroup = false;
    submitted = false;
    newPicture = null;
    form = next;
  }

  function closeForm() {
    if (busy) return;
    if (newPicture) URL.revokeObjectURL(newPicture.url);
    newPicture = null;
    form = null;
  }

  async function saveGuest(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    if (Object.keys(problems).length) { document.getElementById(problems.name ? 'guest-name' : 'guest-region')?.focus(); return; }
    if (busy || !session || !form) return;
    report = null;
    const fields = { name: visitorName, group: visitorGroup, industry: visitorIndustry, region: visitorRegion };
    busy = true;
    error = '';
    try {
      if (form.mode === 'add') {
        const visitor = await dataService.createVisitor(guestFields(fields, session.id)) as GuestVisitor;
        guestState = guestState ? { ...guestState, visitors: [...guestState.visitors, visitor] } : guestState;
        onToast(`${visitor.displayName} added`, 'success');
        const held = newPicture;
        newPicture = null;
        form = null;
        refocus(visitor.id);
        if (held) await storePicture(visitor, held);
      } else {
        const target = form.visitor;
        const changes = guestChanges(target as never, fields);
        if (Object.keys(changes).length) withVisitor({ ...target, ...(await dataService.updateVisitor(target.id, changes) as GuestVisitor) });
        onToast('Saved', 'success');
        form = null;
        refocus(target.id, 'edit');
      }
    } catch (cause) {
      error = explain(cause, 'Could not save this guest.');
      onToast(error, 'error');
    } finally {
      busy = false;
    }
  }

  async function addPasted() {
    if (busy || !session || parsed.names.length === 0) return;
    busy = true;
    error = '';
    report = null;
    controller = new AbortController();
    progress = { label: 'Adding guests', done: 0, total: parsed.names.length };
    try {
      const result = await dataService.addGuests(session.id, parsedList.guests, { onProgress: (step: { done: number; total: number }) => { progress = { label: 'Adding guests', ...step }; }, signal: controller.signal }) as unknown as {
        added: unknown[]; skipped: string[]; failed: { name: string; error: Error }[]; notAttempted: string[]; stopped: string | null;
      };
      const problem = result.failed.length + result.notAttempted.length;
      report = problem
        ? { level: result.added.length ? 'warning' : 'error', text: `Added ${result.added.length} of ${parsed.names.length}. ${plural(problem, 'name was', 'names were')} not added (${result.failed[0]?.error.message ?? 'stopped'}). Press Add again: names already on the list are skipped.` }
        : { level: 'success', text: `Added ${plural(result.added.length, 'guest', 'guests')}.${result.skipped.length ? ` ${plural(result.skipped.length, 'name was', 'names were')} already on the list.` : ''}` };
      if (!problem) { pasted = ''; pasteDrawer = false; }
      if (problem) pasted = [...result.failed.map((entry) => entry.name), ...result.notAttempted].map((name) => { const group = parsedList.guests.find((guest) => guest.name === name)?.group; return group ? `${name} | ${group}` : name; }).join('\n');
      await refresh();
    } catch (cause) {
      error = explain(cause, 'Could not add these guests.');
    } finally {
      busy = false;
      progress = null;
      controller = null;
    }
  }

  // ---- A guest's picture (Prompt 23) -----------------------------------------------------------------

  const withVisitor = (updated: GuestVisitor) => {
    guestState = guestState ? { ...guestState, visitors: guestState.visitors.map((visitor) => (visitor.id === updated.id ? updated : visitor)) } : guestState;
    // (Prompt 52: the picture is chosen in the guest's open drawer, which shows the guest as it now is: Change picture, and Remove in the dialog.)
    if (form?.mode === 'edit' && form.visitor.id === updated.id) form = { mode: 'edit', visitor: updated };
  };

  async function storePicture(visitor: GuestVisitor, prepared: Prepared) {
    pictureBusy = true;
    error = '';
    try {
      withVisitor(await setGuestPicture({ data: dataService, access, visitor, blob: prepared.blob }) as GuestVisitor);
      picturing = null;
      onToast('Picture saved', 'success');
    } catch (cause) {
      error = explain(cause, 'Could not save this picture.');
      picturing = null;
    } finally {
      pictureBusy = false;
      URL.revokeObjectURL(prepared.url);
    }
  }

  async function removePicture(visitor: GuestVisitor) {
    pictureBusy = true;
    error = '';
    try {
      withVisitor(await clearGuestPicture({ data: dataService, access, visitor }) as GuestVisitor);
      picturing = null;
      onToast('Picture removed', 'success');
    } catch (cause) {
      error = explain(cause, 'Could not remove this picture.');
    } finally {
      pictureBusy = false;
    }
  }

  function picturePicked(prepared: Prepared) {
    if (picturing === 'new') { if (newPicture) URL.revokeObjectURL(newPicture.url); newPicture = prepared; picturing = null; return; }
    if (picturing) void storePicture(picturing, prepared);
  }

  // ---- Codes -------------------------------------------------------------------------------------------

  function tokenFor(visitorId: string): GuestToken | null {
    return rows.find((row) => row.visitor.id === visitorId)?.code ?? null;
  }

  async function generateAll() {
    if (busy || !session || missing === 0) return;
    busy = true;
    error = '';
    report = null;
    qrDisplay = null;
    controller = new AbortController();
    progress = { label: 'Making codes', done: 0, total: missing };
    try {
      const result = await dataService.provisionGuestCodes(session.id, { onProgress: (step: { done: number; total: number }) => { progress = { label: 'Making codes', ...step }; }, signal: controller.signal }) as unknown as {
        created: unknown[]; alreadyHad: number; failed: { error: Error }[]; notAttempted: string[]; stopped: string | null;
      };
      const problem = result.failed.length + result.notAttempted.length;
      report = problem
        ? { level: result.created.length ? 'warning' : 'error', text: `Made ${result.created.length} codes. ${plural(problem, 'guest has', 'guests have')} no code yet (${result.failed[0]?.error.message ?? 'stopped'}). Press Generate missing codes again: guests who have a code are skipped.` }
        : { level: 'success', text: result.created.length ? `Made ${plural(result.created.length, 'code', 'codes')}. Everyone who can scan has one.` : 'Nobody was missing a code.' };
      await refresh();
    } catch (cause) {
      error = explain(cause, 'Could not make the codes.');
    } finally {
      busy = false;
      progress = null;
      controller = null;
    }
  }

  async function setVisitorEnabled(visitor: GuestVisitor) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await dataService.setVisitorEnabled(visitor.id, visitor.enabled === false);
      await refresh();
    } catch (cause) {
      error = explain(cause, 'Could not update this visitor.');
    } finally {
      busy = false;
    }
  }

  async function showQr(visitor: GuestVisitor, replace = false) {
    if (busy || !session || !guestState) return;
    busy = true;
    error = '';
    qrDisplay = null;
    try {
      let token = tokenFor(visitor.id);
      const generated = replace || !token || token.used === true;
      if (generated) {
        if (replace && token && !token.used) await dataService.updateQrToken(token.id, { used: true, expiredAt: new Date().toISOString() });
        token = await dataService.provisionQrToken(session.clientId, session.id, { visitorId: visitor.id }) as GuestToken;
      }
      if (!token || token.expiredAt) throw new Error('This visitor code is no longer available. Generate a new code.');
      const url = (dataService.qrUrl as (id: string, base: string) => string)(token.id, await participantPageUrl());
      qrDisplay = { visitor, url, image: await qrImage(url) };
      await refresh();
      onToast(generated ? 'New visitor code generated' : 'Visitor code opened', 'info');
    } catch (cause) {
      error = explain(cause, 'Could not generate the visitor QR code.');
    } finally {
      busy = false;
    }
  }

  // ---- The list, as a file ---------------------------------------------------------------------------

  function exportCsv() {
    const blob = new Blob([guestsCsv(rows)], { type: 'text/csv;charset=utf-8' });
    const address = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = address;
    link.download = csvFileName({ clientName: client?.name ?? '', date: session?.date ?? '' });
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(address), 2000);
    onToast(`Saved ${link.download}`, 'success');
  }

  async function copyLink() {
    if (!qrDisplay) return;
    await copyText(qrDisplay.url, document.querySelector<HTMLInputElement>('#guest-qr-url'));
    onToast('Link copied', 'success');
  }

  /** A guest's code that nobody has scanned, as its link and its picture (the "···" menu's Copy link, Download PNG and Print). */
  async function codeOf(visitor: GuestVisitor) {
    const token = tokenFor(visitor.id);
    if (!token || token.used || token.expiredAt) throw new Error('This guest has no code waiting to be scanned. Generate one first.');
    const url = (dataService.qrUrl as (id: string, base: string) => string)(token.id, await participantPageUrl());
    return { url, image: await qrImage(url) };
  }

  async function codeAction(visitor: GuestVisitor, action: 'copy' | 'png' | 'print') {
    try {
      const { url, image } = await codeOf(visitor);
      if (action === 'copy') { await copyText(url, null); onToast('Link copied', 'success'); }
      else if (action === 'png') downloadPng(visitor, image);
      else printCode(visitor, image);
    } catch (cause) {
      onToast(explain(cause, 'Could not use this code.'), 'error');
    }
  }

  function downloadPng(visitor: GuestVisitor, image: string) {
    const link = document.createElement('a');
    link.href = image;
    link.download = `${guestKey(visitor.displayName).replace(/[^a-z0-9]+/g, '-') || 'guest'}-qr.png`;
    document.body.append(link);
    link.click();
    link.remove();
  }

  /** Print: the code and the guest's name alone, in a window of their own (the page's own print is the QR sheet's). */
  function printCode(visitor: GuestVisitor, image: string) {
    const sheet = window.open('', '_blank', 'width=480,height=640');
    if (!sheet) { onToast('The browser blocked the print window. Allow pop-ups for this page, or use Print QR sheet.', 'error'); return; }
    const doc = sheet.document;
    doc.title = `QR code: ${visitor.displayName}`;
    const picture = doc.createElement('img');
    picture.src = image;
    picture.alt = `QR code for ${visitor.displayName}`;
    picture.style.width = '70%';
    const name = doc.createElement('p');
    name.textContent = visitor.displayName;
    name.style.font = '600 20px sans-serif';
    doc.body.style.textAlign = 'center';
    doc.body.append(picture, name);
    picture.onload = () => { sheet.focus(); sheet.print(); };
  }

  /** Delete QR code (design page 44): the guest's unscanned code stops working; the guest stays. */
  async function deleteCode() {
    if (!deletingCode || busy) return;
    busy = true;
    report = null;
    try {
      await deleteGuestCode(dataService, deletingCode.code);
      onToast(`${deletingCode.visitor.displayName}'s code is deleted`, 'success');
      if (qrDisplay?.visitor.id === deletingCode.visitor.id) qrDisplay = null;
      const id = deletingCode.visitor.id;
      deletingCode = null;
      await refresh();
      refocus(id);
    } catch (cause) {
      onToast(explain(cause, 'Could not delete this code.'), 'error');
    } finally {
      busy = false;
    }
  }

  // (Prompt 38: each state is a chip with its own shape and word, never a colour alone: no code a warning, not scanned information, joined a tick,
  // completed a ringed tick, disabled the power mark.)
  const chipOf: Record<string, { tone: string; icon: IconName }> = {
    none: { tone: 'chip--warn', icon: 'alert-triangle' }, waiting: { tone: 'chip--info', icon: 'info' }, joined: { tone: 'chip--primary', icon: 'check' },
    completed: { tone: 'chip--ok', icon: 'check-circle' }, disabled: { tone: '', icon: 'power' },
  };
</script>

{#snippet chip(key: string)}<span class="chip gq__chip {chipOf[key]?.tone ?? ''}" data-status={key}><Icon name={chipOf[key]?.icon ?? 'info'} size={14} />{chipWord(key)}</span>{/snippet}

<section class="panel guests-panel" aria-busy={loader.loading || busy}>
  {#snippet refreshAction()}{#if session && guestMode}<div class="panel__actions"><button class="btn" type="button" onclick={() => void refresh()} disabled={busy}>Refresh</button></div>{/if}{/snippet}
  {#if !embedded}<PageHead icon="qr" title="Guests and QR codes" description="Add the people you expect, make a QR code for each, then print or share them." actions={refreshAction} />
  {/if}
  <AsyncPanel {loader} label="Loading Guests & QR...">
  {#snippet content()}
  {@const ours = session && !(clientId && session.clientId !== clientId)}
  <div class="gq__head">
    <div><h2 id="guests-heading">Guests &amp; QR</h2><p class="muted">Manage session guests and share their single-use sign-in codes.</p></div>
    <div class="gq__tools">
      {#if choices.length}
        <div class="gq__pick">
          <label class="gq__label" for="guests-session">Session</label>
          <Select id="guests-session" size={36} wide={false} value={pickedId} options={choices} onchange={(value) => choose(value)} disabled={busy} testid="guests-session" />
        </div>
      {/if}
      {#if ours && guestMode && rows.length > 0}
        <button class="btn" type="button" onclick={() => { pasteDrawer = true; }} disabled={busy || ended || !mayGuests}>Paste a list</button>
        <button class="btn btn--primary btn--with-icon" type="button" onclick={() => openForm({ mode: 'add' })} disabled={busy || ended || !mayGuests}><Icon name="plus" />Add guest</button>
      {/if}
    </div>
  </div>
  {#if elsewhere}<p class="notice" role="status" data-testid="guests-elsewhere">You have not been given this session. Guests & QR shows the sessions of the clients and sessions you hold.</p>
  {:else if error && !session}<p class="error" role="alert">{error}</p>
  {:else if !session || !ours}
    <div class="adm-empty" data-testid="guests-no-session"><Icon name="calendar" /><p>{noSessionWords(clientName || client?.name || 'This client')}</p>{#if addressKey}<button class="btn btn--primary btn--with-icon" type="button" onclick={() => onNavigate(`clients/${encodeURIComponent(addressKey)}`)}><Icon name="calendar" />Open Sessions &amp; team</button>{/if}</div>
  {:else}
    <div class="gq__live" data-testid="guests-live" data-stage={stage}>
      <span class="gq__live-chip"><span class="gq__dot" aria-hidden="true"></span>{stageWords(stage)}</span>
      <div class="gq__live-words"><strong>{liveWords(client, session)}</strong><span>{ended ? 'This session has ended: its guests and codes are kept, and no new code can be made.' : stage === 'live' ? 'Only the live session is available on participant devices.' : 'Guests and codes made now work once this session goes live.'}</span></div>
      {#if guestMode && rows.length > 0}
        <div class="gq__live-tools">
          <button class="btn" type="button" onclick={exportCsv} disabled={rows.length === 0}>Export CSV</button>
          <button class="btn" type="button" onclick={() => onPrint(session.id)} disabled={busy || cardCount === 0} aria-describedby={printWhy && rows.length ? 'print-why' : undefined}>Print QR sheet{cardCount ? ` (${cardCount})` : ''}</button>
        </div>
      {/if}
    </div>
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if guestMode}
      <div class="gq__stats" data-testid="guest-summary">
        <p class="sr-only">{plural(rows.length, 'guest', 'guests')}: {counts.none} no code, {counts.waiting} not scanned, {counts.joined} joined, {counts.completed} completed{counts.disabled ? `, ${counts.disabled} disabled` : ''}.</p>
        <div class="gq__stat"><strong>{rows.length}</strong><span>Guests</span></div>
        <div class="gq__stat"><strong>{cardCount}</strong><span>QR codes ready</span></div>
        <div class="gq__stat" class:gq__stat--warn={counts.none > 0}><strong>{counts.none}</strong><span>Need a code</span></div>
        <div class="gq__stat"><strong>{counts.joined + counts.completed}</strong><span>Scanned</span></div>
      </div>
      {#if progress}
        <div role="status" class="guests-progress" data-testid="guest-progress">
          <p><strong>{progress.label}</strong>: {progress.done} of {progress.total}</p>
          <progress max={progress.total} value={progress.done} aria-label={progress.label}></progress>
        </div>
      {/if}
      {#if report}<p class="guests-report guests-report--{report.level}" role="status" data-testid="guest-report">{report.text}</p>{/if}

      {#if rows.length === 0}
        <div class="gq__card gq__empty">
          <span class="gq__empty-mark" aria-hidden="true"><Icon name="qr" size={32} /></span>
          <h3 id="roster-heading" bind:this={rosterHeading} tabindex="-1">Add your first guest</h3>
          <p class="muted">Once a guest is added, generate a unique code for this session.</p>
          <div class="gq__empty-tools">
            <button class="btn btn--primary btn--with-icon" type="button" onclick={() => openForm({ mode: 'add' })} disabled={busy || ended || !mayGuests}><Icon name="plus" />Add guest</button>
            <button class="btn" type="button" onclick={() => { pasteDrawer = true; }} disabled={busy || ended || !mayGuests}>Paste a list</button>
          </div>
          <button class="gq__how" type="button" onclick={() => { howOpen = true; }}>How guests and QR codes work<Icon name="arrow-right" size={16} /></button>
        </div>
      {:else}
        <section class="gq__card" aria-labelledby="roster-heading">
          <div class="gq__card-head">
            <div>
              <h3 id="roster-heading" bind:this={rosterHeading} tabindex="-1">Guest list</h3>
              <p class="muted small" data-testid="guest-need">{needWords(missing)}</p>
              <p class="muted small" data-testid="guest-pictures-line">{picturesLine(guestState?.visitors ?? [])}</p>
            </div>
            <div class="gq__card-tools">
              <button class="btn" type="button" onclick={() => void refresh()} disabled={busy}>Refresh</button>
              {#if missing > 0}<button class="btn gq__generate" type="button" onclick={() => void generateAll()} disabled={busy || Boolean(makeWhy) || !mayQr} aria-describedby={makeWhy ? 'make-why' : undefined}>{generateWords(missing)}</button>{/if}
            </div>
          </div>
          {#if makeWhy && missing > 0}<p id="make-why" class="muted small gq__pad">{makeWhy}</p>{/if}
          {#if printWhy}<p id="print-why" class="sr-only">{printWhy}</p>{/if}
          <div class="gq__filters">
            <label class="gq__search"><Icon name="search" size={16} /><span class="sr-only">Search guests</span>
              <input id="guest-search" class="input" type="search" placeholder="Search guests" autocomplete="off" bind:value={guestSearch} oninput={() => { guestPage = 1; }} /></label>
            <label class="sr-only" for="guest-status">QR status</label>
            <Select id="guest-status" size={36} wide={false} bind:value={statusFilter} options={STATUS_FILTERS} onchange={() => { guestPage = 1; }} />
          </div>
          <div class="guests__scroll">
          <table class="gq__rows">
            <thead><tr><th scope="col">Guest</th><th scope="col">Group</th><th scope="col">QR status</th><th scope="col">Actions</th></tr></thead>
            <tbody>
            {#each shownRows as row (row.visitor.id)}
              {@const visitor = row.visitor}
              {@const unused = Boolean(row.code && !row.code.used) && row.key !== 'disabled'}
              <tr data-guest={guestKey(visitor.displayName)} data-id={visitor.id} data-status={row.key}>
                <th scope="row"><span class="guests__who"><GuestAvatar src={visitor.pictureUrl} size={32} /><span class="row__title">{visitor.displayName}</span></span></th>
                <td>{#if visitor.guestGroup}<span data-testid="guest-group">{visitor.guestGroup}</span>{:else}<span class="muted">No group</span>{/if}</td>
                <td>{@render chip(row.key)}</td>
                <td><div class="gq__actions">
                  {#if row.key === 'disabled'}
                    <span class="gq__gap" aria-hidden="true"></span>
                  {:else if row.joined && !row.code?.used}
                    <button class="btn guests__qr" type="button" onclick={() => void showQr(visitor)} disabled={busy || ended}>Show QR</button>
                  {:else if row.joined}
                    <button class="btn guests__qr" type="button" onclick={() => void showQr(visitor, true)} disabled={busy || ended || !mayQr}>New visit code</button>
                  {:else}
                    <button class="btn guests__qr" class:gq__make={!row.code} type="button" onclick={() => void showQr(visitor)} disabled={busy || ended || !(row.code || mayQr)}>{row.code ? 'Show QR' : 'Generate QR'}</button>
                  {/if}
                  <button class="btn gq__edit" type="button" aria-label="Edit guest {visitor.displayName}" onclick={() => openForm({ mode: 'edit', visitor })} disabled={busy || !mayGuests}>Edit guest</button>
                  <MoreMenu label="More actions for {visitor.displayName}" items={[
                    ...(unused ? [
                      { label: 'Copy link', icon: 'copy' as IconName, onclick: () => void codeAction(visitor, 'copy') },
                      { label: 'Download PNG', icon: 'download' as IconName, onclick: () => void codeAction(visitor, 'png') },
                      { label: 'Print', icon: 'printer' as IconName, onclick: () => void codeAction(visitor, 'print') },
                      { label: 'Replace code', icon: 'refresh' as IconName, onclick: () => void showQr(visitor, true), disabled: busy || ended || !mayQr },
                    ] : []),
                    { label: visitor.enabled === false ? 'Enable' : 'Disable', icon: 'power' as IconName, onclick: () => void setVisitorEnabled(visitor), disabled: busy || ended || !mayGuests },
                    ...(unused ? [{ label: 'Delete QR code', icon: 'trash' as IconName, danger: true, onclick: () => { deletingCode = { visitor, code: row.code! }; }, disabled: busy || !mayQr }] : []),
                  ]} />
                </div></td>
              </tr>
            {:else}
              <tr><td colspan="4" class="muted">No guest matches. Clear the search or choose All QR statuses.</td></tr>
            {/each}
            </tbody>
          </table>
          </div>
          <div class="gq__foot">
            {#if guestPager.pages <= 1}<p class="muted small" data-testid="pager-range">{showingWords(guestPager)}</p>{/if}
            <Pager state={{ ...guestPager, range: showingWords(guestPager) }} label="Pages of guests" onPage={(next) => { guestPage = next; void tick().then(() => { if (rosterHeading) focusHeading(rosterHeading); }); }} />
          </div>
        </section>
      {/if}
    {:else}
      <p class="hint">Staff sign-in is on: participants are greeted by their signed-in SharePoint display name and need no code. To use personal QR codes for guests, choose "Personal QR code" in Session settings on Today.</p>
      <button class="btn" type="button" onclick={() => onNavigate(todayHash(session.id).slice(1))}>Open Today</button>
    {/if}
    <Fold title="Recent app entries" icon="clock" summary={recentSummary} testid="visits-fold">
      {#if recent.length === 0}<p class="muted">Entries appear here as guests scan their codes; none yet.</p>
      {:else}<ul class="rows rows--flat">{#each recent as visit (visit.id)}
        <li class="row"><div class="row__main"><span class="row__title">{visit.visitorName || visit.displayName || 'Signed-in user'}</span><span class="muted">{visit.entryMode === 'client-visit' ? 'Client visit' : 'SharePoint account'} · {visit.visitedAt ? new Date(visit.visitedAt).toLocaleString() : 'Time unavailable'}</span></div></li>
      {/each}</ul>{/if}
    </Fold>
  {/if}
  {/snippet}
  </AsyncPanel>
</section>

{#if form && session}
  <Drawer eyebrow="{client?.name ?? ''} / Guests &amp; QR" title={form.mode === 'add' ? 'Add guest' : 'Edit guest'} {busy} testid="guest-drawer" onClose={closeForm}
    lead={form.mode === 'add' ? `Add a participant to the ${liveWords(null, { date: session.date }) || 'this'} session.` : 'Update this participant’s details for the session.'}>
    <form id="guest-form" class="gq__form" onsubmit={saveGuest} novalidate>
      <div class="field">
        <label class="field__label" for="guest-name">Guest name <span class="field__star" aria-hidden="true">*</span><span class="sr-only"> (required)</span></label>
        <input id="guest-name" class="input" bind:value={visitorName} maxlength={MAX_GUEST_NAME} autocomplete="off" placeholder="Enter the guest’s name" disabled={busy}
          aria-invalid={submitted && Boolean(problems.name)} aria-describedby={submitted && problems.name ? 'guest-name-problem guest-name-help' : 'guest-name-help'} />
        <span id="guest-name-help" class="muted small">Shown on participant pages and in reports.</span>
        {#if submitted && problems.name}<span id="guest-name-problem" class="error small" role="alert">{problems.name}</span>{/if}
      </div>
      <div class="field">
        <label class="field__label" for="guest-group">Group</label>
        <Select id="guest-group" value={newGroup ? '\u0000new' : visitorGroup} disabled={busy}
          options={[{ value: '', label: 'No group' }, ...[...new Set([...groups, ...(visitorGroup && !newGroup ? [visitorGroup] : [])])].map((group) => ({ value: group, label: group })), { value: '\u0000new', label: 'New group...' }]}
          onchange={(value) => { newGroup = value === '\u0000new'; visitorGroup = newGroup ? '' : value; }} />
        {#if newGroup}<label class="sr-only" for="guest-group-new">New group's name</label><input id="guest-group-new" class="input" bind:value={visitorGroup} maxlength={MAX_GUEST_GROUP} autocomplete="off" placeholder="The new group's name" disabled={busy} />{/if}
      </div>
      <div class="gq__pair">
        <div class="field">
          <label class="field__label" for="guest-industry">Industry</label>
          <Select id="guest-industry" bind:value={visitorIndustry} disabled={busy}
            options={[{ value: '', label: 'Select industry', hint: true }, ...[...new Set([...INDUSTRIES, ...(visitorIndustry ? [visitorIndustry] : [])])].map((industry) => ({ value: industry, label: industry }))]} />
        </div>
        <div class="field">
          <label class="field__label" for="guest-region">Region</label>
          <input id="guest-region" class="input" bind:value={visitorRegion} maxlength={MAX_GUEST_GROUP} autocomplete="off" placeholder="e.g. South" disabled={busy}
            aria-invalid={submitted && Boolean(problems.region)} aria-describedby={submitted && problems.region ? 'guest-region-problem' : undefined} />
          {#if submitted && problems.region}<span id="guest-region-problem" class="error small" role="alert">{problems.region}</span>{/if}
        </div>
      </div>
      <div class="gq__picture">
        <GuestAvatar src={form.mode === 'add' ? newPicture?.url ?? null : form.visitor.pictureUrl ?? null} size={40} />
        <div><strong>Profile image (optional)</strong><span class="muted small">PNG, JPEG, or WebP. It is made small before it is saved.</span></div>
        <button class="btn" type="button" onclick={() => { picturing = form?.mode === 'edit' ? form.visitor : 'new'; }} disabled={busy}>{(form.mode === 'add' ? newPicture : form.visitor.pictureUrl) ? 'Change picture' : 'Choose file'}</button>
      </div>
      <p class="muted small">{form.mode === 'add' ? 'After saving, generate a single-use QR code from the guest list.' : 'Guest details and QR actions are managed separately.'}</p>
    </form>
    {#snippet footer()}
      <button class="btn" type="button" onclick={closeForm} disabled={busy}>Cancel</button>
      <button class="btn btn--primary" type="submit" form="guest-form" disabled={busy}>{busy ? 'Saving...' : form?.mode === 'add' ? 'Add guest' : 'Save changes'}</button>
    {/snippet}
  </Drawer>
{/if}

{#if pasteDrawer && session}
  <Drawer eyebrow="{client?.name ?? ''} / Guests &amp; QR" title="Paste a list" lead="Add many guests at once. Names already on the list are skipped." {busy} testid="paste-drawer" onClose={() => { if (!busy) pasteDrawer = false; }}>
    <div class="gq__form">
      <div class="field">
        <label class="field__label" for="paste-names">Paste names</label>
        <textarea id="paste-names" class="input" rows="8" bind:value={pasted} placeholder={'One name per line, or separated by commas. A group may follow a bar:\nJordan Lee | Finance\nCasey Park, Morgan Day'} disabled={busy || ended} aria-describedby="paste-summary"></textarea>
        <span id="paste-summary" class="muted small" data-testid="paste-summary">{pasted.trim() ? `${pasteSummary(parsed)} Commas separate names, so write "Jordan Lee", not "Lee, Jordan". A name is kept to ${MAX_GUEST_NAME} characters.` : `One name per line, or separated by commas. Names already on the list are skipped. A name is kept to ${MAX_GUEST_NAME} characters.`}</span>
      </div>
      <label class="field"><span class="field__label">Group for lines with none (optional)</span><input class="input" bind:value={pasteGroup} maxlength={MAX_GUEST_GROUP} autocomplete="off" disabled={busy || ended} /></label>
      {#if report && report.level !== 'success'}<p class="guests-report guests-report--{report.level}" role="status">{report.text}</p>{/if}
    </div>
    {#snippet footer()}
      <button class="btn" type="button" onclick={() => { pasteDrawer = false; }} disabled={busy}>Cancel</button>
      <button class="btn btn--primary" type="button" onclick={() => void addPasted()} disabled={busy || ended || parsed.names.length === 0}>{parsed.names.length > 0 ? `Add ${plural(parsed.names.length, 'guest', 'guests')}` : 'Add guests'}</button>
    {/snippet}
  </Drawer>
{/if}

{#if qrDisplay}
  {@const shown = rows.find((entry) => entry.visitor.id === qrDisplay?.visitor.id)}
  <Modal title="Guest QR code" lead={[qrDisplay.visitor.displayName, qrDisplay.visitor.guestGroup].filter(Boolean).join(' · ')} width={484} testid="guest-qr" onClose={() => { const id = qrDisplay?.visitor.id; qrDisplay = null; if (id) refocus(id); }}>
    <div class="gq__qr">
      <img class="gq__qr-image" src={qrDisplay.image} alt={`Single-use check-in QR code for ${qrDisplay.visitor.displayName}`} />
      {#if shown && session}<p class="gq__qr-line">{qrLine(shown, session)}</p>{/if}
    </div>
    <label class="field__label" for="guest-qr-url">Participant link</label>
    <input id="guest-qr-url" class="input" readonly value={qrDisplay.url} />
    <p class="muted small">This code can be used once. Share it only with the guest it belongs to.</p>
    {#snippet actions()}
      <button class="btn btn--primary" type="button" data-autofocus onclick={() => void copyLink()}>Copy link</button>
      <button class="btn" type="button" onclick={() => qrDisplay && downloadPng(qrDisplay.visitor, qrDisplay.image)}>Download PNG</button>
      <button class="btn" type="button" onclick={() => qrDisplay && printCode(qrDisplay.visitor, qrDisplay.image)}>Print</button>
      <button class="btn" type="button" onclick={() => { const id = qrDisplay?.visitor.id; qrDisplay = null; if (id) refocus(id); }}>Close</button>
    {/snippet}
  </Modal>
{/if}

{#if deletingCode}
  <ConfirmDialog title="Delete this QR code?" lead={deleteCodeLead(deletingCode.visitor.displayName)} confirmLabel="Delete QR code" tone="danger" {busy}
    onConfirm={() => void deleteCode()} onCancel={() => { deletingCode = null; }} />
{/if}

{#if howOpen}
  <Modal title="How guests and QR codes work" width={520} onClose={() => { howOpen = false; }}>
    <ol class="gq__steps">
      <li>Add each guest you expect, by name. A group, an industry and a region are optional; Results can filter by them.</li>
      <li>Generate their codes: each guest gets one single-use code for this session.</li>
      <li>Print the QR sheet, or show or send each guest their own code. A code works once; a scanned guest who needs another gets a new visit code.</li>
    </ol>
    {#snippet actions()}<button class="btn btn--primary" type="button" onclick={() => { howOpen = false; }}>Got it</button>{/snippet}
  </Modal>
{/if}

{#if picturing}
  <GuestPicture
    name={picturing === 'new' ? visitorName : picturing.displayName}
    current={picturing === 'new' ? newPicture?.url ?? null : picturing.pictureUrl ?? null}
    busy={pictureBusy}
    onpick={picturePicked}
    onremove={picturing === 'new' ? undefined : () => { if (picturing && picturing !== 'new') void removePicture(picturing); }}
    onclose={() => { picturing = null; }}
  />
{/if}

<style>
  .gq__head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--adm-s3);
    margin-bottom: var(--adm-s5);
  }

  .gq__pick {
    display: grid;
    gap: var(--adm-s1);
  }

  .gq__label {
    color: var(--adm-muted);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .gq__pick :global(.fld) {
    min-width: 12rem;
  }

  .gq__head h2,
  .gq__head p {
    margin: 0;
  }

  .gq__head h2 {
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
  }

  .gq__head p {
    margin-top: var(--adm-s1);
  }

  .gq__tools,
  .gq__card-tools,
  .gq__live-tools,
  .gq__empty-tools {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .gq__live {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s3) var(--adm-s4);
    margin-bottom: var(--adm-s4);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
  }

  .gq__live-chip {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    padding: 0.25rem 0.625rem;
    border-radius: 999px;
    background: var(--adm-surface);
    color: var(--adm-primary-deep);
    font-size: var(--adm-fs-label);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .gq__dot {
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--adm-primary);
  }

  .gq__live-words {
    display: grid;
    flex: 1 1 16rem;
    color: var(--adm-primary-deep);
    font-size: var(--adm-fs-small);
  }

  .gq__live-words strong {
    font-size: var(--adm-fs-body);
  }

  .gq__stats {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--adm-s3);
    margin-bottom: var(--adm-s4);
  }

  @media (max-width: 700px) {
    .gq__stats {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  .gq__stat {
    display: grid;
    gap: var(--adm-s1);
    padding: var(--adm-s4);
    border: 1px solid var(--adm-card-line);
    border-radius: var(--adm-radius);
    background: var(--adm-card);
  }

  .gq__stat strong {
    font-size: var(--adm-fs-figure);
    line-height: var(--adm-lh-figure);
  }

  .gq__stat span {
    color: var(--adm-text-2);
    font-size: var(--adm-fs-small);
  }

  .gq__stat--warn {
    border-color: var(--adm-warn-line);
    background: var(--adm-warn-wash);
  }

  .gq__stat--warn strong,
  .gq__stat--warn span {
    color: var(--adm-warn-ink);
  }

  .gq__card {
    margin-bottom: var(--adm-s4);
    border: 1px solid var(--adm-card-line);
    border-radius: var(--adm-radius);
    background: var(--adm-card);
    overflow: hidden;
  }

  .gq__card-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding: var(--adm-s4) var(--adm-s4) var(--adm-s2);
  }

  .gq__card-head h3,
  .gq__card-head p {
    margin: 0;
  }

  .gq__card-head h3 {
    font-size: var(--adm-fs-h2);
    line-height: var(--adm-lh-h2);
  }

  .gq__generate {
    border-color: transparent;
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .gq__pad {
    margin: 0;
    padding: 0 var(--adm-s4);
  }

  .gq__filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
    padding: var(--adm-s2) var(--adm-s4) var(--adm-s3);
  }

  .gq__search {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    flex: 0 1 15rem;
    padding-left: var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
  }

  .gq__search .input {
    border: 0;
    background: transparent;
  }


  .gq__rows {
    width: 100%;
    border-collapse: collapse;
  }

  .gq__rows th,
  .gq__rows td {
    padding: var(--adm-s2) var(--adm-s4);
    border-top: 1px solid var(--adm-line);
    text-align: left;
    vertical-align: middle;
  }

  .gq__rows thead th {
    background: var(--adm-surface-2);
    color: var(--adm-muted);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-transform: uppercase;
  }

  .gq__rows tbody th {
    font-weight: var(--fw-bold);
  }

  .gq__rows tbody tr[data-status='none'] {
    background: var(--adm-warn-row);
  }

  .gq__actions {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
  }

  .gq__actions .guests__qr {
    min-width: 8rem;
  }

  .gq__make {
    border-color: transparent;
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .gq__gap {
    min-width: 8rem;
  }

  .gq__chip {
    gap: var(--adm-s1);
  }

  .gq__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s2);
    padding: var(--adm-s3) var(--adm-s4);
    border-top: 1px solid var(--adm-line);
  }

  .gq__foot p {
    margin: 0;
  }

  .gq__empty {
    display: grid;
    justify-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s7) var(--adm-s4);
    text-align: center;
  }

  .gq__empty h3,
  .gq__empty p {
    margin: 0;
  }

  .gq__empty h3 {
    font-size: var(--adm-fs-title);
  }

  .gq__empty-mark {
    display: inline-grid;
    place-items: center;
    width: 3.75rem;
    height: 3.75rem;
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .gq__how {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    padding: var(--adm-s1);
    border: 0;
    background: none;
    color: var(--adm-primary-deep);
    font: inherit;
    font-weight: var(--fw-bold);
    cursor: pointer;
  }

  .gq__form {
    display: grid;
    gap: var(--adm-s4);
  }

  .gq__form .field {
    display: grid;
    gap: var(--adm-s1);
  }

  .gq__pair {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    gap: var(--adm-s3);
  }

  .gq__pair .select {
    width: 100%;
    min-width: 0;
  }

  .gq__picture {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .gq__picture div {
    display: grid;
  }

  .gq__qr {
    display: grid;
    justify-items: center;
    gap: var(--adm-s2);
    margin-bottom: var(--adm-s3);
    padding: var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .gq__qr-image {
    width: 12rem;
    height: 12rem;
    padding: var(--adm-s3);
    border-radius: var(--adm-radius);
    background: var(--adm-paper);
  }

  .gq__qr-line {
    margin: 0;
    color: var(--adm-primary-deep);
    font-weight: var(--fw-bold);
  }

  .gq__steps {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding-left: 1.25rem;
  }
</style>
