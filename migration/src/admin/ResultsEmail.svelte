<script lang="ts" module>
  import { RESULTS_WORDS } from '../lib/access/results-mail.js';

  /** (Prompt 80) How every opener draws the dialog round this step: ui/Modal's compact one, its X the only Close. */
  export const SEND_DIALOG = { title: RESULTS_WORDS.title, width: 560, tight: true, closeName: 'Close' };
</script>

<script lang="ts">
  // The results email step (Prompt 75, Phase 6), inside Results → Sessions → Download ("Send by email") and Results → Dashboard ("Send by email" beside
  // Export report). Two ways, said on the step: Send stores the chosen files in the report library and emails each recipient links to them, one
  // message each, through the site's own SendEmail (lib/access/mail-send.js sendToEach); Open as Outlook draft makes an .eml with the files
  // themselves attached, which the person sends from their own mailbox (lib/exports/eml-draft.js). Recipients are chips, each one address on an
  // allowed domain (lib/access/mail-domains.js, read when the step opens); Copy me copies the sender on the first message. A file that names guests
  // is off at first, says "Includes names", and ticking it asks once (R4); Hide names is honoured by the files themselves. Each recipient gets a
  // line in words: sent to the mail server, not sent, or not confirmed; Send again goes only to those that failed or were unconfirmed, and asks first
  // for the unconfirmed. The rules are plain JS in lib/admin/results-email.js and lib/access/results-mail.js.
  // Prompt 80 (the 28 Dec design): one compact dialog for every opener (SEND_DIALOG above): To takes the focus, the reports are a tight list in the
  // Download dialog's groups, and the bottom row is Send email alone; the way back and the X are the dialog's own, at its top. From a session the
  // Outlook draft is a button of the Download dialog; here it is only for the dashboard's report (`draftHere`), which has no such dialog, and as
  // the way out when a recipient cannot open the links.
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import * as staffService from '../lib/data/staffService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { readMailDomains, knownDomains } from '../lib/access/mail-domains.js';
  import { againList, newRequestId, sendToEach } from '../lib/access/mail-send.js';
  import { bodyHtml, defaultBody, defaultSubject, parseRecipients, whoCannotOpen } from '../lib/access/results-mail.js';
  import { chooseAll, groupsOf, linksOf, pressProblem, recipientLine, sized } from '../lib/admin/results-email.js';
  import { downloadDraft } from '../lib/admin/results-draft.js';
  import type { MadeFile } from '../lib/exports/session-files.js';
  import Icon from './Icon.svelte';

  type Choice = { key: string; label: string; line?: string; group?: string; names: boolean; on: boolean };
  type Target = { clientId?: string; sessionId?: string; date?: string };
  let { access, kind, client = '', what, date, target, scope, choices, make, draftHere = false, onBusy = () => {}, onToast }: {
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
    /** (Prompt 80) Offer "Open as Outlook draft" here: only where no Download dialog does. */
    draftHere?: boolean;
    onBusy?: (busy: boolean) => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  const api = { ...dataService, ...staffService };
  const sender = $derived(String(access?.person?.email ?? ''));
  const startText = () => defaultBody({ kind, client, session: what, sender: access?.person?.name || sender, appName: APP_NAME });
  const id = `results-email-${Math.random().toString(36).slice(2, 8)}`;

  let toBox = $state<HTMLInputElement>();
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
  /** The files that name guests and wait for the one question's answer. */
  let asking = $state<string[]>([]);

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
    void tick().then(() => toBox?.focus());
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
    if (on && choice.names && !namesAsked) { box.checked = false; asking = [choice.key]; return; }
    chosen = on ? [...chosen, choice.key] : chosen.filter((key) => key !== choice.key);
  }
  function answerNames(yes: boolean) {
    if (yes) { chosen = [...new Set([...chosen, ...asking])]; namesAsked = true; }
    asking = [];
  }
  function tickAll(on: boolean, box: HTMLInputElement) {
    if (!on) { chosen = []; asking = []; return; }
    const { chosen: next, ask } = chooseAll(choices, { namesAsked });
    asking = ask.filter((key) => !chosen.includes(key));
    chosen = [...next, ...ask.filter((key) => chosen.includes(key))];
    box.checked = chosen.length === choices.length;
  }

  async function madeFiles(signal: AbortSignal) {
    const keys = choices.filter((choice) => chosen.includes(choice.key)).map((choice) => choice.key);
    return make(keys, { signal, onStatus: (words) => { status = words; } });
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
      const files = sized(await madeFiles(signal));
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
    const { signal } = controller;
    try {
      const name = await downloadDraft({ recipients, copyMe, sender, subject, text, client, date }, {
        make: () => madeFiles(signal),
        log: (detail) => { void writeAudit(dataService, access, { action: 'results-email-draft', clientId: target.clientId ?? '', sessionId: target.sessionId ?? '', detail }).catch(() => {}); },
      });
      said = RESULTS_WORDS.draftSaid(name, recipients.length);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === 'AbortError') problem = RESULTS_WORDS.draftStopped;
      else problem = cause instanceof Error ? cause.message : String(cause);
    } finally {
      busy = '';
      status = '';
      controller = null;
    }
  }
