<script lang="ts">
  import { errorText } from '../lib/admin/session-notice.js';
  import { onMount, tick } from 'svelte';
  import * as dataService from '../lib/data/dataService.js';
  import { effectiveSlug } from '../lib/admin/admin-clients.js';
  import { assetFileName, isOwnUpload } from '../lib/brand/asset-names.js';
  import { artUrl, measureLogo, preparedArt, preparedCopy, type Prepared } from '../lib/brand/asset-image.js';
  import { BRAND_SLOTS, slotSpec } from '../lib/brand/asset-specs.js';
  import type { Look } from '../lib/brand/brand-look.js';
  import { deviceById } from '../lib/brand/brand-devices.js';
  import { SCENES } from '../lib/brand/brand-sample.js';
  import {
    OPEN_PAGES_NOTE, applyLookFrom, artLookOf, brandReport, changesForSave, cloneDraft, customLook, customised, draftFromClient, draftFromTemplate, parseColour, resetColours, sameDraft,
    type Draft, type LogoStats,
  } from '../lib/brand/brand-studio.js';
  import { motionEnabled, resolveClientTheme } from '../lib/brand/client-theme.js';
  import { participantPageUrl, qrImage } from '../lib/admin/admin-links.js';
  import { mayLeave, revealer, setLeaveGuard } from '../lib/admin/unsaved.js';
  import {
    HEAD_HELP, barWords, displayUrl as display, footNote, hasAssets, lookOf, pageGradient, previewAddress, savedMessage, slotStatus,
  } from '../lib/admin/brand-studio-view.js';
  import { INDUSTRIES, MAX_TEMPLATE_NAME, templateProblems } from '../lib/admin/templates-list.js';
  import { saveTemplate } from '../lib/admin/templates-ops.js';
  import { applyAuditWords, startedFromWords, useButtonLabel } from '../lib/admin/template-use.js';
  import { can } from '../lib/access/can.js';
  import { writeAudit } from '../lib/access/audit.js';
  import { focusHeading } from '../lib/common/focus.js';
  import AssetUploader from './AssetUploader.svelte';
  import Select from './ui/Select.svelte';
  import BrandColours from './BrandColours.svelte';
  import BrandPreviewPanel from './BrandPreviewPanel.svelte';
  import StickyBar from './ui/StickyBar.svelte';
  import ConfirmDialog from './ui/ConfirmDialog.svelte';
  import CopyBrandDialog from './CopyBrandDialog.svelte';
  import UseTemplateDialog from './UseTemplateDialog.svelte';
  import MotionSwitch from './MotionSwitch.svelte';
  import Icon from './Icon.svelte';
  import BrandCheck from './BrandCheck.svelte';
  import { brandVerdict, draftBrandCheck } from '../lib/brand/deloitte-brand-rules.js';

  type Client = {
    id: string; name: string; slug?: string; status?: string; logoUrl?: string | null; primaryColor?: string; secondaryColor?: string;
    theme?: unknown; themeVersion?: number; industry?: string;
  };
  type Slot = (typeof BRAND_SLOTS)[number];

  let { client, clients, embedded = false, access = null, template = null, applyOnly = false, onClose = () => {}, onSaved, onToast, onDirty }: {
    /** The client whose look this is; in the Templates tab (`template`), the brand template instead. */
    client: Client;
    /** The signed-in person's access: whose name an audit line carries. */
    access?: unknown;
    /**
     * (Prompt 54) The screen edits a brand template, not a client: its name, industry and status, its colours, plate and background, and
     * nothing of a client (no logo, no welcome picture, no words, no Animations, no real-device card). `templates` are all of them (a new one
     * goes last in its industry); `fresh` is one not stored yet.
     */
    template?: { templates: Client[]; fresh: boolean } | null;
    /**
     * (Prompt 54, decision 3) A Producer's Brand: the look is changed only by using an industry template or copying another client's brand.
     * The colours and pictures are shown and cannot be changed by hand; a save writes the look's columns alone (dataService.applyClientLook).
     */
    applyOnly?: boolean;
    /** Every client, to copy a look from. */
    clients: Client[];
    /**
     * Drawn as a view of Content (Phase 18): its heading is a level 3 under Content's, "Brand · <client>", and it has no Back button (the
     * strip is the way out). Off, it is the screen it was.
     */
    embedded?: boolean;
    onClose?: () => void;
    /** The record as saved, so the list behind can show it. */
    onSaved: (record: Client) => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    /** Whether there are unsaved changes, each time that changes: Content's strip says so while another view is showing. */
    onDirty?: (dirty: boolean) => void;
  } = $props();
  /** Brings this screen into sight before it asks to leave (Content's Brand view may be out of sight then). */
  const reveal = revealer();

  // Read once, when Brand Studio opens for this client (the screen is made afresh for each).
  function open() {
    const base = template ? draftFromTemplate(client) : draftFromClient(client);
    return { record: { ...client } as Client, saved: base, draft: cloneDraft(base) };
  }
  const first = open();
  let record = $state<Client>(first.record);
  let saved = $state<Draft>(first.saved);
  let draft = $state<Draft>(first.draft);
  /** Pictures chosen and not saved yet: nothing is uploaded until Save. */
  let pending = $state<Record<Slot, Prepared | null>>({ hero: null, logo: null, background: null });

  let primaryTyped = $state<string | null>(null);
  let accentTyped = $state<string | null>(null);
  let sceneId = $state<Look['scene']>('welcome');
  let deviceId = $state('phone');
  let busy = $state(false);
  let error = $state('');
  let justSaved = $state(false);
  let conflict = $state(false);
  let copying = $state(false);
  /** (Prompt 54) The "Use an industry template" dialog; the templates once they were read; the look just used, for the audit line of its save. */
  let using = $state(false);
  let templatesRead = $state<{ id: string }[] | null>(null);
  let used: { id: string; name: string; industry: string } | null = null;
  let useButton = $state<HTMLButtonElement>();
  let heading = $state<HTMLElement>();
  let leaving = $state<((ok: boolean) => void) | null>(null);
  let logoStats = $state<LogoStats | null>(null);
  /** The address that shows the SAVED look on a real device, before the client is live (`index.html?preview=<id>`). */
  let deviceUrl = $state('');
  let deviceQr = $state('');
  /** (Prompt 52, Phase 6) The editor card's two parts: the pictures, or the colours, plate, checks and Animations. */
  let part = $state<'assets' | 'appearance'>('assets');

  /** A template's own fields (Prompt 54), and what stops its save, in words. */
  let name = $state(first.record.name ?? '');
  let industry = $state(first.record.industry ?? '');
  let status = $state(first.record.status === 'Hidden' ? 'Hidden' : 'Active');
  const slots = $derived<readonly Slot[]>(template ? ['background'] : BRAND_SLOTS);

  const slug = $derived(template ? '' : effectiveSlug(dataService, record));
  const fieldsDirty = $derived(!!template && (template.fresh || name !== (record.name ?? '') || industry !== (record.industry ?? '') || status !== (record.status === 'Hidden' ? 'Hidden' : 'Active')));
  const dirty = $derived(fieldsDirty || !sameDraft(draft, saved) || BRAND_SLOTS.some((slot) => pending[slot] !== null));
  const report = $derived(brandReport(draft, { logo: logoStats }));
  const device = $derived(deviceById(deviceId));
  const scene = $derived(SCENES.find((entry) => entry.id === sceneId) ?? SCENES[0]);
  const gradient = $derived(pageGradient(report.theme.tokens));
  const custom = $derived(customLook(draft));
  const mayUse = $derived(!template && can(access as never, 'templates.use', { clientId: record.id }));
  const started = $derived(template ? '' : startedFromWords(draft.source, templatesRead));
  const problems = $derived(template ? templateProblems({ name, industry }, report) : []);

  // The words are the client's own, as a participant's page resolves them.
  const SAMPLE_CLIENT = 'Sample client';
  const words = $derived(resolveClientTheme(template ? { name: SAMPLE_CLIENT } : record).copy);
  const look = $state<Look>({
    scene: 'welcome', clientName: '', eventTitle: '', eventSubtitle: '', welcomeLine: '', logoText: '', heroUrl: null, logoUrl: null,
    plate: 'light', backgroundUrl: null, backgroundFocus: null, motion: true,
  });
  /** (Prompt 54) A starter look's background, drawn in code while the template stores no picture: painted for the preview. */
  /** (Prompt 62) The Deloitte brand check of the draft as it is now: a template's, or a client's as a mixed brand (decision 5). It informs and never stops the save. */
  const checked = $derived(brandVerdict(draftBrandCheck(draft, { picture: Boolean(pending.background) }), { client: !template }));
  const artPicture = $derived(template && draft.art && !draft.assets.background ? artUrl(artLookOf(draft), 768, 1024) : null);
  $effect(() => {
    const shown = artPicture ? { ...draft, assets: { ...draft.assets, background: artPicture } } : draft;
    Object.assign(look, lookOf({ scene: sceneId, clientName: template ? SAMPLE_CLIENT : record.name, words, draft: shown, motion: motionEnabled(record.theme) }));
  });

  // How light or dark the logo is, for the plate advice. Measured again when the logo changes.
  $effect(() => {
    const url = display(draft.assets.logo);
    let current = true;
    logoStats = null;
    if (url) void measureLogo(url).then((stats) => { if (current) logoStats = stats; });
    return () => { current = false; };
  });

  // ---- Leaving with unsaved changes -----------------------------------------------------------------

  onMount(() => {
    if (template) focusHeading(heading);
    // A look that started from a template: the templates are read once, to say when that one is no longer there. No other client reads them here.
    if (mayUse && draft.source) void (dataService.listBrandTemplates() as Promise<{ id: string }[]>).then((rows) => { templatesRead = rows; }).catch(() => {});
    if (!template) void participantPageUrl().then((base) => {
      deviceUrl = previewAddress(base, client.id);
    });
    const remove = setLeaveGuard(() => (dirty && !cancelled ? reveal().then(() => new Promise<boolean>((resolve) => { leaving = resolve; })) : true), () => dirty && !cancelled);
    return () => {
      remove();
      for (const slot of BRAND_SLOTS) if (pending[slot]) URL.revokeObjectURL(pending[slot]!.url);
    };
  });
  $effect(() => { onDirty?.(dirty); });
  $effect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  });

  async function back() {
    if (await mayLeave()) onClose();
  }

  /** (Prompt 58) Cancel on a new template: the press is the answer, so nothing is asked. */
  let cancelled = false;
  function cancel() {
    cancelled = true;
    onClose();
  }

  // ---- Editing ---------------------------------------------------------------------------------------

  const touched = () => { justSaved = false; error = ''; };
  /** A change of the look made by hand (a colour, the plate, the background or its focal point): a look that started from a template says so. */
  const edited = () => { draft = customised(draft); touched(); };

  function setPrimary(hex: string) {
    draft.primary = hex;
    primaryTyped = null;
    edited();
  }

  function typePrimary(value: string) {
    primaryTyped = value;
    const hex = parseColour(value);
    if (hex) { draft.primary = hex; edited(); }
  }

  function setAccent(hex: string | null) {
    draft.accent = hex;
    accentTyped = null;
    edited();
  }

  function typeAccent(value: string) {
    accentTyped = value;
    if (value.trim() === '') { draft.accent = null; edited(); return; }
    const hex = parseColour(value);
    if (hex) { draft.accent = hex; edited(); }
  }

  function release(slot: Slot) {
    if (pending[slot]) URL.revokeObjectURL(pending[slot]!.url);
    pending[slot] = null;
  }

  function pick(slot: Slot, prepared: Prepared) {
    release(slot);
    pending[slot] = prepared;
    draft.assets[slot] = prepared.url;
    if (slot === 'background' && !draft.focus) draft.focus = { x: 50, y: 50 };
    if (slot === 'background') edited(); else touched();
  }

  function remove(slot: Slot) {
    release(slot);
    draft.assets[slot] = null;
    if (slot === 'background') { draft.focus = null; edited(); } else touched();
  }

  function revert() {
    for (const slot of BRAND_SLOTS) release(slot);
    draft = cloneDraft(saved);
    primaryTyped = null;
    accentTyped = null;
    touched();
    onToast('Back to the saved look', 'info');
  }

  /** Which of the head's three buttons is hovered or focused: its line shows under them (Prompt 63, A3). */
  let help = $state<'' | keyof typeof HEAD_HELP>('');
  const helpOn = (which: keyof typeof HEAD_HELP) => ({
    onmouseenter: () => { help = which; }, onmouseleave: () => { help = ''; }, onfocus: () => { help = which; }, onblur: () => { help = ''; },
  });

  /** The Reset button is off once the look is standard, so its focus moves to Copy brand beside it. */
  let copyButton: HTMLButtonElement | undefined = $state();
  async function resetToStandard() {
    draft = { ...resetColours(draft) };
    primaryTyped = null;
    accentTyped = null;
    edited();
    await tick();
    copyButton?.focus();
  }

  /**
   * Brings a look onto the draft (Prompt 54): a template's or another client's. Its background is never kept by its address: its bytes are read
   * here and wait, like a picture just chosen, to be uploaded on Save under this client's own name. If they cannot be read, nothing changes.
   */
  async function bringLook(next: Draft, said: string) {
    let prepared: Prepared | null = null;
    if (next.copy) {
      busy = true;
      try {
        prepared = 'url' in next.copy
          ? await preparedCopy(await (dataService.readPictureBytes as (url: string) => Promise<Blob>)(next.copy.url))
          : await preparedArt({ ...artLookOf(next), art: next.copy.art }, slotSpec('background'));
      } catch (cause) {
        onToast(errorText(cause, 'Could not copy the background picture.'), 'error');
        return;
      } finally {
        busy = false;
      }
    }
    draft = { ...next, copy: null };
    if (prepared) {
      release('background');
      pending.background = prepared;
      draft.assets.background = prepared.url;
    }
    primaryTyped = null;
    accentTyped = null;
    touched();
    onToast(said, 'info');
  }

  /** (Prompt 54) The look chosen in the dialog fills the draft; nothing is saved until Save. */
  function useTemplate(chosen: { id: string; name: string; industry: string }, { replaceBackground }: { replaceBackground: boolean }) {
    using = false;
    used = chosen;
    const next = applyLookFrom(cloneDraft(draft), chosen, { from: 'template', replaceBackground });
    if (replaceBackground && !next.copy) release('background');
    void bringLook(next, 'Template applied. Save to keep it.');
  }

  function copyFrom(other: Client) {
    copying = false;
    used = null;
    void bringLook(applyLookFrom(cloneDraft(draft), other, { from: 'client' }), `Brand copied from ${other.name}. Save to keep it.`);
  }

  // ---- Save --------------------------------------------------------------------------------------------

  /**
   * The order matters. Newly chosen pictures are uploaded first (a picture that fails stops the save before anything
   * changes); then the client is written once (theme, version + 1, the older colours, the logo address); only then are
   * the pictures it replaced removed, so a participant is never pointed at a file that is gone. If the write fails the
   * files just uploaded are removed again.
   */
  async function save(overwrite = false) {
    if (busy || !dirty) return;
    if (template) { await saveAsTemplate(); return; }
    busy = true;
    error = '';
    justSaved = false;
    const uploaded: string[] = [];
    try {
      const fresh = await dataService.getClient(record.id) as Client | null;
      if (!fresh) throw new Error(`${record.name} no longer exists.`);
      if (!overwrite && (fresh.themeVersion ?? 0) !== (record.themeVersion ?? 0)) { conflict = true; return; }
      const next = cloneDraft(draft);
      for (const slot of BRAND_SLOTS) {
        const prepared = pending[slot];
        if (!prepared) continue;
        const name = assetFileName(slug, slot, new Uint8Array(await prepared.blob.arrayBuffer()), prepared.mime);
        const stored = await (dataService.uploadClientAsset as (file: Blob, name: string) => Promise<{ url: string }>)(prepared.blob, name);
        uploaded.push(stored.url);
        next.assets[slot] = stored.url;
      }
      // Written on the client as it is at this moment, not as it was read before the uploads (Phase 15): an Animations switch flipped
      // meanwhile, on Today or here, is kept (changesForSave carries the stored `motion` and `sample` over).
      let changes = changesForSave(fresh, next, saved);
      try {
        await ((applyOnly ? dataService.applyClientLook : dataService.updateClientWith) as (id: string, change: (latest: Client) => Record<string, unknown>) => Promise<Client>)(record.id, (latest) => {
          changes = changesForSave(latest, next, saved);
          return changes;
        });
      } catch (cause) {
        for (const url of uploaded) await (dataService.removeClientAsset as (url: string) => Promise<boolean>)(url);
        throw cause;
      }
      // The pictures this save replaced, if they were ours.
      let kept = 0;
      for (const slot of BRAND_SLOTS) {
        const old = saved.assets[slot];
        if (old && old !== next.assets[slot] && isOwnUpload(old, slug)) {
          if (!await (dataService.removeClientAsset as (url: string) => Promise<boolean>)(old)) kept += 1;
        }
      }
      for (const slot of BRAND_SLOTS) release(slot);
      // (Prompt 54) A look used from a template and now saved: one line in the audit list, which never undoes the save.
      if (used && next.source?.templateId === used.id) await writeAudit(dataService as never, access, { action: 'template', clientId: record.id, detail: applyAuditWords(used, record) }).catch(() => {});
      used = null;
      record = { ...fresh, ...changes };
      saved = cloneDraft(next);
      draft = cloneDraft(next);
      primaryTyped = null;
      accentTyped = null;
      justSaved = true;
      onSaved(record);
      const said = savedMessage(kept);
      onToast(said.message, said.kind as 'info' | 'success');
    } catch (cause) {
      error = errorText(cause, 'Could not save this look.');
    } finally {
      busy = false;
    }
  }

  /** (Prompt 54) A template's save: lib/admin/templates-ops.js (its picture under its own name, the item, the old picture away, an audit line). */
  async function saveAsTemplate() {
    if (!template || problems.length) return;
    busy = true;
    error = '';
    justSaved = false;
    try {
      const written = await saveTemplate(dataService, access, {
        record: { ...record, name, industry, status }, draft: cloneDraft(draft), picture: pending.background, templates: template.templates, fresh: template.fresh,
      }) as Client;
      release('background');
      record = written;
      saved = draftFromTemplate(written);
      draft = cloneDraft(saved);
      primaryTyped = null;
      accentTyped = null;
      onSaved(written);
      onToast('Template saved.', 'success');
    } catch (cause) {
      error = errorText(cause, 'Could not save this template.');
    } finally {
      busy = false;
    }
  }

  async function showDeviceQr() {
    try { deviceQr = await qrImage(deviceUrl); } catch (cause) { onToast(cause instanceof Error ? cause.message : 'Could not draw the QR code.', 'error'); }
  }

  const statusFor = (slot: Slot) => slotStatus({ pending: pending[slot], current: draft.assets[slot], saved: saved.assets[slot] });
