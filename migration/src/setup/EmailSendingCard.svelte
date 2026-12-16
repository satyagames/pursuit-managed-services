<script lang="ts">
  // Setup's Email sending (Prompt 69; Set up, after Admins): the access email's Send, from the site owner's side. It says the state (Not set up, Waiting
  // for the flow, Ready, Failing), sends a test to the signed-in owner's own address, lists the newest messages, gives the Power Automate flow's recipe
  // with this copy's site and list titles in it, says the limits, and deletes sent mail older than 30 days through the one safety pattern (a count
  // first, then the button that says what it deletes), never a Queued, Sending or Failed message and never the newest sent one. Nothing is read
  // until Read the state. A site owner's only (the Manage cards' gate). The rules are lib/access/mail-queue.js; the recipe is docs/MAIL-FLOW.md too.
  import * as dataService from '../lib/data/dataService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { resolveAccess } from '../lib/access/resolve.js';
  import { MAIL_LIMITS, MAIL_WORDS, emailSendingState, flowRecipe, listMail, mailView, queueMail, refusalWords, sentToDelete, testMail } from '../lib/access/mail-queue.js';
  import { watchMailRow } from '../lib/access/mail-watch.js';
  import { manageGate } from '../lib/setup/destructive.js';
  import { ensureOwner, message, page, record } from '../lib/setup/setup-state.svelte.js';
  import { onDestroy } from 'svelte';
  import Icon from '../admin/Icon.svelte';
  import SetupCard from './SetupCard.svelte';
  import SetupStatus from './SetupStatus.svelte';
  import DestructiveAction from './DestructiveAction.svelte';

  let { local, blocked, titles, siteUrl }: { local: boolean; blocked: boolean; titles: Record<string, string> | null; siteUrl: string | null } = $props();

  type Row = { id: string; kind?: string; toEmail?: string; status: string; requestedAt?: string; sentAt?: string; error?: string };
  /** On the local server nobody is signed in: the developer stands in, and the test goes to the stand-in flow (server/mail-flow.js), never to a mailbox. */
  const LOCAL_PERSON = Object.freeze({ key: 'developer@pms.test', email: 'developer@pms.test', name: 'Local developer' });

  const gateNow = $derived(manageGate({ local, owner: page.owner }));
  const allowed = $derived(!blocked && gateNow.allowed);
  let rows = $state<Row[] | null | undefined>(undefined);
  let status = $state('');
  let kind = $state<'info' | 'success' | 'error'>('info');
  let domain = $state('');
  let test = $state<Row | null>(null);
  let testAt = 0;
  let now = $state(Date.now());
  let sending = $state(false);
  let stopWatching = () => {};
  onDestroy(() => stopWatching());

  const mailState = $derived(rows === undefined ? null : emailSendingState(rows, new Date(now)));
  const testView = $derived(test ? mailView(test, { now: new Date(now), queuedAt: testAt }) : null);
  const names = $derived({ mailoutbox: titles?.mailoutbox ?? 'PMSMailOutbox', users: titles?.users ?? 'PMSUsers', auditlog: titles?.auditlog ?? 'PMSAuditLog' });
  const recipe = $derived(flowRecipe({ siteUrl: siteUrl ?? 'this site\'s address', titles: names, domain: domain.trim().replace(/^@/, ''), appName: APP_NAME }));
  const when = (iso?: string) => (iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }) : '');

  function show(words: string, how: 'info' | 'success' | 'error' = 'info') { status = words; kind = how; }

  /** Reads the outbox whole (a site owner reads every row). A list that is not there is Not set up. */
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
    show('Reading the mail queue...');
    try {
      if (!(await ensureOwner(local))) { show(''); return; }
      rows = await readRows();
      now = Date.now();
      page.mail = mailState?.area ?? null;
      show(rows ? 'Read the mail queue. Nothing on the site was changed.' : `${MAIL_WORDS.notSetUp} Apply the lists in Lists first.`, rows ? 'info' : 'error');
    } catch (cause) {
      show(`Could not read the mail queue: ${message(cause)}`, 'error');
    } finally {
      page.busy = false;
    }
  }

  async function sendTest() {
    if (page.busy || !allowed || sending) return;
    sending = true;
    stopWatching();
    test = null;
    show(MAIL_WORDS.sending);
    try {
      if (!(await ensureOwner(local))) { show(''); return; }
      const access = local ? { person: LOCAL_PERSON, owner: true, legacy: false, user: null, assignments: [] } : await resolveAccess(dataService);
      if (!access?.person?.email) { show('Your account has no email address, so a test cannot be sent to you.', 'error'); return; }
      const queued = await queueMail(dataService, access, testMail(access, { appName: APP_NAME }));
      testAt = Date.parse(queued.requestedAt ?? '') || Date.now();
      now = Date.now();
      test = queued;
      show(`A test email to ${queued.toEmail} is in the mail queue.`, 'success');
      record('Send a test email', `Queued to ${queued.toEmail}`, 'ok');
      stopWatching = watchMailRow({
        api: dataService, row: queued, queuedAt: testAt,
        onRow: (next) => {
          test = { ...(test ?? queued), ...next };
          if (next.status === 'Sent' || next.status === 'Failed') void readRows().then((read) => { rows = read; page.mail = mailState?.area ?? null; }).catch(() => {});
        },
        onTick: (at) => { now = at; },
      });
    } catch (cause) {
      show(refusalWords(cause), 'error');
    } finally {
      sending = false;
    }
  }

  type Found = { count: number; words: string; refused: string; ids: string[] };
  async function previewTidy(): Promise<Found> {
    const read = (await readRows()) ?? [];
    const ids = sentToDelete(read, new Date());
    return { count: ids.length, ids, refused: '', words: ids.length ? `${ids.length} sent email${ids.length === 1 ? '' : 's'} older than 30 days. The newest sent email is kept.` : 'No sent email is older than 30 days.' };
  }

  async function runTidy(found: Found, { signal, onProgress }: { signal: AbortSignal; onProgress: (step: { done: number; total: number }) => void }) {
    const keys = await dataService.listItemKeys('mailoutbox', { status: 'Sent' });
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
      ? { state: 'stopped' as const, words: `Deleted ${done} of ${targets.length} sent emails. Press Show what would go to delete the rest.` }
      : { state: 'done' as const, words: `Deleted ${done} sent email${done === 1 ? '' : 's'} older than 30 days.` };
  }
