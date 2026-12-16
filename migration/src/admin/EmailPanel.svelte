<script lang="ts">
  // The message about an access change (Prompt 28, Part 2), shown under the saved line only when "Email them about this" was ticked: the words of
  // lib/access/access-message.js in a box the sender may edit, "Open email draft" (a mailto: link made from the box, so no pop-up permission is
  // needed) and "Copy message"; and (Prompt 69) Send, which queues the edited text in the mail outbox for the site owner's flow to send
  // (lib/access/mail-queue.js), then reads its row after 3, 6 and 10 seconds and every 10 for 3 minutes, through the page's timer rule. Each press
  // writes one access-email line to the audit list; only the row says whether it was sent. Not shown to anyone who cannot give a role.
  import * as dataService from '../lib/data/dataService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { can } from '../lib/access/can.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { ACCESS_EMAIL_DETAIL, accessMessage, adminLink, htmlOf, mailtoOf } from '../lib/access/access-message.js';
  import { AGAIN_AFTER_PENDING_MS, MAIL_WORDS, WATCH_MS, mailView, newRequestId, nextMailWait, queueMail, readMailStatus, refusalWords } from '../lib/access/mail-queue.js';
  import { createPageWatcher, type PageWatcher } from '../lib/common/page-watch.js';
  import { onDestroy } from 'svelte';
  import Icon from './Icon.svelte';

  type Mail = { kind: string; person: { key: string; name?: string; email: string }; roles?: string[]; clients?: string[] | 'all'; endDate?: string; waiting?: boolean | null };
  let { access, mail, onClose }: { access: any; mail: Mail; onClose: () => void } = $props();

  const may = $derived(can(access, 'team.assign', {}));
  const sender = $derived({ name: access?.person?.name ?? '', email: access?.person?.email ?? '' });
  const made = $derived(accessMessage({ ...mail, appName: APP_NAME, sender, adminUrl: adminLink(window.location.href) }));
  /** The box's text: the message as made, until the sender edits it. */
  let edited = $state<string | null>(null);
  const text = $derived(edited ?? made.text);
  const draft = $derived(mailtoOf({ to: mail.person.email, cc: sender.email, subject: made.subject, text }));
  let said = $state('');
  let box = $state<HTMLTextAreaElement>();
  const id = `email-panel-${Math.random().toString(36).slice(2, 8)}`;

  // (Prompt 69) Send: one press, one RequestId, one row; then its row is read until it is Sent or Failed, for 3 minutes at most.
  let sending = $state(false);
  let row = $state<any>(null);
  let queuedAt = 0;
  let now = $state(Date.now());
  let refusal = $state('');
  let watcher: PageWatcher | null = null;
  const view = $derived(row ? mailView(row, { now: new Date(now), queuedAt }) : null);
  const stopWatching = () => { watcher?.stop(); watcher = null; };
  onDestroy(stopWatching);

  function watch() {
    stopWatching();
    watcher = createPageWatcher({
      wait: () => nextMailWait(Date.now() - queuedAt) ?? 30_000,
      check: async () => {
        now = Date.now();
        const elapsed = now - queuedAt;
        if (row && (row.status === 'Sent' || row.status === 'Failed')) { stopWatching(); return { requests: 0 }; }
        if (elapsed >= AGAIN_AFTER_PENDING_MS) { stopWatching(); return { requests: 0 }; }
        if (elapsed >= WATCH_MS) return { requests: 0 };
        const read = await readMailStatus(dataService, row.id);
        if (read) row = { ...row, ...read };
        return { requests: 1 };
      },
    });
    watcher.start();
  }

  async function send() {
    if (sending) return;
    sending = true;
    refusal = '';
    said = '';
    stopWatching();
    row = null;
    try {
      const queued = await queueMail(dataService, access, {
        requestId: newRequestId(), kind: mail.kind, person: { key: mail.person.key, email: mail.person.email }, cc: sender.email, subject: made.subject,
        bodyHtml: htmlOf(text, adminLink(window.location.href)),
      });
      queuedAt = Date.parse(queued.requestedAt ?? '') || Date.now();
      now = Date.now();
      row = queued;
      void record(ACCESS_EMAIL_DETAIL.queued);
      watch();
    } catch (cause) {
      refusal = refusalWords(cause);
    } finally {
      sending = false;
    }
  }

  const record = (detail: string) => writeAudit(dataService, access, { action: 'access-email', targetUser: mail.person.key, detail })
    .catch(() => { /* (the line is a record: the message still goes) */ });

  function opened() {
    said = 'Your email program opens the draft. Press Send there.';
    void record(ACCESS_EMAIL_DETAIL.draft);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      said = 'Message copied. Paste it into an email or a chat.';
    } catch {
      box?.focus();
      box?.select();
      said = 'The message is selected. Press Ctrl+C to copy it.';
    }
    void record(ACCESS_EMAIL_DETAIL.copy);
  }
