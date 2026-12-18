<script lang="ts">
  // The body of Today's Share session card, inside AdminToday.svelte's section and under its heading, for the selected session (Prompt 52, v2
  // design pages 3, 4, 8, 10): the participant link, with Show QR code (a dialog with the code and the link) and Copy link; then the room display,
  // the wall for this session (Results' Live display as the wall), with Copy display link and Open display, and while it is live Live display in
  // Results. The design draws the participant link only; the room display is kept from Prompt 45 because the facilitator needs it on the day.
  // The participant link is the session's own (Prompt 72: the participant page's address with ?s=<session id>, lib/participant/session-link.js): several
  // sessions are live together and each has its link and code. The page's address is read when it is first wanted, so showing the card costs
  // no request. The QR library loads only when a code is shown.
  import { copyText, sessionPageUrl, qrImage } from '../lib/admin/admin-links.js';
  import Icon from './Icon.svelte';
  import Modal from './ui/Modal.svelte';

  let { sessionId, name = '', live, onLive, onToast }: {
    /** The selected session. */
    sessionId: string;
    /** Its name as Today shows it (the QR dialog's line, v2 design page 7). */
    name?: string;
    /** The selected session is live. */
    live: boolean;
    /** Opens the Live display of the selected session in Results. */
    onLive: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error', detail?: string) => void;
  } = $props();

  /** This session's own link, once it has been asked for (and for which session). */
  let held = $state({ id: '', url: '' });
  let qr = $state('');
  let showing = $state(false);
  let shareField = $state<HTMLInputElement>();
  let wallField = $state<HTMLInputElement>();
  const link = $derived(held.id === sessionId ? held.url : '');
  const wallAddress = $derived(new URL(`${window.location.pathname}#live-display/${encodeURIComponent(sessionId)}/wall`, window.location.href).href);

  async function participantLink() {
    const id = sessionId;
    if (held.id !== id) held = { id, url: await sessionPageUrl(id) };
    return held.url;
  }

  async function copyLink() {
    await copyText(await participantLink(), shareField);
    onToast('Participant link copied', 'success', 'Ready to paste and share with guests.'); // (Prompt 52, v2 design page 6)
  }

  async function showQr() {
    showing = true;
    const text = await participantLink();
    try { qr = await qrImage(text); } catch { qr = ''; }
  }

  async function copyWall() {
    await copyText(wallAddress, wallField);
    onToast('Display link copied', 'success');
  }
</script>

<input bind:this={shareField} class="sr-only" tabindex="-1" aria-hidden="true" readonly value={link} />
<input bind:this={wallField} class="sr-only" tabindex="-1" aria-hidden="true" readonly value={wallAddress} />
<div class="share__row">
  <div>
    <p class="share__label">Participant link</p>
    <p class="muted small">Share with guests joining this session.</p>
  </div>
  <div class="share__actions">
    <button class="btn" type="button" data-testid="show-qr" onclick={() => void showQr()}><Icon name="qr" size={16} />Show QR code</button>
    <button class="btn" type="button" data-testid="copy-link" onclick={() => void copyLink()}><Icon name="copy" size={16} />Copy link</button>
  </div>
</div>
<div class="share__row">
  <div>
    <p class="share__label">Room display</p>
    <p class="muted small">The live results screen the room sees.</p>
  </div>
  <div class="share__actions">
    <button class="btn" type="button" onclick={() => void copyWall()}><Icon name="copy" size={16} />Copy display link</button>
    <a class="btn" href={wallAddress} target="_blank" rel="noopener"><Icon name="external" size={16} />Open display</a>
  </div>
</div>
{#if live}<button class="share__open" type="button" onclick={onLive}><Icon name="bar-chart" size={16} />Live display in Results</button>{/if}

{#if showing}
  <!-- (Prompt 52, v2 design page 7: "Participant QR code", the session under it, the guests' line above the code.) -->
  <Modal eyebrow="Participant link" title="Participant QR code" lead={name} width={440} testid="qr-dialog" onClose={() => { showing = false; }}>
    <p class="share__scan">Guests can scan this code with their phone camera to join.</p>
    {#if qr}<img class="share__qr" src={qr} alt="QR code for the participant link" />{:else}<p class="muted" role="status">Making the code…</p>{/if}
    <p class="share__url">{link}</p>
    {#snippet actions()}
      <button class="btn" type="button" onclick={() => void copyLink()}><Icon name="copy" size={16} />Copy link</button>
      <button class="btn btn--primary" type="button" data-autofocus onclick={() => { showing = false; }}>Done</button>
    {/snippet}
  </Modal>
{/if}

<style>
  .share__row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s3);
    padding-top: var(--adm-s4);
    border-top: 1px solid var(--adm-line);
  }

  .share__row p {
    margin: 0;
  }

  .share__label {
    font-weight: var(--fw-semibold);
  }

  .share__actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .share__actions .btn {
    gap: var(--adm-s2);
  }

  .share__open {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    justify-self: start;
    min-height: var(--adm-control-h);
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .share__qr {
    display: block;
    width: 240px;
    max-width: 100%;
    aspect-ratio: 1;
    margin: 0 auto;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .share__scan {
    margin: 0 0 var(--adm-s3);
    color: var(--adm-text-2);
    font-size: var(--adm-fs-small);
    text-align: center;
  }

  .share__url {
    margin: var(--adm-s3) 0 0;
    color: var(--adm-text-2);
    font-size: var(--adm-fs-small);
    text-align: center;
    overflow-wrap: anywhere;
  }
</style>