</script>

<SetupCard id="mail-heading" title="Email sending" lead="The access email's Send on the admin page puts each message in a mail queue; one Power Automate flow, which a site owner builds once, sends it and marks it Sent or Failed.">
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
  {/if}

  {#if rows?.length}
    <h3 class="mail-sub">The newest messages</h3>
    <ul class="mail-rows" data-testid="mail-rows">
      {#each rows.slice(0, 20) as row (row.id)}
        <li><span>{when(row.requestedAt)}</span> <span>{row.kind}</span> <span>{row.toEmail}</span> <strong>{row.status}</strong>{#if row.status === 'Failed' && row.error}<span>: {row.error}</span>{/if}</li>
      {/each}
    </ul>
  {/if}

  <h3 class="mail-sub">The flow, step by step</h3>
  <label class="field"><span class="field__label">Your organisation's mail domain (optional, for the flow's last check)</span>
    <input class="input" type="text" bind:value={domain} placeholder="deloitte.com" autocomplete="off" />
  </label>
  <ol class="mail-recipe" data-testid="mail-recipe">
    {#each recipe as step (step.title)}
      <li><strong>{step.title}.</strong> {step.words}</li>
    {/each}
  </ol>
  <p class="small">The same steps, with the expressions to copy, are in docs/MAIL-FLOW.md.</p>

  <h3 class="mail-sub">Limits</h3>
  <ul class="mail-limits">
    {#each MAIL_LIMITS as line (line)}<li>{line}</li>{/each}
    <li>If the site refused "each person reads only the items they made" on {names.mailoutbox}, every access manager can read every message's status: set Read access in the list's Advanced settings by hand.</li>
  </ul>

  <h3 class="mail-sub">Tidy up</h3>
  <DestructiveAction
    what="Delete sent mail older than 30 days"
    label={(found: Found) => `Delete ${found.count} sent email${found.count === 1 ? '' : 's'}`}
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

  .mail-rows,
  .mail-limits,
  .mail-recipe {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding-left: 1.25rem;
  }

  .mail-rows li span + span::before {
    content: '· ';
  }
</style>
