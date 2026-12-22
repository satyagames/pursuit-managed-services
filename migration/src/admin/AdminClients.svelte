<script lang="ts">
  // Admin → Clients (Prompt 45: the list, and a client's workspace in its place). Its state and actions are lib/admin/clients-state.svelte.ts
  // (Prompt 51, Phase D), its rules lib/admin/admin-clients.js; this file is its markup, its snippets and its sheet.
  // Prompt 52 (v2 design pages 12 to 15): the list is rows under column heads, with a search and two filters (lib/admin/clients-list.js), its empty state the
  // three steps, and Add client and Edit client are a drawer (Client name, Industry from Deloitte's six, Region; Edit adds the slug; the event's
  // words stay under More details). Generate QR, Archive, Restore and Delete stay in each row's "···" menu.
  import Select from './ui/Select.svelte';
  import Pager from './ui/Pager.svelte';
  import Icon from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import MoreMenu from './MoreMenu.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import AdminContent from './AdminContent.svelte';
  import AdminGuests from './AdminGuests.svelte';
  import ViewOnly from './ViewOnly.svelte';
  import { can } from '../lib/access/can.js';
  import { WORKSPACE_TABS, clientKey, workspaceHash, workspaceTabsFor } from '../lib/admin/workspace.js';
  import ClientTagChips from './ClientTagChips.svelte';
  import ClientWorkspace from './ClientWorkspace.svelte';
  import ClientResults from './ClientResults.svelte';
  import { MAX_CLIENT_NAME, defaultEventTitle } from '../lib/admin/admin-clients.js';
  import { INDUSTRIES } from '../lib/admin/client-tags.js';

  /** The list's Status filter (design page 15). */
  const STATUS_CHOICES = [{ value: '', label: 'All statuses' }, { value: 'active', label: 'Active' }, { value: 'live', label: 'Live now' }, { value: 'archived', label: 'Archived' }];
  import { activitiesWords, avatarOf, clientCount, clientStatus, industryChoices, lastLiveWords } from '../lib/admin/clients-list.js';
  import Drawer from './ui/Drawer.svelte';
  import { createClients, type ClientsProps, type Session } from '../lib/admin/clients-state.svelte.js';

  let props: ClientsProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createClients(props);
  /** (Prompt 52, Phase 5) Each client's sessions as its Sessions & team page last read them (every column), for Activities' picker; until then Clients' own read. */
  let ownSessions = $state<Record<string, any[]>>({});
  /** (Prompt 52, Phase 4; design page 17) The sidebar's icon for each tab of a client's workspace. (Prompt 76: Session results, Results' chart.) */
  const TAB_ICONS: Record<string, 'calendar' | 'list' | 'palette' | 'qr' | 'bar-chart'> = { team: 'calendar', activities: 'list', brand: 'palette', guests: 'qr', results: 'bar-chart' };
</script>

