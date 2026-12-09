<script lang="ts">
  // Admin → Clients (Prompt 45: the list, and a client's workspace in its place). Its state and actions are lib/admin/clients-state.svelte.ts
  // (Prompt 51, Phase D), its rules lib/admin/admin-clients.js; this file is its markup, its snippets and its sheet.
  // Prompt 52 (v2 design pages 12 to 15): the list is rows under column heads, with a search and two filters (lib/admin/clients-list.js), its empty state the
  // three steps, and Add client and Edit client are a drawer (Client name, Industry from Deloitte's six, Region; Edit adds the slug; the event's
  // words stay under More details). Generate QR, Archive, Restore and Delete stay in each row's "···" menu.
  import Pager from './ui/Pager.svelte';
  import Icon from './Icon.svelte';
  import PageHead from './ui/PageHead.svelte';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import MoreMenu from './MoreMenu.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import AdminContent from './AdminContent.svelte';
  import AdminGuests from './AdminGuests.svelte';
  import { WORKSPACE_TABS, clientKey, workspaceHash, workspaceTabsFor } from '../lib/admin/workspace.js';
  import SampleNotice from './SampleNotice.svelte';
  import ClientTagChips from './ClientTagChips.svelte';
  import ClientWorkspace from './ClientWorkspace.svelte';
  import { MAX_CLIENT_NAME, defaultEventTitle } from '../lib/admin/admin-clients.js';
  import { INDUSTRIES } from '../lib/admin/client-tags.js';
  import { activitiesWords, avatarOf, clientCount, clientStatus, industryChoices, lastLiveWords } from '../lib/admin/clients-list.js';
  import Drawer from './ui/Drawer.svelte';
  import { createClients, type ClientsProps, type Session } from '../lib/admin/clients-state.svelte.js';

  let props: ClientsProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createClients(props);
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
        <select id="client-industry" class="select select--block" bind:value={t.industry} disabled={t.busy}>
          <option value="">Select an industry</option>
          {#each industryChoices(t.editing?.industry) as choice (choice)}<option value={choice}>{choice}</option>{/each}
        </select>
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
  <!-- Prompt 45 (design pages 5 to 17): a client's workspace, a page of its own: the way back, where it is, its name, and four tab cards. -->
  <section class="panel ws" aria-labelledby="workspace-heading">
    <div class="ws__top">
      <button class="link ws__back" type="button" onclick={() => t.write('#clients')}><Icon name="arrow-left" size={16} />Back to clients</button>
      <Breadcrumb parts={[{ label: 'Clients', onclick: () => t.write('#clients') }, { label: client.name }, ...(t.editingSession && t.view === 'team' ? [{ label: 'Edit session' }] : [])]} />
    </div>
    <PageHead id="workspace-heading" headClass="ws__head" title={client.name} focusable bind:heading={t.workspaceHeading}
      description="Plan this client's sessions and choose who runs them; a Producer starts a session on Today.">
      {#snippet extra()}{#if client.id === t.liveClientId}<span class="chip chip--live" data-testid="ws-state">Live now</span>{:else if client.status === 'archived'}<span class="chip chip--amber" data-testid="ws-state">Archived</span>{/if}{/snippet}
    </PageHead>
    <div class="ws__tabs" role="tablist" aria-label="{client.name}">
      {#each t.tabsOf as tab, index (tab.id)}
        <button id="ws-tab-{tab.id}" class="ws__tab" type="button" role="tab" aria-selected={t.view === tab.id} tabindex={t.view === tab.id ? 0 : -1}
          aria-controls={tab.id === 'activities' || tab.id === 'brand' ? `content-view-${tab.id}` : `ws-panel-${tab.id}`} data-view={tab.id}
          onkeydown={(event) => t.onTabKey(event, index)} onclick={() => t.openTab(tab.id)}>
          <span class="ws__name">{tab.label}{#if tab.id === 'activities' && counts}<span>{counts.activities}</span><span class="ws__live">{counts.liveActivities} live</span>{/if}{#if tab.id === 'brand' && t.brandUnsaved}<span class="ws__flag" data-testid="content-flag-brand"><span class="ws__dot" aria-hidden="true"></span>Unsaved changes</span>{/if}</span>
          <span class="ws__meaning">{tab.meaning}</span>
        </button>
      {/each}
    </div>
    {#key client.id}
      {#if t.opened.includes('team')}
        <div id="ws-panel-team" role="tabpanel" aria-labelledby="ws-tab-team" hidden={t.view !== 'team'}>
          <ClientWorkspace {client} clients={t.clients} access={t.access} onToast={t.onToast} onEditingSession={(on) => { t.editingSession = on; }} onReveal={() => { t.view = 'team'; }} onTags={(saved) => { t.clients = t.clients.map((one) => one.id === client.id ? { ...one, ...saved } : one); }} onEdit={() => t.openEditor(client)} />
        </div>
      {/if}
      {#if t.opened.includes('activities') || t.opened.includes('brand')}
        <div hidden={t.view !== 'activities' && t.view !== 'brand'}>
          <AdminContent embedded access={t.access} onToast={t.onToast} adminName={t.adminName} view={t.view === 'brand' ? 'brand' : 'activities'} clientRequest={client.id}
            rows={{ settings: t.settingsRows, clients: t.clients, sections: t.sections }} onView={(next) => t.write(workspaceHash(clientKey(client), next))} onBrandDirty={(dirty) => { t.brandUnsaved = dirty; }} />
        </div>
      {/if}
      {#if t.opened.includes('guests')}
        <div id="ws-panel-guests" role="tabpanel" aria-labelledby="ws-tab-guests" hidden={t.view !== 'guests'}>
          <AdminGuests embedded clientId={client.id} access={t.access} onToast={t.onToast} onNavigate={t.onNavigate} onPrint={t.onPrint} />
        </div>
      {/if}
    {/key}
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
          <select class="select" aria-label="Industry" value={t.industryFilter} onchange={(event) => { t.industryFilter = (event.currentTarget as HTMLSelectElement).value; }}>
            <option value="">All industries</option>
            {#each INDUSTRIES as choice (choice)}<option value={choice}>{choice}</option>{/each}
          </select>
          <select class="select" aria-label="Status" value={t.statusFilter} onchange={(event) => { t.statusFilter = (event.currentTarget as HTMLSelectElement).value; }}>
            <option value="">All statuses</option><option value="active">Active</option><option value="live">Live now</option><option value="archived">Archived</option>
          </select>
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
                  <SampleNotice {client} busy={t.busy} onConfirm={() => void t.confirmSample(client)} />
                </td>
                <td><span class="client-row__stack"><span>{client.industry || '—'}</span><span class="small">{client.region || '—'}</span></span></td>
                <td><span class="chip client-row__status" data-status={status.kind}>{status.word}</span></td>
                <td>{activitiesWords(row.activities, row.liveActivities)}</td>
                <td>{lastLiveWords(row.lastLive)}</td>
                <td>
                  <span class="client-row__actions">
                    <button class="btn" id="sessions-{client.id}" type="button" onclick={() => t.openClient(client)} disabled={t.busy}>Open workspace<span class="sr-only">: {client.name}</span><Icon name="chevron-right" size={16} /></button>
                    {#if t.tabAllowedHere}<button class="btn" type="button" onclick={() => t.openEditor(client)} disabled={t.busy}>Edit<span class="sr-only">: {client.name}</span></button>{/if}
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

  .clients-list__filters .select {
    width: auto;
    max-width: 12rem;
    min-height: 38px;
    border-color: var(--adm-line);
    font-weight: var(--fw-semibold);
  }

  .clients-list__scroll {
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

  .client-row__status[data-status='active'] {
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .client-row__status[data-status='live'] {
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

  .drawer-form .input,
  .drawer-form .select {
    min-height: var(--adm-input-h);
  }

  .field__star {
    color: var(--adm-danger);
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