</script>

{#if may}
  <section class="email-panel" aria-labelledby="{id}-heading" data-testid="email-panel">
    <p class="email-panel__saved" data-testid="email-saved">Change saved · Email preview ready</p>
    <h4 id="{id}-heading">Email to {mail.person.name || mail.person.email}</h4>
    <p class="small"><strong>To:</strong> {mail.person.email}</p>
    <p class="small"><strong>Subject:</strong> {made.subject}</p>
    <p class="muted small">{MAIL_WORDS.explain}{made.shortened && edited === null ? ` ${made.shortened}` : ''}</p>
    <label class="field"><span class="field__label">Message to {mail.person.email}</span>
      <textarea bind:this={box} class="input email-panel__text" rows="12" value={text} oninput={(event) => { edited = event.currentTarget.value; }}></textarea>
    </label>
    <div class="email-panel__actions">
      {#if view?.state === 'sent' && !view.sendAgain}
        <button class="btn btn--primary" type="button" disabled data-testid="email-send">Sent</button>
      {:else if row && view && !view.sendAgain}
        <button class="btn btn--primary" type="button" disabled data-testid="email-send">Send</button>
      {:else}
        <button class="btn btn--primary" type="button" disabled={sending} onclick={() => void send()} data-testid="email-send">{row ? 'Send again' : 'Send'}</button>
      {/if}
      {#if draft}<a class="btn" href={draft} onclick={opened} data-testid="email-draft">Open email draft</a>{/if}
      <button class="btn" type="button" onclick={() => void copy()}>Copy message</button>
      <button class="btn" type="button" onclick={onClose}>Close</button>
    </div>
    {#if !draft}<p class="small" role="status">This message is too long for an email draft. Shorten it, or use Copy message.</p>{/if}
    <p class="small email-panel__state" role="status" data-testid="email-send-state">
      {#if sending}<Icon name="clock" size={16} /> {MAIL_WORDS.sending}
      {:else if refusal}<Icon name="alert-triangle" size={16} /> {refusal}
      {:else if view}<Icon name={view.icon as any} size={16} /> {view.words}{view.note ? ` ${view.note}` : ''}{/if}
    </p>
    {#if said}<p class="small" role="status">{said}</p>{/if}
  </section>
{/if}

<style>
  /* Prompt 56 (design page 76): the saved line and the preview on the green wash. */
  .email-panel {
    display: grid;
    gap: var(--adm-s3);
    padding: var(--adm-s5);
    border: 1px solid var(--adm-primary);
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
  }

  .email-panel h4,
  .email-panel p {
    margin: 0;
  }

  .email-panel__saved {
    color: var(--adm-primary-hover);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .email-panel__text {
    width: 100%;
    font: inherit;
    resize: vertical;
  }

  .email-panel__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .email-panel__state {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
  }

  .email-panel__actions > * {
    display: inline-flex;
    align-items: center;
  }
</style>