{#snippet clientEditor()}
  <Drawer eyebrow={t.editing ? `Client directory / ${t.editing.name}` : 'Client directory'} title={t.editing ? 'Edit client details' : 'Add client'}
    lead={t.editing ? 'Update the details that identify this client.' : 'Create a workspace for a client you visit.'} busy={t.busy} testid="client-drawer"
    onClose={() => { if (!t.busy) t.editorOpen = false; }}>
    <form id="client-form" class="editor-form drawer-form" onsubmit={t.saveClient} novalidate aria-labelledby="client-editor-heading">
      <h3 id="client-editor-heading" class="sr-only">{t.editing ? `Edit client details: ${t.editing.name}` : 'Add a client'}</h3>
      <div class="field"><label class="field__label" for="client-name">Client name <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
        <input id="client-name" class="input" bind:value={t.name} oninput={t.nameChanged} required maxlength={MAX_CLIENT_NAME} disabled={t.busy} placeholder="e.g. Domino’s" aria-invalid={t.submitted && Boolean(t.problems.name)} aria-describedby={t.submitted && t.problems.name ? 'name-problem' : t.name.length >= MAX_CLIENT_NAME ? 'name-limit' : 'name-seen'} />
        {#if t.submitted && t.problems.name}<span id="name-problem" class="error small">{t.problems.name}</span>
        {:else if t.name.length >= MAX_CLIENT_NAME}<span id="name-limit" class="muted small">{MAX_CLIENT_NAME} characters: the most a client's name can hold.</span>
        {:else}<span class="muted small" id="name-seen">Participants see this name on their screens.</span>{/if}
      </div>
      <div class="field"><label class="field__label" for="client-industry">Industry</label>
        <Select id="client-industry" bind:value={t.industry} options={[{ value: '', label: 'Select an industry', hint: true }, ...industryChoices(t.editing?.industry).map((choice) => ({ value: choice, label: choice }))]} disabled={t.busy} />
      </div>
      <div class="field"><label class="field__label" for="client-region">Region</label>
        <input id="client-region" class="input" bind:value={t.region} disabled={t.busy} maxlength="60" placeholder="e.g. South" />
      </div>
      {#if t.editing}
        <div class="field"><label class="field__label" for="client-slug">Client slug</label>
          <input id="client-slug" class="input mono" bind:value={t.slug} oninput={() => { t.slugTouched = true; }} disabled={t.busy || t.slugLocked} autocapitalize="off" autocorrect="off" spellcheck="false" aria-invalid={Boolean(t.slug) && Boolean(t.slugText)} aria-describedby="slug-help" />
          <span id="slug-help" class="small" class:muted={!t.slugText || !t.slug} class:error={Boolean(t.slug) && Boolean(t.slugText)}>
            {#if t.slugLocked}Identifies the client in the portal. Locked: this client already has sessions, and their ids start with the slug.
            {:else if t.slug && t.slugText}{t.slugText}
            {:else}Identifies the client in the portal, and starts its session ids, like {t.slug || 'kroger'}-2026-10-11-0930. a to z, 0 to 9 and hyphens.{/if}
          </span>
        </div>
      {/if}
      <!-- (Prompt 38: the event's words are folded, with a line of what they hold now. A new client's slug is there too: it follows the name.) -->
      <details class="adm-fold client-more" bind:open={t.moreOpen}>
        <summary><Icon name="chevron-right" />More details <span class="adm-fold__summary">{t.editing ? '' : `Short name ${t.slug || 'from the name'} · `}title {t.eventTitle || defaultEventTitle(t.name) || 'from the name'}</span></summary>
        <div class="editor-form">
          {#if !t.editing}
            <div class="field"><label class="field__label" for="client-slug">Short name in session ids</label>
              <input id="client-slug" class="input mono" bind:value={t.slug} oninput={() => { t.slugTouched = true; }} disabled={t.busy} autocapitalize="off" autocorrect="off" spellcheck="false" aria-invalid={Boolean(t.slug) && Boolean(t.slugText)} aria-describedby="slug-help" />
              <span id="slug-help" class="small" class:muted={!t.slugText || !t.slug} class:error={Boolean(t.slug) && Boolean(t.slugText)}>
                {#if t.slug && t.slugText}{t.slugText}{:else}Session ids are the slug, the date and the start time, like {t.slug || 'kroger'}-2026-10-11-0930. a to z, 0 to 9 and hyphens.{/if}
              </span>
            </div>
          {/if}
          <label class="field"><span class="field__label">Event title</span><input class="input" bind:value={t.eventTitle} oninput={() => { t.titleTouched = true; }} disabled={t.busy} placeholder={defaultEventTitle(t.name) || 'KROGER TRIVIA NIGHT'} /></label>
          <label class="field"><span class="field__label">Subtitle</span><input class="input" bind:value={t.eventSubtitle} disabled={t.busy} placeholder="One line under the title on the activities screen" /></label>
          <label class="field"><span class="field__label">Welcome line</span><input class="input" bind:value={t.welcomeLine} disabled={t.busy} placeholder={`Welcome to the ${t.name.trim() || 'Kroger'} experience.`} /></label>
        </div>
      </details>
      <p class="muted small">Colours, the logo, hero art and the background are set in Brand{t.editing ? '' : ' once the client is added'}.</p>
      {#if t.formError}<p class="error" role="alert">{t.formError}</p>{/if}
    </form>
    {#snippet footer()}
      <button class="btn" type="button" onclick={() => { t.editorOpen = false; }} disabled={t.busy}>Cancel</button>
      <button class="btn btn--primary" type="submit" form="client-form" disabled={t.busy}>{t.busy ? 'Saving...' : t.editing ? 'Save changes' : 'Add client'}</button>
    {/snippet}
  </Drawer>
{/snippet}

{#if t.workspace}
  {@const client = t.workspace}
  {@const counts = t.rows.find((row) => row.client.id === client.id)}
  {@const status = counts ? clientStatus(counts) : { kind: client.status === 'archived' ? 'archived' : 'active', word: client.status === 'archived' ? 'Archived' : 'Active' }}
  {@const current = t.tabsOf.find((tab) => tab.id === t.view)}
  <!-- Prompt 45 (design pages 5 to 17): a client's workspace, a page of its own. Prompt 52, Phase 4 (design page 17): the way back and the
       client's tabs down a sidebar at the left; where it is, the client's name with its status, and its industry, region and short name. -->
  <section class="panel ws" aria-labelledby="workspace-heading">
    <aside class="ws__side" aria-label="Client workspace">
      <button class="link ws__back" type="button" onclick={() => t.write('#clients')}><Icon name="arrow-left" size={16} />All clients</button>
      <p class="ws__eyebrow">Client workspace</p>
      <p class="ws__client">{client.name}</p>
      <div class="ws__tabs" role="tablist" aria-label="{client.name}" aria-orientation="vertical">
        {#each t.tabsOf as tab, index (tab.id)}
          <button id="ws-tab-{tab.id}" class="ws__tab" type="button" role="tab" aria-selected={t.view === tab.id} tabindex={t.view === tab.id ? 0 : -1}
            aria-controls={tab.id === 'activities' || tab.id === 'brand' ? `content-view-${tab.id}` : `ws-panel-${tab.id}`} data-view={tab.id}
            onkeydown={(event) => t.onTabKey(event, index)} onclick={() => t.openTab(tab.id)}>
            <Icon name={TAB_ICONS[tab.id]} size={18} />
            <span class="ws__name">{tab.label}</span>
            {#if tab.id === 'brand' && t.brandUnsaved}<span class="ws__flag" data-testid="content-flag-brand"><span class="ws__dot" aria-hidden="true"></span><span class="sr-only">Unsaved changes</span></span>{/if}
          </button>
        {/each}
      </div>
    </aside>
    <div class="ws__main">
      <Breadcrumb parts={[{ label: 'Clients', onclick: () => t.write('#clients') }, { label: client.name, onclick: t.view === 'team' && !t.editingSession ? undefined : () => t.openTab('team') }, ...(current ? [{ label: current.label }] : []), ...(t.editingSession && t.view === 'team' ? [{ label: 'Edit session' }] : [])]} />
      <PageHead id="workspace-heading" headClass="ws__head" title={client.name} focusable bind:heading={t.workspaceHeading}
        description={[client.industry, client.region, client.slug].filter(Boolean).join(' · ') || undefined}>
        {#snippet extra()}<span class="chip ws__status" data-status={status.kind} data-testid="ws-state">{status.word}</span>{/snippet}
      </PageHead>
    {#key client.id}
      {#if t.opened.includes('team')}
        <div id="ws-panel-team" role="tabpanel" aria-labelledby="ws-tab-team" hidden={t.view !== 'team'}>
          <ClientWorkspace {client} clients={t.clients} others={t.sessions} access={t.access} onToast={t.onToast} onEditingSession={(on) => { t.editingSession = on; }} onReveal={() => { t.view = 'team'; }} onSessions={(rows) => { ownSessions = { ...ownSessions, [client.id]: rows }; }}
            onActivities={t.tabsOf.some((tab) => tab.id === 'activities') ? (id) => t.write(workspaceHash(clientKey(client), 'activities', null, id)) : undefined} />
        </div>
      {/if}
      {#if t.opened.includes('activities') || t.opened.includes('brand')}
        <div hidden={t.view !== 'activities' && t.view !== 'brand'}>
          <AdminContent embedded access={t.access} onToast={t.onToast} adminName={t.adminName} view={t.view === 'brand' ? 'brand' : 'activities'} clientRequest={client.id}
            rows={{ live: t.sessions, clients: t.clients, sections: t.sections }} onView={(next) => t.write(workspaceHash(clientKey(client), next))} onBrandDirty={(dirty) => { t.brandUnsaved = dirty; }}
            sessions={ownSessions[client.id] ?? t.sessions.filter((session) => session.clientId === client.id)} sessionRequest={t.session} onSession={(id) => t.write(workspaceHash(clientKey(client), 'activities', null, id))} />
        </div>
      {/if}
      {#if t.opened.includes('guests')}
        <div id="ws-panel-guests" role="tabpanel" aria-labelledby="ws-tab-guests" hidden={t.view !== 'guests'}>
          <!-- (Prompt 65: a role whose cells of guests.manage and qr.manage are View looks at the guests and their codes and changes neither.) -->
          <ViewOnly readOnly={Boolean(t.access) && !['guests.manage', 'qr.manage'].some((action) => can(t.access, action, { clientId: client.id }))} words={`Your role can look at ${client.name}'s guests and QR codes but not change them. Ask an admin if you need to.`}>
            <AdminGuests embedded clientId={client.id} clientName={client.name} addressKey={clientKey(client)} access={t.access} onToast={t.onToast} onNavigate={t.onNavigate} onPrint={t.onPrint}
              sessions={ownSessions[client.id] ?? t.sessions.filter((session) => session.clientId === client.id)}
              sessionRequest={t.session} onSession={(id) => t.write(workspaceHash(clientKey(client), 'guests', null, id))} />
          </ViewOnly>
        </div>
      {/if}
      <!-- (Prompt 76: the client's Session results, made only while it shows, so its live timer never reads behind another item; it comes back
           from what Results keeps for this client. t.view is 'results' only for a person the item is drawn for: lib/admin/workspace.js.) -->
      {#if t.view === 'results'}
        <div id="ws-panel-results" role="tabpanel" aria-labelledby="ws-tab-results">
          <ClientResults {client} access={t.access} onToast={t.onToast} onLiveDisplay={t.onLiveDisplay}
            onPlan={t.tabsOf.some((tab) => tab.id === 'team') ? () => t.openTab('team') : undefined} />
        </div>
      {/if}
    {/key}
    </div>
  </section>
{:else}
<div class="clients">
  <PageHead headClass="clients__head" eyebrow="Client workspace" title="Clients" focusable bind:heading={t.clientsHeading}
    description="Manage client details, plan visits, and set up each participant experience.">
    {#snippet actions()}{#if t.tabAllowedHere && t.rows.length > 0}<button class="btn btn--primary clients__add" type="button" onclick={() => t.openEditor(null)} disabled={t.busy}><Icon name="plus" size={16} />Add client</button>{/if}{/snippet}
  </PageHead>
{#if t.notice}<p class="adm-message" role="status">{t.notice}</p>{/if}
<section class="clients-panel" aria-busy={t.loader.loading || t.busy} aria-label="Clients">
  <AsyncPanel loader={t.loader} label="Loading clients..." none={t.rows.length === 0}>
  {#snippet empty()}
    <div class="adm-card clients-empty">
      <div class="clients-empty__main">
        <span class="clients-empty__mark"><Icon name="building" size={28} /></span>
        <h3>No clients yet</h3>
        <p class="muted">Add your first client, then set up its sessions, team, and guest access.</p>
        {#if t.tabAllowedHere}<button class="btn btn--primary clients__add" type="button" onclick={() => t.openEditor(null)} disabled={t.busy}><Icon name="plus" size={16} />Add client</button>{/if}
      </div>
      <ol class="clients-empty__steps">
        <li><span>01</span><strong>Create a client</strong><span class="muted">Add a name, industry, and region.</span></li>
        <li><span>02</span><strong>Plan a visit</strong><span class="muted">Create a session and assign your team.</span></li>
        <li><span>03</span><strong>Prepare the experience</strong><span class="muted">Set up activities, branding, and guest access.</span></li>
      </ol>
    </div>
  {/snippet}
  {#snippet content()}
    <div class="adm-card clients-list">
      <div class="clients-list__tools">
        <input class="input clients-list__search" type="search" autocomplete="off" aria-label="Search clients" placeholder="Search clients" value={t.query} oninput={(event) => { t.query = (event.currentTarget as HTMLInputElement).value; }} />
        <span class="muted small" data-testid="clients-count" role="status">{clientCount(t.listRows.length)}</span>
        <span class="clients-list__filters">
          <Select label="Industry" size={36} wide={false} value={t.industryFilter} options={[{ value: '', label: 'All industries' }, ...INDUSTRIES.map((choice) => ({ value: choice, label: choice }))]} onchange={(value) => { t.industryFilter = value; }} />
          <Select label="Status" size={36} wide={false} value={t.statusFilter} options={STATUS_CHOICES} onchange={(value) => { t.statusFilter = value; }} />
        </span>
      </div>
      <div class="clients-list__scroll">
        <table class="clients-grid">
          <thead><tr><th scope="col">Client</th><th scope="col">Industry / region</th><th scope="col">Status</th><th scope="col">Activities</th><th scope="col">Last live</th><th scope="col">Actions</th></tr></thead>
          <tbody>
            {#each t.shownRows as row, index (row.client.id)}
              {@const client = row.client}
              {@const status = clientStatus(row)}
              {@const avatar = avatarOf(client.name, index)}
              <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
              <tr class="client-row" class:client-row--archived={row.archived} data-client={client.id}
                onclick={(event) => { if (!(event.target as HTMLElement).closest('button, a, input, details, select')) t.openClient(client); }}>
                <td>
                  <span class="client-row__who">
                    <span class="client-row__avatar" data-tone={avatar.tone} aria-hidden="true">{avatar.letter}</span>
                    <span class="client-row__name"><strong>{client.name}</strong>{#if client.slug}<span class="small">{client.slug}</span>{/if}</span>
                  </span>
                </td>
                <td><span class="client-row__stack"><span>{client.industry || '—'}</span><span class="small">{client.region || '—'}</span></span></td>
                <td><span class="chip client-row__status" data-status={status.kind}>{status.word}</span></td>
                <td>{activitiesWords(row.activities, row.liveActivities)}</td>
                <td>{lastLiveWords(row.lastLive)}</td>
                <td>
                  <span class="client-row__actions">
                    <button class="btn" id="sessions-{client.id}" type="button" onclick={() => t.openClient(client)} disabled={t.busy} aria-label="Open workspace: {client.name}">Open workspace<Icon name="chevron-right" size={16} /></button>
                    {#if t.tabAllowedHere}<button class="btn" type="button" onclick={() => t.openEditor(client)} disabled={t.busy} aria-label="Edit: {client.name}">Edit</button>{/if}
                    <!-- (Prompt 45: what the old row's buttons did is in the "···" menu; Archive, Restore and Delete still ask first.) -->
                    <MoreMenu label="More actions for {client.name}" items={[
                      ...workspaceTabsFor(t.access, client.id).map((id) => ({ label: WORKSPACE_TABS.find((tab) => tab.id === id)!.label, icon: 'chevron-right' as const, onclick: () => t.openClient(client, id) })),
                      { label: 'Generate QR', icon: 'qr', onclick: () => void t.generateQr(client), disabled: t.busy || row.archived },
                      ...(t.tabAllowedHere ? [
                        row.archived
                          ? { label: 'Restore', icon: 'refresh' as const, onclick: () => void t.changeStatus(client, 'active'), disabled: t.busy }
                          : { label: row.liveNow ? 'Archive (not while live)' : 'Archive', icon: 'eye-off' as const, onclick: () => void t.changeStatus(client, 'archived'), disabled: t.busy || row.liveNow },
                        { label: 'Delete', icon: 'trash' as const, danger: true, onclick: () => void t.removeClient(client), disabled: t.busy }] : []),
                    ]} />
                  </span>
                </td>
              </tr>
            {:else}
              <tr><td colspan="6" class="muted clients-grid__none">No clients match the search and filters.</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </div>
    <Pager state={t.where} label="Pages of clients" onPage={t.goToPage} />
  {/snippet}
  </AsyncPanel>

{#if t.qrClient && t.qrToken}
    <section class="content-editor qr-editor" aria-labelledby="qr-title">
      <h3 id="qr-title">QR check-in · {t.qrClient.name}</h3>
      <p class="muted">Joins the {t.qrSessionDate} session. One code per iPad.</p>
      {#if t.qrSvg}<img class="qr__image" src={t.qrSvg} alt="QR code that checks an iPad in" />{/if}
      {#if t.qrWarning}<p class="qr__warn" role="alert">{t.qrWarning}</p>{/if}
      <label class="field"><span class="field__label">Address the iPads use</span><input class="input" bind:value={t.qrBase} oninput={() => void t.paintQr()} inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" /></label>
      <div class="qr__url"><input id="qr-url" class="input" value={t.qrUrl} readonly aria-label="Check-in link" /><button class="btn" type="button" onclick={() => void t.copyQrLink()}>Copy</button><a class="btn" href={t.qrUrl} target="_blank" rel="noopener">Open</a></div>
      <ul class="rows rows--flat">
        {#each t.qrCodes as token (token.id)}
          <li class="row"><span>...{token.id.slice(-8)}{token.id === t.qrToken.id ? ' (showing)' : ''}</span><span class="pill pill--{t.statusOf(token)}">{t.statusOf(token)}</span>{#if t.statusOf(token) === 'unused' && token.id !== t.qrToken.id}<button class="btn btn--small" type="button" onclick={() => { t.qrToken = { id: token.id, sessionId: token.sessionId }; void t.paintQr(); }}>Show</button>{/if}</li>
        {/each}
      </ul>
      <div class="dialog__actions"><button class="btn" type="button" onclick={() => void t.createNewToken()} disabled={t.busy}>New code</button><button class="btn btn--primary" type="button" onclick={() => { t.qrClient = null; t.qrToken = null; }}>Done</button></div>
    </section>
  {/if}
</section>
</div>
{/if}

{#if t.editorOpen}{@render clientEditor()}{/if}

<style>
  .clients :global(.clients__add) {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: var(--adm-control-h);
  }

  /* The empty list (design page 12): a mark on the wash, the words and Add client in the middle; the three steps under a rule. */
  .clients-empty {
    display: grid;
    padding: 0;
  }

  .clients-empty__main {
    display: grid;
    justify-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s7) var(--adm-s5);
    text-align: center;
  }

  .clients-empty__main h3 {
    margin: 0;
    font-size: var(--adm-fs-title);
  }

  .clients-empty__main p {
    margin: 0;
  }

  .clients-empty__mark {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 78px;
    height: 78px;
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .clients-empty__steps {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--adm-s4);
    margin: 0;
    padding: var(--adm-s5);
    border-top: 1px solid var(--adm-line);
    list-style: none;
  }

  .clients-empty__steps li {
    display: grid;
    gap: var(--adm-s1);
  }

  .clients-empty__steps li > span:first-child {
    color: var(--adm-primary);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
  }

  /* The list (design page 14): the search, the count and the filters; then the rows, their column heads on the grey band. */
  .clients-list {
    display: grid;
    padding: 0;
    overflow: hidden;
  }

  .clients-list__tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s4) var(--adm-s5);
  }

  .clients-list__search {
    flex: 0 1 18rem;
    min-height: 38px;
    border-color: var(--adm-surface-2);
    background-color: var(--adm-surface-2);
  }

  .clients-list__filters {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
    margin-left: auto;
  }

  .clients-list__filters :global(.fld) {
    max-width: 12rem;
    font-weight: var(--fw-semibold);
  }

  .clients-list__scroll {
  /* (Its own containing block, so a hidden header word stays inside the scrolled box and never widens the page.) */
  position: relative;
  overflow-x: auto;
  }

  .clients-grid {
    width: 100%;
    border-collapse: collapse;
  }

  .clients-grid th {
    padding: var(--adm-s3) var(--adm-s5);
    border-block: 1px solid var(--adm-line);
    background: var(--adm-surface-2);
    color: var(--adm-text-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-bold);
    text-align: left;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .clients-grid td {
    padding: var(--adm-s3) var(--adm-s5);
    border-bottom: 1px solid var(--adm-line);
    vertical-align: middle;
  }

  .clients-grid tbody tr:last-child td {
    border-bottom: 0;
  }

  .client-row {
    cursor: pointer;
  }

  .client-row:hover {
    background: var(--adm-surface-2);
  }

  .client-row--archived .client-row__name strong {
    color: var(--adm-text-2);
  }

  .client-row__who {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
  }

  .client-row__avatar {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 38px;
    height: 38px;
    border-radius: var(--adm-radius-sm);
    background: var(--adm-role-1-bg);
    color: var(--adm-role-1-ink);
    font-weight: var(--fw-bold);
  }

  .client-row__avatar[data-tone='2'] {
    background: var(--adm-role-2-bg);
    color: var(--adm-role-2-ink);
  }

  .client-row__name,
  .client-row__stack {
    display: grid;
    min-width: 0;
  }

  .client-row__name strong {
    font-size: var(--adm-fs-h3);
  }

  .client-row__name .small,
  .client-row__stack .small {
    color: var(--adm-text-2);
  }

  .client-row__status[data-status='active'],
  .ws__status[data-status='active'] {
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .client-row__status[data-status='live'],
  .ws__status[data-status='live'] {
    background: var(--adm-primary-wash-2);
    color: var(--adm-primary);
  }

  .client-row__actions {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
  }

  .client-row__actions .btn {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: var(--adm-control-h);
    padding: 0 var(--adm-s3);
    border-color: var(--adm-line);
    white-space: nowrap;
  }

  .clients-grid__none {
    text-align: center;
  }

  .drawer-form {
    display: grid;
    gap: var(--adm-s4);
  }

  .drawer-form .input {
    min-height: var(--adm-input-h);
  }

  /* (Prompt 52, Phase 4; design page 17) The workspace: a 240 px sidebar on white from the bar to the foot, flush with the window's left edge,
     and the page beside it. */
  .ws {
    display: grid;
    grid-template-columns: 15rem minmax(0, 1fr);
    align-items: start;
    margin: calc(-1 * var(--adm-s5)) 0 calc(-1 * var(--adm-s5)) calc(-1 * var(--adm-page-pad));
    min-height: calc(100vh - var(--adm-bar-h));
  }

  .ws__side {
    position: sticky;
    top: var(--adm-bar-h);
    box-sizing: border-box;
    display: grid;
    align-content: start;
    gap: var(--adm-s1);
    min-height: calc(100vh - var(--adm-bar-h));
    padding: var(--adm-s5) var(--adm-s4);
    border-right: 1px solid var(--adm-line);
    background: var(--adm-surface);
  }

  /* (Design page 17: a green link with its arrow, no box; a rule under it.) */
  .ws__back {
    display: inline-flex;
    align-items: center;
    min-height: 2.25rem;
    gap: var(--adm-s2);
    padding: 0 0 var(--adm-s4);
    margin-bottom: var(--adm-s4);
    border: 0;
    border-bottom: 1px solid var(--adm-line);
    background: none;
    color: var(--adm-primary);
    font: inherit;
    font-weight: var(--fw-semibold);
    text-align: left;
    cursor: pointer;
  }

  .ws__back:hover {
    text-decoration: underline;
  }

  .ws__eyebrow {
    margin: 0;
    color: var(--adm-text-2);
    font-size: var(--adm-fs-head);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .ws__client {
    margin: 0 0 var(--adm-s4);
    font-size: var(--adm-fs-h2);
    font-weight: var(--fw-bold);
    overflow-wrap: anywhere;
  }

  .ws__tabs {
    display: grid;
    gap: var(--adm-s1);
  }

  .ws__tab {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
    min-height: 2.5rem;
    padding: 0 var(--adm-s3);
    border: 0;
    border-radius: var(--adm-radius-sm);
    background: transparent;
    color: var(--adm-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .ws__tab:hover {
    background: var(--adm-surface-2);
  }

  .ws__tab[aria-selected='true'] {
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
    font-weight: var(--fw-semibold);
  }

  .ws__name {
    flex: 1;
  }

  .ws__flag {
    display: inline-flex;
    color: var(--adm-warn-ink);
  }

  .ws__dot {
    width: 0.6rem;
    height: 0.6rem;
    border-radius: 50%;
    background: currentColor;
  }

  .ws__main {
    display: grid;
    /* (One column that never grows past the page: a wide list scrolls in its own box, Phase 8.) */
    grid-template-columns: minmax(0, 1fr);
    gap: var(--adm-s5);
    min-width: 0;
    padding: var(--adm-s5) 0 var(--adm-s5) var(--adm-page-pad);
  }

  .ws__main :global(.crumbs__list) {
    margin: 0;
  }

  /* (Design page 17: the name at 32 px with its status chip beside it, the industry, region and short name under both, a rule under the head.) */
  .ws :global(.ws__head) {
    margin-bottom: 0;
    padding-bottom: var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
  }

  .ws :global(.ws__head > div:first-child) {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: var(--adm-s1) var(--adm-s3);
  }

  .ws :global(.ws__head h1),
  .ws :global(.ws__head h2) {
    font-size: var(--adm-fs-heading);
  }

  .ws :global(.ws__head > div:first-child > p) {
    grid-column: 1 / -1;
    grid-row: 2;
    margin: 0;
  }

  .ws :global(.ws__head > div:first-child > .chip) {
    grid-row: 1;
    grid-column: 2;
    justify-self: start;
  }

  @media (max-width: 899px) {
    .ws {
      grid-template-columns: minmax(0, 1fr);
      margin-inline: 0;
    }

    .ws__side {
      position: static;
      min-height: 0;
      border-right: 0;
      border-bottom: 1px solid var(--adm-line);
    }

    .ws__tabs {
      grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
    }

    .ws__main {
      padding-inline-start: 0;
    }
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
</style>
