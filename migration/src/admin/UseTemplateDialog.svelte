<script lang="ts">
  // "Apply an industry template" (Prompt 54; rebuilt to the 11 Dec design, page 38, in Prompt 58): the dialog a client's Brand customization
  // opens. A panel at the left names the three steps and what the dialog does. The first screen reads the templates, offers the six
  // industries as cards (it opens on the client's own) and the Active looks of the chosen one as picture cards, the one the client started
  // from marked Current. "Use this template" moves to the review (not drawn in the design: the chosen look on the real welcome screen with
  // this client's own logo and words, what its contrast checks find, what will change, and Replace background), and "Apply template" hands
  // the choice back: the draft is filled and nothing is saved until Save. Its rules are lib/admin/template-use.js and templates-list.js.
  import { tick, untrack } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { INDUSTRIES, sectionsOf } from '../lib/admin/templates-list.js';
  import { APPLY_STEPS, INDUSTRY_ICON, applySummary, isCurrent, keepsOwnBackground, openingIndustry, startedFromWords, stepNow } from '../lib/admin/template-use.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { lookOf } from '../lib/admin/brand-studio-view.js';
  import { applyLookFrom, artLookOf, brandReport, draftFromTemplate, type Draft } from '../lib/brand/brand-studio.js';
  import { artUrl } from '../lib/brand/asset-image.js';
  import type { Look } from '../lib/brand/brand-look.js';
  import { deviceById } from '../lib/brand/brand-devices.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import Modal from './ui/Modal.svelte';
  import BrandPreview from './BrandPreview.svelte';
  import Icon, { type IconName } from './Icon.svelte';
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
  /** The review step is showing. */
  let reviewing = $state(false);
  let reviewHead = $state<HTMLElement>();
  let body = $state<HTMLElement>();
  const uid = $props.id();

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
  const step = $derived(stepNow({ chosen: !!chosen, reviewing }));
  const summary = $derived(chosen ? applySummary(draft, chosen, { clientName: client.name, replaceBackground }) : []);

  /** To the review, its heading in focus; and back, to the look that was chosen. */
  async function review(on: boolean) {
    reviewing = on && !!chosen;
    await tick();
    if (reviewing) focusHeading(reviewHead); else body?.querySelector<HTMLElement>('.use__card input:checked')?.focus();
  }
</script>

