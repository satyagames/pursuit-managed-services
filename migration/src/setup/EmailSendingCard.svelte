<script lang="ts">
  // Setup's Email sending (Prompt 69; Prompt 70: SharePoint Server's own SendEmail, no flow; Set up, after Admins): the access email's Send, from the
  // site owner's side. It says the state from the mail log's newest test (Not set up, Not tested, Ready, Not working), sends a test to the signed-in
  // owner's own address and shows the answer in the admin panel's words (with the farm's version when /contextinfo gives it), asks the farm
  // administrator for outgoing e-mail when the farm has none (with Copy), lists the newest 10 messages, and deletes log rows older than 30 days through
  // the one safety pattern (a count first, then the button that says what it deletes), never the newest Sent one. Nothing is read until Read the
  // state. A site owner's only (the Manage cards' gate). The rules are lib/access/mail-send.js; docs/MAIL.md says the rest.
  // Prompt 75, Phase 7: the results email's settings too. The allowed email domains (R2: deloitte.com unless a site owner lists more), read with
  // the state and saved to their settings item (lib/setup/mail-domains-setting.js; one audit line, settings); the report library PMSReportFiles,
  // whether it is there and how many files it holds (Lists → Create makes it); and its tidy-up, which moves the report files made more than 30 days
  // ago to the site's recycle bin, through the same safety pattern.
  import * as dataService from '../lib/data/dataService.js';
  import * as staffService from '../lib/data/staffService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { resolveAccess } from '../lib/access/resolve.js';
  import { FARM_REQUEST, MAIL_WORDS, emailSendingState, listMail, logToDelete, mailView, refusalWords, sendMail, testMail } from '../lib/access/mail-send.js';
  import { manageGate } from '../lib/setup/destructive.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { DEFAULT_DOMAINS } from '../lib/access/mail-domains.js';
  import { siteApi } from '../lib/setup/provision.js';
  import { readDomainsSetting, reportFilesToRecycle, saveDomainsSetting } from '../lib/setup/mail-domains-setting.js';
  import { ensureOwner, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import Icon from '../admin/Icon.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import DestructiveAction from './DestructiveAction.svelte';

  let { local, blocked, titles }: { local: boolean; blocked: boolean; titles: Record<string, string> | null; siteUrl?: string | null } = $props();

  type Row = { id: string; kind?: string; toEmail?: string; status: string; requestedAt?: string; sentAt?: string; error?: string };
  /** On the local server nobody is signed in: the developer stands in, and the test goes to the SendEmail stand-in (server/send-email.js), never to a mailbox. */
  const LOCAL_PERSON = Object.freeze({ key: 'developer@pms.test', email: 'developer@pms.test', name: 'Local developer' });

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);
  let rows = $state<Row[] | null | undefined>(undefined);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let test = $state<any>(null);
  let sending = $state(false);
  let copied = $state('');

  const mailState = $derived(rows === undefined ? null : emailSendingState(rows));
  /** (Prompt 75) The allowed domains as read (null: not read yet), their row, the box's text, and the report library's files (null: not there). */
  let domains = $state<string[] | null>(null);
  let domainsRow = $state<{ Id: number } | null>(null);
  let domainsText = $state('');
  let domainsSaid = $state('');
  let domainsFailed = $state(false);
  let reports = $state<{ name: string; created: string }[] | null | undefined>(undefined);
  const reportTitle = staffService.reportLibraryTitle();
  const testView = $derived(test ? mailView(test) : null);
  const logTitle = $derived(titles?.mailoutbox ?? 'PMSMailOutbox');
  /** The farm administrator's request: shown when a test found outgoing e-mail off, or the newest test failed for it. */
  const askFarm = $derived((test?.outcome === 'not-set-up' && !test.moved) || (mailState?.state === 'not-working' && /e-?mail|smtp/i.test(mailState.words)));
  const when = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '');

  function show(words: string, how: 'info' | 'success' | 'error' = 'info') { status = words; kind = how; }

  /** Reads the log whole (a site owner reads every row). A list that is not there is Not set up. */
  async function readRows(): Promise<Row[] | null> {
    try {
      return await listMail(dataService, { top: 5000 });
    } catch (cause) {
      if ((cause as { status?: number })?.status === 404 || /^PMS-LST-/.test(String((cause as { code?: string })?.code ?? ''))) return null;
      throw cause;
    }
  }

  async function load() {
    if (page.busy || !allowed) return;
    page.busy = true;
    show('Reading the mail log...');
    try {
      if (!(await ensureOwner(local))) { show(''); return; }
      rows = await readRows();
      page.mail = mailState?.area ?? null;
      await readResultsSettings();
      show(rows ? 'Read the mail log. Nothing on the site was changed.' : `${logTitle} is not on this site. Apply the lists in Lists first.`, rows ? 'info' : 'error');
    } catch (cause) {
      show(`Could not read the mail log: ${message(cause)}`, 'error');
    } finally {
      page.busy = false;
    }
  }

  /** (Prompt 75) The allowed domains (the local server has no row: the default) and the report library's files. A failure of either only says so. */
  async function readResultsSettings() {
    domainsSaid = '';
    try {
      const read = local || !titles ? { domains: [...DEFAULT_DOMAINS], row: null } : await readDomainsSetting(siteApi(dataService as never), titles);
      domains = read.domains;
      domainsRow = read.row;
      domainsText = read.domains.join(', ');
    } catch (cause) {
      domainsSaid = `Could not read the allowed domains: ${message(cause)}`;
      domainsFailed = true;
    }
    reports = await staffService.listReportFiles().catch(() => null);
  }

  async function saveDomains() {
    if (page.busy || !allowed || local || !titles) return;
    page.busy = true;
    domainsFailed = false;
    try {
      if (!(await ensureOwner(local))) return;
      const saved = await saveDomainsSetting(siteApi(dataService as never), titles, domainsText, domainsRow);
      const read = await readDomainsSetting(siteApi(dataService as never), titles);
      domains = read.domains;
      domainsRow = read.row;
      domainsText = read.domains.join(', ');
      domainsSaid = `Saved. A results email may go to ${saved.join(', ')}.`;
      record('Allowed email domains', saved.join(', '), 'ok');
      const access = await resolveAccess(dataService).catch(() => null);
      if (access) void writeAudit(dataService, access, { action: 'settings', detail: `Allowed email domains: ${saved.join(', ')}` }).catch(() => {});
    } catch (cause) {
      domainsSaid = message(cause);
      domainsFailed = true;
    } finally {
      page.busy = false;
    }
  }

  async function previewReports(): Promise<Found> {
    const files = (await staffService.listReportFiles()) ?? [];
    const ids = reportFilesToRecycle(files, new Date());
    return { count: ids.length, ids, refused: '', words: ids.length ? `${ids.length} report file${ids.length === 1 ? '' : 's'} made more than 30 days ago. They go to the site's recycle bin, where a site owner can restore them.` : 'No report file is older than 30 days.' };
  }
  async function runReports(found: Found, { signal, onProgress }: { signal: AbortSignal; onProgress: (step: { done: number; total: number }) => void }) {
    let done = 0;
    for (const name of found.ids) {
      if (signal.aborted) break;
      await staffService.recycleReportFile(name);
      done += 1;
      onProgress({ done, total: found.ids.length });
    }
    reports = await staffService.listReportFiles().catch(() => null);
    return done < found.ids.length
      ? { state: 'stopped' as const, words: `Moved ${done} of ${found.ids.length} report files to the recycle bin. Press Show what would go to move the rest.` }
      : { state: 'done' as const, words: `Moved ${done} report file${done === 1 ? '' : 's'} to the recycle bin.` };
  }

  async function sendTest() {
    if (page.busy || !allowed || sending) return;
    sending = true;
    test = null;
    copied = '';
    show(MAIL_WORDS.sending);
    try {
      if (!(await ensureOwner(local))) { show(''); return; }
      const access = local ? { person: LOCAL_PERSON, owner: true, legacy: false, user: null, assignments: [] } : await resolveAccess(dataService);
      if (!access?.person?.email) { show('Your account has no email address, so a test cannot be sent to you.', 'error'); return; }
      test = await sendMail({ ...dataService, ...staffService }, access, testMail(access, { appName: APP_NAME }), { farm: true });
      show(test.status === 'Sent' ? `A test email to ${test.toEmail} went to the mail server.` : `The test email to ${test.toEmail} did not go.`, test.status === 'Sent' ? 'success' : 'error');
      record('Send a test email', `${test.status} to ${test.toEmail}`, test.status === 'Sent' ? 'ok' : 'failed');
      rows = await readRows().catch(() => rows ?? null);
      page.mail = mailState?.area ?? null;
    } catch (cause) {
      show(refusalWords(cause), 'error');
    } finally {
      sending = false;
    }
  }

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(FARM_REQUEST);
      copied = 'Copied. Paste it into a message to the farm administrator.';
    } catch {
      copied = 'Select the request above and press Ctrl+C to copy it.';
    }
  }

  type Found = { count: number; words: string; refused: string; ids: string[] };
  async function previewTidy(): Promise<Found> {
    const read = (await readRows()) ?? [];
    const ids = logToDelete(read, new Date());
    return { count: ids.length, ids, refused: '', words: ids.length ? `${ids.length} logged email${ids.length === 1 ? '' : 's'} older than 30 days. The newest sent email is kept.` : 'No logged email is older than 30 days.' };
  }

  async function runTidy(found: Found, { signal, onProgress }: { signal: AbortSignal; onProgress: (step: { done: number; total: number }) => void }) {
    const keys = await dataService.listItemKeys('mailoutbox', {});
    const wanted = new Set(found.ids);
    const targets = keys.filter((entry: { id: string }) => wanted.has(entry.id));
    let done = 0;
    for (const target of targets) {
      if (signal.aborted) break;
      await dataService.deleteByKey('mailoutbox', target.key);
      done += 1;
      onProgress({ done, total: targets.length });
    }
    rows = await readRows();
    page.mail = mailState?.area ?? null;
    return done < targets.length
      ? { state: 'stopped' as const, words: `Deleted ${done} of ${targets.length} logged emails. Press Show what would go to delete the rest.` }
      : { state: 'done' as const, words: `Deleted ${done} logged email${done === 1 ? '' : 's'} older than 30 days.` };
  }