</script>

<div class="results-email" data-testid="results-email">
  <div class="field">
    <div class="results-email__head">
      <label class="field__label" for="{id}-to">To email <span class="results-email__aside">(Required)</span></label>
      <span class="results-email__note" id="{id}-domains">One address each, on {domains.join(', ')}. Up to 10.</span>
    </div>
    <div class="results-email__who">
      <div class="results-email__to">
        {#each recipients as address (address)}
          <span class="chip results-email__chip">{address}<button type="button" class="results-email__remove" aria-label="Remove {address}" onclick={() => { recipients = recipients.filter((each) => each !== address); }} disabled={!!busy}><Icon name="close" size={14} /></button></span>
        {/each}
        <input id="{id}-to" class="input results-email__type" type="email" multiple autocomplete="off" placeholder={recipients.length ? '' : 'name@deloitte.com'} bind:this={toBox} bind:value={typed} onkeydown={onKey} onblur={add} disabled={!!busy} aria-describedby="{id}-domains" data-testid="results-email-to" />
      </div>
      <label class="results-email__tick"><input type="checkbox" bind:checked={copyMe} disabled={!!busy} /><span>Copy me in CC</span></label>
    </div>
    {#each bad as piece (piece.text)}<span class="results-email__bad" role="alert"><Icon name="alert-triangle" size={16} /> {piece.text} {piece.why}.</span>{/each}
  </div>
  <label class="field"><span class="field__label">Subject <span class="results-email__aside">(Auto-generated · editable)</span></span><input class="input" type="text" maxlength="200" bind:value={subject} disabled={!!busy} data-testid="results-email-subject" /></label>
  <div class="field">
    <div class="results-email__head results-email__head--level">
      <label class="field__label" for="{id}-text">Message <span class="results-email__aside">(Auto-generated · editable)</span></label>
      <button class="results-email__reset" type="button" onclick={() => { text = startText(); }} disabled={!!busy}>Reset text</button>
    </div>
    <textarea id="{id}-text" class="input results-email__text" rows="3" bind:value={text} disabled={!!busy} data-testid="results-email-text"></textarea>
  </div>

  <fieldset class="results-email__files" disabled={!!busy} aria-labelledby="{id}-files">
    <div class="results-email__head results-email__head--level">
      <span class="field__label" id="{id}-files">Reports to attach</span>
      <span class="results-email__note" role="status">{chosen.length} of {choices.length} selected</span>
      {#if choices.length > 1}<label class="results-email__tick results-email__all"><input type="checkbox" checked={chosen.length === choices.length} onchange={(event) => tickAll(event.currentTarget.checked, event.currentTarget)} /><span>Select all</span></label>{/if}
    </div>
    {#each groupsOf(choices) as group, at (group.name)}
      <div class="results-email__group" role={group.name ? 'group' : undefined} aria-labelledby={group.name ? `${id}-group-${at}` : undefined}>
        {#if group.name}<span class="results-email__label" id="{id}-group-{at}">{group.name}</span>{/if}
        <div class="results-email__rows">
          {#each group.choices as choice (choice.key)}
            <label class="results-email__tick results-email__file" title={choice.line}>
              <input type="checkbox" checked={chosen.includes(choice.key)} onchange={(event) => tickFile(choice, event.currentTarget.checked, event.currentTarget)} aria-describedby={choice.line ? `${id}-line-${choice.key}` : undefined} />
              <span>{choice.label}</span>
              {#if choice.names}<span class="chip chip--warn">{RESULTS_WORDS.namesTag}</span>{/if}
            </label>
            {#if choice.line}<span class="sr-only" id="{id}-line-{choice.key}">{choice.line}</span>{/if}
          {/each}
        </div>
      </div>
    {/each}
    {#if asking.length}
      <div class="results-email__ask" role="alertdialog" aria-label="Include names">
        <span>{asking.length > 1 ? RESULTS_WORDS.namesAskAll : RESULTS_WORDS.namesAsk}</span>
        <button class="btn" type="button" onclick={() => answerNames(false)}>Leave {asking.length > 1 ? 'them' : 'it'} out</button>
        <button class="btn btn--primary" type="button" onclick={() => answerNames(true)}>Include {asking.length > 1 ? 'them' : 'it'}</button>
      </div>
    {/if}
  </fieldset>
  <div>
    <p class="results-email__note">{RESULTS_WORDS.linksWho}</p>
    <p class="results-email__status" role="status" data-testid="results-email-status">{status}</p>
  </div>
  {#if draftHere}
    <div class="results-email__draft">
      <button class="btn" type="button" onclick={() => void draft()} disabled={!!busy} aria-describedby="{id}-draft" data-testid="results-email-draft">Open as Outlook draft</button>
      <span class="results-email__note" id="{id}-draft">{RESULTS_WORDS.draftHelp(chosen.length || choices.length)}</span>
    </div>
  {/if}

  {#if cannotOpen.length}
    <div class="results-email__ask" role="alert" data-testid="results-email-cannot-open">
      {#each cannotOpen as each (each.address)}<span>{each.words}</span>{/each}
      <button class="btn" type="button" onclick={() => void draft()}>{RESULTS_WORDS.draftInstead}</button>
      <button class="btn btn--primary" type="button" onclick={() => void send({ anyway: true })}>{RESULTS_WORDS.sendAnyway}</button>
    </div>
  {/if}
  {#if askAgain}
    <div class="results-email__ask" role="alert">
      <span>{RESULTS_WORDS.againUnconfirmed(again.unconfirmed.join(', '))}</span>
      <button class="btn" type="button" onclick={() => { askAgain = false; }}>Not now</button>
      <button class="btn btn--primary" type="button" onclick={sendAgain}>Send again</button>
    </div>
  {/if}

  {#if busy}
    <div class="results-email__busy">
      <progress class="results-email__bar" max="1" value={progress ?? undefined} aria-label="Sending"></progress>
      <button class="btn" type="button" onclick={() => controller?.abort()}>Stop</button>
    </div>
  {/if}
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

  <div class="results-email__actions">
    {#if again.failed.length || again.unconfirmed.length}
      <button class="btn btn--primary" type="button" onclick={sendAgain} disabled={!!busy} data-testid="results-email-again">Send again</button>
    {:else}
      <button class="btn btn--primary" type="button" onclick={() => void send()} disabled={!!busy || entries.length > 0} data-testid="results-email-send">{entries.length ? 'Sent' : 'Send email'}</button>
    {/if}
  </div>
</div>

<style>
  /* (Prompt 80) The compact step: 16 px words and 44 px targets, 12 px between its parts, 4 px between a field and its label. */
  .results-email,
  .results-email__files {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
  }

  .results-email {
    gap: var(--adm-s3);
    font-size: var(--adm-fs-h3);
    line-height: var(--adm-lh-h3);
  }

  .results-email .field {
    gap: var(--adm-s1);
  }

  .results-email :is(.input, .btn, .chip, .field__label) {
    font-size: inherit;
  }

  .results-email :is(.input, .btn) {
    min-height: var(--target-min);
  }

  .results-email :is(.results-email__head, .results-email__who, .results-email__to, .results-email__group, .results-email__rows, .results-email__ask) {
    display: flex;
    flex-wrap: wrap;
  }

  /* A label's line: what else it says, or does, at its right. */
  .results-email__head {
    align-items: baseline;
    justify-content: space-between;
    gap: 0 var(--adm-s2);
  }

  .results-email__aside {
    font-weight: var(--fw-regular);
  }

  .results-email__aside,
  .results-email__note {
    color: var(--adm-ink-2);
  }

  .results-email p {
    max-width: none;
    margin: 0;
    overflow-wrap: anywhere;
  }

  .results-email__bad,
  .results-email__line {
    display: flex;
    gap: var(--adm-s2);
    align-items: baseline;
    overflow-wrap: anywhere;
  }

  .results-email__who {
    align-items: start;
    gap: 0 var(--adm-s3);
  }

  /* The chips and the box they are typed into, drawn as one field. */
  .results-email__to {
    flex: 1 1 16rem;
    gap: 0 var(--adm-s2);
    align-items: center;
    min-width: 0;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .results-email__to:focus-within {
    border-color: var(--adm-primary);
  }

  .results-email__chip {
    max-width: 100%;
    margin: var(--adm-s1) 0 var(--adm-s1) var(--adm-s1);
    padding-right: 0;
  }

  .results-email__remove {
    display: inline-grid;
    place-items: center;
    width: var(--target-min);
    height: var(--target-min);
    margin-block: -10px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: inherit;
    cursor: pointer;
  }

  .results-email .results-email__type {
    flex: 1 1 9rem;
    width: auto;
    min-width: 0;
    min-height: var(--target-min);
    border: 0;
    background: none;
  }

  .results-email__text {
    line-height: 1.375;
    resize: vertical;
  }

  /* A link's look, level with the label; a finger's room above it, in the gap. */
  .results-email__reset {
    min-height: var(--target-min);
    margin-block: calc(-1 * var(--adm-s4)) calc(-1 * var(--adm-s1));
    padding: var(--adm-s3) 0 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .results-email__reset:hover:not(:disabled) {
    text-decoration: underline;
  }

  .results-email__reset:disabled {
    color: var(--adm-disabled-text);
  }

  .results-email__files {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  .results-email__files > .results-email__head {
    justify-content: flex-start;
  }

  .results-email__head--level {
    align-items: center;
  }

  /* A box and its words: 44 px for a finger, with no edge of its own. */
  .results-email__tick {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: var(--target-min);
    cursor: pointer;
  }

  .results-email__tick > input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--adm-primary);
  }

  /* (44 px high, 12 of them the gap over the row; its words level with the row's.) */
  .results-email__all {
    margin: calc(-1 * var(--adm-s3)) 0 0 auto;
    padding-top: var(--adm-s2);
  }

  /* A group: its name at the left of its files (over them on a phone), which stand side by side where two fit. */
  .results-email__group {
    gap: 0 var(--adm-s3);
    border-top: 1px solid var(--adm-line-soft);
  }

  .results-email__label {
    flex: none;
    width: 7rem;
    padding-top: 10px;
    color: var(--adm-primary);
    font-weight: var(--fw-semibold);
  }

  .results-email__rows {
    flex: 1 1 19rem;
    gap: 0 var(--adm-s4);
    min-width: 0;
  }

  .results-email__draft {
    display: grid;
    justify-items: start;
    gap: var(--adm-s1);
  }

  .results-email__ask {
    gap: var(--adm-s2);
    align-items: center;
    padding: var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-ink);
  }

  .results-email__ask span {
    flex: 1 1 100%;
  }

  .results-email__actions {
    display: flex;
    justify-content: flex-end;
  }

  .results-email__busy {
    display: flex;
    gap: var(--adm-s3);
    align-items: center;
  }

  .results-email__bar {
    flex: 1;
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

  .results-email__bad,
  .results-email__line--refused,
  .results-email__line--not-set-up {
    color: var(--adm-bad-ink);
  }
</style>
