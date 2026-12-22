<script lang="ts">
  import SetupCard from './setup/SetupCard.svelte';
  import SetupAsk from './setup/SetupAsk.svelte';
  import { untrack } from 'svelte';
  import { isLocalAddress } from './lib/settings/address-check.js';
  import { APP_NAME } from './lib/common/app-name.js';
  import { BUILD } from './lib/settings/built-settings.js';
  import { listTitles, readResource } from './lib/setup/setupData.js';
  import { problem } from './lib/settings/deploy-problems.js';
  import { spelledOut } from './lib/settings/deploy-rules.js';
  import { configText, copyRows, listRows, readListAddresses, sameListByAddress, waysToFix } from './lib/setup/setup-deployment.js';
  import { settingsRead, type Deployment } from './lib/settings/start.js';
  import { areaStatuses, nextSteps, opensOnSetup } from './lib/setup/overview.js';
  import { checkFacts, goTo, loadAdmins, message, page, readVersion } from './lib/setup/setup-state.svelte.js';
  import CopyPanel from './setup/CopyPanel.svelte';
  import ListAddresses from './setup/ListAddresses.svelte';
  import SetupBar from './setup/SetupBar.svelte';
  import SetupRail from './setup/SetupRail.svelte';
  import OverviewCard from './setup/OverviewCard.svelte';
  import ListsCard from './setup/ListsCard.svelte';
  import ParticipantAccessCard from './setup/ParticipantAccessCard.svelte';
  import AdminsCard from './setup/AdminsCard.svelte';
  import SiteGroupsSyncCard from './setup/SiteGroupsSyncCard.svelte';
  import EmailSendingCard from './setup/EmailSendingCard.svelte';
  import SampleClientsCard from './setup/SampleClientsCard.svelte';
  import StarterTemplatesCard from './setup/StarterTemplatesCard.svelte';
  import SelfTestCard from './setup/SelfTestCard.svelte';
  import { STARTERS } from './lib/brand/template-starters.js';
  import MoveContentCard from './setup/MoveContentCard.svelte';
  import SessionsCard from './setup/SessionsCard.svelte';
  import ClientsCard from './setup/ClientsCard.svelte';
  import OwnActivitiesCard from './setup/OwnActivitiesCard.svelte';
  import CleanupCard from './setup/CleanupCard.svelte';
  import BackupCard from './setup/BackupCard.svelte';
  import CapacityCard from './setup/CapacityCard.svelte';
  import PinListCard from './setup/PinListCard.svelte';
  import ActivityCard from './setup/ActivityCard.svelte';
  import AccessManagementCard from './setup/AccessManagementCard.svelte';
  import { manageGate } from './lib/setup/destructive.js';
  import SessionBanner from './admin/SessionBanner.svelte';

  // (Prompt 50) Setup has two jobs and says which it is in: Set up (the first day of a site: today's steps, kept as they were) and Manage (every day
  // after: find and remove data safely; a site owner's only). A rail of the areas, each with its state in a word, and one card for each; the Overview first on a ready site, Set up first on a site
  // that is not. The cards are setup/*.svelte; what they share is lib/setup/setup-state.svelte.ts; the rules lib/setup/overview.js.

  // What this page worked out about itself as it started (lib/settings/start.ts): which site and lists are its own, or why it cannot tell.
  // It is worked out once, as the page loads, and does not change while the page is open: everything below is read from it once.
  let { deployment }: { deployment: Deployment } = $props();
  const found = untrack(() => deployment);
  const local = isLocalAddress(window.location);
  /** In words here, with the rule a setting broke spelled out: the other two pages show the code and send the person to this one. */
  const trouble = found.problems[0]
    ? spelledOut(problem(found.problems[0], { pageUrl: window.location.href, file: settingsRead().file, known: found.known, sources: found.sources }), settingsRead())
    : null;
  /** With a problem the data layer has not been told where to look, so nothing here may ask it anything: every action is switched off. */
  const blocked = trouble !== null;
  /** The title of every list and of the picture library under what was worked out; none on the local server, which has no lists. */
  const titles = local ? null : listTitles(found.known ?? {});
  // The lists the self-test's words name, as this copy spells them (Phase 10h: they said "the Responses list" and QRTokens.Used, titles no list has had since Phase 10c-2b).
  const named = listTitles(found.known ?? {});
  const copy = copyRows(found, { pageUrl: window.location.href, local, titles, build: BUILD });
  const ways = trouble && trouble.id !== 'PMS-CFG-004' ? waysToFix(typeof found.known?.listPrefix === 'string' && found.known.listPrefix ? found.known.listPrefix : undefined) : [];
  /** This page's folder: as a server path for the permissions, and as a whole address for the Lock this page card. */
  const folderPath = decodeURI(new URL('.', window.location.href).pathname).replace(/\/+$/, '');
  const folderAddress = decodeURI(new URL('.', window.location.href).href);

  // The version of the lists (Phase 10c-2b): the other two pages stop on another version, with its code; this one opens and says which
  // case it is, in full. One read of the AppSettings item, on SharePoint, as the page opens (it names the live session too, for the Overview).
  if (!local && !blocked) void readVersion();
  if (local && !blocked) void loadAdmins();

  // Where the lists are: SharePoint's own answer for each title (read-only, SharePoint only).
  let where = $state(listRows(titles ?? {}));
  let whereStatus = $state('');
  let whereProbe = $state('');
  let reading = $state(false);

  /** Whether Sessions has been read in this visit (the rail's word for it). */
  let sessionsRead = $state(false);
  let clientsRead = $state(false);
  let orphans = $state<number | null>(null);
  const facts = $derived({
    local, blocked, version: page.version.state, check: checkFacts(), admins: page.admins ? page.admins.length : null,
    sizes: page.sizes?.lists ?? null, selfTest: page.selfTest,
    templates: page.templates ? { ...page.templates, total: STARTERS.length } : null, access: page.accessGrid, mail: page.mail, participantAccess: page.participantAccess, waiting: page.waiting,
    manage: { allowed: !blocked && manageGate({ local, owner: page.owner }).allowed, read: sessionsRead, clients: clientsRead, orphans, backup: page.backupAt !== null, activity: page.activity.length, without: page.ownActivities?.count ?? null },
  });
  const statuses = $derived(areaStatuses(facts));
  const steps = $derived(nextSteps(facts));
  const setupFirst = $derived(opensOnSetup(facts));

  /** Asks SharePoint which list each title is (its address and id), then asks for one of them by that address. Thirteen reads and one more. */
  async function readWhere() {
    if (page.busy || blocked || !titles) return;
    page.busy = true;
    reading = true;
    whereProbe = '';
    whereStatus = 'Reading...';
    try {
      const rows = await readListAddresses(readResource, titles, String(found.settings?.siteUrl), (row) => {
        where = where.map((each) => (each.key === row.key ? row : each));
      });
      whereProbe = (await sameListByAddress(readResource, rows)).words;
      const missing = rows.filter((row) => !row.found).length;
      whereStatus = `Read ${rows.length - missing} of ${rows.length}${missing ? `: ${missing} could not be found or read` : ''}. Nothing on the site was changed.`;
    } catch (cause) {
      whereStatus = `Could not read where the lists are: ${message(cause)}`;
    } finally {
      reading = false;
      page.busy = false;
    }
  }
