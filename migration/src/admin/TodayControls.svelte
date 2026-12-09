<script lang="ts">
  // The body of Today's Session settings card (Prompt 52, v2 design pages 3, 4, 8 and 10): the title and its line, then the selected session's
  // settings in two columns: how people are identified and the activity order, a rule, the confidence check and Animations. Before today's session
  // goes live they can be changed (segmented controls of real radios, the chosen option's line under each, switches); while it is live they are
  // locked (the owner, 9 Dec 2026, reversing D1), and another day's session shows them read only, as drawn: each choice's word in a grey field and
  // each switch's On or Off. A person who may not run the session (events.run) reads them too. Every write is AdminToday's: this draws the
  // controls and hands each change back. The staff-mode sentence is the readiness panel's; here How people are identified carries a marker.
  import { motionEnabled } from '../lib/brand/client-theme.js';
  import { staffNotice } from '../lib/admin/today-view.js';
  import Lines from './ui/Lines.svelte';
  import Icon from './Icon.svelte';
  import MotionSwitch from './MotionSwitch.svelte';

  type Session = { id: string; clientId: string; date?: string; status?: string; participationMode?: string; activityFlow?: string; confidenceCheck?: boolean | null };
  type Client = { id: string; name: string; theme?: unknown };

  let {
    session, client, editable, line, controlsBusy, saveError = '',
    onSetMode, onSetFlow, onSetCheck, onRetry = () => {}, onMotionSaved, onToast,
  }: {
    /** The selected session. */
    session: Session | null;
    /** Its client, for the Animations switch. */
    client: Client | null;
    /** Whether the settings may be changed (lib/admin/today-day.js settingsState: today's session, not live, events.run). */
    editable: boolean;
    /** The card's line under its title. */
    line: string;
    controlsBusy: boolean;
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

  let panel = $state<HTMLElement | null>(null);

  const notice = $derived(staffNotice(session));
  const checkOn = $derived(session?.confidenceCheck === true);
  const motionOn = $derived(client ? motionEnabled(client.theme as never) : false);
  /** The two segmented groups, in the design's order: each two real radios, and the chosen option's line under it. */
  const groups = $derived([
    {
      id: 'mode', label: 'How people are identified', name: 'identification',
      value: session?.participationMode === 'client-visit' ? 'client-visit' : 'staff',
      set: (id: string) => onSetMode(id as 'client-visit' | 'staff'),
      choices: [
        { id: 'client-visit', title: 'Personal QR code', hint: 'Each guest scans their own code.' },
        { id: 'staff', title: 'Staff sign-in', hint: 'With Staff sign-in, each guest needs their own account.' },
      ],
    },
    {
      id: 'flow', label: 'Activity order', name: 'flow', value: session?.activityFlow ?? 'sequential', set: onSetFlow,
      choices: [
        { id: 'sequential', title: 'In order', hint: 'Each activity unlocks when the one before it is finished.' },
        { id: 'open', title: 'Any order', hint: 'Guests can open any activity from the start.' },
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
  <h3 id="controls-heading">Session settings</h3>
  {#if session}<p class="muted card-sub" data-testid="settings-line">{line}</p>{/if}
</div>

{#if !session}
  <p class="muted">Pick a session in the day's schedule.</p>
{:else if !editable}
  <div class="settings__grid" data-testid="controls-summary" data-locked="true">
    {#each groups as group (group.id)}
      <div class="field" data-group={group.id}>
        <span class="field__label">{group.label}{#if group.id === 'mode' && notice}<span
            class="settings__mark" data-testid="staff-mode-marker" role="img" aria-label="Decision needed: Staff mode"><Icon name="alert-triangle" size={16} /></span>{/if}</span>
        <span class="settings__value">{group.choices.find((choice) => choice.id === group.value)?.title}</span>
        <p class="muted small hint" data-testid="{group.id}-meaning">{group.choices.find((choice) => choice.id === group.value)?.hint}</p>
      </div>
    {/each}
    <hr class="settings__rule" />
    <div class="adm-switch-row" data-group="check">
      <div><strong>Confidence check</strong><p class="muted small hint">Ask before the first and after the last activity.</p></div>
      <span class="adm-state" data-testid="check-state">{checkOn ? 'On' : 'Off'}</span>
    </div>
    {#if client}
      <div class="adm-switch-row" data-group="motion">
        <div><strong>Animations</strong><p class="muted small hint">Screen changes and confetti on participants' devices.</p></div>
        <span class="adm-state" data-testid="motion-state">{motionOn ? 'On' : 'Off'}</span>
      </div>
    {/if}
  </div>
{:else}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <div id="today-settings" class="settings__grid" role="group" aria-labelledby="controls-heading" bind:this={panel} onkeydown={onSegKey}>
    {#each groups as group (group.id)}
      <fieldset class="field" data-group={group.id} disabled={controlsBusy}>
        <legend class="field__label">{group.label}{#if group.id === 'mode' && notice}<span
            class="settings__mark" data-testid="staff-mode-marker" role="img" aria-label="Decision needed: Staff mode"><Icon name="alert-triangle" size={16} /></span>{/if}</legend>
        <div class="seg">
          {#each group.choices as choice (choice.id)}
            <label class="seg__option"><input type="radio" name={group.name} checked={group.value === choice.id} data-saved={group.value === choice.id} onchange={() => choose(() => group.set(choice.id))} />{choice.title}</label>
          {/each}
        </div>
        <p class="muted small hint" data-testid="{group.id}-meaning">{group.choices.find((choice) => choice.id === group.value)?.hint}</p>
      </fieldset>
    {/each}
    <hr class="settings__rule" />
    <div class="adm-switch-row" data-group="check">
      <div><strong id="today-check-name">Confidence check</strong><p class="muted small hint" data-testid="check-meaning"><Lines lines={['Ask before the first and after the last activity.', 'Needs a confidence question in Activities.']} /></p></div>
      <button
        class="adm-switch" type="button" role="switch" aria-checked={checkOn} aria-labelledby="today-check-name" data-testid="check-switch"
        disabled={controlsBusy} onclick={() => onSetCheck(!checkOn)}
      >{checkOn ? 'On' : 'Off'}</button>
    </div>
    {#if client}<MotionSwitch {client} row onSaved={onMotionSaved} {onToast} />{/if}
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

<style>
  h3 {
    margin: 0;
    font-size: var(--adm-fs-h2);
    line-height: 1.75rem;
    font-weight: var(--fw-bold);
  }

  .settings__head {
    display: grid;
    gap: var(--adm-s1);
  }

  .settings__head p {
    margin: var(--adm-s1) 0 0;
  }

  /* Prompt 46: the staff-mode marker beside How people are identified (its sentence is in the readiness card's Decision needed box). */
  .settings__mark {
    display: inline-flex;
    margin-left: var(--adm-s1);
    vertical-align: -2px;
    color: var(--adm-warn-ink);
  }

  /* Two columns (design pages 3, 4, 8): the two choices, a rule, then the two switches. One column on a narrow card. */
  .settings__grid {
    display: grid;
    gap: var(--adm-s4) var(--adm-s5);
  }

  @media (min-width: 720px) {
    .settings__grid {
      grid-template-columns: 1fr 1fr;
    }
  }

  .settings__rule {
    grid-column: 1 / -1;
    height: 0;
    margin: 0;
    border: 0;
    border-top: 1px solid var(--adm-line);
  }

  /* A choice read, not changed: its word in the disabled field's grey. */
  .settings__value {
    display: flex;
    align-items: center;
    min-height: 32px;
    padding: 0 var(--adm-s3);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-disabled-bg);
    color: var(--adm-disabled-text);
    font-weight: var(--fw-semibold);
  }

  fieldset,
  .settings__grid > .field {
    display: grid;
    gap: var(--adm-s2);
    align-content: start;
    min-width: 0;
  }

  .field__label {
    padding: 0;
    font-size: var(--adm-fs-body);
    font-weight: var(--fw-semibold);
  }

  /* A segmented control (v2 design page 4): equal segments, 34 px high inside a 4 px edge, each a real radio under its label. The chosen one is
     a primary pill with white, bold words. */
  .seg {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: var(--adm-s1);
    padding: var(--adm-s1);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface);
  }

  .seg__option {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: var(--adm-segment-h);
    padding: 0 var(--adm-s2);
    border-radius: var(--adm-radius-bar);
    background: var(--adm-surface);
    font-weight: var(--fw-semibold);
    color: var(--adm-ink);
    text-align: center;
    cursor: pointer;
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

  .settings__grid .hint,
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
    min-height: var(--adm-control-h);
    padding: 0 var(--adm-s2);
    border: 0;
    background: none;
    color: var(--adm-primary);
    font: inherit;
    font-weight: var(--fw-semibold);
    cursor: pointer;
  }
</style>