{#snippet side()}
  <div class="use__side">
    <span class="use__mark" aria-hidden="true"><Icon name="layers" /></span>
    <p class="use__side-title">Apply an industry template</p>
    <ol class="use__steps" aria-label="Steps">
      {#each APPLY_STEPS as label, at (label)}
        <li class="use__step" aria-current={step === at + 1 ? 'step' : undefined} data-done={step > at + 1 || undefined}><span class="use__num" aria-hidden="true">{at + 1}</span>{label}</li>
      {/each}
    </ol>
    <div class="use__what"><strong><Icon name="info" />What this does</strong><p>Fills {client.name}'s colours, logo plate and background from a proven industry look. You can still customize everything later.</p></div>
  </div>
{/snippet}

<Modal title={reviewing && chosen ? `Review ${chosen.name} for ${client.name}` : `Choose an industry template for ${client.name}`} closable width={1040} testid="use-template" onClose={onCancel} {side}
  lead={reviewing ? `This is ${client.name}'s welcome screen with the look. The logo, the welcome picture and the name stay as they are. Nothing is saved until you press Save brand.` : "Get a head start with a look and feel used across your industry. It fills your colours, logo plate and background. Your current work won't be saved until you apply it."}>
  <div bind:this={body}>
  {#if started}<p class="use__started" data-testid="use-started">{started}</p>{/if}
  <AsyncPanel {loader} label="Loading templates..." none={!any}>
    {#snippet empty()}<p class="muted" data-testid="use-none">There are no templates yet. A Super admin or an Admin adds them on the Templates tab.</p>{/snippet}
    {#snippet content()}
      {#if reviewing && chosen && preview}
        <!-- (Extended from the design, which draws steps 1 and 2 only.) -->
        <div class="use__chosen" data-testid="use-preview">
          <div class="use__stage"><BrandPreview look={preview.look} tokens={preview.tokens} device={deviceById('phone')} maxHeight={340} label={`${chosen.name} on the welcome screen of ${client.name}, on a phone`} /></div>
          <div class="use__facts">
            <h3 class="use__h" tabindex="-1" bind:this={reviewHead}>Review & apply</h3>
            <p><strong>{chosen.name}</strong> · {chosen.industry}</p>
            <dl class="use__will" data-testid="use-summary">
              {#each summary as row (row.label)}<div><dt>{row.label}</dt><dd>{row.words}</dd></div>{/each}
            </dl>
            <p role="status" data-testid="use-checks">{preview.checks}</p>
            {#each preview.notes as note (note)}<p class="muted small">{note}</p>{/each}
            {#if keeps}
              <p class="small" data-testid="use-keeps">This look has no background picture, so {client.name}'s own background stays.</p>
              <label class="use__replace"><input type="checkbox" bind:checked={replaceBackground} /> Replace background: take {client.name}'s background picture off</label>
            {/if}
          </div>
        </div>
      {:else}
        <h3 class="use__h" id="{uid}-ind">Industry</h3>
        <div class="use__inds" role="radiogroup" aria-labelledby="{uid}-ind">
          {#each INDUSTRIES as each (each)}
            <label class="use__ind">
              <input class="sr-only" type="radio" name="{uid}-industry" value={each} checked={industry === each} onchange={() => { industry = each; chosenId = ''; replaceBackground = false; }} />
              <Icon name={INDUSTRY_ICON[each] as IconName} /><span class="use__ind-name">{each}</span><span class="use__tick" aria-hidden="true"><Icon name="check" size={14} /></span>
            </label>
          {/each}
        </div>
        <h3 class="use__h use__h--look" id="{uid}-look">Choose a look</h3>
        <p class="muted use__sub">Pick a background style for your brand. You can change it later.</p>
        {#if options.length === 0}
          <p class="muted" data-testid="use-empty">No templates yet for {industry}. Choose another industry.</p>
        {:else}
          <div class="use__cards" role="radiogroup" aria-labelledby="{uid}-look">
            {#each options as template (template.id)}
              <label class="use__card" data-testid={`use-${slugOf(template.name)}`}>
                <input class="sr-only" type="radio" name="{uid}-look" value={template.id} checked={chosenId === template.id} onchange={() => { chosenId = template.id; replaceBackground = false; }} />
                <TemplateThumb {template} />
                <span class="use__dot" aria-hidden="true"></span>
                <span class="use__name">{template.name}{#if isCurrent(template, draft.source)} <span class="chip chip--outline">Current</span>{/if}</span>
              </label>
            {/each}
          </div>
        {/if}
      {/if}
    {/snippet}
  </AsyncPanel>
  </div>
  {#snippet actions()}
    <button class="btn" type="button" onclick={onCancel}>Cancel</button>
    {#if reviewing && chosen}
      <button class="btn" type="button" onclick={() => void review(false)}>Back</button>
      <button class="btn btn--primary" type="button" onclick={() => { if (chosen) onUse(chosen, { replaceBackground }); }}>Apply template</button>
    {:else}
      <button class="btn btn--primary btn--with-icon use__next" type="button" disabled={!chosen} onclick={() => void review(true)}>Use this template<Icon name="arrow-right" /></button>
    {/if}
  {/snippet}
</Modal>

<style>
  .use__started {
    margin: 0 0 var(--adm-s3);
    font-weight: 600;
  }

  .use__side {
    display: grid;
    gap: var(--adm-s4);
    align-content: start;
    height: 100%;
  }

  .use__mark {
    display: grid;
    place-items: center;
    width: 2.5rem;
    height: 2.5rem;
    border: 1px solid var(--adm-primary-wash-2);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .use__side-title {
    margin: 0;
    padding-bottom: var(--adm-s4);
    border-bottom: 1px solid var(--adm-line);
    font-size: var(--adm-fs-h2);
    font-weight: 700;
    line-height: 1.3;
  }

  .use__steps {
    display: grid;
    gap: var(--adm-s3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .use__step {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
    padding: var(--adm-s2);
    border-radius: var(--adm-radius-sm);
  }

  .use__num {
    display: grid;
    flex: none;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border: 1px solid var(--adm-primary);
    border-radius: 50%;
    background: var(--adm-surface);
    font-size: var(--adm-fs-small);
    font-weight: 700;
  }

  .use__step[aria-current] {
    background: var(--adm-primary-wash);
    font-weight: 700;
  }

  .use__step:is([aria-current], [data-done]) .use__num {
    background: var(--adm-primary);
    color: var(--adm-on-primary);
  }

  .use__what {
    align-self: end;
    padding: var(--adm-s3);
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
    font-size: var(--adm-fs-small);
  }

  .use__what strong {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
  }

  .use__what p {
    margin: var(--adm-s2) 0 0;
  }

  .use__h {
    margin: 0 0 var(--adm-s3);
    font-size: var(--adm-fs-h2);
  }

  .use__h--look {
    margin: var(--adm-s5) 0 0;
    padding-top: var(--adm-s5);
    border-top: 1px solid var(--adm-line);
  }

  .use__sub {
    margin: var(--adm-s1) 0 var(--adm-s3);
  }

  .use__inds,
  .use__cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--adm-s3);
  }

  .use__ind {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
    min-height: 3rem;
    padding: var(--adm-s2) var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
    font-size: var(--adm-fs-small);
    font-weight: 600;
    cursor: pointer;
  }

  .use__ind-name {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .use__tick {
    display: none;
    flex: none;
    place-items: center;
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 50%;
    background: var(--adm-primary);
    color: var(--adm-on-primary);
  }

  .use__ind:has(:checked) {
    border-color: var(--adm-primary);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
  }

  .use__ind:has(:checked) .use__tick {
    display: grid;
  }

  .use__card {
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--adm-line);
    border-radius: 12px;
    background: var(--adm-surface);
    cursor: pointer;
    overflow: clip;
  }

  .use__card :global(.tones) {
    display: none;
  }

  .use__dot {
    position: absolute;
    top: var(--adm-s3);
    right: var(--adm-s3);
    width: 1.125rem;
    height: 1.125rem;
    border: 2px solid var(--adm-surface);
    border-radius: 50%;
  }

  .use__card:has(:checked) {
    border-color: var(--adm-primary);
    box-shadow: 0 0 0 3px var(--adm-primary-wash-2);
  }

  .use__card:has(:checked) .use__dot {
    background: var(--adm-primary);
    box-shadow: inset 0 0 0 2px var(--adm-surface);
  }

  .use__ind:has(:focus-visible),
  .use__card:has(:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .use__name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s2);
    padding: var(--adm-s2) var(--adm-s3);
    font-weight: 600;
  }

  .use__chosen {
    display: grid;
    grid-template-columns: minmax(0, 15rem) minmax(0, 1fr);
    gap: var(--adm-s5);
  }

  .use__facts p {
    margin: var(--adm-s2) 0 0;
  }

  .use__will {
    display: grid;
    gap: var(--adm-s2);
    margin: var(--adm-s3) 0;
    padding: var(--adm-s3);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
  }

  .use__will dt {
    font-size: var(--adm-fs-label);
    font-weight: 600;
  }

  .use__will dd {
    margin: 0;
  }

  .use__replace {
    display: flex;
    gap: var(--adm-s2);
    align-items: flex-start;
    margin-top: var(--adm-s2);
  }

  @media (max-width: 899px) {
    .use__inds,
    .use__cards {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .use__steps {
      grid-auto-flow: column;
    }
  }

  @media (max-width: 600px) {
    .use__chosen,
    .use__inds {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
