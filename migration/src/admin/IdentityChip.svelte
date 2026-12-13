<script lang="ts">
  import Icon from './Icon.svelte';
  // The person in the bar (Prompt 32, step 2; board 19): their initials, name, role and reach, and "Ends 12 Dec" when a role ends within 14 days,
  // on a button that opens "Your access". The popover is a labelled region under the chip, not a dialog: it does not hold focus, and Esc, a click
  // outside or a second press closes it, focus back on the chip. Every word is lib/access/identity-words.js's, from the access the page already holds.
  import { tick } from 'svelte';
  import { OWNER_BANNER } from '../lib/access/access-words.js';
  import { roleDetails } from '../lib/access/identity-words.js';
  import { focusHeading } from '../lib/common/focus.js';

  type Identity = ReturnType<typeof import('../lib/access/identity-words.js').identityOf>;
  let { identity, person, open = $bindable(false) }: { identity: Identity; person: { name?: string; email?: string } | null; open?: boolean } = $props();

  let chip = $state<HTMLButtonElement>();
  let wrap = $state<HTMLElement>();
  let panel = $state<HTMLElement>();
  let copied = $state('');
  const panelId = 'your-access';

  async function close({ focus = true } = {}) {
    open = false;
    copied = '';
    if (focus) {
      await tick();
      chip?.focus();
    }
  }

  // Opened from elsewhere (the welcome strip's "What can I do?"): the popover's heading takes focus, so a keyboard is in it.
  let wasOpen = false;
  $effect(() => {
    if (open && !wasOpen && document.activeElement !== chip) void tick().then(() => focusHeading(panel?.querySelector<HTMLElement>('h2') ?? undefined));
    wasOpen = open;
  });

  function onDocumentKey(event: KeyboardEvent) {
    if (open && event.key === 'Escape') {
      event.preventDefault();
      void close();
    }
  }

  function onDocumentPointer(event: PointerEvent) {
    if (open && wrap && !wrap.contains(event.target as Node)) void close({ focus: false });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(roleDetails(identity, person));
      copied = 'Copied your role details.';
    } catch {
      copied = `Copy this by hand: ${roleDetails(identity, person).replaceAll('\n', '; ')}`;
    }
  }
</script>

<svelte:document onkeydown={onDocumentKey} onpointerdown={onDocumentPointer} />

