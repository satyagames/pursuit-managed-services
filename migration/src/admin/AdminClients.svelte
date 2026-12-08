<script lang="ts">
  // Admin → Clients (Prompt 45: the list, and a client's workspace in its place). Its state and actions are lib/admin/clients-state.svelte.ts
  // (Prompt 51, Phase D), its rules lib/admin/admin-clients.js; this file is its markup, its snippets and its sheet.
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
  import { createClients, type ClientsProps, type Session } from '../lib/admin/clients-state.svelte.js';

  let props: ClientsProps = $props();
  // (The props object itself: the state reads each prop from it when it needs it.)
  // svelte-ignore state_referenced_locally
  const t = createClients(props);
</script>

{#snippet clientEditor()}
    <section class="content-editor" aria-labelledby="client-editor-heading">
      <h3 id="client-editor-heading">{t.editing ? `Edit client details: ${t.editing.name}` : 'Add a client'}</h3>
      <form class="editor-form" onsubmit={t.saveClient} novalidate>
        <div class="field"><span class="field__line"><label class="field__label" for="client-name">Name</label><span class="field__required">Required</span></span>
          <input id="client-name" class="input" bind:value={t.name} oninput={t.nameChanged} required maxlength={MAX_CLIENT_NAME} disabled={t.busy} aria-invalid={t.submitted && Boolean(t.problems.name)} aria-describedby={t.submitted && t.problems.name ? 'name-problem' : t.name.length >= MAX_CLIENT_NAME ? 'name-limit' : undefined} />
          {#if t.submitted && t.problems.name}<span id="name-problem" class="error small">{t.problems.name}</span>
          {:else if t.name.length >= MAX_CLIENT_NAME}<span id="name-limit" class="muted small">{MAX_CLIENT_NAME} characters: the most a client's name can hold.</span>{/if}
        </div>
        <span class="muted small" id="name-seen">Participants see this name on their screens.{t.editing ? '' : ' Sessions, the team and QR check-in come next, on the client\'s page.'}</span>
        <!-- (Prompt 38: a new client needs its name only; the rest is folded, with a line of what it holds now. Editing shows it open.) -->
        <details class="adm-fold client-more" bind:open={t.moreOpen}>
          <summary><Icon name="chevron-right" />More details <span class="adm-fold__summary">Short name {t.slug || 'from the name'} · title {t.eventTitle || defaultEventTitle(t.name) || 'from the name'}</span></summary>
          <div class="editor-form">
        <div class="field"><label class="field__label" for="client-slug">Short name in session ids</label>
          <input id="client-slug" class="input mono" bind:value={t.slug} oninput={() => { t.slugTouched = true; }} disabled={t.busy || t.slugLocked} autocapitalize="off" autocorrect="off" spellcheck="false" aria-invalid={Boolean(t.slug) && Boolean(t.slugText)} aria-describedby="slug-help" />
          <span id="slug-help" class="small" class:muted={!t.slugText || !t.slug} class:error={Boolean(t.slug) && Boolean(t.slugText)}>
            {#if t.slugLocked}Locked: this client already has sessions, and their ids start with the slug.
            {:else if t.slug && t.slugText}{t.slugText}
            {:else}Session ids are the slug, the date and the start time, like {t.slug || 'kroger'}-2026-10-11-0930. a to z, 0 to 9 and hyphens.{/if}
          </span>
        </div>
        <label class="field"><span class="field__label">Event title</span><input class="input" bind:value={t.eventTitle} oninput={() => { t.titleTouched = true; }} disabled={t.busy} placeholder={defaultEventTitle(t.name) || 'KROGER TRIVIA NIGHT'} /></label>
        <label class="field"><span class="field__label">Subtitle</span><input class="input" bind:value={t.eventSubtitle} disabled={t.busy} placeholder="One line under the title on the activities screen" /></label>
        <label class="field"><span class="field__label">Welcome line</span><input class="input" bind:value={t.welcomeLine} disabled={t.busy} placeholder={`Welcome to the ${t.name.trim() || 'Kroger'} experience.`} /></label>
          </div>
        </details>
        <p class="muted small">Colours, the logo, hero art and the background are set in Brand Studio{t.editing ? '' : ' once the client is added'}.</p>
        {#if t.formError}<p class="error" role="alert">{t.formError}</p>{/if}
        <div class="dialog__actions"><button class="btn" type="button" onclick={() => { t.editorOpen = false; }} disabled={t.busy}>Cancel</button><button class="btn btn--primary" type="submit" disabled={t.busy}>{t.busy ? 'Saving...' : t.editing ? 'Save client' : 'Add client'}</button></div>
      </form>
    </section>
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
          <ClientWorkspace {client} clients={t.clients} access={t.access} onToast={t.onToast} onEditingSession={(on) => { t.editingSession = on; }} onReveal={() => { t.view = 'team'; }} onTags={(saved) => { t.clients = t.clients.map((one) => one.id === client.id ? { ...one, ...saved } : one); }} onEdit={() => t.openEditor(client)} editor={t.editorOpen && t.inWorkspace ? clientEditor : undefined} />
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
  <PageHead headClass="clients__head" title="Clients" focusable bind:heading={t.clientsHeading}
    description="The clients you visit: open one to plan its sessions and choose its team, or open its Brand to set its look.">
    {#snippet actions()}{#if t.tabAllowedHere}<button class="btn btn--primary" type="button" onclick={() => t.openEditor(null)} disabled={t.busy}>Add client</button>{/if}{/snippet}
  </PageHead>
{#if t.notice}<p class="adm-message" role="status">{t.notice}</p>{/if}
<section class="panel clients-panel" aria-busy={t.loader.loading || t.busy} aria-label="Clients">
  <AsyncPanel loader={t.loader} label="Loading clients..." none={t.rows.length === 0}>
  {#snippet empty()}<div class="adm-card adm-empty"><h3>No clients yet</h3><p>Add the first client you visit, then plan its sessions and team.</p>{#if t.tabAllowedHere}<button class="btn btn--primary" type="button" onclick={() => t.openEditor(null)} disabled={t.busy}>Add client</button>{/if}</div>{/snippet}
  {#snippet content()}
    <ul class="clients__cards">
      {#each t.shownRows as row (row.client.id)}
        {@const client = row.client}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
        <li class="adm-card client-card" class:client-card--live={row.liveNow} class:client-card--archived={row.archived}
          onclick={(event) => { if (!(event.target as HTMLElement).closest('button, a, input, details')) t.openClient(client); }}>
          <div class="client-card__main">
            <h3 class="client-card__title">{client.name}
              <span class="chip" class:chip--amber={row.archived}>{row.archived ? 'Archived' : 'Active'}</span>
              {#if row.liveNow}<span class="chip chip--live">Live now</span>{/if}
            </h3>
            <ClientTagChips {client} />
            <span class="client-card__meta">{row.activities} activit{row.activities === 1 ? 'y' : 'ies'} ({row.liveActivities} live) | Last live {row.lastLive ?? 'never'}{client.slug ? ` | ${client.slug}` : ''}</span>
            <SampleNotice {client} busy={t.busy} onConfirm={() => void t.confirmSample(client)} />
          </div>
          <div class="client-card__actions">
            <button class="btn" id="sessions-{client.id}" type="button" onclick={() => t.openClient(client)} disabled={t.busy} aria-label="View details: {client.name}">View details</button>
            <!-- (Prompt 45: what the old row's buttons did is in the "···" menu; Archive, Restore and Delete still ask first.) -->
            <MoreMenu label="More actions for {client.name}" items={[
              ...workspaceTabsFor(t.access, client.id).map((id) => ({ label: WORKSPACE_TABS.find((tab) => tab.id === id)!.label, icon: 'chevron-right' as const, onclick: () => t.openClient(client, id) })),
              { label: 'Generate QR', icon: 'qr', onclick: () => void t.generateQr(client), disabled: t.busy || row.archived },
              ...(t.tabAllowedHere ? [{ label: 'Edit', icon: 'pencil' as const, onclick: () => t.openEditor(client), disabled: t.busy },
                row.archived
                  ? { label: 'Restore', icon: 'refresh' as const, onclick: () => void t.changeStatus(client, 'active'), disabled: t.busy }
                  : { label: row.liveNow ? 'Archive (not while live)' : 'Archive', icon: 'eye-off' as const, onclick: () => void t.changeStatus(client, 'archived'), disabled: t.busy || row.liveNow },
                { label: 'Delete', icon: 'trash' as const, danger: true, onclick: () => void t.removeClient(client), disabled: t.busy }] : []),
            ]} />
          </div>
        </li>
      {/each}
    </ul>
    <Pager state={t.where} label="Pages of clients" onPage={t.goToPage} />
  {/snippet}
  </AsyncPanel>

  {#if t.editorOpen && !t.inWorkspace}{@render clientEditor()}{/if}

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