</script>

<svelte:head><title>{APP_NAME} SharePoint Setup</title></svelte:head>

{#snippet overview()}
  <OverviewCard {local} {blocked} folder={folderAddress} {facts} {steps} onGo={goTo} />
{/snippet}

<div class="setup-page">
  <SetupBar />
  <SetupAsk />
  <div class="setup-layout">
    <SetupRail {statuses} openSetup={setupFirst} />
    <main class="setup-shell">
      <h1>{APP_NAME} SharePoint Setup</h1>
      <SessionBanner />
      <p class="setup-lead">
        Set up prepares a site for this copy of the app: This copy, Lists and Admins are needed on a new site; the rest is optional. Manage finds and
        removes data safely, for a site owner.
      </p>
      {#if !setupFirst}{@render overview()}{/if}

      <div class="setup-group" role="group" aria-labelledby="group-setup">
        <p id="group-setup" class="setup-group__label">Set up</p>
        <CopyPanel rows={copy} {trouble} {ways} config={local || !found.known ? null : configText(found)} />
        <ListsCard {local} {blocked} {titles} />
        <ParticipantAccessCard {local} {blocked} folder={folderPath} />
        <AdminsCard {local} {blocked} folder={folderPath} />
        <SiteGroupsSyncCard {local} {blocked} />
        <EmailSendingCard {local} {blocked} {titles} siteUrl={found.settings?.siteUrl ? String(found.settings.siteUrl) : null} />
        <SampleClientsCard siteUrl={found.settings?.siteUrl ? String(found.settings.siteUrl) : null} />
        <StarterTemplatesCard {blocked} />
        <SelfTestCard {blocked} {named} />
        {#if !local}
          <SetupCard id="where-heading" title="Where the lists are">
            <p class="setup-lead">
              The title this copy asks for each list by and, once read, the address and the id SharePoint reports for it. One list is then asked for a second
              time by its address, to see that it is the same list both ways. It only reads: nothing on the site is changed.
            </p>
            <ListAddresses rows={where} probe={whereProbe} status={whereStatus} busy={reading} blocked={blocked || page.busy} onread={() => void readWhere()} />
          </SetupCard>
        {/if}
        <MoveContentCard {blocked} {local} siteUrl={found.settings?.siteUrl ? String(found.settings.siteUrl) : null} />
      </div>

      {#if setupFirst}{@render overview()}{/if}

      <!-- (Phase B) Manage: after Set up, so that today's cards keep their places; the rail leads to it. -->
      <div class="setup-group" role="group" aria-labelledby="group-manage">
        <p id="group-manage" class="setup-group__label">Manage</p>
        <AccessManagementCard {local} {blocked} />
        <SessionsCard {local} {blocked} onRead={() => { sessionsRead = true; }} />
        <OwnActivitiesCard {local} {blocked} />
        <ClientsCard {local} {blocked} onRead={() => { clientsRead = true; }} />
        <CleanupCard {local} {blocked} prefix={typeof found.known?.listPrefix === 'string' ? found.known.listPrefix : ''} onScanned={(count) => { orphans = count; }} />
        <BackupCard {local} {blocked} siteUrl={found.settings?.siteUrl ? String(found.settings.siteUrl) : null} />
        <CapacityCard {local} {blocked} />
        <PinListCard {local} {blocked} />
        <ActivityCard siteUrl={found.settings?.siteUrl ? String(found.settings.siteUrl) : null} />
      </div>
    </main>
  </div>
</div>
