<script lang="ts">
  // Templates (Prompt 54): the library of industry looks a client's brand can start from. Shown to whoever may keep templates (a Super admin
  // and an Admin: the menu comes from the role matrix, AdminApp.svelte). Six sections, one for each industry (lib/admin/templates-list.js), each
  // with its options as cards and an Add option card; a card opens the editor, which is the Brand screen in its template mode
  // (BrandStudio.svelte: name, industry, status, colours, plate, background, the contrast report). A card's menu moves it, hides or shows it,
  // copies it and deletes it (lib/admin/templates-ops.js). The address keeps the option that is open (#templates/<id>). Extended from the v2
  // design (docs/REFACTOR-54.md): its cards, chips, dialogs and page head, no screen of its own in the design file.
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { mayLeave } from '../lib/admin/unsaved.js';
  import { canMove, newTemplateId, sectionsOf, swatchesOf, templateHash, templateOfHash } from '../lib/admin/templates-list.js';
  import { deleteTemplate, duplicateTemplate, moveTemplate, setTemplateStatus } from '../lib/admin/templates-ops.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import PageHead from './ui/PageHead.svelte';
  import BrandStudio from './BrandStudio.svelte';
  import Icon from './Icon.svelte';
  import MoreMenu from './MoreMenu.svelte';

  type Template = { id: string; name: string; industry: string; status: string; order?: number; kind?: string; theme?: any; themeVersion?: number };

  let { access, onToast }: {
    access: unknown;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  let templates = $state<Template[]>([]);
  let heading = $state<HTMLElement>();
  /** What the address asks for: an option's id, 'new' (with the industry it was added under), or none (the list). */
  let asked = $state(templateOfHash(window.location.hash) ?? { id: null, industry: '' });
  /** A new option, made once when Add option is pressed, so that the editor keeps one id while it is open. */
  let fresh = $state<Template | null>(null);
  let busy = $state(false);
  /** Delete asks first; a starter look asks a second time (`twice`). */
  let deleting = $state<{ template: Template; twice: boolean } | null>(null);
  let deleteError = $state('');

  const sections = $derived(sectionsOf(templates));
  const open = $derived(asked.id === 'new' ? fresh : asked.id ? templates.find((each) => each.id === asked.id) ?? null : null);

  const loader = createLoader({
    read: () => dataService.listBrandTemplates() as Promise<Template[]>,
    adopt: (rows) => { templates = rows; },
    words: 'Could not load the templates.',
    done: () => { if (!asked.id) focusHeading(heading); },
  });

  function go(id = '', industry = '') {
    const hash = templateHash(id, industry);
    try { window.history.replaceState(window.history.state, '', hash); } catch { /* the screen still changes */ }
    asked = templateOfHash(hash) ?? { id: null, industry: '' };
  }

  function add(industry: string) {
    fresh = { id: newTemplateId(), name: '', industry, status: 'Active', kind: 'Custom', themeVersion: 0, theme: {} };
    go('new', industry);
  }

  async function toList() {
    if (!(await mayLeave())) return;
    fresh = null;
    go();
    await tick();
    focusHeading(heading);
  }

  onMount(() => {
    if (asked.id === 'new') add(asked.industry);
    const follow = () => {
      const next = templateOfHash(window.location.hash);
      if (!next || next.id === asked.id) return;
      if (next.id === 'new') add(next.industry); else asked = next;
    };
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  });

  /** The editor saved: the list takes the record, and a new option's address becomes its own. */
  function savedOne(written: Template) {
    templates = [...templates.filter((each) => each.id !== written.id), written];
    if (asked.id === 'new') { fresh = null; go(written.id); }
  }

  async function act(work: () => Promise<unknown>, said: string, failed: string) {
    if (busy) return;
    busy = true;
    try {
      await work();
      await loader.refresh();
      onToast(said, 'success');
    } catch (cause) {
      onToast(cause instanceof Error && cause.message ? cause.message : failed, 'error');
    } finally {
      busy = false;
    }
  }

  const move = (template: Template, step: -1 | 1) => act(() => moveTemplate(dataService, access, templates, template.id, step), `${template.name} moved ${step < 0 ? 'up' : 'down'}.`, 'Could not move this template.');
  const setStatus = (template: Template, status: string) => act(() => setTemplateStatus(dataService, access, template, status), status === 'Hidden' ? `${template.name} is hidden. It is no longer offered.` : `${template.name} is shown again.`, 'Could not change this template.');
  const duplicate = (template: Template) => act(() => duplicateTemplate(dataService, access, template, templates, newTemplateId()), `${template.name} duplicated.`, 'Could not duplicate this template.');

  async function confirmDelete() {
    if (!deleting || busy) return;
    const { template, twice } = deleting;
    if (template.kind === 'Starter' && !twice) { deleting = { template, twice: true }; return; }
    busy = true;
    deleteError = '';
    try {
      await deleteTemplate(dataService, access, template);
      deleting = null;
      await loader.refresh();
      onToast(`${template.name} deleted.`, 'success');
    } catch (cause) {
      deleteError = cause instanceof Error && cause.message ? cause.message : 'Could not delete this template.';
    } finally {
      busy = false;
    }
  }

  const menuOf = (template: Template) => [
    { label: 'Move up', icon: 'arrow-up' as const, disabled: busy || !canMove(templates, template.id, -1), onclick: () => void move(template, -1) },
    { label: 'Move down', icon: 'arrow-down' as const, disabled: busy || !canMove(templates, template.id, 1), onclick: () => void move(template, 1) },
    template.status === 'Hidden'
      ? { label: 'Show', icon: 'eye' as const, disabled: busy, onclick: () => void setStatus(template, 'Active') }
      : { label: 'Hide', icon: 'eye-off' as const, disabled: busy, onclick: () => void setStatus(template, 'Hidden') },
    { label: 'Duplicate', icon: 'copy' as const, disabled: busy, onclick: () => void duplicate(template) },
    { label: 'Delete', icon: 'trash' as const, danger: true, disabled: busy, onclick: () => { deleteError = ''; deleting = { template, twice: false }; } },
  ];
  const slugOf = (industry: string) => industry.toLowerCase().replace(/[^a-z0-9]+/g, '-');
</script>

{#if asked.id && open}
  <div class="tpl-edit">
    <Breadcrumb parts={[{ label: 'Templates', onclick: () => void toList() }, { label: asked.id === 'new' ? 'New template' : open.name }]} />
    {#key open.id}
      <BrandStudio client={open} clients={[]} embedded {access} template={{ templates, fresh: asked.id === 'new' }} onSaved={(written) => savedOne(written as Template)} {onToast} />
    {/key}
  </div>
{:else}
  <section class="panel tpl" aria-labelledby="templates-heading" aria-busy={loader.loading}>
    <PageHead id="templates-heading" title="Templates" focusable bind:heading description="Looks a client's brand can start from, by industry. A look is copied into a client when it is used; changing one here never changes a client." />
    <AsyncPanel {loader} label="Loading templates...">
      {#snippet content()}
        {#if asked.id}<p class="notice" role="status" data-testid="template-gone">That template is no longer there. It may have been deleted.</p>{/if}
        {#if templates.length === 0}<p class="muted" data-testid="templates-none">No templates yet. Add an option under an industry to begin.</p>{/if}
        {#each sections as section (section.industry)}
          <section class="tpl__section" aria-labelledby={`tpl-${slugOf(section.industry)}`} data-testid="template-section">
            <h3 id={`tpl-${slugOf(section.industry)}`}>{section.industry}</h3>
            {#if section.note}<p class="muted small" data-testid="template-note">{section.note}</p>{/if}
            {#if section.options.length === 0}<p class="muted small" data-testid="template-empty">No options yet</p>{/if}
            <ul class="tpl__cards">
              {#each section.options as template (template.id)}
                {@const tones = swatchesOf(template)}
                <li class="adm-card tpl__card" data-testid="template-card" data-id={template.id}>
                  <button class="tpl__open" type="button" onclick={() => go(template.id)} aria-label={`Edit ${template.name}${template.status === 'Hidden' ? ' (Hidden)' : ''}`}>
                    <span class="tpl__thumb" style:background={`linear-gradient(${tones.join(', ')})`}>
                      {#if template.theme?.assets?.background}<img src={template.theme.assets.background} alt="" loading="lazy" style:object-position={template.theme.assets.backgroundFocus ? `${template.theme.assets.backgroundFocus.x}% ${template.theme.assets.backgroundFocus.y}%` : undefined} />{/if}
                    </span>
                    <span class="tpl__tones" aria-hidden="true">{#each tones as tone}<span style:background={tone}></span>{/each}</span>
                  </button>
                  <div class="tpl__foot">
                    <span class="tpl__name">{template.name}</span>
                    {#if template.status === 'Hidden'}<span class="chip chip--outline">Hidden</span>{/if}
                    <MoreMenu label={`More actions for ${template.name}`} items={menuOf(template)} />
                  </div>
                </li>
              {/each}
              {#if section.industry !== 'Other'}
                <li class="tpl__card tpl__card--add">
                  <button class="tpl__add" type="button" onclick={() => add(section.industry)} disabled={busy} aria-label={`Add option to ${section.industry}`} data-testid="template-add"><Icon name="plus" />Add option</button>
                </li>
              {/if}
            </ul>
          </section>
        {/each}
      {/snippet}
    </AsyncPanel>
  </section>
{/if}

{#if deleting}
  {#key deleting.twice}
    <ConfirmDialog
      title={deleting.twice ? `Delete the starter look ${deleting.template.name}?` : `Delete ${deleting.template.name}?`}
      lead={deleting.twice ? 'This is one of the starter looks. Setup can install it again.' : 'The template is removed from the list.'}
      points={['Clients that already used this look keep it.']}
      confirmLabel={deleting.twice ? 'Delete starter look' : 'Delete template'} tone="danger" {busy} error={deleteError}
      onConfirm={() => void confirmDelete()} onCancel={() => { deleting = null; }}
    />
  {/key}
{/if}

<style>
  .tpl__section {
    margin-top: var(--adm-s6);
  }

  .tpl__section h3 {
    margin: 0 0 var(--adm-s2);
  }

  .tpl__cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: var(--adm-s4);
    margin: var(--adm-s3) 0 0;
    padding: 0;
    list-style: none;
  }

  .tpl__card {
    display: flex;
    flex-direction: column;
    padding: 0;
    overflow: visible;
  }

  .tpl__open {
    display: block;
    padding: 0;
    border: 0;
    border-radius: 12px 12px 0 0;
    background: none;
    cursor: pointer;
    overflow: clip;
  }

  .tpl__thumb {
    display: block;
    aspect-ratio: 16 / 9;
  }

  .tpl__thumb img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .tpl__tones {
    display: flex;
    height: 0.5rem;
  }

  .tpl__tones span {
    flex: 1;
  }

  .tpl__foot {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    padding: var(--adm-s2) var(--adm-s2) var(--adm-s2) var(--adm-s4);
    border-top: 1px solid var(--adm-line);
  }

  .tpl__name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .tpl__add {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--adm-s2);
    width: 100%;
    height: 100%;
    min-height: 9rem;
    border: 1px dashed var(--adm-line-strong, var(--adm-line));
    border-radius: 12px;
    background: none;
    color: var(--adm-ink);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .tpl__add:hover:not(:disabled) {
    background: var(--adm-surface);
  }
</style>
