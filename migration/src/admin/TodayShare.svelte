<script lang="ts">
  // The body of Today's Share card, inside AdminToday.svelte's section and under its heading while something is live (Prompt 45, design page 1:
  // the participant link with Copy link and its QR; Room display with Copy display link and Open display; Prompt 38's Open and Live display kept, quieter). The participant link and its image are AdminToday's, made while a session is
  // live; the wall is Results' Live display as the wall, in a new tab, or here through Live display.
  import { copyText } from '../lib/admin/admin-links.js';
  import Icon from './Icon.svelte';

  let { shareUrl, shareQr, wallUrl = '', onLive, onToast }: {
    shareUrl: string;
    shareQr: string;
    /** The wall's address (the Live display as the wall), or ''. */
    wallUrl?: string;
    /** Opens the Live display of the live session. */
    onLive: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  let shareField = $state<HTMLInputElement>();
  let wallField = $state<HTMLInputElement>();
  const wallAddress = $derived(wallUrl ? new URL(wallUrl, window.location.href).href : '');

  async function copyLink() {
    await copyText(shareUrl, shareField);
    onToast('Link copied', 'success');
  }

  async function copyWall() {
    await copyText(wallAddress, wallField);
    onToast('Wall link copied', 'success');
  }
</script>

<div class="share__group">
  <p class="share__label" id="share-participant">Participant link</p>
  <div class="share__link">
    <input bind:this={shareField} class="input" readonly value={shareUrl} aria-labelledby="share-participant" />
    <button class="btn" type="button" onclick={() => void copyLink()} disabled={!shareUrl}>Copy link</button>
  </div>
  {#if shareQr}<img class="share__qr" src={shareQr} alt={`QR code for the participant link`} />{/if}
  <a class="share__open" href={shareUrl || './index.html'} target="_blank" rel="noopener"><Icon name="external" size={16} />Open the participant view</a>
</div>

{#if wallAddress}
  <div class="share__group">
    <p class="share__label">Room display</p>
    <p class="muted small share__line">The live results screen the room sees.</p>
    <input bind:this={wallField} class="sr-only" tabindex="-1" aria-hidden="true" readonly value={wallAddress} />
    <div class="share__link">
      <button class="btn" type="button" onclick={() => void copyWall()}>Copy display link</button>
      <a class="btn" href={wallAddress} target="_blank" rel="noopener">Open display</a>
    </div>
    <button class="share__open" type="button" onclick={onLive}><Icon name="bar-chart" size={16} />Live display in Results</button>
  </div>
{/if}

<style>
  .share__group {
    display: grid;
    gap: var(--adm-s2);
  }

  .share__label {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    margin: 0;
    font-weight: var(--fw-semibold);
  }

  .share__line {
    margin: 0;
  }

  /* The quieter ways in: a link's look, 44 px high. */
  .share__open {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    justify-self: start;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  /* The link, then Copy and Open; in a narrow column the link takes a row of its own rather than shrinking under a finger's width. */
  .share__link {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  .share__link .input {
    flex: 1 1 12rem;
    min-width: 0;
  }

  .share__qr {
    justify-self: center;
    width: min(12rem, 60vw);
    aspect-ratio: 1;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }
</style>
