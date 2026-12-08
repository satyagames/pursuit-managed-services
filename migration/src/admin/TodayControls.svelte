<script lang="ts">
  // The body of Today's Session settings card, inside AdminToday.svelte's section (Prompt 45, design pages 1 and 2): its head (the title, "Changes
  // are saved as you make them." and a chevron that folds it), then for the live session how people are identified and the activity order (each a
  // segmented control of real radios, the chosen option's one line under it), the confidence check and Animations (each a switch on its row).
  // Open by default. Nothing is locked while live (decision D1). Every write is AdminToday's: this draws the controls and hands each change back.
  // A person who may not run the session (events.run) sees the settings as chips only, and the Animations switch. End and Reopen are in the
  // readiness card's head and in Previous sessions.
  // Prompt 46: stacked sentences as the design draws them (Lines): the card's sub-line ("Changes are saved as you make them." / "For <client>,
  // <date>."), each option's hint and the confidence check's. The staff-mode sentence is Today's once, in the readiness card's Decision needed
  // box; here How people are identified carries a marker, and the box's "Open session settings" opens the card (its toggle) and focuses the
  // chosen option (AdminToday.svelte).
  import { settingsChips, staffNotice } from '../lib/admin/today-view.js';
  import Lines from './ui/Lines.svelte';
  import Icon from './Icon.svelte';
  import type { IconName } from './Icon.svelte';
  import MotionSwitch from './MotionSwitch.svelte';

  type Session = { id: string; clientId: string; date?: string; status?: string; participationMode?: string; activityFlow?: string; confidenceCheck?: boolean | null };
  type Client = { id: string; name: string; theme?: unknown };

  let {
    controlSession, controlClient, owner, live, controlsBusy, mayChange = true, saveError = '',
    onSetMode, onSetFlow, onSetCheck, onRetry = () => {}, onMotionSaved, onToast,
  }: {
    controlSession: Session | null;
    /** The live session's client, for the Animations switch. */
    controlClient: Client | null;
    /** The name of the controlled session's client. */
    owner: string;
    live: boolean;
    controlsBusy: boolean;
    /** May this person change the session's settings (events.run)? Without it: the chips, and no controls. */
    mayChange?: boolean;
    /** The last setting that could not be written, in its own words; '' when the last write went through. */
    saveError?: string;
    onSetMode: (mode: 'client-visit' | 'staff') => void;
    onSetFlow: (flow: string) => void;
    /** Phase 20: the session's confidence check, on or off. */
    onSetCheck: (on: boolean) => void;
    /** Writes the setting that failed again. */
    onRetry?: () => void;
    onMotionSaved: (written: { id: string; theme?: unknown }) => void;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  } = $props();

  /** The card is open (this visit of the tab only; open by default). */
  let open = $state(true);
  let panel = $state<HTMLElement | null>(null);

  const chips = $derived(settingsChips(controlSession));
  const notice = $derived(staffNotice(controlSession));
  const ended = $derived(controlSession?.status === 'completed');
  const checkOn = $derived(controlSession?.confidenceCheck === true);
  /** The two segmented groups, in the design's order: each two real radios, and the chosen option's one line under it. */
  const groups = $derived([
    {
      id: 'mode', label: 'How people are identified', name: 'identification',
      value: controlSession?.participationMode === 'client-visit' ? 'client-visit' : 'staff',
      set: (id: string) => onSetMode(id as 'client-visit' | 'staff'),
      choices: [
        { id: 'client-visit', title: 'Personal QR code', hint: ['Each guest scans their own code (Guests & QR).', 'Best for shared devices and guests without a Deloitte sign-in.'] },
        { id: 'staff', title: 'Staff sign-in', hint: 'Greeted by their signed-in SharePoint name.' },
      ],
    },
    {
      id: 'flow', label: 'Activity order', name: 'flow', value: controlSession?.activityFlow ?? 'sequential', set: onSetFlow,
      choices: [
        { id: 'sequential', title: 'In order', hint: 'In order: each activity unlocks when the one before it is finished.' },
        { id: 'open', title: 'Any order', hint: 'Any order: guests can open every activity from the start.' },
      ],
    },
  ]);

  /** Each radio shows what is saved: after a write that failed, or a change the confirm step turned down, the chosen one goes back. */
  function resync() {
    for (const input of panel?.querySelectorAll<HTMLInputElement>('input[type=radio]') ?? []) input.checked = input.dataset.saved === 'true';
  }

  /** A choice: AdminToday writes it (and is busy until it is written); one it did not start (a confirm said no) is put back at once. */
  function choose(write: () => void) {
    write();
    if (!controlsBusy) resync();
  }

  // A write has ended (written or failed): the radios show what is saved.
  $effect(() => {
    if (!controlsBusy) resync();
  });

  /** Inside a segmented control the arrows move the focus and Space or Enter chooses (a native radio would choose, and write, on every arrow). */
  function onSegKey(event: KeyboardEvent) {
    const input = event.target as HTMLInputElement;
    if (input.type !== 'radio') return;
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (back || event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      const all = [...(input.closest('.seg')?.querySelectorAll('input') ?? [])];
      all[(all.indexOf(input) + (back ? -1 : 1) + all.length) % all.length]?.focus();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (!input.checked) input.click();
    }
  }
