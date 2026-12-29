<script lang="ts">
  import { tick } from 'svelte';
  import { focusHeading } from './lib/common/focus.js';
  import * as dataService from './lib/data/dataService.js';
  import * as staffService from './lib/data/staffService.js';
  import { login } from './lib/admin/admin-pin.js';
  import { unlockFailureText } from './lib/admin/admin-unlock.js';
  import { APP_NAME, APP_SHORT_NAME } from './lib/common/app-name.js';
  import { deployment } from './lib/settings/start.js';
  import { mayLeave } from './lib/admin/unsaved.js';
  import { forgetResults } from './lib/admin/results-state.svelte.js';
  import { ADMIN_TABS, tabsShown } from './lib/admin/tabs.js';
  import { PRINT_HASH, hashOfTab, liveHash, liveOfHash, openingScreen, tabKeyTarget, tabOfHash } from './lib/admin/router.js';
  import { LIVE, redirectHash, tabAddress } from './lib/admin/workspace.js';
  import DeloitteWordmark from './components/DeloitteWordmark.svelte';
  import Toast from './admin/ui/Toast.svelte';
  import Icon from './admin/Icon.svelte';
  import AdminClients from './admin/AdminClients.svelte';
  import ResultsTab from './admin/ResultsTab.svelte';
  import AdminToday from './admin/AdminToday.svelte';
  import AdminPeople from './admin/AdminPeople.svelte';
  import AdminTemplates from './admin/AdminTemplates.svelte';
  import LiveDisplay from './admin/LiveDisplay.svelte';
  import PrintSheet from './admin/PrintSheet.svelte';
  import SessionBanner from './admin/SessionBanner.svelte';
  import { createKeepAlive } from './lib/common/session-keepalive.js';
  import NoAccess from './admin/NoAccess.svelte';
  import { lostAccess, recheckDue, resolveAccess, signInStep, withoutGrants } from './lib/access/resolve.js';
  import { legacyAccess } from './lib/access/can.js';
  import { tabAllowed } from './lib/access/scope.js';
  import { writeGuard } from './lib/access/guard.js';
  import { readIpadAccounts } from './lib/access/ipad-accounts.js';
  import { OWNER_BANNER } from './lib/access/access-words.js';
  import { identityOf } from './lib/access/identity-words.js';
  import IdentityChip from './admin/IdentityChip.svelte';
  import WelcomeStrip from './admin/WelcomeStrip.svelte';

  type Admin = { id: string; name?: string };
  type Tab = (typeof ADMIN_TABS)[number]['id'];

  // The tabs, their words and order are one list (lib/admin/tabs.js, Prompt 44; four since Prompt 45); the addresses are lib/admin/router.ts's.
  const tabs = ADMIN_TABS as unknown as { id: Tab; title: string; legacy: boolean }[];

  /** This copy's label, from its settings ("Test, folder 3"): shown in the bar, so that two folders on one site can be told apart. */
  const label = typeof deployment()?.settings?.label === 'string' ? String(deployment()?.settings?.label) : '';


  let loginHeading = $state<HTMLElement>();
  let pinField = $state<HTMLInputElement>();
  let admin = $state<Admin | null>(null);
  let activeTab = $state<Tab>('today');
  let pin = $state('');
  let error = $state('');
  let busy = $state(false);
  let toastMessage = $state('');
  let toastKind = $state<'info' | 'success' | 'error'>('info');
  let toastDetail = $state('');
  let toastTimer: number | undefined;
  let printing = $state(false);
  /** The Live display is a view of Results (the tab stays Results; Back returns to its list). null: not showing; '': the session that is live now; else a session id. */
  let liveDisplay = $state<string | null>(null);
  /** Clients' address (#clients or a client's workspace, lib/admin/workspace.js): Clients follows it. */
  let clientsHash = $state('#clients');
  /** The Live display as the wall (Phase 11a: `#live-display/<id>/wall`, what "Open in a new tab" opens): the charts with no names in the page. */
  let wallPage = $state(false);

  // Sign-in (Prompt 21, lib/access): on SharePoint the page first asks who is signed in and reads their row and roles. A listed, active person with a
  // current role, and the site owner (a Super admin, with a banner until they have a row of their own), enter without a PIN; a disabled person, or
  // one with no current role, sees No access; anyone not listed gets the PIN screen exactly as before, and a PIN gives the Phase 20 admin page (the
  // legacy admin). The data layer then checks every write against that access (lib/access/guard.js). On the local server nobody is signed in: the PIN.
  const onSharePoint = (() => { try { return dataService.isSharePointMode(); } catch { return false; } })();
  let signIn = $state<'checking' | 'pin' | 'no-access'>(onSharePoint ? 'checking' : 'pin');
  let access = $state<any>(null);
  /** The tabs this person's role may open: the menu is the role matrix's (lib/access/scope.js, Phase 4), for a Producer, a Designer or Leadership as for a Super admin. Before there is an access, none but People is shown, as before. */
  const shownTabs = $derived(access ? (tabsShown(access) as unknown as typeof tabs) : tabs.filter((tab) => tab.legacy));
  /** Who is signed in, with what role, for the bar's chip and the welcome strip (lib/access/identity-words.js): from the access already read, nothing more. A PIN shows the name alone, as before. */
  const identity = $derived(identityOf(access, { tabs, name: admin?.name ?? '' }));
  let accessOpen = $state(false);
  /** Below 1,024 px the tabs are a Menu (Prompt 39): whether its list is open. Esc, a click outside or a tab chosen closes it. */
  let menuOpen = $state(false);
  let navBox = $state<HTMLElement>();
  function onMenuKey(event: KeyboardEvent) {
    if (!menuOpen || event.key !== 'Escape') return;
    menuOpen = false;
    navBox?.querySelector<HTMLElement>('.shell__menu')?.focus();
  }
  function onMenuPointer(event: PointerEvent) {
    if (menuOpen && navBox && !navBox.contains(event.target as Node)) menuOpen = false;
  }
  let noAccessReason = $state<string | null>(null);
  let ownerBanner = $state(false);
  /** Whether the admin came in with a PIN: only then is there a Lock, back to the PIN. */
  let viaPin = $state(true);
  const supportWords = (() => {
    const support = deployment()?.settings?.support as { name?: string; contact?: string } | undefined;
    return support?.name ? `${support.name}${support.contact ? ` (${support.contact})` : ''}` : '';
  })();

  /** Installs the data layer's write guard for an access (or takes it away). */
  function guardWith(next: any) {
    access = next;
    // (Prompt 75: the report library's title too, so that report files are held to its folder.)
    dataService.setAccessGuard(next ? writeGuard(next, onSharePoint ? { ...dataService.sharePointListTitles(), reportLibrary: staffService.reportLibraryTitle() } : {}) : null);
  }

  async function checkAccess() {
    try {
      // (Prompt 74: the accounts Setup names as the guests' iPads, one read beside the access. One of them is shown No access, whatever its role.)
      const [found, ipadAccounts] = await Promise.all([resolveAccess(dataService, { withGrid: true }), readIpadAccounts(dataService)]);
      accessReadAt = Date.now();
      const step = signInStep(found, { ipadAccounts });
      access = found;
      if (step.step === 'enter') {
        guardWith(found);
        ownerBanner = step.banner === 'owner';
        viaPin = false;
        admin = { id: found.person?.key ?? 'admin', name: found.person?.name ?? '' };
        openShell();
        return;
      }
      if (step.step === 'no-access') {
        noAccessReason = step.reason;
        signIn = 'no-access';
        return;
      }
    } catch {
      // (The access lists could not be read: the PIN, as before. A site whose lists are not this build's has stopped the page already.)
    }
    signIn = 'pin';
  }
  if (onSharePoint) void checkAccess();

  // Turned off while the page is open (Prompt 21, Phase 6; lib/access/resolve.js): the access is read again when a tab is opened or the page is shown
  // again, at most once every RECHECK_AFTER_MS, so a normal visit asks nothing more. A person who may no longer enter is stopped: every write is
  // refused and No access says what happened. A changed role changes the menu. A read that fails leaves the page as it was (the next tab tries again).
  let accessReadAt = Date.now();
  async function recheckAccess() {
    if (!admin || viaPin || !access?.person || !recheckDue(accessReadAt, Date.now())) return;
    accessReadAt = Date.now();
    try {
      const next = await resolveAccess(dataService, { refresh: true, withGrid: true });
      const lost = lostAccess(next);
      if (!lost) { guardWith(next); return; }
      guardWith(withoutGrants(next));
      admin = null;
      printing = false;
      liveDisplay = null;
      wallPage = false;
      noAccessReason = lost;
      signIn = 'no-access';
    } catch {
      // (Not read: the page carries on with the access it had.)
    }
  }

  // The sign-in keep-alive (Prompt 19, lib/common/session-keepalive.ts), on SharePoint and while the admin is in: one light read after a long idle.
  $effect(() => {
    if (!admin || !dataService.isSharePointMode()) return;
    const keepAlive = createKeepAlive(dataService);
    keepAlive.start();
    return () => keepAlive.stop();
  });

  // A client's workspace is Clients' (#clients/<key>/...); the old #content, #guests and #people land where their screens are (lib/admin/workspace.js).
  const tabFromHash = (): Tab | null => tabOfHash(window.location.hash, shownTabs);
  /** An old address in the bar is written as the one it lands on, so a reload and a copied link use the new one. */
  function followRedirect() {
    const to = redirectHash(window.location.hash);
    if (to) try { window.history.replaceState(window.history.state, '', to); } catch { /* the screen still opens */ }
  }

  async function unlock(event: SubmitEvent) {
    event.preventDefault();
    if (busy) return;
    busy = true;
    error = '';
    try {
      const result = await login(pin.trim());
      if (!result) {
        error = 'Incorrect PIN.';
        pin = '';
        return;
      }
      guardWith(legacyAccess(access?.person ?? null));
      viaPin = true;
      admin = result as Admin;
      pin = '';
      openShell();
    } catch (cause) {
      const support = deployment()?.settings?.support as { name?: string; contact?: string } | undefined;
      error = unlockFailureText(cause, { isUnreachable: dataService.isUnreachable, adminsList: dataService.sharePointListTitles().adminusers, support });
    } finally {
      busy = false;
      // The field was disabled while the PIN was checked, and a disabled field drops focus: after a wrong PIN, put the person back in it.
      if (!admin) void tick().then(() => pinField?.focus());
    }
  }

  /** The shell opens where the address says (a tab, the Live display, the QR sheet), and says where the person is. */
  function openShell() {
    // (An address for a screen the role does not open is not followed: the first tab it does open is shown.)
    const screen = openingScreen(window.location.hash, shownTabs, access ? (tab: string) => tabAllowed(access, tab) : null);
    printing = screen.printing;
    liveDisplay = screen.liveDisplay;
    wallPage = screen.wall;
    activeTab = screen.tab as Tab;
    if (!printing) followRedirect();
    if (activeTab === 'clients' && !printing) clientsHash = tabOfHash(window.location.hash, shownTabs) === 'clients' ? window.location.hash : '#clients';
    void newScreen();
  }

  /**
   * The PIN screen has just been replaced by the shell: say where the person is now. Focus goes to the new screen's heading (it takes the green ring
   * only for someone on the keyboard), so a screen reader reads "Today" and the Tab key carries on from there. (Phase 8: focus used to fall to the page.)
   */
  async function newScreen() {
    await tick();
    const heading = document.querySelector<HTMLElement>('#admin-panel h2');
    if (heading) {
      heading.tabIndex = -1;
      focusHeading(heading);
    } else document.getElementById('admin-panel')?.focus({ preventScroll: true });
  }

  // (Prompt 52: the design's toast takes an optional line under the message.)
  function showToast(message: string, kind: 'info' | 'success' | 'error' = 'info', detail = '') {
    toastMessage = message;
    toastKind = kind;
    toastDetail = detail;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => { toastMessage = ''; }, kind === 'error' ? 6000 : 2500);
  }

  async function lock() {
    // A screen with unsaved changes (Brand Studio) asks first.
    if (!(await mayLeave())) return;
    guardWith(null);
    forgetResults(); // (Prompt 59) nothing Results read is kept past Lock
    admin = null;
    printing = false;
    liveDisplay = null;
    wallPage = false;
    activeTab = 'today';
    // Back at the PIN screen: focus its heading, as the screen's first thing to be read.
    await tick();
    focusHeading(loginHeading);
  }

  /** Opens the Live display for a session ('' for whichever is live). It is a view of Results, so the address keeps it. */
  /** (Prompt 76) The client's Session results the Live display was opened from: closing it goes back there, as the QR sheet does to Guests & QR. */
  let liveReturn = '';
  async function openLiveDisplay(sessionId: string, wall = false) {
    if (activeTab !== 'results' && !(await mayLeave())) return;
    liveReturn = activeTab === 'clients' && window.location.hash.startsWith('#clients/') ? window.location.hash : '';
    activeTab = 'results';
    liveDisplay = sessionId;
    wallPage = wall && sessionId !== '';
    try { window.history.replaceState(window.history.state, '', liveHash(sessionId, wallPage)); } catch { /* the view still opens */ }
    window.scrollTo({ top: 0 });
  }

  function closeLiveDisplay() {
    liveDisplay = null;
    wallPage = false;
    if (liveReturn) {
      activeTab = 'clients';
      clientsHash = liveReturn;
      liveReturn = '';
    }
    try { window.history.replaceState(window.history.state, '', activeTab === 'clients' ? clientsHash : '#results'); } catch { /* the list still shows */ }
  }

  /** (Prompt 66) The QR sheet of the session Guests & QR shows, named in the address; closing it goes back there. */
  let printReturn = '';
  function openPrintSheet(sessionId = '') {
    printReturn = window.location.hash.startsWith('#clients/') ? window.location.hash : '';
    printing = true;
    try { window.history.replaceState(window.history.state, '', sessionId ? `${PRINT_HASH}?session=${encodeURIComponent(sessionId)}` : PRINT_HASH); } catch { /* the view still opens */ }
    window.scrollTo({ top: 0 });
  }

  function closePrintSheet() {
    printing = false;
    activeTab = 'clients';
    clientsHash = printReturn || `#clients/${LIVE}/guests`;
    try { window.history.replaceState(window.history.state, '', clientsHash); } catch { /* the tab still shows */ }
  }

  /**
   * Opens a tab; the address keeps it, so a reload (after the PIN) comes back to the same screen. False when the person chose to stay (unsaved
   * changes). The old tab names a screen may still ask for ('content', 'guests') open the client's workspace there (lib/admin/workspace.js).
   */
  async function open(tab: string): Promise<boolean> {
    void recheckAccess();
    const address = tabAddress(tab);
    const next = tabOfHash(address, shownTabs);
    if (!next) return false;
    if (next !== activeTab && !(await mayLeave())) return false;
    activeTab = next;
    liveDisplay = null;
    wallPage = false;
    if (next === 'clients') clientsHash = address;
    // (Prompt 47: Today's address keeps the session it is asked to select, #today?session=<id>, and the old ?client= and ?date=.)
    try { window.history.replaceState(window.history.state, '', next === 'clients' || next === 'today' || (next === 'templates' && address.startsWith('#templates')) ? address : hashOfTab(next)); } catch { /* the tab still switches */ }
    await tick();
    document.getElementById(`admin-tab-${next}`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  /** The address was changed by hand or by a link in this page while it is open (a pasted #live-display/<id>): follow it. */
  function onHashChange() {
    if (!admin || printing) return;
    const view = liveOfHash(window.location.hash);
    if (view !== null) { if (view.sessionId !== liveDisplay || view.wall !== wallPage) void openLiveDisplay(view.sessionId, view.wall); return; }
    followRedirect();
    const tab = tabFromHash();
    if (tab === 'clients' && activeTab === 'clients' && liveDisplay === null) { clientsHash = window.location.hash; return; }
    // (Prompt 55: Today's address is followed whole, like Clients', so a #today?session=<id> link keeps its session for the next load.)
    if (tab && (tab !== activeTab || liveDisplay !== null)) void open(tab === 'clients' || tab === 'today' ? window.location.hash.slice(1) : tab);
  }

  function onTabKeydown(event: KeyboardEvent, index: number) {
    const next = tabKeyTarget(event.key, index, shownTabs.length);
    if (next === null) return;
    event.preventDefault();
    void open(shownTabs[next].id).then((opened) => document.getElementById(`admin-tab-${opened ? shownTabs[next].id : activeTab}`)?.focus());
  }
</script>

<svelte:head>
  <title>{APP_NAME} Admin</title>
</svelte:head>

<svelte:window onhashchange={onHashChange} />
<svelte:document onvisibilitychange={() => { if (document.visibilityState === 'visible') void recheckAccess(); }} onkeydown={onMenuKey} onpointerdown={onMenuPointer} />

{#if !admin && signIn === 'no-access'}
  <NoAccess person={access?.person ?? null} reason={noAccessReason} support={supportWords} />
{:else if !admin && signIn === 'checking'}
  <main class="login">
    <div class="login__brand"><div class="login__wordmark"><DeloitteWordmark /></div></div>
    <div class="login__card">
      <h1>Admin</h1>
      <p class="muted" role="status">Checking your access...</p>
    </div>
  </main>
{:else if !admin}
  <main class="login">
    <div class="login__brand"><div class="login__wordmark"><DeloitteWordmark /></div></div>
    <form class="login__card" autocomplete="off" onsubmit={unlock}>
      <h1 bind:this={loginHeading} tabindex="-1">Admin</h1>
      <p class="muted">Enter your PIN to continue.</p>
      <input class="login__pin" type="password" inputmode="numeric" pattern="[0-9]*" autocomplete="off" aria-label="PIN" maxlength="12" bind:value={pin} bind:this={pinField} disabled={busy} />
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <button class="btn btn--primary btn--block" type="submit" disabled={busy || !pin.trim()}>{busy ? 'Checking...' : 'Unlock'}</button>
      <p class="muted small">The PIN gates navigation only. SharePoint permissions control data access.</p>
    </form>
  </main>
{:else if printing}
  <PrintSheet onClose={closePrintSheet} person={access?.person ?? null} />
{:else}
  <div class="shell">
    <!-- Prompt 45: one 64 px black bar, its edges the page's: the brand left, the four tabs centred (words only), the person right. Below
         1,024 px the tabs fold into Menu. The copy's label (Phase 10b) is the brand's tooltip and data-label. -->
    <header class="shell__bar">
      <div class="shell__brand" title={label || undefined} data-label={label || undefined}>
        <div class="shell__wordmark"><DeloitteWordmark /></div>
        <strong class="shell__title" data-testid="shell-title"><span aria-hidden="true">{APP_SHORT_NAME} Admin</span><span class="sr-only">{APP_NAME} Admin</span></strong>
      </div>
      <nav class="shell__nav" aria-label="Admin sections" bind:this={navBox}>
        <button class="shell__menu" type="button" aria-expanded={menuOpen} aria-controls="admin-tabs" data-testid="tabs-menu"
          onclick={() => (menuOpen = !menuOpen)}><Icon name="menu" />Menu</button>
        <div id="admin-tabs" class="tabs" class:tabs--open={menuOpen} role="tablist">
          {#each shownTabs as tab, index (tab.id)}
            <button id={`admin-tab-${tab.id}`} class="tab" type="button" role="tab" aria-controls="admin-panel" aria-selected={activeTab === tab.id} tabindex={activeTab === tab.id ? 0 : -1} onkeydown={(event) => onTabKeydown(event, index)} onclick={() => { menuOpen = false; void open(tab.id); }}>{tab.title}</button>
          {/each}
        </div>
      </nav>
      <div class="shell__end">
        {#if identity.chip}
          <IdentityChip {identity} person={access?.person ?? null} bind:open={accessOpen} />
        {:else}
          <span class="shell__user">{admin.name ?? ''}</span>
        {/if}
        {#if viaPin}<button class="btn btn--bar" type="button" onclick={() => void lock()}>Lock</button>{/if}
      </div>
    </header>
    <WelcomeStrip {identity} onWhat={() => { accessOpen = true; }} />
    <SessionBanner onBack={() => showToast('Reconnected.', 'success')} />
    {#if ownerBanner}<p class="notice owner-banner" role="status" data-testid="owner-banner">{OWNER_BANNER}</p>{/if}

    <div id="admin-panel" class="shell__body" role="tabpanel" aria-labelledby={`admin-tab-${activeTab}`} tabindex="0">
      {#if activeTab === 'today'}
        <AdminToday {access} onToast={showToast} onNavigate={(tab) => void open(tab)} onLiveDisplay={(sessionId) => void openLiveDisplay(sessionId)} />
      {:else if activeTab === 'clients'}
        <AdminClients {access} onToast={showToast} adminName={admin.name ?? ''} address={clientsHash} onAddress={(hash: string) => { clientsHash = hash; }}
          onNavigate={(tab: string) => void open(tab)} onPrint={openPrintSheet} onLiveDisplay={(sessionId: string) => void openLiveDisplay(sessionId)} />
      {:else if activeTab === 'users'}
        <AdminPeople {access} onToast={showToast} />
      {:else if activeTab === 'templates'}
        <AdminTemplates {access} onToast={showToast} />
      {:else if activeTab === 'results'}
        {#if liveDisplay !== null}
          {#key `${liveDisplay}|${wallPage}`}
            <LiveDisplay sessionId={liveDisplay} {wallPage} {access} onToast={showToast} onOpen={(sessionId) => void openLiveDisplay(sessionId)} onBack={closeLiveDisplay} />
          {/key}
        {:else}
          <ResultsTab {access} onToast={showToast} onLiveDisplay={(sessionId) => void openLiveDisplay(sessionId)} />
        {/if}
      {/if}
    </div>
    {#if toastMessage}<Toast message={toastMessage} detail={toastDetail} kind={toastKind} />{/if}
  </div>
{/if}