</script>

<section class="brand" aria-labelledby="brand-title" aria-busy={busy}>
  <header class="brand__head" class:brand__head--embedded={embedded}>
    {#if !embedded}
      <div>
        <button class="btn" type="button" onclick={() => void back()} disabled={busy}>← Clients</button>
      </div>
    {/if}
    <div class="brand__title">
      {#if template}
        <h2 id="brand-title" class="brand__big" tabindex="-1" bind:this={heading}>{template.fresh ? 'New template' : `Edit ${record.name}`}</h2>
        <p class="muted">Define a reusable look with colours, a logo plate and an optional background. Templates don't store client names, logos or copy.</p>
        <BrandCheck verdict={checked} />
      {:else}
        <h2 id="brand-title">{embedded ? 'Brand customization' : `Brand Studio · ${record.name}`}</h2>
        <p class="muted">Customize the participant experience and check it at each device size.</p>
        {#if !template}<BrandCheck verdict={checked} />{/if}
      {/if}
    </div>
    <!-- (Prompt 56, Phase 3; the 11 Dec design, pages 34 and 35: the three buttons in the section's head, outlined, in this order, with one line
         under them. Reset is drawn on a standard look too, and is off there. "Started from" is not drawn: it is kept, under the line.) -->
    {#if !template}
    <div class="brand__head-actions" role="group" aria-label="Colours" data-testid="brand-head-actions">
      <div class="brand__buttons">
        {#if !applyOnly}<button class="btn" type="button" onclick={resetToStandard} disabled={busy || !custom} {...helpOn('reset')} aria-describedby="brand-head-line">Reset to standard blue</button>{/if}
        <button class="btn" type="button" bind:this={copyButton} onclick={() => { copying = true; }} disabled={busy} {...helpOn('copy')} aria-describedby="brand-help-copy">Copy brand from another client</button>
        {#if mayUse}<button class="btn" type="button" bind:this={useButton} onclick={() => { using = true; }} disabled={busy} {...helpOn('use')} aria-describedby="brand-help-use" data-testid="use-template-button">{useButtonLabel(draft.source)}</button>{/if}
      </div>
      <!-- (Prompt 63, A3, pages 34 to 37: the line says what the hovered or focused button does. Each button is described by its own line; the
           resting line below is the polite live region, and a hover or a focus never changes it, so nothing is read twice.) -->
      <p id="brand-head-line" class="muted small" class:sr-only={Boolean(help)} aria-live="polite" data-testid="brand-head-line">{footNote({ custom })}</p>
      {#if help}<p class="muted small brand__help" aria-hidden="true">{HEAD_HELP[help]}</p>{/if}
      <span id="brand-help-copy" class="sr-only">{HEAD_HELP.copy}</span><span id="brand-help-use" class="sr-only">{HEAD_HELP.use}</span>
      {#if started}<p class="small brand__started" data-testid="started-from">{started}</p>{/if}
    </div>
    {/if}
  </header>

  <!-- (Prompt 52, Phase 6, design pages 33 to 36: one card on the left with Assets and Appearance, the preview card on the right; Save and Revert
       are the bar's under both.) -->
  <div class="brand__grid">
    <div class="brand__controls">
      {#if template}
        <!-- (Prompt 58, design pages 88 and 89: the template's own fields in a card of their own, over the styling card.) -->
        <section class="card brand__details" aria-labelledby="template-details">
          <h3 id="template-details">Template details</h3>
          <p class="muted">Set how this template is listed in the library.</p>
          <label class="field"><span class="field__label">Name <span class="brand__req" aria-hidden="true">*</span></span>
            <input class="input" type="text" maxlength={MAX_TEMPLATE_NAME} bind:value={name} disabled={busy} aria-required="true" data-testid="template-name" /></label>
          <div class="brand__pair">
            <label class="field"><span class="field__label">Industry</span>
              <Select bind:value={industry} options={INDUSTRIES.map((each) => ({ value: each, label: each }))} placeholder="Choose an industry" disabled={busy} testid="template-industry" /></label>
            <label class="field"><span class="field__label">Status</span>
              <Select bind:value={status} options={[{ value: 'Active', label: 'Active' }, { value: 'Hidden', label: 'Hidden' }]} disabled={busy} describedby="template-status-help" testid="template-status" /></label>
          </div>
          <p id="template-status-help" class="muted small">Active templates can be selected in Brand customization. Hidden templates stay in the library. Projects that already use this look keep it either way.</p>
        </section>
      {/if}<div class="card brand__editor">
        {#if template}<h3 class="brand__styling">Brand styling</h3>{/if}
        <div class="brand__parts" role="group" aria-label="Brand settings">
          <button class="btn brand__part" type="button" aria-pressed={part === 'assets'} aria-controls="brand-assets" onclick={() => { part = 'assets'; }}>Assets</button>
          <button class="btn brand__part" type="button" aria-pressed={part === 'appearance'} aria-controls="brand-appearance" onclick={() => { part = 'appearance'; }}>Appearance</button>
        </div>

        {#if applyOnly}<p class="notice brand__apply-only" role="status" data-testid="apply-only">Your role changes {record.name}'s look by using an industry template or by copying another client's brand. Its colours and pictures are changed by hand by a Designer or an Admin.</p>{/if}
        <fieldset class="brand__lock" disabled={applyOnly}>
        <section id="brand-assets" class="brand__pictures" aria-labelledby="brand-pictures" hidden={part !== 'assets'}>
          <h3 id="brand-pictures" class="sr-only">Pictures</h3>
          {#if !template && !hasAssets(draft)}
            <div class="brand__state" data-testid="brand-no-assets"><strong>No assets uploaded</strong><span class="muted">Upload pictures below to brand the participant experience. Each is cropped and shrunk here, in your browser, and uploaded when you save.</span></div>
          {/if}
          {#if artPicture}<p class="muted small brand__drawn" data-testid="template-drawn">This look's background is drawn from its colours. Upload a picture to use that instead.</p>{/if}
          {#each slots as slot (slot)}
            <AssetUploader
              row box={!!template}
              spec={slotSpec(slot)}
              url={display(draft.assets[slot])}
              status={statusFor(slot)}
              disabled={busy}
              focus={slot === 'background' ? draft.focus : null}
              onpick={(prepared) => pick(slot, prepared)}
              onremove={() => remove(slot)}
              onfocus={slot === 'background' ? (point) => { draft.focus = point; edited(); } : undefined}
            />
          {/each}
        </section>

        <section id="brand-appearance" class="brand__look" aria-label="Appearance" hidden={part !== 'appearance'}>
          {#if !custom}
            <div class="brand__state" data-testid="brand-no-look"><strong>No custom appearance yet</strong><span class="muted">The participant preview uses the standard blue theme.</span></div>
          {/if}
          <BrandColours
            {draft} {primaryTyped} {accentTyped} {report} {gradient} {custom}
            onTypePrimary={typePrimary} onPrimaryBlur={() => { primaryTyped = null; }} onSetPrimary={setPrimary}
            onTypeAccent={typeAccent} onAccentBlur={() => { accentTyped = null; }} onSetAccent={setAccent}
            onPlate={(plate) => { draft.plate = plate; edited(); }}
          />
          {#if !template}
          <details class="adm-fold brand__fold" data-testid="brand-motion-fold">
            <summary><Icon name="chevron-right" /><span id="brand-motion">Animations</span> <span class="adm-fold__summary">{motionEnabled(record.theme) ? 'On' : 'Off'} for participants</span></summary>
            <MotionSwitch client={record} help onSaved={(written) => { record = { ...record, theme: written.theme }; onSaved(record); }} {onToast} />
          </details>
          {/if}
        </section>
        </fieldset>{#if template}<div class="brand__reset"><button class="btn btn--with-icon" type="button" onclick={() => { if (custom && !busy) void resetToStandard(); }} aria-disabled={busy || !custom}><Icon name="rotate-left" />Reset to standard blue</button></div>{/if}

        {#if (template && problems.length > 1) || error || justSaved}
        <div class="brand__actions">
          {#if template}
            <!-- (Prompt 58: the first thing that stops a save is the bar's line, as the design draws it; any others are listed here.) -->
            {#each problems.slice(1) as problem (problem)}<p class="error" data-testid="template-problem">{problem}</p>{/each}
          {/if}
          {#if error}<p class="error" role="alert">{error}</p>{/if}
          {#if justSaved}<p class="notice" role="status" data-testid="saved-note">{OPEN_PAGES_NOTE}</p>{/if}
        </div>
        {/if}
      </div>
    </div>
    <!-- (Prompt 52, Phase 8: the preview alone in the sticky column, so it stays in view beside the long Appearance part; the real-iPad card
         under it, in the grid's second row.) -->
    <aside class="brand__preview" aria-label="Preview">
      <BrandPreviewPanel part="preview" sample={!!template}
        {look} tokens={report.theme.tokens} {device} {scene} {deviceId} {sceneId} clientName={record.name} primary={draft.primary} {deviceUrl} {deviceQr}
        onDevice={(id) => { deviceId = id; }} onScene={(id) => { sceneId = id; }} onShowQr={() => void showDeviceQr()} {onToast}
      />
    </aside>
    {#if !template}
    <div class="brand__device-slot">
      <BrandPreviewPanel part="device"
        {look} tokens={report.theme.tokens} {device} {scene} {deviceId} {sceneId} clientName={record.name} primary={draft.primary} {deviceUrl} {deviceQr}
        onDevice={(id) => { deviceId = id; }} onScene={(id) => { sceneId = id; }} onShowQr={() => void showDeviceQr()} {onToast}
      />
    </div>
    {/if}
  </div>
  <span class="sr-only" aria-hidden="true" data-testid="brand-status">{dirty ? 'Unsaved changes' : 'All changes saved'}</span>
  <StickyBar label={template ? 'Template' : 'Brand'} icon={dirty ? 'alert-triangle' : justSaved ? 'check-circle' : 'check'} tone={dirty ? 'warn' : 'ok'} context={problems[0] ?? barWords({ busy, dirty, saved: justSaved })}
    primary={{ label: busy ? 'Saving...' : template ? (template.fresh ? 'Create template' : 'Save template') : 'Save brand', icon: 'check', onclick: () => void save(), disabled: busy || !dirty || problems.length > 0 }}
    secondary={template?.fresh ? { label: 'Cancel', onclick: cancel, disabled: busy } : { label: 'Revert to saved', icon: 'rotate-left', onclick: revert, disabled: busy || !dirty }} />
</section>

{#if leaving}
  <ConfirmDialog
    title={template ? 'Leave this template?' : 'Leave Brand Studio?'}
    lead="You have changes that are not saved."
    points={['Leaving now discards them. Nothing has been uploaded or changed for participants.']}
    confirmLabel="Leave without saving"
    cancelLabel="Keep editing"
    onConfirm={() => { const done = leaving; leaving = null; done?.(true); }}
    onCancel={() => { const done = leaving; leaving = null; done?.(false); }}
  />
{/if}

{#if conflict}
  <ConfirmDialog
    title="Someone else changed this look"
    lead={`${record.name}'s look was saved by someone else after you opened it.`}
    points={['Saving yours replaces theirs. Cancel to keep editing, then reload this screen from Clients to see theirs.']}
    confirmLabel="Save mine anyway"
    cancelLabel="Cancel"
    onConfirm={() => { conflict = false; void save(true); }}
    onCancel={() => { conflict = false; }}
  />
{/if}

{#if using}
  <UseTemplateDialog client={record} {draft} {words} onUse={useTemplate} onRead={(rows) => { templatesRead = rows; }} onCancel={() => { using = false; void tick().then(() => useButton?.focus()); }} />
{/if}
{#if copying}
  <CopyBrandDialog clients={clients.filter((entry) => entry.id !== record.id)} onChoose={copyFrom} onCancel={() => { copying = false; }} />
{/if}

<style>
  .brand {
    display: grid;
    gap: 1rem;
    min-width: 0;
  }

  .brand__head {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: start;
    gap: 0.75rem 1rem;
  }

  .brand__head--embedded {
    grid-template-columns: 1fr auto;
  }

  .brand__head-actions {
    display: grid;
    justify-items: end;
    gap: var(--adm-s2);
    min-width: 0;
    text-align: right;
  }

  .brand__head-actions p {
    margin: 0;
  }

  .brand__head-actions .brand__buttons {
    justify-content: flex-end;
  }

  .brand__title h2,
  .brand__title p {
    margin: 0;
  }

  .brand__title h2 {
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
  }

  .brand__title p {
    margin-top: var(--adm-s1);
  }

  .brand__title .brand__big {
    font-size: var(--adm-fs-display);
    line-height: 1.2;
  }

  .brand__editor {
    display: grid;
    min-width: 0;
    padding: 0;
    overflow: clip;
  }

  .brand__drawn {
    margin: 0;
    padding: var(--adm-s3) var(--adm-s5) 0;
  }

  .brand__lock {
    display: contents;
  }

  .brand__apply-only {
    margin: var(--adm-s4) var(--adm-s5) 0;
  }

  .brand__started {
    margin: 0;
    font-weight: 600;
  }

  .brand__details {
    display: grid;
    gap: var(--adm-s3);
    padding: var(--adm-s5);
  }

  .brand__details > h3,
  .brand__details > p,
  .brand__styling {
    margin: 0;
    font-size: var(--adm-fs-h2);
  }

  .brand__details > p {
    font-size: inherit;
  }

  .brand__styling {
    padding: var(--adm-s5) var(--adm-s5) 0;
  }

  .brand__pair {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--adm-s4);
  }

  .brand__req {
    color: var(--adm-primary);
  }

  .brand__reset {
    padding: 0 var(--adm-s5) var(--adm-s5);
  }

  .brand__reset [aria-disabled='true'] {
    opacity: 0.55;
    cursor: default;
  }

  .brand__parts {
    display: flex;
    gap: var(--adm-s2);
    padding: var(--adm-s3) var(--adm-s4);
  }

  .brand__part[aria-pressed='true'] {
    border-color: transparent;
    background: var(--adm-primary-wash);
    color: var(--adm-primary-deep);
  }

  .brand__state {
    display: grid;
    gap: var(--adm-s1);
    padding: var(--adm-s5);
    border-top: 1px solid var(--adm-line);
  }

  .brand__state strong {
    font-size: var(--adm-fs-h3);
  }

  .brand__fold {
    padding: var(--adm-s3) var(--adm-s5);
    border-top: 1px solid var(--adm-line);
  }

  /* Prompt 52, Phase 6 (design pages 33 to 36): the editor card a little wider than the preview card (550 and 497 px at 1360). */
  .brand__grid {
    display: grid;
    grid-template-columns: minmax(0, 11fr) minmax(0, 10fr);
    gap: var(--adm-s4);
    align-items: start;
  }

  .brand__controls {
    display: grid;
    gap: 1rem;
    min-width: 0;
  }

  .brand__pictures[hidden],
  .brand__look[hidden] {
    display: none;
  }

  .brand__actions {
    display: grid;
    gap: var(--adm-s2);
    padding: var(--adm-s4) var(--adm-s5);
    border-top: 1px solid var(--adm-line);
  }

  .brand__actions p {
    margin: 0;
  }

  .brand__buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .brand__preview {
    position: sticky;
    top: calc(var(--adm-sticky-top, var(--adm-bar-h, 0px)) + var(--adm-s4));
    display: grid;
    gap: 0.6rem;
    min-width: 0;
  }

  .brand__device-slot {
    display: grid;
    grid-column: 2;
    min-width: 0;
  }

  .error {
    color: var(--adm-bad-ink);
  }

  /* Under 1,100 px the controls come first and the preview under them, as they are read. */
  @media (max-width: 1099px) {
    .brand__grid {
      grid-template-columns: minmax(0, 1fr);
    }

    .brand__preview {
      position: static;
    }

    .brand__device-slot {
      grid-column: auto;
    }

    .brand__head {
      grid-template-columns: 1fr;
    }

    .brand__head-actions {
      justify-items: start;
      text-align: left;
    }

    .brand__head-actions .brand__buttons {
      justify-content: flex-start;
    }
  }
</style>
