<script lang="ts">
  // The message about an access change (Prompt 28, Part 2), shown under the saved line only when "Email them about this" was ticked: the words of
  // lib/access/access-message.js in a box the sender may edit, "Open email draft" (a mailto: link made from the box, so no pop-up permission is
  // needed) and "Copy message"; and Send (Prompt 69; Prompt 70: at once, through the site's own SharePoint Server SendEmail), which sends the edited
  // text to the person, copies the sender, and logs what SharePoint answered (lib/access/mail-send.js). Its state line says it in words and an icon:
  // sent to the mail server (never "delivered"), not sent, not confirmed, not set up. Each press writes one access-email line to the audit list. Not
  // shown to anyone who cannot give a role. Nothing is read on a timer: a minute's tick only offers Send again after two minutes.
  import * as dataService from '../lib/data/dataService.js';
  import * as staffService from '../lib/data/staffService.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { can } from '../lib/access/can.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { ACCESS_EMAIL_DETAIL, accessMessage, adminLink, htmlOf, mailtoOf } from '../lib/access/access-message.js';
  import { AGAIN_AFTER_MS, MAIL_WORDS, mailView, newRequestId, refusalWords, sendMail } from '../lib/access/mail-send.js';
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

  // Send: one press, one RequestId, one message. The result stays until the next press; Send again is offered two minutes after a message that went
  // (or may have gone), at once after a refusal. (The page's one timer rule, lib/common/page-watch.ts: a look two minutes on that only moves the clock
  // and sends nothing, stopped when the panel closes.)
  let sending = $state(false);
  let result = $state<any>(null);
  let now = $state(Date.now());
  let refusal = $state('');
  let clockWatch: PageWatcher | null = null;
  const stopClock = () => { clockWatch?.stop(); clockWatch = null; };
  const view = $derived(result ? mailView(result, { now: new Date(now) }) : null);
  onDestroy(stopClock);

  async function send() {
    if (sending) return;
    sending = true;
    refusal = '';
    said = '';
    result = null;
    stopClock();
    try {
      const sent = await sendMail({ ...dataService, ...staffService }, access, {
        requestId: newRequestId(), kind: mail.kind, person: { key: mail.person.key, email: mail.person.email }, cc: sender.email, subject: made.subject,
        bodyHtml: htmlOf(text, adminLink(window.location.href)),
      });
      now = Date.now();
      result = sent;
      void record(sent.status === 'Sent' ? ACCESS_EMAIL_DETAIL.sent : sent.status === 'Unconfirmed' ? ACCESS_EMAIL_DETAIL.unconfirmed : ACCESS_EMAIL_DETAIL.failed);
      if (sent.status !== 'Failed') {
        clockWatch = createPageWatcher({ wait: () => AGAIN_AFTER_MS + 1_000, check: async () => { now = Date.now(); stopClock(); return { requests: 0 }; } });
        clockWatch.start();
      }
    } catch (cause) {
      refusal = refusalWords(cause);
    } finally {
      sending = false;
    }
  }

  const record = (detail: string) => writeAudit(dataService, access, { action: 'access-email', targetUser: mail.person.key, detail })
    .catch(() => { /* (the line is a record: the message still went) */ });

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
    <p class="muted small">{MAIL_WORDS.explain(mail.person.email)}{made.shortened && edited === null ? ` ${made.shortened}` : ''}</p>
    <label class="field"><span class="field__label">Message to {mail.person.email}</span>
      <textarea bind:this={box} class="input email-panel__text" rows="12" value={text} oninput={(event) => { edited = event.currentTarget.value; }}></textarea>
    </label>
    <div class="email-panel__actions">
      {#if view && !view.sendAgain}
        <button class="btn btn--primary" type="button" disabled data-testid="email-send">{view.button}</button>
      {:else}
        <button class="btn btn--primary" type="button" disabled={sending} onclick={() => void send()} data-testid="email-send">{result ? 'Send again' : 'Send'}</button>
      {/if}
      {#if draft}<a class="btn" href={draft} onclick={opened} data-testid="email-draft">Open email draft</a>{/if}
      <button class="btn" type="button" onclick={() => void copy()}>Copy message</button>
      <button class="btn" type="button" onclick={onClose}>Close</button>
    </div>
    {#if !draft}<p class="small" role="status">This message is too long for an email draft. Shorten it, or use Copy message.</p>{/if}
    <p class="small email-panel__state" role="status" data-testid="email-send-state">
      {#if sending}<Icon name="clock" size={16} /> {MAIL_WORDS.sending}
      {:else if refusal}<Icon name={refusal === MAIL_WORDS.denied ? 'lock' : 'alert-triangle'} size={16} /> {refusal}
      {:else if view}<Icon name={view.icon as any} size={16} /> {view.words}{view.note ? ` ${view.note}` : ''}{/if}
    </p>
    {#if view?.record}<p class="small" role="status" data-testid="email-send-record">{view.record}</p>{/if}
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
