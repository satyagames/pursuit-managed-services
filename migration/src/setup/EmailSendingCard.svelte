<script lang="ts">
  // Setup's Email sending (Prompt 69; Prompt 70: SharePoint Server's own SendEmail, no flow; Set up, after Admins): the access email's Send, from the
  // site owner's side. It says the state from the mail log's newest test (Not set up, Not tested, Ready, Not working), sends a test to the signed-in
  // owner's own address and shows the answer in the admin panel's words (with the farm's version when /contextinfo gives it), asks the farm
  // administrator for outgoing e-mail when the farm has none (with Copy), lists the newest 10 messages, and deletes log rows older than 30 days through
  // the one safety pattern (a count first, then the button that says what it deletes), never the newest Sent one. Nothing is read until Read the
  // state. A site owner's only (the Manage cards' gate). The rules are lib/access/mail-send.js; docs/MAIL.md says the rest.
  import * as dataService from '../lib/data/dataService.js';
  import * as staffService from '../lib/data/staffService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { resolveAccess } from '../lib/access/resolve.js';
  import { FARM_REQUEST, MAIL_WORDS, emailSendingState, listMail, logToDelete, mailView, refusalWords, sendMail, testMail } from '../lib/access/mail-send.js';
  import { manageGate } from '../lib/setup/destructive.js';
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
      show(rows ? 'Read the mail log. Nothing on the site was changed.' : `${logTitle} is not on this site. Apply the lists in Lists first.`, rows ? 'info' : 'error');
    } catch (cause) {
      show(`Could not read the mail log: ${message(cause)}`, 'error');
    } finally {
      page.busy = false;
    }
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
