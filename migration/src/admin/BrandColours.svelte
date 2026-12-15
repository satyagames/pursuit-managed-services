<script lang="ts">
  // The body of Brand Studio's Colours card, inside BrandStudio.svelte's section and under its heading: the primary and the accent (typed, picked
  // or a preset), the logo plate, the strip that shows what the colours do, the readability fix, the contrast of each pairing and the warnings
  // (Phase 17: moved out of BrandStudio.svelte unchanged, its markup and its styles). The draft and what is typed are BrandStudio's: this draws
  // them and hands each change back. Prompt 52, Phase 6 (design pages 35 and 36): three sections under their own headings, Colours, Logo plate
  // (with the strip, or the standard blue's swatch while the look is the standard one) and Contrast checks (a placeholder while there are no
  // custom colours); an accent that is not drawn reads amber, not red, and the warnings are one amber note.
  import { PRESETS, parseColour, type Draft, type brandReport } from '../lib/brand/brand-studio.js';
  import { colourInvalid, contrastResult } from '../lib/admin/brand-studio-view.js';
  import Icon from './Icon.svelte';
  import InfoPopover from './ui/InfoPopover.svelte';

  let {
    draft, primaryTyped, accentTyped, report, gradient, custom = true,
    onTypePrimary, onPrimaryBlur, onSetPrimary, onTypeAccent, onAccentBlur, onSetAccent, onPlate,
  }: {
    draft: Draft;
    /** What is typed in the Primary field and not yet a colour (null when nothing is). */
    primaryTyped: string | null;
    accentTyped: string | null;
    report: ReturnType<typeof brandReport>;
    /** The page gradient for this primary (lib/admin/brand-studio-view.js pageGradient). */
    gradient: string;
    /** Whether the draft has colours or a plate of its own (brand-studio.js customLook): if not, the swatch and no table. */
    custom?: boolean;
    onTypePrimary: (value: string) => void;
    onPrimaryBlur: () => void;
    onSetPrimary: (hex: string) => void;
    onTypeAccent: (value: string) => void;
    onAccentBlur: () => void;
    onSetAccent: (hex: string | null) => void;
    onPlate: (plate: 'light' | 'dark') => void;
  } = $props();
</script>

