<script lang="ts">
  // The results email step (Prompt 75, Phase 6), inside Results → Sessions → Download ("Send by email") and Results → Dashboard ("Send by email" beside
  // Export report). Two ways, said on the step: Send stores the chosen files in the report library and emails each recipient links to them, one
  // message each, through the site's own SendEmail (lib/access/mail-send.js sendToEach); Open as Outlook draft makes an .eml with the files
  // themselves attached, which the person sends from their own mailbox (lib/exports/eml-draft.js). Recipients are chips, each one address on an
  // allowed domain (lib/access/mail-domains.js, read when the step opens); Copy me copies the sender on the first message. A file that names guests
  // is off at first, says "Includes names", and ticking it asks once (R4); Hide names is honoured by the files themselves. Each recipient gets a
  // line in words: sent to the mail server, not sent, or not confirmed; Send again goes only to those that failed or were unconfirmed, and asks first
  // for the unconfirmed. The rules are plain JS in lib/admin/results-email.js and lib/access/results-mail.js.
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import * as staffService from '../lib/data/staffService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { readMailDomains, knownDomains } from '../lib/access/mail-domains.js';
  import { againList, newRequestId, sendToEach } from '../lib/access/mail-send.js';
  import { RESULTS_WORDS, bodyHtml, defaultBody, defaultSubject, filesProblem, parseRecipients, whoCannotOpen } from '../lib/access/results-mail.js';
  import { draftOf, linksOf, pressProblem, recipientLine } from '../lib/admin/results-email.js';
  import type { MadeFile } from '../lib/exports/session-files.js';
  import Icon from './Icon.svelte';

  type Choice = { key: string; label: string; line?: string; names: boolean; on: boolean };
  type Target = { clientId?: string; sessionId?: string; date?: string };
  let { access, kind, client = '', what, date, target, scope, choices, make, onBack, onBusy = () => {}, onToast }: {
    access: any;
    kind: 'session' | 'dashboard';
    client?: string;
    /** The session (its title and day) or the dashboard's window, for the subject and the text. */
    what: string;
    /** yyyy-mm-dd, for the draft's file name. */
    date: string;
    target: Target;
    /** The log rows' TargetUser: the session's id, or `dashboard`. */
    scope: string;
    choices: Choice[];
    make: (keys: string[], options: { signal: AbortSignal; onStatus: (words: string) => void }) => Promise<MadeFile[]>;
    onBack?: () => void;
    onBusy?: (busy: boolean) => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  const api = { ...dataService, ...staffService };
  const sender = $derived(String(access?.person?.email ?? ''));
  const startText = () => defaultBody({ kind, client, session: what, sender: access?.person?.name || sender, appName: APP_NAME });
  const id = `results-email-${Math.random().toString(36).slice(2, 8)}`;

  let heading = $state<HTMLElement>();
  let domains = $state<string[]>(knownDomains());
  let recipients = $state<string[]>([]);
  let typed = $state('');
  let bad = $state<{ text: string; why: string }[]>([]);
  let copyMe = $state(true);
  // (The subject, the text and the ticks start from the props and are then the person's to edit.)
  // svelte-ignore state_referenced_locally
  let subject = $state(defaultSubject(kind, client, what));
  let text = $state(startText());
  // svelte-ignore state_referenced_locally
  let chosen = $state<string[]>(choices.filter((choice) => choice.on && !choice.names).map((choice) => choice.key));
  let namesAsked = $state(false);
  let asking = $state<string | null>(null);

  let busy = $state<'' | 'send' | 'draft'>('');
  let status = $state('');
  let progress = $state<number | null>(null);
  let problem = $state('');
  let said = $state('');
  let entries = $state<any[]>([]);
  let cannotOpen = $state<{ address: string; words: string }[]>([]);
  let checked = $state(false);
  let askAgain = $state(false);
  let controller: AbortController | null = null;
  const again = $derived(againList(entries));

  onMount(() => {
    void tick().then(() => focusHeading(heading));
    void readMailDomains(dataService).then(({ domains: read }) => { domains = read; }).catch(() => {});
  });
  $effect(() => { onBusy(Boolean(busy)); });

  function add() {
    const { ok, bad: refused } = parseRecipients(typed, domains, { already: recipients });
    recipients = [...recipients, ...ok];
    bad = refused;
    typed = refused.map((piece) => piece.text).join(' ');
  }
  function onKey(event: KeyboardEvent) {
    if (['Enter', ',', ';'].includes(event.key)) { event.preventDefault(); add(); }
    else if (event.key === 'Backspace' && !typed && recipients.length) recipients = recipients.slice(0, -1);
  }
  function tickFile(choice: Choice, on: boolean, box: HTMLInputElement) {
    if (on && choice.names && !namesAsked) { box.checked = false; asking = choice.key; return; }
    chosen = on ? [...chosen, choice.key] : chosen.filter((key) => key !== choice.key);
  }
  function answerNames(yes: boolean) {
    if (yes && asking) { chosen = [...chosen, asking]; namesAsked = true; }
    asking = null;
  }

  async function madeFiles(signal: AbortSignal) {
    const keys = choices.filter((choice) => chosen.includes(choice.key)).map((choice) => choice.key);
    const files = await make(keys, { signal, onStatus: (words) => { status = words; } });
    const tooBig = filesProblem(files.map((file) => ({ title: file.name, size: file.blob.size })));
    if (tooBig) throw new Error(tooBig);
    return files;
  }

  /** The recipients who cannot open the links (People): read once, and a read that fails only says so. */
  async function whoCannot(list: string[]) {
    try {
      const [users, assignments] = await Promise.all([api.listAccessRecords('users'), api.listAccessRecords('roleassignments')]);
      return whoCannotOpen(list, { users, assignments });
    } catch {
      said = RESULTS_WORDS.cannotCheck;
      return [];
    }
  }

  async function send({ only = null as string[] | null, anyway = false } = {}) {
    if (busy) return;
    const list = only ?? recipients;
    problem = pressProblem('send', { recipients: list, subject, text, files: chosen.length });
    if (problem) return;
    cannotOpen = [];
    askAgain = false;
    said = '';
    if (!only && !anyway && !checked) {
      busy = 'send';
      status = 'Checking who can open the links...';
      const who = await whoCannot(list);
      busy = '';
      status = '';
      checked = true;
      if (who.length) { cannotOpen = who; return; }
    }
    busy = 'send';
    controller = new AbortController();
    const { signal } = controller;
    try {
      progress = null;
      const files = await madeFiles(signal);
      status = RESULTS_WORDS.storing(1, files.length);
      const links = await linksOf(api, files, { signal });
      const each = await sendToEach(api, access, { recipients: list, requestIds: list.map(() => newRequestId()), copyMe: copyMe && !only, subject, bodyHtml: bodyHtml(text, links), target, scope }, {
        signal, onEach: (_: string, at: number) => { status = `Sending ${at + 1} of ${list.length}...`; progress = at / list.length; },
      });
      entries = only ? [...entries.filter((entry) => !list.includes(entry.address)), ...each] : each;
      const sent = each.filter((entry) => entry.result?.status === 'Sent').length;
      status = '';
      onToast(`${sent} of ${list.length} sent to the mail server`, sent === list.length ? 'success' : 'info');
    } catch (cause) {
      status = '';
      if (cause instanceof DOMException && cause.name === 'AbortError') problem = RESULTS_WORDS.stopped;
      else problem = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = '';
      progress = null;
      controller = null;
    }
  }

  function sendAgain() {
    if (again.unconfirmed.length && !askAgain) { askAgain = true; return; }
    void send({ only: [...again.failed, ...again.unconfirmed] });
  }

  async function draft() {
    if (busy) return;
    problem = pressProblem('draft', { recipients, subject, text, files: chosen.length });
    if (problem) return;
    cannotOpen = [];
    said = '';
    busy = 'draft';
    controller = new AbortController();
    try {
      const files = await madeFiles(controller.signal);
      const { blob, name } = await draftOf({ recipients, copyMe, sender, subject, text, files, client, date });
      const url = URL.createObjectURL(blob);
      const link = Object.assign(document.createElement('a'), { href: url, download: name });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      said = RESULTS_WORDS.draftMade(name);
      void writeAudit(dataService, access, { action: 'results-email-draft', clientId: target.clientId ?? '', sessionId: target.sessionId ?? '', detail: `${files.length} files, ${recipients.length} recipients` }).catch(() => {});
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') problem = 'Stopped. No draft was made.';
      else problem = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = '';
      status = '';
      controller = null;
    }
  }
</script>

<section class="results-email" aria-labelledby="{id}-heading" data-testid="results-email">
  <h3 class="results-email__title" id="{id}-heading" tabindex="-1" bind:this={heading}>Email results</h3>
  <p class="results-email__lead">{RESULTS_WORDS.modes}</p>

  <div class="field">
    <label class="field__label" for="{id}-to">To</label>
    <div class="results-email__to">
      {#each recipients as address (address)}
        <span class="chip results-email__chip">{address}<button type="button" class="results-email__remove" aria-label="Remove {address}" onclick={() => { recipients = recipients.filter((each) => each !== address); }} disabled={!!busy}><Icon name="close" size={14} /></button></span>
      {/each}
      <input id="{id}-to" class="input results-email__type" type="email" multiple autocomplete="off" placeholder={recipients.length ? '' : 'name@deloitte.com'} bind:value={typed} onkeydown={onKey} onblur={add} disabled={!!busy} aria-describedby="{id}-domains" data-testid="results-email-to" />
    </div>
    <span class="results-email__note" id="{id}-domains">One address each, on {domains.join(', ')}. Up to 10.</span>
    {#each bad as piece (piece.text)}<span class="results-email__bad" role="alert"><Icon name="alert-triangle" size={16} /> {piece.text} {piece.why}.</span>{/each}
  </div>
  <label class="choice"><input type="checkbox" bind:checked={copyMe} disabled={!!busy} /><span>Copy me</span></label>
  <label class="field"><span class="field__label">Subject</span><input class="input" type="text" maxlength="200" bind:value={subject} disabled={!!busy} data-testid="results-email-subject" /></label>
  <div class="field">
    <label class="field__label" for="{id}-text">Message</label>
    <textarea id="{id}-text" class="input results-email__text" rows="8" bind:value={text} disabled={!!busy} data-testid="results-email-text"></textarea>
    <button class="btn btn--small results-email__reset" type="button" onclick={() => { text = startText(); }} disabled={!!busy}>Reset text</button>
  </div>

  <fieldset class="results-email__files" disabled={!!busy}>
    <legend class="field__label">Files</legend>
    {#each choices as choice (choice.key)}
      <label class="choice results-email__file">
        <input type="checkbox" checked={chosen.includes(choice.key)} onchange={(event) => tickFile(choice, event.currentTarget.checked, event.currentTarget)} />
        <span class="results-email__words"><span class="results-email__name">{choice.label}</span>{#if choice.line}<span class="results-email__note">{choice.line}</span>{/if}</span>
        {#if choice.names}<span class="chip chip--warn">{RESULTS_WORDS.namesTag}</span>{/if}
      </label>
    {/each}
    {#if asking}
      <div class="results-email__ask" role="alertdialog" aria-label="Include names">
        <span>{RESULTS_WORDS.namesAsk}</span>
        <button class="btn btn--small" type="button" onclick={() => answerNames(false)}>Leave it out</button>
        <button class="btn btn--small btn--primary" type="button" onclick={() => answerNames(true)}>Include it</button>
      </div>
    {/if}
  </fieldset>
  <p class="results-email__note">{RESULTS_WORDS.linksWho} {RESULTS_WORDS.draftWhere}</p>
  {#if !recipients.length}<p class="results-email__note">{RESULTS_WORDS.draftNoTo}</p>{/if}

  {#if cannotOpen.length}
    <div class="results-email__ask" role="alert" data-testid="results-email-cannot-open">
      {#each cannotOpen as each (each.address)}<span>{each.words}</span>{/each}
      <button class="btn btn--small" type="button" onclick={() => void draft()}>{RESULTS_WORDS.draftInstead}</button>
      <button class="btn btn--small btn--primary" type="button" onclick={() => void send({ anyway: true })}>{RESULTS_WORDS.sendAnyway}</button>
    </div>
  {/if}
  {#if askAgain}
    <div class="results-email__ask" role="alert">
      <span>{RESULTS_WORDS.againUnconfirmed(again.unconfirmed.join(', '))}</span>
      <button class="btn btn--small" type="button" onclick={() => { askAgain = false; }}>Not now</button>
      <button class="btn btn--small btn--primary" type="button" onclick={sendAgain}>Send again</button>
    </div>
  {/if}

  <div class="results-email__actions">
    {#if onBack}<button class="btn" type="button" onclick={onBack} disabled={!!busy}>Back to the files</button>{/if}
    {#if busy}<button class="btn" type="button" onclick={() => controller?.abort()}>Stop</button>{/if}
    <button class="btn" type="button" onclick={() => void draft()} disabled={!!busy} data-testid="results-email-draft">Open as Outlook draft</button>
    {#if again.failed.length || again.unconfirmed.length}
      <button class="btn btn--primary" type="button" onclick={sendAgain} disabled={!!busy} data-testid="results-email-again">Send again</button>
    {:else}
      <button class="btn btn--primary" type="button" onclick={() => void send()} disabled={!!busy || entries.length > 0} data-testid="results-email-send">{entries.length ? 'Sent' : 'Send'}</button>
    {/if}
  </div>
  {#if busy}<progress class="results-email__bar" max="1" value={progress ?? undefined} aria-label="Sending"></progress>{/if}
  <p class="results-email__status" role="status" data-testid="results-email-status">{status}</p>
  {#if problem}<p class="results-email__bad" role="alert" data-testid="results-email-problem"><Icon name="alert-triangle" size={16} /> {problem}</p>{/if}
  {#if said}<p class="results-email__status" role="status">{said}</p>{/if}
  {#if entries.length}
    <ul class="results-email__each" aria-label="Each recipient" data-testid="results-email-each">
      {#each entries as entry (entry.address)}
        {@const line = recipientLine(entry)}
        <li class="results-email__line results-email__line--{line.state}"><Icon name={line.icon as any} size={16} /><span>{line.words}</span></li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .results-email {
    display: grid;
    gap: var(--adm-s3);
  }

  .results-email__title {
    margin: 0;
    color: var(--adm-ink);
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-semibold);
  }

  .results-email__lead,
  .results-email__status,
  .results-email__bad {
    margin: 0;
    font-size: var(--adm-fs-body);
    overflow-wrap: anywhere;
  }

  .results-email__note {
    color: var(--adm-ink-2);
    font-size: var(--adm-fs-small);
  }

  p.results-email__note {
    margin: 0;
  }

  .results-email__bad {
    display: flex;
    gap: var(--adm-s2);
    align-items: baseline;
    color: var(--adm-bad-ink);
    font-size: var(--adm-fs-small);
  }

  /* The chips and the box they are typed into, drawn as one field. */
  .results-email__to {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
    align-items: center;
    min-height: 36px;
    padding: 2px var(--adm-s2);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .results-email__to:focus-within {
    border-color: var(--adm-primary);
  }

  .results-email__chip {
    display: inline-flex;
    gap: var(--adm-s1);
    align-items: center;
  }

  .results-email__remove {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }

  .results-email__type {
    flex: 1 1 12rem;
    min-width: 0;
    border: 0;
    background: none;
  }

  .results-email__text {
    resize: vertical;
  }

  .results-email__reset {
    justify-self: start;
  }

  .results-email__files {
    display: grid;
    gap: var(--adm-s2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  /* (Prompt 78, Phase 3B) The file's name over its line, not run together; the box level with the name's first line. */
  .results-email__file {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: start;
    gap: var(--adm-s2) var(--adm-s3);
  }

  .results-email__file > input {
    margin-top: 0.3em;
  }

  .results-email__words {
    display: grid;
    gap: 2px;
    min-width: 0;
  }

  .results-email__name {
    color: var(--adm-ink);
  }

  .results-email__ask {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
    align-items: center;
    padding: var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-ink);
    font-size: var(--adm-fs-body);
  }

  .results-email__ask span {
    flex: 1 1 100%;
  }

  .results-email__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
    justify-content: flex-end;
  }

  .results-email__bar {
    width: 100%;
    height: 6px;
    accent-color: var(--adm-primary);
  }

  .results-email__each {
    display: grid;
    gap: var(--adm-s2);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .results-email__line {
    display: flex;
    gap: var(--adm-s2);
    align-items: baseline;
    font-size: var(--adm-fs-body);
    overflow-wrap: anywhere;
  }

  .results-email__line--refused,
  .results-email__line--not-set-up {
    color: var(--adm-bad-ink);
  }
</style>
