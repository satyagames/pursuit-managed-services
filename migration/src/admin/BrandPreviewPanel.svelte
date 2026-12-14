<script lang="ts">
  // The preview side of Brand Studio, inside BrandStudio.svelte's aside: which device and which screen, the preview itself and its caption, and
  // the card that checks the saved look on a real iPad (its address, Copy, Open and its QR image) (Phase 17: moved out of BrandStudio.svelte
  // unchanged, its markup and its styles). The device, the screen, the address and the image are BrandStudio's: this draws them and hands each
  // press back. Prompt 52, Phase 6 (design pages 33 to 36): a card, "Participant preview" with Read-only, the devices and the screens as chips, the
  // preview on a grey stage, and the caption "iPhone · 390 × 844 px · Welcome · Standard blue" (brand-studio-view.js previewCaption). Phase 8:
  // `part` draws the preview card or the real-iPad card, so that BrandStudio keeps the preview alone in its sticky column.
  import type { Look } from '../lib/brand/brand-look.js';
  import { DEVICES } from '../lib/brand/brand-devices.js';
  import { SCENES } from '../lib/brand/brand-sample.js';
  import { copyText } from '../lib/admin/admin-links.js';
  import { previewCaption } from '../lib/admin/brand-studio-view.js';
  import BrandPreview from './BrandPreview.svelte';

  let { part, sample = false, look, tokens, device, scene, deviceId, sceneId, clientName, primary, deviceUrl, deviceQr, onDevice, onScene, onShowQr, onToast }: {
    /** Which card to draw: the preview, or the one that checks the saved look on a real iPad. */
    part: 'preview' | 'device';
    /** (Prompt 58, design page 88) The template editor's card: its line of words, the two rows named, and the caption in three parts. */
    sample?: boolean;
    look: Look;
    /** The resolved custom properties of the draft. */
    tokens: Record<string, string>;
    device: { id: string; label: string; width: number; height: number };
    scene: { id: string; label: string };
    deviceId: string;
    sceneId: string;
    clientName: string;
    /** The draft's primary, named in the caption. */
    primary: string;
    /** The address that shows the SAVED look on a real device (`index.html?preview=<id>`). */
    deviceUrl: string;
    deviceQr: string;
    onDevice: (id: string) => void;
    onScene: (id: Look['scene']) => void;
    onShowQr: () => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  const FRAME = 'Preview of the';
</script>

{#if part === 'preview'}
<section class="card bp__card" aria-labelledby="brand-preview-title">
  <div class="bp__head"><h3 id="brand-preview-title">Participant preview</h3><span class="chip bp__ro">Read-only</span></div>{#if sample}<p class="muted brand__caption">See the template with sample content before saving.</p><span class="bp__label" aria-hidden="true">Device</span>{/if}
  <div class="brand__switch" role="group" aria-label="Device">
    {#each DEVICES as entry (entry.id)}
      <button class="btn brand__tab" type="button" aria-pressed={deviceId === entry.id} onclick={() => onDevice(entry.id)}>{entry.label}</button>
    {/each}
  </div>{#if sample}<span class="bp__label" aria-hidden="true">Screen</span>{/if}
  <div class="brand__switch" role="group" aria-label="Screen">
    {#each SCENES as entry (entry.id)}
      <button class="btn brand__tab" type="button" aria-pressed={sceneId === entry.id} onclick={() => onScene(entry.id as Look['scene'])}>{entry.label}</button>
    {/each}
  </div>
  <div class="bp__stage">
    <BrandPreview {look} {tokens} {device} maxHeight={400} label="{FRAME} {scene.label} screen on {device.label}, {device.width} by {device.height} pixels" />
  </div>
  <p class="muted small brand__caption" data-testid="brand-caption">{#if sample}{previewCaption({ device, scene, primary }).replace(/ · (?=[^·]*$)/, ' / ').replace(/ · (?=[^·]*$)/, ' / ')}{:else}{previewCaption({ device, scene, primary })}. The real screen with sample content.{/if}</p>
</section>
{:else}

<section class="card brand__device" aria-labelledby="brand-device">
  <h3 id="brand-device">Check it on a real iPad</h3>
  <p class="muted small">This address shows the <strong>saved</strong> look of {clientName} (not unsaved changes) on any device, even before the client is live: its Welcome and read-only activities, marked Preview, saving nothing. Save first.</p>
  <div class="brand__colour">
    <input id="brand-device-url" class="input mono" value={deviceUrl} readonly aria-label="Preview address for a device" />
    <button class="btn" type="button" disabled={!deviceUrl} onclick={() => { void copyText(deviceUrl, document.querySelector<HTMLInputElement>('#brand-device-url')).then(() => onToast('Link copied', 'success')); }}>Copy</button>
    <a class="btn" href={deviceUrl || undefined} target="_blank" rel="noopener">Open</a>
    <button class="btn" type="button" disabled={!deviceUrl} onclick={onShowQr}>Show QR code</button>
  </div>
  {#if deviceQr}<img class="brand__qr" src={deviceQr} alt="QR code for the preview address" />{/if}
</section>
{/if}

<style>
  .brand__colour {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .brand__colour .input {
    flex: 1 1 8rem;
    min-width: 0;
    min-height: var(--target-min);
    padding: 0 0.75rem;
  }

  .bp__card {
    display: grid;
    gap: var(--adm-s3);
    padding: var(--adm-s4);
  }

  .bp__head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s2);
  }

  .bp__head h3 {
    margin: 0;
    font-size: var(--adm-fs-h2);
  }

  .bp__label {
    margin-bottom: calc(-1 * var(--adm-s2));
    font-size: var(--adm-fs-label);
    font-weight: 600;
  }

  .bp__ro {
    font-size: var(--adm-fs-label);
  }

  .bp__stage {
    padding: var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  /* (Prompt 45 recheck: the design draws the screens as one row that runs out of the column; here they wrap to a second line instead, since a
     row that scrolls is a scroll box with nothing to focus in it when Brand is view only, which axe rightly reports.) */
  .brand__switch {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  /* (Prompt 52, Phase 6: the devices and the screens are chips; the chosen one on the primary's wash, as the design draws it.) */
  .brand__switch > .brand__tab {
    flex: none;
    min-height: 2rem;
    padding: 0 var(--adm-s3);
    font-size: var(--adm-fs-small);
    white-space: nowrap;
  }

  .brand__tab[aria-pressed='true'] {
    border-color: transparent;
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .brand__caption {
    margin: 0;
  }

  .brand__device {
    display: grid;
    gap: 0.6rem;
    padding: var(--adm-s5);
  }

  .brand__device h3,
  .brand__device p {
    margin: 0;
  }

  .brand__qr {
    width: 9rem;
    height: 9rem;
    background: var(--adm-surface);
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
</style>