<section class="bc__part" aria-labelledby="brand-colours">
<h3 id="brand-colours">Colours</h3>
<div class="field">
  <label class="field__label" for="brand-primary">Primary</label>
  <div class="brand__colour">
    <input id="brand-primary" class="input mono" value={primaryTyped ?? draft.primary} oninput={(event) => onTypePrimary(event.currentTarget.value)} onblur={onPrimaryBlur} autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="brand-primary-help" aria-invalid={colourInvalid(primaryTyped)} />
    <input class="color" type="color" aria-label="Primary colour picker" value={draft.primary.toLowerCase()} oninput={(event) => onSetPrimary(parseColour(event.currentTarget.value) ?? draft.primary)} />
  </div>
  <span id="brand-primary-help" class="small" class:muted={!colourInvalid(primaryTyped)} class:error={colourInvalid(primaryTyped)}>
    {#if colourInvalid(primaryTyped)}Enter a colour like #045BCC.{:else}The page, the buttons, the pills and the tiles follow this colour.{/if}
  </span>
  <div class="brand__presets" role="group" aria-label="Preset colours">
    {#each PRESETS as preset (preset.hex)}
      <span class="info-pop-host"><button class="brand__preset" type="button" style:background={preset.hex} aria-label="{preset.name} {preset.hex}" aria-pressed={draft.primary.toUpperCase() === preset.hex} onclick={() => onSetPrimary(preset.hex)}></button><InfoPopover layer="anchor" aria-hidden="true" title={preset.name} lines={[preset.hex]} /></span>
    {/each}
  </div>
</div>

<div class="field">
  <label class="field__label" for="brand-accent">Accent (optional)</label>
  <div class="brand__colour">
    <input id="brand-accent" class="input mono" value={accentTyped ?? draft.accent ?? ''} placeholder="None" oninput={(event) => onTypeAccent(event.currentTarget.value)} onblur={onAccentBlur} autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="brand-accent-help" aria-invalid={colourInvalid(accentTyped, { blankIsNone: true })} />
    <input class="color" type="color" aria-label="Accent colour picker" value={(draft.accent ?? '#ffffff' /* data colour: the picker's start when the client has no accent */).toLowerCase()} oninput={(event) => onSetAccent(parseColour(event.currentTarget.value))} />
    <button class="btn" type="button" disabled={draft.accent === null} onclick={() => onSetAccent(null)}>No accent</button>
  </div>
  <span id="brand-accent-help" class="small muted">Decoration only: a thin rule under titles and a ring on the logo plate. It never colours a button, and it only shows where it stands out enough.</span>
</div>

</section>

<section class="bc__part" aria-labelledby="brand-plate">
<h3 id="brand-plate">Logo plate</h3>
<fieldset class="field brand__plate">
  <legend class="sr-only">Logo plate</legend>
  <span class="muted bc__lead">Choose the background behind the logo on Welcome. Use a dark plate for a light or white logo.</span>
  <div class="brand__plates" role="radiogroup">
    <label class="brand__radio"><input type="radio" name="plate" value="light" checked={draft.plate === 'light'} onchange={() => onPlate('light')} /> Light plate</label>
    <label class="brand__radio"><input type="radio" name="plate" value="dark" checked={draft.plate === 'dark'} onchange={() => onPlate('dark')} /> Dark plate</label>
  </div>
</fieldset>

<!-- What the colours do -->
{#if !custom}
  <div class="bc__standard" data-testid="brand-standard"><span class="bc__dot" style:background={draft.primary} aria-hidden="true"></span><strong>Standard blue</strong><span class="muted mono">{draft.primary}</span></div>
{:else}
<div class="brand__strip" style:background={gradient} aria-label="The page gradient for this primary" role="img">
  <span class="brand__strip-pill">Answer pill</span>
  <span class="brand__strip-button" style:background={report.theme.tokens['--action']}>Button</span>
  <span class="brand__strip-hex">{report.theme.tokens['--bg-top']} → {report.theme.tokens['--bg-mid']} → {report.theme.tokens['--bg-bottom']}</span>
</div>
{/if}
</section>

<section class="bc__part" aria-labelledby="brand-contrast">
<h3 id="brand-contrast">Contrast checks</h3>
{#if report.adjusted}
  <div class="brand__adjusted" role="status" data-testid="adjusted">
    <p><strong>Adjusted for readability.</strong> White words need a darker page than {report.adjusted.from}. Participants will see <span class="brand__swatch" style:background={report.adjusted.to} aria-hidden="true"></span><span class="mono">{report.adjusted.to}</span> instead of <span class="brand__swatch" style:background={report.adjusted.from} aria-hidden="true"></span><span class="mono">{report.adjusted.from}</span>.</p>
    <button class="btn" type="button" onclick={() => onSetPrimary(report.adjusted!.to)}>Auto-fix: use {report.adjusted.to}</button>
  </div>
{/if}

{#if !custom}
  <div class="bc__none"><strong>No custom colours to check</strong><span class="muted">Contrast results for custom colours appear here. Standard blue passes every pairing.</span></div>
{:else}
<table class="brand__contrast">
  <caption class="small muted">Contrast of each pairing, as participants will see it. Words need 4.5:1; the accent needs 3:1 where it is drawn.</caption>
  <thead><tr><th scope="col">Pairing</th><th scope="col">Contrast</th><th scope="col">Needs</th><th scope="col">Result</th></tr></thead>
  <tbody>
    {#each report.rows as row (row.id)}
      <tr data-pass={row.pass}>
        <th scope="row"><span class="brand__sample" style:background={row.background} aria-hidden="true"><span class="brand__sample-ink" style:background={row.foreground}></span></span>{row.label}</th>
        <td>{row.ratio.toFixed(1)}:1</td>
        <td>{row.need}:1</td>
        <td><span class="chip" class:chip--ok={row.pass} class:chip--warn={!row.pass && row.id.startsWith('accent')} class:chip--danger={!row.pass && !row.id.startsWith('accent')}><Icon name={row.pass ? 'check-circle' : 'alert-triangle'} size={16} />{contrastResult(row).replace(/^[✓✕] /, '')}</span></td>
      </tr>
    {/each}
  </tbody>
</table>

{#if report.warnings.length > 0}
  <ul class="brand__warnings" aria-label="Warnings">
    {#each report.warnings as warning (warning.id)}<li data-warning={warning.id}><span aria-hidden="true">⚠</span> {warning.message}</li>{/each}
  </ul>
{/if}
{/if}
</section>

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

  .brand__colour .color {
    flex: none;
    width: var(--target-min);
    height: var(--target-min);
    padding: 2px;
  }

  .brand__presets {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .brand__preset {
    width: var(--target-min);
    height: var(--target-min);
    border: 2px solid var(--adm-line);
    border-radius: 50%;
    cursor: pointer;
  }

  .brand__preset[aria-pressed='true'] {
    border-color: var(--adm-ink);
    box-shadow: 0 0 0 3px var(--adm-surface), 0 0 0 5px var(--adm-ink);
  }

  .brand__plate {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  .bc__part {
    display: grid;
    gap: var(--adm-s3);
    padding: var(--adm-s5);
    border-top: 1px solid var(--adm-line);
  }

  .bc__part h3 {
    margin: 0;
    font-size: var(--adm-fs-h3);
  }

  .bc__lead {
    display: block;
    margin-bottom: var(--adm-s2);
  }

  .bc__standard {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-info-wash);
  }

  .bc__dot {
    width: 1.5rem;
    height: 1.5rem;
    border-radius: var(--adm-radius-sm);
  }

  .bc__none {
    display: grid;
    gap: var(--adm-s1);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .brand__plates {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
  }

  /* (Design pages 35 and 36: each plate a chip; the chosen one on the primary's wash.) */
  .brand__radio {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s2);
    min-height: 2.25rem;
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }

  .brand__radio:has(input:checked) {
    border-color: transparent;
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .brand__radio input {
    width: 1rem;
    height: 1rem;
    margin: 0;
    accent-color: var(--adm-primary);
  }

  .brand__strip {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem;
    min-height: 5rem;
    padding: 1rem;
    color: var(--adm-on-primary);
    border-radius: 0.65rem;
  }

  .brand__strip-pill {
    padding: 0.5rem 1rem;
    background: var(--adm-on-dark-wash);
    border: 1px solid var(--adm-on-primary);
    border-radius: 999px;
  }

  .brand__strip-button {
    padding: 0.5rem 1.25rem;
    border: 1px solid var(--adm-on-dark-line);
    border-radius: 999px;
    font-weight: var(--fw-semibold);
  }

  .brand__strip-hex {
    margin-left: auto;
    font: 0.8125rem/1.2 ui-monospace, SFMono-Regular, Menlo, monospace;
    text-shadow: 0 1px 2px var(--adm-dark-shadow);
  }

  .brand__adjusted {
    display: grid;
    gap: 0.5rem;
    padding: 0.75rem 1rem;
    color: var(--adm-warn-ink);
    background: var(--adm-warn-bg);
    border-radius: 0.65rem;
  }

  .brand__adjusted p {
    margin: 0;
  }

  .brand__adjusted .btn {
    justify-self: start;
  }

  .brand__swatch {
    display: inline-block;
    width: 1rem;
    height: 1rem;
    margin: 0 0.25rem 0 0.15rem;
    vertical-align: -0.15rem;
    border: 1px solid var(--adm-ink);
    border-radius: 3px;
  }

  /* (Prompt 45 recheck, design page 11: the head on the grey band in sentence case, the rows in the body's type with room between them.) */
  .brand__contrast {
    width: 100%;
    border-collapse: collapse;
  }

  .brand__contrast caption {
    padding-bottom: 0.4rem;
    text-align: left;
  }

  .brand__contrast th,
  .brand__contrast td {
    padding: var(--adm-s3) var(--adm-s4);
    text-align: left;
    border-top: 1px solid var(--adm-line);
    vertical-align: middle;
  }

  .brand__contrast thead th {
    border-top: 0;
    background: var(--adm-surface-2);
    color: var(--adm-ink);
    font-size: var(--adm-fs-label);
    text-transform: none;
    letter-spacing: 0;
  }

  .brand__contrast tbody th {
    font-weight: var(--fw-regular);
  }

  .brand__contrast tr[data-pass='false'] td:last-child {
    font-weight: var(--fw-semibold);
  }

  /* A swatch of the pairing: the words' colour as a bar on the background colour. It used to be the letters "Aa" in those colours, which for a pair that
     fails is, by design, text nobody can read (axe rightly reports it): the ratio and the result are in words beside it, so the swatch is a picture only. */
  .brand__sample {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.4rem;
    height: 1.5rem;
    margin-right: 0.5rem;
    vertical-align: middle;
    border: 1px solid var(--adm-line);
    border-radius: 4px;
  }

  .brand__sample-ink {
    width: 1.1rem;
    height: 0.5rem;
    border-radius: 0.25rem;
  }

  .brand__warnings {
    display: grid;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .brand__warnings li {
    padding: var(--adm-s3) var(--adm-s4);
    border: 1px solid var(--adm-warn-line);
    color: var(--adm-warn-ink);
    background: var(--adm-warn-wash);
    border-radius: var(--adm-radius);
  }

  .mono {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }

  .error {
    color: var(--adm-bad-ink);
  }
</style>