</script>

<SetupCard id="mail-heading" title="Email sending" lead="The access email's Send on the admin page asks this site's SharePoint Server to send each message through the farm's outgoing e-mail. The message comes from the farm's own From address, names the sender in its text and copies them. Each message is logged.">
  {#if !allowed && gateNow.words}
    <SetupStatus text={gateNow.words} kind="error" role="none" testid="mail-refused" />
  {/if}
  <div class="setup-actions">
    <button class="btn" type="button" disabled={!allowed || page.busy} onclick={() => void load()} data-testid="mail-read">Read the state</button>
    <button class="btn btn--primary" type="button" disabled={!allowed || page.busy || sending || rows === null} onclick={() => void sendTest()} data-testid="mail-test">Send a test email</button>
  </div>
  {#if mailState}
    <p class="mail-state" data-testid="mail-state"><strong>{mailState.word}.</strong> {mailState.words}</p>
  {/if}
  <SetupStatus {kind} text={status} role={kind === 'error' ? 'alert' : 'status'} testid="mail-status" />
  {#if testView}
    <p class="mail-state small" role="status" data-testid="mail-test-state"><Icon name={testView.icon as any} size={16} /> {testView.words}</p>
    {#if testView.record}<p class="small" role="status">{testView.record}</p>{/if}
    {#if test?.farmVersion}<p class="small" data-testid="mail-farm-version">SharePoint Server version {test.farmVersion}.</p>{/if}
    {#if test?.outcome === 'not-set-up' && test.moved}<p class="small" role="status" data-testid="mail-moved">{MAIL_WORDS.moved}</p>{/if}
  {/if}
  {#if askFarm}
    <h3 class="mail-sub">For the farm administrator</h3>
    <p class="mail-request" data-testid="mail-farm-request">{FARM_REQUEST}</p>
    <div class="setup-actions">
      <button class="btn" type="button" onclick={() => void copyRequest()} data-testid="mail-farm-copy">Copy the request</button>
    </div>
    {#if copied}<p class="small" role="status">{copied}</p>{/if}
  {/if}

  {#if rows?.length}
    <h3 class="mail-sub">The newest messages</h3>
    <ul class="mail-rows" data-testid="mail-rows">
      {#each rows.slice(0, 10) as row (row.id)}
        <li><span>{row.toEmail}</span> <span>{row.kind}</span> <strong>{row.status}</strong> <span>{when(row.sentAt || row.requestedAt)}</span>{#if row.status !== 'Sent' && row.error}<span>{row.error}</span>{/if}</li>
      {/each}
    </ul>
  {/if}

  <h3 class="mail-sub">Results email</h3>
  <p class="small">Results → Download and the Leadership dashboard send links to files stored in the report library, to addresses on the allowed domains only. Open as Outlook draft attaches the files instead.</p>
  {#if domains}
    <label class="field"><span class="field__label">Allowed email domains</span>
      <input class="input" type="text" bind:value={domainsText} disabled={!allowed || page.busy || local} aria-describedby="mail-domains-note" data-testid="mail-domains" />
    </label>
    <p class="small" id="mail-domains-note">{local ? 'The local server sends to deloitte.com only.' : 'Separate domains with commas. A subdomain is allowed only when it is listed itself, such as us.deloitte.com.'}</p>
    {#if !local}<div class="setup-actions"><button class="btn" type="button" disabled={!allowed || page.busy} onclick={() => void saveDomains()} data-testid="mail-domains-save">Save the domains</button></div>{/if}
  {/if}
  {#if domainsSaid}<SetupStatus kind={domainsFailed ? 'error' : 'success'} text={domainsSaid} role={domainsFailed ? 'alert' : 'status'} testid="mail-domains-status" />{/if}
  {#if reports !== undefined}
    <p class="small" data-testid="mail-reports">{reports === null ? `The report library ${reportTitle} is not on this site yet. Lists → Create makes it.` : `The report library ${reportTitle} holds ${reports.length} file${reports.length === 1 ? '' : 's'}.`}</p>
  {/if}
  <DestructiveAction
    what="Move report files older than 30 days to the recycle bin"
    label={(found: Found) => `Move ${found.count} report file${found.count === 1 ? '' : 's'}`}
    backup={() => 'none'}
    preview={previewReports}
    run={runReports}
    {allowed}
    testid="mail-reports-tidy"
  />
  <h3 class="mail-sub">Tidy up</h3>
  <DestructiveAction
    what="Delete log rows older than 30 days"
    label={(found: Found) => `Delete ${found.count} logged email${found.count === 1 ? '' : 's'}`}
    backup={() => 'none'}
    preview={previewTidy}
    run={runTidy}
    {allowed}
    testid="mail-tidy"
  />
</SetupCard>

<style>
  .mail-state {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    margin: 0;
  }

  .mail-sub {
    margin: var(--adm-s4) 0 0;
    font-size: var(--adm-fs-body);
  }

  .mail-rows {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding-left: 1.25rem;
  }

  .mail-request {
    margin: 0;
    padding: var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius);
    user-select: all;
  }

  .mail-rows li span + span::before,
  .mail-rows li strong + span::before {
    content: '· ';
  }
</style>
