<script lang="ts">
  // Templates (Prompt 54; rebuilt to the 11 Dec design, pages 87 to 91, in Prompt 58): the library of industry looks a client's brand can
  // start from. Shown to whoever may keep templates (a Super admin and an Admin: the menu comes from the role matrix, AdminApp.svelte). The
  // overview has a search, the count, and one section for each industry (lib/admin/templates-list.js) with its first three looks as cards,
  // Add template and, above three, View all; an industry has a page of its own with all of its cards (#templates/industry/<slug>). A card's
  // Edit opens the editor, which is the Brand screen in its template mode (BrandStudio.svelte), at #templates/<id>; its menu moves it, hides
  // or shows it, copies it and deletes it (lib/admin/templates-ops.js). Each page is an entry of the browser's history. (Prompt 62) Each card
  // carries the Deloitte brand check of its look (BrandCheck.svelte).
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { createLoader } from '../lib/admin/loader.svelte.js';
  import { mayLeave } from '../lib/admin/unsaved.js';
  import { canMove, industryHash, industryPageOf, industrySlug, newTemplateId, overviewOf, templateHash, templateOfHash } from '../lib/admin/templates-list.js';
  import { deleteTemplate, duplicateTemplate, moveTemplate, setTemplateStatus } from '../lib/admin/templates-ops.js';
  import AsyncPanel from './ui/AsyncPanel.svelte';
  import Breadcrumb from './ui/Breadcrumb.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import PageHead from './ui/PageHead.svelte';
  import BrandStudio from './BrandStudio.svelte';
  import Icon from './Icon.svelte';
  import MoreMenu from './MoreMenu.svelte';
  import TemplateThumb from './TemplateThumb.svelte';
  import BrandCheck from './BrandCheck.svelte';
  import { brandVerdict, templateBrandCheck } from '../lib/brand/deloitte-brand-rules.js';

  type Asked = { id: string | null; industry: string; page?: 'industry' };
  type Template = { id: string; name: string; industry: string; status: string; order?: number; kind?: string; theme?: any; themeVersion?: number };

  let { access, onToast }: {
    access: unknown;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  let templates = $state<Template[]>([]);
  let heading = $state<HTMLElement>();
  /** What the address asks for: an option's id, 'new' (with the industry it was added under), or none (the list). */
  let asked = $state<Asked>(templateOfHash(window.location.hash) ?? { id: null, industry: '' });
  /** What is typed in the search field of the overview or of an industry's page. */
  let query = $state('');
  /** A new option, made once when Add option is pressed, so that the editor keeps one id while it is open. */
  let fresh = $state<Template | null>(null);
  let busy = $state(false);
  /** Delete asks first; a starter look asks a second time (`twice`). */
  let deleting = $state<{ template: Template; twice: boolean } | null>(null);
  let deleteError = $state('');

  const overview = $derived(overviewOf(templates, query));
  const industryPage = $derived(industryPageOf(templates, asked.industry, query));
  const open = $derived(asked.id === 'new' ? fresh : asked.id ? templates.find((each) => each.id === asked.id) ?? null : null);

  const loader = createLoader({
    read: () => dataService.listBrandTemplates() as Promise<Template[]>,
    adopt: (rows) => { templates = rows; },
    words: 'Could not load the templates.',
    done: () => { if (!asked.id) focusHeading(heading); },
  });

  /** Shows what an address asks for and puts it in the history, so the browser's Back returns to the page before. */
  function show(hash: string) {
    if (hash !== window.location.hash) { try { window.history.pushState(window.history.state, '', hash); } catch { /* the screen still changes */ } }
    asked = templateOfHash(hash) ?? { id: null, industry: '' };
    query = '';
  }
  const go = (id = '', industry = '') => show(templateHash(id, industry));

  function add(industry: string) {
    fresh = { id: newTemplateId(), name: '', industry, status: 'Active', kind: 'Custom', themeVersion: 0, theme: {} };
    go('new', industry);
  }

  /** The industry's page the editor was opened from, to go back to. */
  let from = '';
  async function toIndustry(industry: string) {
    from = industry;
    show(industryHash(industry));
    await tick();
    focusHeading(heading);
  }

  async function toList() {
    if (!(await mayLeave())) return;
    const back = asked.id ? from : '';
    fresh = null;
    from = back;
    show(back ? industryHash(back) : templateHash());
    await tick();
    focusHeading(heading);
  }

  onMount(() => {
    if (asked.id === 'new') add(asked.industry);
    if (asked.page === 'industry') from = asked.industry;
    // The address changed under the screen (Back, Forward, a pasted address): an editor with unsaved changes asks first, and stays if told to.
    const follow = async () => {
      const next = templateOfHash(window.location.hash);
      if (!next || (next.id === asked.id && next.page === asked.page && next.industry === asked.industry)) return;
      if (asked.id && !(await mayLeave())) {
        try { window.history.pushState(window.history.state, '', templateHash(asked.id, asked.industry)); } catch { /* the editor stays all the same */ }
        return;
      }
      fresh = null;
      if (next.id === 'new') add(next.industry); else { asked = next; query = ''; from = next.page === 'industry' ? next.industry : from; }
    };
    const heard = () => void follow();
    window.addEventListener('hashchange', heard);
    return () => window.removeEventListener('hashchange', heard);
  });

  /** The editor saved: the list takes the record, and a new option's address becomes its own. */
  function savedOne(written: Template) {
    templates = [...templates.filter((each) => each.id !== written.id), written];
    if (asked.id === 'new') { fresh = null; try { window.history.replaceState(window.history.state, '', templateHash(written.id)); } catch { /* the editor stays */ } asked = { id: written.id, industry: '' }; }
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
</script>

{#snippet aside()}
  <aside class="tpl__info" aria-label="About templates"><Icon name="info" /><p><strong>Available in Brand customization</strong><span>Applying a template copies its look to the project. Later template edits don't change existing projects.</span></p></aside>
{/snippet}

{#snippet addButton(industry: string)}
  <button class="btn btn--with-icon tpl__add" type="button" onclick={() => add(industry)} disabled={busy} aria-label={`Add template to ${industry}`} data-testid="template-add"><Icon name="plus" />Add template</button>
{/snippet}

{#snippet cards(list: Template[])}
  <ul class="tpl__cards">
    {#each list as template (template.id)}
      <li class="adm-card tpl__card" data-testid="template-card" data-id={template.id}>
        <TemplateThumb {template} band />
        <div class="tpl__foot">
          <span class="tpl__name">{template.name}</span>
          {#if template.status === 'Hidden'}<span class="chip chip--outline">Hidden</span>{/if}
          <button class="tpl__edit" type="button" onclick={() => go(template.id)} aria-label={`Edit ${template.name}`}>Edit<Icon name="chevron-right" /></button>
          <MoreMenu label={`More actions for ${template.name}`} items={menuOf(template)} />
        </div>
        <div class="tpl__check"><BrandCheck verdict={brandVerdict(templateBrandCheck(template))} /></div>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet finder(label: string, words: string)}
  <div class="tpl__tools">
    <span class="tpl__search"><Icon name="search" /><input class="input" type="search" autocomplete="off" aria-label={label} placeholder={label} bind:value={query} data-testid="template-search" /></span>
    <span class="muted small" role="status" data-testid="template-count">{words}</span>
  </div>
{/snippet}

{#if asked.id && open}
  <div class="tpl-edit">
    <Breadcrumb parts={[{ label: 'Templates', onclick: () => void toList() }, { label: asked.id === 'new' ? 'New template' : open.name }]} />
    {#key open.id}
      <BrandStudio client={open} clients={[]} embedded {access} template={{ templates, fresh: asked.id === 'new' }} onClose={() => void toList()} onSaved={(written) => savedOne(written as Template)} {onToast} />
    {/key}
  </div>
{:else if asked.page === 'industry'}
  <section class="panel tpl" aria-labelledby="templates-heading" aria-busy={loader.loading}>
    <button class="tpl__back" type="button" onclick={() => void toList()}><Icon name="chevron-left" />Back to templates</button>
    <PageHead id="templates-heading" title={asked.industry} focusable bind:heading description={`Browse and manage reusable looks for ${asked.industry} projects.`} actions={aside} />
    <AsyncPanel {loader} label="Loading templates...">
      {#snippet content()}
        <div class="tpl__row">{@render finder(`Search ${asked.industry} templates`, industryPage.words)}{@render addButton(asked.industry)}</div>
        {#if industryPage.options.length === 0 && !query.trim()}<p class="muted small" data-testid="template-empty">No templates yet</p>{/if}
        {@render cards(industryPage.options)}
      {/snippet}
    </AsyncPanel>
  </section>
{:else}
  <section class="panel tpl" aria-labelledby="templates-heading" aria-busy={loader.loading}>
    <PageHead id="templates-heading" title="Templates" focusable bind:heading description="Create and manage reusable looks for your projects, organized by industry." actions={aside} />
    <AsyncPanel {loader} label="Loading templates...">
      {#snippet content()}
        {#if asked.id}<p class="notice" role="status" data-testid="template-gone">That template is no longer there. It may have been deleted.</p>{/if}
        {@render finder('Search templates', overview.words)}
        {#if templates.length === 0}<p class="muted" data-testid="templates-none">Add a template under an industry to begin, or install the starter looks from the Setup page (Starter templates).</p>{/if}
        {#each overview.sections as section (section.industry)}
          <section class="tpl__section" aria-labelledby={`tpl-${industrySlug(section.industry)}`} data-testid="template-section">
            <div class="tpl__row">
              <h3 id={`tpl-${industrySlug(section.industry)}`}>{section.industry}</h3>
              <span class="chip tpl__count" aria-label={`${section.total} ${section.total === 1 ? 'template' : 'templates'}`} data-testid="template-total">{section.total}</span>
              <span class="tpl__grow"></span>
              {#if section.more}<button class="tpl__edit" type="button" onclick={() => toIndustry(section.industry)} aria-label={`View all ${section.total} ${section.industry} templates`} data-testid="template-all">View all<Icon name="chevron-right" /></button>{/if}
              {#if section.industry !== 'Other'}{@render addButton(section.industry)}{/if}
            </div>
            {#if section.note}<p class="muted small" data-testid="template-note">{section.note}</p>{/if}
            {#if section.total === 0}<p class="muted small" data-testid="template-empty">No templates yet</p>{/if}
            {@render cards(section.shown)}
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
      points={['Projects that already use this look keep it.']}
      confirmLabel={deleting.twice ? 'Delete starter look' : 'Delete template'} tone="danger" {busy} error={deleteError}
      onConfirm={() => void confirmDelete()} onCancel={() => { deleting = null; }}
    />
  {/key}
{/if}

<style>
  .tpl__info {
    display: flex;
    align-items: center;
    gap: var(--adm-s3);
    max-width: 26rem;
    padding: var(--adm-s3) var(--adm-s4);
    border: 1px solid var(--adm-primary-wash-2);
    border-radius: var(--adm-radius);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
    font-size: var(--adm-fs-small);
  }

  .tpl__info p {
    display: grid;
    margin: 0;
  }

  .tpl__info span {
    color: var(--adm-ink);
  }

  .tpl__row,
  .tpl__tools {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--adm-s3);
  }

  .tpl__tools,
  .tpl__grow {
    flex: 1;
  }

  .tpl__search {
    position: relative;
    display: flex;
    flex: 0 1 18rem;
    align-items: center;
  }

  .tpl__search :global(.icon) {
    position: absolute;
    left: var(--adm-s3);
    pointer-events: none;
  }

  .tpl__search .input {
    width: 100%;
    padding-left: 2.25rem;
  }

  .tpl__section {
    margin-top: var(--adm-s6);
  }

  .tpl__section h3 {
    margin: 0;
    font-size: var(--adm-fs-h2);
  }

  .tpl__cards {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--adm-s4);
    margin: var(--adm-s3) 0 0;
    padding: 0;
    list-style: none;
  }

  @media (max-width: 899px) {
    .tpl__cards {
      grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
    }
  }

  .tpl__card {
    display: flex;
    flex-direction: column;
    padding: 0;
    overflow: visible;
  }

  .tpl__card > :global(.thumb) {
    border-radius: 12px 12px 0 0;
  }

  .tpl__foot {
    display: flex;
    align-items: center;
    gap: var(--adm-s2);
    padding: var(--adm-s2) var(--adm-s2) var(--adm-s2) var(--adm-s4);
  }

  .tpl__check {
    display: flex;
    padding: 0 var(--adm-s4) var(--adm-s3);
  }

  .tpl__name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  .tpl__edit,
  .tpl__back {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    min-height: var(--adm-control-h);
    padding: 0 var(--adm-s2);
    border: 0;
    border-radius: var(--adm-radius-sm);
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-size: var(--adm-fs-small);
    font-weight: 600;
    cursor: pointer;
  }

  .tpl__edit:hover,
  .tpl__back:hover {
    text-decoration: underline;
  }

  .tpl__back {
    margin: 0 0 var(--adm-s2) calc(-1 * var(--adm-s2));
  }
</style>