</script>

<div class="settings__head">
  <div>
    <h3 id="controls-heading">Session settings</h3>
    <p class="muted card-sub"><Lines lines={['Changes are saved as you make them.', controlSession ? `For ${owner}, ${controlSession.date ?? 'undated'}${live ? '' : ' (not live)'}.` : '']} /></p>
  </div>
  {#if controlSession && mayChange}
    <button
      class="settings__toggle" type="button" data-testid="settings-toggle" aria-expanded={open} aria-controls="today-settings"
      aria-label={open ? 'Hide session settings' : 'Show session settings'} onclick={() => { open = !open; }}
    ><span class="toggle__chevron" class:toggle__chevron--up={open}><Icon name="chevron-down" /></span></button>
  {/if}
</div>

{#if !controlSession}
  <p class="muted">Go live first. These apply to the live session.</p>
{:else}
  {#if !mayChange}
    <div class="settings__chips" data-testid="controls-summary">
      {#each chips as chip (chip.group)}
        <span class="chip" class:chip--primary={chip.changed} data-chip={chip.group} title={chip.warning || undefined}><Icon name={chip.icon as IconName} size={16} /><span>{chip.text}</span>{#if chip.warning}<span
            class="chip__mark" data-testid="staff-mode-marker" role="img" aria-label={chip.warning}><Icon name="alert-triangle" size={16} /></span>{/if}</span>
      {/each}
    </div>
    {#if controlClient}<MotionSwitch client={controlClient} row onSaved={onMotionSaved} {onToast} />{/if}
  {:else}
    <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
    <div id="today-settings" class="settings__panel" role="group" aria-labelledby="controls-heading" hidden={!open} bind:this={panel} onkeydown={onSegKey}>
      {#each groups as group (group.id)}
        <fieldset class="field" data-group={group.id} disabled={controlsBusy || ended}>
          <legend class="field__label">{group.label}{#if group.id === 'mode' && notice}<span
              class="settings__mark" data-testid="staff-mode-marker" role="img" aria-label="Decision needed: Staff mode"><Icon name="alert-triangle" size={16} /></span>{/if}</legend>
          <div class="seg">
            {#each group.choices as choice (choice.id)}
              <label class="seg__option"><input type="radio" name={group.name} checked={group.value === choice.id} data-saved={group.value === choice.id} onchange={() => choose(() => group.set(choice.id))} />{choice.title}</label>
            {/each}
          </div>
          <p class="muted small hint" data-testid="{group.id}-meaning"><Lines lines={group.choices.find((choice) => choice.id === group.value)?.hint} /></p>
        </fieldset>
      {/each}
      <div class="adm-switch-row" data-group="check">
        <div><strong id="today-check-name">Confidence check</strong><p class="muted small hint" data-testid="check-meaning"><Lines lines={['Asked before the first activity and after the last.', 'Needs a confidence question in Activities.']} /></p></div>
        <button
          class="adm-switch" type="button" role="switch" aria-checked={checkOn} aria-labelledby="today-check-name" data-testid="check-switch"
          disabled={controlsBusy || ended} onclick={() => onSetCheck(!checkOn)}
        >{checkOn ? 'On' : 'Off'}</button>
      </div>
      {#if controlClient}<MotionSwitch client={controlClient} row onSaved={onMotionSaved} {onToast} />{/if}
      {#if saveError || controlsBusy}
        <p class="settings__foot small" aria-live="polite" data-testid="settings-foot" data-state={saveError ? 'error' : 'saving'}>
          {#if saveError}
            <span class="settings__error"><Icon name="alert-triangle" size={16} />{saveError}</span>
            <button class="settings__link" type="button" onclick={onRetry} disabled={controlsBusy}>Retry</button>
          {:else}
            Saving…
          {/if}
        </p>
      {/if}
    </div>
  {/if}
{/if}

<style>
  h3 {
    margin: 0;
    font-size: var(--adm-fs-title);
    line-height: var(--adm-lh-title);
    font-weight: var(--fw-bold);
  }

  .settings__head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--adm-s3);
  }

  .settings__head p {
    margin: var(--adm-s1) 0 0;
  }

  .settings__toggle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 44px;
    height: 44px;
    margin: -8px -8px 0 0;
    border: 0;
    border-radius: var(--adm-radius-sm);
    background: none;
    color: var(--adm-ink);
    cursor: pointer;
  }

  .settings__toggle:hover {
    background: var(--adm-primary-wash);
  }

  .toggle__chevron {
    display: flex;
  }

  .toggle__chevron--up {
    transform: rotate(180deg);
  }

  .settings__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--adm-s1);
  }

  .chip__mark {
    color: var(--adm-warn-ink);
  }

  /* Prompt 46: the staff-mode marker beside How people are identified (its sentence is in the readiness card's Decision needed box). */
  .settings__mark {
    display: inline-flex;
    margin-left: var(--adm-s1);
    vertical-align: -2px;
    color: var(--adm-warn-ink);
  }

  .settings__panel {
    display: grid;
    gap: var(--adm-s5);
  }

  .settings__panel[hidden] {
    display: none;
  }

  fieldset {
    display: grid;
    gap: var(--adm-s2);
    min-width: 0;
  }

  .field__label {
    padding: 0 0 var(--adm-s2);
    font-size: 1rem;
    font-weight: var(--fw-semibold);
  }

  /* A segmented control (design page 1): equal segments, 40 px high, each a real radio under its label. The chosen one is filled primary with
     white, bold words. */
  .seg {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    border: 1px solid var(--adm-ink);
    border-radius: var(--adm-radius-sm);
    overflow: hidden;
  }

  .seg__option {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 44px;
    padding: var(--adm-s1) var(--adm-s2);
    background: var(--adm-surface);
    color: var(--adm-ink);
    text-align: center;
    cursor: pointer;
  }

  .seg__option + .seg__option {
    border-left: 1px solid var(--adm-ink);
  }

  .seg__option input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .seg__option:has(:checked) {
    background: var(--adm-primary);
    color: var(--adm-on-primary);
    font-weight: var(--fw-semibold);
  }

  .seg__option:has(:focus-visible) {
    outline: 2px solid var(--focus);
    outline-offset: -4px;
  }

  fieldset .muted,
  .settings__foot {
    margin: 0;
  }

  @media (forced-colors: active) {
    .seg__option:has(:checked) {
      outline: 2px solid Highlight;
      outline-offset: -4px;
    }
  }

  fieldset:disabled {
    opacity: 0.6;
  }

  .settings__foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    color: var(--adm-muted);
  }

  .settings__error {
    display: flex;
    gap: 6px;
    color: var(--adm-danger);
  }

  .settings__link {
    min-height: 44px;
    padding: 0 var(--adm-s2);
    border: 0;
    background: none;
    color: var(--adm-primary);
    font: inherit;
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }
</style>
