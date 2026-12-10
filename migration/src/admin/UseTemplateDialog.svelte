<script lang="ts">
  // "Use an industry template" (Prompt 54): the dialog a client's Brand customization opens. It reads the templates when it opens, shows the
  // Active options of one industry at a time (it opens on the client's own; all six can be looked at), previews the chosen look on the real
  // welcome screen with this client's own logo and words, says what its contrast checks find, and hands the choice back: the draft is filled
  // and nothing is saved until Save. Its rules are lib/admin/template-use.js and lib/admin/templates-list.js. Extended from the v2 design's
  // dialog (admin/ui/Modal.svelte): the design file has no screen for it (docs/REFACTOR-54.md).
  import { untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { INDUSTRIES, sectionsOf } from '../lib/admin/templates-list.js';
  import { isCurrent, keepsOwnBackground, openingIndustry, startedFromWords } from '../lib/admin/template-use.js';
  import { lookOf } from '../lib/admin/brand-studio-view.js';
  import { applyLookFrom, artLookOf, brandReport, draftFromTemplate, type Draft } from '../lib/brand/brand-studio.js';
  import { artUrl } from '../lib/brand/asset-image.js';
  import type { Look } from '../lib/brand/brand-look.js';
  import { deviceById } from '../lib/brand/brand-devices.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import Modal from './ui/Modal.svelte';
  import BrandPreview from './BrandPreview.svelte';
  import TemplateThumb from './TemplateThumb.svelte';

  type Template = { id: string; name: string; industry: string; status: string; theme?: any };
  type Words = { eventTitle: string; eventSubtitle: string; welcomeLine: string; logoText: string };

  let { client, draft, words, onUse, onRead, onCancel }: {
    client: { name: string; industry?: string };
    /** The look as it is being edited: the chosen template is previewed over it. */
    draft: Draft;
    words: Words;
    onUse: (template: Template, options: { replaceBackground: boolean }) => void;
    /** The templates, once read (the screen's "Started from" line then knows whether its template is still there). */
    onRead?: (templates: Template[]) => void;
    onCancel: () => void;
  } = $props();

  let templates = $state<Template[]>([]);
  let industry = $state(untrack(() => openingIndustry(client.industry)));
  let chosenId = $state('');
  let replaceBackground = $state(false);

  const loader = createLoader({
    read: () => dataService.listBrandTemplates() as Promise<Template[]>,
    adopt: (rows) => { templates = rows; onRead?.(rows); },
    words: 'Could not load the templates.',
  });

  const sections = $derived(sectionsOf(templates, { activeOnly: true }));
  const options = $derived(sections.find((section) => section.industry === industry)?.options ?? []);
  const any = $derived(sections.some((section) => section.options.length > 0));
  const chosen = $derived(templates.find((template) => template.id === chosenId) ?? null);
  const keeps = $derived(chosen ? keepsOwnBackground(draft, chosen) : false);
  /** The chosen look's background as a picture the preview can show: its own, or the drawn one, painted for the preview. */
  function pictureOf(template: Template): string | null {
    const look = draftFromTemplate(template);
    return look.assets.background ?? (look.art ? artUrl(artLookOf(look), 768, 1024) : null);
  }
  /** The chosen look over this client's draft, as it would be after "Use this look". */
  const preview = $derived.by(() => {
    if (!chosen) return null;
    const next = applyLookFrom(draft, chosen, { from: 'template', replaceBackground });
    const shown = next.copy ? { ...next, assets: { ...next.assets, background: pictureOf(chosen) } } : next;
    const report = brandReport(next);
    const failing = report.rows.filter((row) => !row.pass);
    return {
      look: lookOf({ scene: 'welcome', clientName: client.name, words, draft: shown, motion: false }) as Look, tokens: report.theme.tokens,
      checks: failing.length === 0 ? `All ${report.rows.length} contrast checks pass.` : `${report.rows.length - failing.length} of ${report.rows.length} contrast checks pass.`,
      notes: report.warnings.map((warning) => warning.message),
    };
  });
  const started = $derived(startedFromWords(draft.source, loader.loading || loader.error ? null : templates));
  const slugOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
</script>

<Modal title="Use an industry template" width={670} testid="use-template" onClose={onCancel}
  lead={`Fills ${client.name}'s colours, logo plate and background from a look. The logo, the welcome picture and the name stay as they are. Nothing is saved until you press Save brand.`}>
  {#if started}<p class="use__started" data-testid="use-started">{started}</p>{/if}
  <AsyncPanel {loader} label="Loading templates..." none={!any}>
    {#snippet empty()}<p class="muted" data-testid="use-none">There are no templates yet. A Super admin or an Admin adds them on the Templates tab.</p>{/snippet}
    {#snippet content()}
      <div class="use__chips" role="group" aria-label="Industry">
        {#each INDUSTRIES as each (each)}
          <button class="btn use__chip" type="button" aria-pressed={industry === each} onclick={() => { industry = each; }}>{each}</button>
        {/each}
      </div>
      {#if options.length === 0}
        <p class="muted" data-testid="use-empty">No options yet for {industry}. Choose another industry.</p>
      {:else}
        <ul class="use__cards" aria-label={`${industry} looks`}>
          {#each options as template (template.id)}
            <li>
              <button class="use__card" type="button" aria-pressed={chosenId === template.id} data-testid={`use-${slugOf(template.name)}`}
                onclick={() => { chosenId = template.id; replaceBackground = false; }}>
                <TemplateThumb {template} />
                <span class="use__name">{template.name}{#if isCurrent(template, draft.source)} <span class="chip chip--outline">Current</span>{/if}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if chosen && preview}
        <div class="use__chosen" data-testid="use-preview">
          <div class="use__stage"><BrandPreview look={preview.look} tokens={preview.tokens} device={deviceById('phone')} maxHeight={300} label={`${chosen.name} on the welcome screen of ${client.name}, on a phone`} /></div>
          <div class="use__facts">
            <strong>{chosen.name}</strong>
            <p role="status" data-testid="use-checks">{preview.checks}</p>
            {#each preview.notes as note (note)}<p class="muted small">{note}</p>{/each}
            {#if keeps}
              <p class="small" data-testid="use-keeps">This look has no background picture, so {client.name}'s own background stays.</p>
              <label class="use__replace"><input type="checkbox" bind:checked={replaceBackground} /> Replace background: take {client.name}'s background picture off</label>
            {/if}
          </div>
        </div>
      {/if}
    {/snippet}
  </AsyncPanel>
  {#snippet actions()}
    <button class="btn" type="button" onclick={onCancel}>Cancel</button>
    <button class="btn btn--primary" type="button" disabled={!chosen} onclick={() => { if (chosen) onUse(chosen, { replaceBackground }); }}>Use this look</button>
  {/snippet}
</Modal>

<style>
  .use__started {
    margin: 0 0 var(--adm-s3);
    font-weight: 600;
  }

  .use__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s2);
    margin-bottom: var(--adm-s4);
  }

  .use__chip[aria-pressed='true'] {
    background: var(--adm-primary-wash-2);
    border-color: var(--adm-primary);
    color: var(--adm-primary);
  }

  .use__cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
    gap: var(--adm-s3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .use__card {
    display: flex;
    flex-direction: column;
    width: 100%;
    padding: 0;
    border: 1px solid var(--adm-line);
    border-radius: 12px;
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
    overflow: clip;
  }

  .use__card[aria-pressed='true'] {
    border-color: var(--adm-primary);
    box-shadow: 0 0 0 2px var(--adm-primary);
  }

  .use__name {
    padding: var(--adm-s2) var(--adm-s3);
    font-weight: 600;
  }

  .use__chosen {
    display: grid;
    grid-template-columns: minmax(0, 14rem) minmax(0, 1fr);
    gap: var(--adm-s4);
    margin-top: var(--adm-s4);
    padding-top: var(--adm-s4);
    border-top: 1px solid var(--adm-line);
  }

  .use__facts p {
    margin: var(--adm-s2) 0 0;
  }

  .use__replace {
    display: flex;
    gap: var(--adm-s2);
    align-items: flex-start;
    margin-top: var(--adm-s2);
  }

  @media (max-width: 600px) {
    .use__chosen {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