<div class="who" bind:this={wrap}>
  <!-- (The chip's name is its one line, said from its content rather than aria-label: it is a button, not a field, and is no label of anything.) -->
  <button bind:this={chip} class="who__chip" type="button" aria-expanded={open} aria-controls={panelId}
    data-testid="identity-chip" onclick={() => (open ? void close({ focus: false }) : (open = true))}>
    <span class="sr-only">{identity.ariaLabel}</span>
    <span class="who__badge" aria-hidden="true">{identity.initials}</span>
    <span class="who__text" aria-hidden="true">
      <span class="who__name">{identity.name}</span>
      <!-- (Prompt 39: the role alone below 1,280 px, "Super admin · All clients" from there; the long description is in the popover only.) -->
      <span class="who__role" data-testid="identity-role">{identity.role}{#if identity.reach}<span class="who__reach">{` · ${identity.reach}`}</span>{/if}{#if identity.endsSoon}<span class="who__ends" data-testid="identity-ends">Ends {identity.endsSoon.day}</span>{/if}</span>
    </span>
    <span class="who__arrow" aria-hidden="true"><Icon name="chevron-down" size={16} /></span>
  </button>

  {#if open}
    <!-- (Prompt 56, design page 4: one card under the bar. Its heading is drawn as the eyebrow; the disc repeats the chip's initials.) -->
    <section bind:this={panel} id={panelId} class="who__panel" aria-labelledby="your-access-title" data-testid="access-popover">
      <h2 id="your-access-title" class="who__eyebrow" tabindex="-1">Your access</h2>
      <div class="who__person">
        <span class="who__badge who__badge--large" aria-hidden="true" data-testid="access-avatar">{identity.initials}</span>
        <p class="who__id"><strong class="who__full">{identity.name}</strong><span class="who__line" data-testid="access-line">{identity.roleLine}</span></p>
      </div>

      <h3>Role assignments</h3>
      {#if identity.roles.length}
        <div class="who__box">
          <table class="who__roles">
            <thead><tr><th scope="col">Role</th><th scope="col">Covers</th><th scope="col">Expires</th></tr></thead>
            <tbody>
              {#each identity.roles as role, index (index)}
                <tr><td class="who__rolename">{role.role}</td><td>{role.covers}</td><td class="who__until">{role.until}{#if role.endsSoon}<span class="who__ends who__ends--row">{role.endsSoon}</span>{/if}</td></tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p>{OWNER_BANNER}</p>
      {/if}

      <h3>What you can do</h3>
      {#if identity.does}<p class="who__muted" data-testid="identity-does">{identity.does}.</p>{/if}
      <ul class="who__can" data-testid="access-can-do">
        {#each identity.canDo as line (line)}<li><span class="who__tick" aria-hidden="true"><Icon name="check" size={16} /></span>{line}</li>{/each}
      </ul>

      <div class="who__foot">
        <button class="btn btn--primary btn--with-icon who__copy" type="button" onclick={() => void copy()}><Icon name="copy" size={16} />Copy role details</button>
        {#if copied}<p class="who__muted who__copied" role="status">{copied}</p>{/if}
        <p class="who__ask">Need a different role? Ask a Super admin.</p>
      </div>
    </section>
  {/if}
</div>

<style>
  .who {
    position: relative;
    min-width: 0;
  }

  /* (Prompt 56, design page 4: the disc, the role line and the chevron on the bar itself, with no edge of their own. Sizes are written out here:
     scripts/admin-today/rules.js holds every admin token this sheet names to be a colour of the token file.) */
  .who__chip {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: var(--target-min);
    max-width: 100%;
    padding: 0 8px 0 4px;
    border: 1px solid transparent;
    border-radius: 8px;
    background: transparent;
    color: var(--adm-bar-text);
    font: inherit;
    font-size: 0.875rem;
    text-align: left;
    cursor: pointer;
  }

  .who__chip:hover {
    background: var(--adm-bar-pill);
  }

  .who__chip:focus-visible {
    outline-color: var(--adm-bar-text);
    outline-offset: 2px;
    box-shadow: none;
  }

  .who__badge {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    background: var(--adm-avatar);
    color: var(--adm-bar-text-active);
    font-size: 0.75rem;
    font-weight: var(--fw-bold);
  }

  .who__badge--large {
    width: 3.5rem;
    height: 3.5rem;
    font-size: 1rem;
  }

  .who__text {
    display: grid;
    min-width: 0;
    line-height: 1.2;
  }

  /* (Prompt 38: the chip says the role and what it can do; the name is in its spoken label and the popover.) */
  .who__name {
    display: none;
    overflow: hidden;
    font-weight: var(--fw-semibold);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .who__role {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    white-space: nowrap;
  }

  @media (max-width: 1279px) {
    .who__reach {
      display: none;
    }
  }

  /* "Ends 12 Dec": a word on a light fill, readable on the bar and in the card; never colour alone. */
  .who__ends {
    padding: 0 0.4rem;
    border-radius: 0.3rem;
    background: var(--adm-green-wash);
    color: var(--adm-text);
    font-weight: var(--fw-semibold);
  }

  .who__ends--row {
    margin-left: 0.4rem;
  }

  .who__arrow {
    display: inline-flex;
    flex: none;
  }

  .who__chip[aria-expanded='true'] .who__arrow {
    transform: rotate(180deg);
  }

  .who__panel {
    position: absolute;
    top: calc(100% + 0.75rem);
    right: 0;
    z-index: 20;
    width: min(384px, calc(100vw - 32px));
    max-height: calc(100vh - 5rem);
    overflow-y: auto;
    box-sizing: border-box;
    padding: 20px;
    border: 1px solid var(--adm-line);
    border-radius: 12px;
    background: var(--adm-surface);
    color: var(--adm-ink);
    font-size: 0.875rem;
    line-height: 1.45;
    box-shadow: 0 1.5rem 4rem color-mix(in srgb, var(--adm-ink) 18%, transparent);
  }

  .who__panel .who__eyebrow {
    margin: 0 0 12px;
    color: var(--adm-primary);
    font-size: 0.6875rem;
    font-weight: var(--fw-bold);
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .who__panel h3 {
    margin: 16px 0 8px;
    font-size: 0.875rem;
    font-weight: var(--fw-semibold);
  }

  .who__panel p {
    margin: 0 0 8px;
  }

  .who__person {
    display: flex;
    align-items: center;
    gap: 16px;
  }

  .who__panel .who__id {
    display: grid;
    min-width: 0;
    margin: 0;
  }

  .who__full {
    overflow-wrap: anywhere;
    font-size: 1.25rem;
    font-weight: var(--fw-semibold);
    line-height: 1.3;
  }

  .who__line {
    color: var(--adm-primary);
    font-size: 0.8125rem;
    font-weight: 500;
  }

  .who__muted,
  .who__until {
    color: var(--adm-muted);
  }

  /* The roles in a box of their own: a head band, a rule between rows. */
  .who__box {
    overflow: hidden;
    border: 1px solid var(--adm-line);
    border-radius: 8px;
    background: var(--adm-surface-2);
  }

  .who__roles {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.8125rem;
  }

  .who__roles th,
  .who__roles td {
    padding: 8px 12px;
    text-align: left;
    vertical-align: top;
  }

  .who__roles th {
    color: var(--adm-muted);
    font-size: 0.8125rem;
    font-weight: 500;
    letter-spacing: 0;
    text-transform: none;
  }

  .who__roles td {
    border-top: 1px solid var(--adm-line);
  }

  .who__rolename {
    font-weight: var(--fw-semibold);
  }

  .who__can {
    display: grid;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .who__can li {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .who__tick {
    display: inline-flex;
    flex: none;
    color: var(--adm-primary);
  }

  .who__foot {
    margin: 16px -20px 0;
    padding: 16px 20px 0;
    border-top: 1px solid var(--adm-line);
  }

  .who__copy {
    width: 100%;
    min-height: 2.5rem;
  }

  .who__panel .who__copied {
    margin: 8px 0 0;
    text-align: center;
    overflow-wrap: anywhere;
  }

  .who__panel .who__ask {
    margin: 12px 0 0;
    color: var(--adm-muted);
    font-size: 0.75rem;
    text-align: center;
  }

  /* Below 900 px: the initials and the role; the name is in the card. The role never goes. */
  @media (max-width: 899px) {
    .who__name {
      display: none;
    }
  }

  @media (forced-colors: active) {
    .who__chip,
    .who__badge,
    .who__ends {
      border: 1px solid CanvasText;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .who__chip[aria-expanded='true'] .who__arrow {
      transform: none;
    }
  }
</style>
