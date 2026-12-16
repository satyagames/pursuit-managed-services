<script lang="ts">
  // The admin's own date field (Prompt 58; "Select date" on design pages 19, 75 and 76; the calendar is extended from the design, which draws
  // none): FieldButton showing the date as the design writes it ("10 Dec 2026") with the calendar mark; it opens a small dialog holding one
  // month as a grid of days, Sunday first. The focus goes to the chosen day (else today). Keys in the grid: the arrows move a day or a week,
  // Home and End to the week's ends, PageUp and PageDown a month (a year with Shift), Enter or Space chooses, Escape closes and changes
  // nothing (and never reaches the drawer or dialog around it). Days outside `min` and `max` are off and the keys stop at them; (Prompt 68) each says why after its name (offWords). The value
  // button is named by its label and described by its date (a button named by a label would otherwise never say its value). The value
  // is yyyy-mm-dd, as a native date field's is; every date is reckoned at noon UTC (lib/admin/field-dates.js), so no time zone moves a day.
  // Prompt 63, Part C: `counts` (by yyyy-mm-dd) puts a small count at the top right of each day of the month that has one (Today passes it; the
  // other fields do not), "9+" above nine; the day's name says it in `countLabel`'s words and the badge itself is not read.
  import { tick, type Snippet } from 'svelte';
  import { WEEKDAYS, clampDay, countBadge, countedDayWords, fieldDay, inRange, offWords, monthGrid, monthOf, monthWords, moveDay, shiftMonth, validDay } from '../../lib/admin/field-dates.js';
  import Icon, { type IconName } from '../Icon.svelte';
  import FieldButton from './FieldButton.svelte';
  import { floating, labelWords } from './floating.js';

  let { id = undefined, value = $bindable(''), min = '', max = '', today = undefined, placeholder = 'Select date', format = fieldDay, clearable = false, disabled = false,
    invalid = false, label = '', describedby = undefined, size = 44, wide = true, icon = undefined, mark = 'calendar', bare = false, testid = undefined, onchange = undefined,
    class: extra = '', children = undefined, counts = undefined, countLabel = undefined }: {
    id?: string;
    /** yyyy-mm-dd, or '' for none. */
    value: string;
    min?: string;
    max?: string;
    /** Today as yyyy-mm-dd; the browser's own day when not given. */
    today?: string;
    placeholder?: string;
    /** How the field writes its date (Today's navigator writes "Thu, 10 Dec"). */
    format?: (iso: string) => string;
    /** The calendar offers Clear (a date that may be left empty). */
    clearable?: boolean;
    disabled?: boolean;
    invalid?: boolean;
    /** The field's name where no <label for> gives one. */
    label?: string;
    describedby?: string;
    size?: 36 | 40 | 44;
    wide?: boolean;
    icon?: IconName;
    mark?: IconName;
    /** The screen draws the button itself (Today's date button): a plain button with `class` and the children, named by `label` as it is. */
    bare?: boolean;
    testid?: string;
    onchange?: (value: string) => void;
    class?: string;
    /** The button's words, where a screen writes its own. */
    children?: Snippet;
    /** How many of something each day holds (Today: its sessions), by yyyy-mm-dd; a day with none is absent. */
    counts?: Record<string, number>;
    /** A count in words for the day's name ("2 sessions"). */
    countLabel?: (count: number) => string;
  } = $props();

  const uid = $props.id();
  const popId = $derived(`${id ?? uid}-calendar`);
  let button = $state<HTMLButtonElement>();
  let own = $state<HTMLElement>();
  let pop = $state<HTMLElement>();
  let open = $state(false);
  /** The day the keys are on, and the month drawn. */
  let cursor = $state('');
  let month = $state('');
  let named = $state('');

  const localToday = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
  const now = $derived(today && validDay(today) ? today : localToday());
  const shown = $derived(validDay(value) ? format(value) : '');
  const weeks = $derived(month ? monthGrid(month) : []);
  const mayBack = $derived(!min || shiftMonth(month, -1) >= monthOf(min));
  const mayOn = $derived(!max || shiftMonth(month, 1) <= monthOf(max));

  /** Something other than its own words names the button, so its date is read as its description. */
  let labelled = $state(false);
  $effect(() => { if (!label) named = labelWords(button, own); labelled = Boolean(label) || (button?.labels?.length ?? 0) > 0; });

  const focusCursor = () => tick().then(() => pop?.querySelector<HTMLElement>(`[data-day="${cursor}"]`)?.focus());

  function show() {
    if (disabled || open) return;
    cursor = clampDay(validDay(value) ? value : now, min, max);
    month = monthOf(cursor);
    open = true;
    void focusCursor();
  }

  function hide(focus = true) {
    open = false;
    if (focus) button?.focus();
  }

  function choose(iso: string) {
    if (iso && !inRange(iso, min, max)) return;
    hide();
    if (iso !== value) {
      value = iso;
      onchange?.(iso);
    }
  }

  /** Another month, from the head's arrows: the same day of it (or its last), kept inside the limits; the focus stays on the arrow. */
  function turn(by: number) {
    if (by < 0 ? !mayBack : !mayOn) return;
    month = shiftMonth(month, by);
    cursor = clampDay(moveDay(cursor, by < 0 ? 'PageUp' : 'PageDown') ?? cursor, min, max);
  }

  function onGridKey(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(cursor); return; }
    const to = moveDay(cursor, event.key, { shift: event.shiftKey });
    if (!to) return;
    event.preventDefault();
    cursor = clampDay(to, min, max);
    month = monthOf(cursor);
    void focusCursor();
  }

  function onKey(event: KeyboardEvent) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); }
  }

  /** The focus went somewhere else on the page (Tab out of the calendar): close, and leave the focus where it went. */
  function onFocusOut(event: FocusEvent) {
    if (open && event.relatedTarget instanceof Node && !own?.contains(event.relatedTarget)) hide(false);
  }

  function onOutside(event: PointerEvent) {
    if (open && !own?.contains(event.target as Node)) hide(false);
  }
</script>

<svelte:document onpointerdown={onOutside} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span class="dp" bind:this={own} onfocusout={onFocusOut}>
  {#if bare}
    <button bind:this={button} {id} type="button" class={extra} {disabled} aria-haspopup="dialog" aria-expanded={open} aria-controls={open ? popId : undefined} aria-label={label || undefined}
      aria-describedby={describedby} data-value={validDay(value) ? value : ''} data-testid={testid} onclick={() => (open ? hide() : show())} onkeydown={(event) => { if (open) onKey(event); }}>
      {@render children?.()}
    </button>
  {:else}
    <FieldButton bind:el={button} {id} {size} {wide} {invalid} {icon} {mark} {disabled} class={extra} empty={!shown} aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? popId : undefined} aria-label={label || named || undefined} aria-describedby={[labelled ? `${popId}-words` : '', describedby ?? ''].join(' ').trim() || undefined}
      wordsId={`${popId}-words`} aria-invalid={invalid || undefined} data-value={validDay(value) ? value : ''} data-testid={testid}
      onclick={() => (open ? hide() : show())} onkeydown={(event) => { if (open) onKey(event); }}>
      {#if children}{@render children()}{:else}{shown || placeholder}{/if}
    </FieldButton>
  {/if}
  {#if open}
    <!-- A press inside never reaches a label that wraps the field. -->
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <div bind:this={pop} id={popId} class="dp__pop" class:dp__pop--counts={Boolean(counts)} role="dialog" aria-label="Choose a date" tabindex="-1" use:floating={{ anchor: button }} onkeydown={onKey}
      onclick={(event) => event.preventDefault()}>
      <div class="dp__head">
        <button type="button" class="dp__turn" aria-label="Previous month" aria-disabled={!mayBack || undefined} onclick={() => turn(-1)}><Icon name="chevron-left" size={16} /></button>
        <div id={`${popId}-month`} class="dp__month" data-month aria-live="polite">{monthWords(month)}</div>
        <button type="button" class="dp__turn" aria-label="Next month" aria-disabled={!mayOn || undefined} onclick={() => turn(1)}><Icon name="chevron-right" size={16} /></button>
      </div>
      <!-- svelte-ignore a11y_interactive_supports_focus -->
      <div class="dp__days" role="grid" aria-labelledby={`${popId}-month`} onkeydown={onGridKey}>
        <div class="dp__week" role="row">
          {#each WEEKDAYS as weekday (weekday.long)}<span class="dp__weekday" role="columnheader" aria-label={weekday.long}>{weekday.short}</span>{/each}
        </div>
        {#each weeks as week (week[0].iso)}
          <div class="dp__week" role="row">
            {#each week as cell (cell.iso)}
              {@const allowed = inRange(cell.iso, min, max)}
              {@const count = cell.inMonth ? counts?.[cell.iso] : undefined}
              <!-- svelte-ignore a11y_click_events_have_key_events -->
              <div class="dp__day" class:is-other={!cell.inMonth} class:is-today={cell.iso === now} role="gridcell" tabindex={cell.iso === cursor ? 0 : -1} data-day={cell.iso}
                aria-label={[countedDayWords(cell.iso, count, countLabel), offWords(cell.iso, min, max)].filter(Boolean).join(', ')} aria-selected={cell.iso === value} aria-disabled={!allowed || undefined} aria-current={cell.iso === now ? 'date' : undefined}
                onclick={() => choose(cell.iso)}><span class="dp__num">{cell.day}</span>{#if countBadge(count)}<span class="dp__count" aria-hidden="true">{countBadge(count)}</span>{/if}</div>
            {/each}
          </div>
        {/each}
      </div>
      <div class="dp__foot">
        <button type="button" class="dp__word" disabled={!inRange(now, min, max)} onclick={() => choose(now)}>Today</button>
        {#if clearable}<button type="button" class="dp__word" onclick={() => choose('')}>Clear</button>{/if}
      </div>
    </div>
  {/if}
</span>

<style>
  .dp { display: contents; }

  .dp__pop {
    --dp-cell: 36px;
    position: fixed;
    z-index: 60;
    top: 0;
    left: 0;
    box-sizing: border-box;
    width: calc(var(--dp-cell) * 7 + 12px + 34px);
    max-width: calc(100vw - 16px);
    max-height: var(--pop-room, none);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px 16px;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm, 8px);
    background: var(--adm-surface);
    box-shadow: var(--adm-shadow-pop);
    color: var(--adm-ink);
    font-size: 14px;
    font-weight: 400;
    line-height: 1.25;
    text-align: left;
    cursor: default;
  }

  .dp__head,
  .dp__foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .dp__month { font-weight: 600; }

  .dp__turn,
  .dp__word {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    height: var(--dp-cell);
    min-height: 0;
    margin: 0;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm, 8px);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    font-weight: 600;
    cursor: pointer;
  }

  .dp__turn { width: var(--dp-cell); padding: 0; }
  .dp__word { padding: 0 12px; border-color: transparent; color: var(--adm-primary); }

  .dp__turn:hover,
  .dp__word:hover:not(:disabled) { background: var(--adm-surface-2); }

  .dp__turn[aria-disabled='true'],
  .dp__word:disabled {
    background: var(--adm-surface);
    color: var(--adm-disabled-text);
    cursor: not-allowed;
    opacity: 0.55;
  }

  .dp__days { margin: 8px 0; }

  .dp__week {
    display: flex;
    gap: 2px;
    margin-top: 2px;
  }

  .dp__weekday,
  .dp__day {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: var(--dp-cell);
    height: var(--dp-cell);
  }

  .dp__weekday {
    height: 28px;
    color: var(--adm-ink-2);
    font-size: 12px;
    font-weight: 600;
  }

  /* (Prompt 63: a calendar with counts takes 40 px days, so the count at the top right clears the day's number.) */
  .dp__pop--counts { --dp-cell: 40px; }

  .dp__day {
    position: relative;
    border-radius: 999px;
    cursor: pointer;
    user-select: none;
  }

  .dp__num { line-height: 1; }

  .dp__count {
    position: absolute;
    top: -4px;
    right: -4px;
    box-sizing: border-box;
    min-width: 16px;
    height: 16px;
    padding: 0 4px;
    border-radius: 999px;
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
    font-size: 11px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
    pointer-events: none;
  }

  .dp__day[aria-selected='true'] .dp__count {
    background: var(--adm-surface);
    color: var(--adm-primary);
  }

  .dp__day.is-other { color: var(--adm-ink-2); }
  .dp__day:hover:not([aria-disabled='true'], [aria-selected='true']) { background: var(--adm-surface-2); }
  .dp__day.is-today { box-shadow: inset 0 0 0 1.5px var(--adm-primary); font-weight: 600; }

  .dp__day[aria-selected='true'] {
    background: var(--adm-primary);
    color: var(--adm-surface);
    font-weight: 600;
  }

  .dp__day[aria-disabled='true'] {
    color: var(--adm-disabled-text);
    cursor: not-allowed;
    opacity: 0.45;
  }

  .dp__day:focus-visible {
    outline: 2px solid var(--focus, var(--adm-primary));
    outline-offset: 2px;
    box-shadow: none;
  }

  .dp__day.is-today:focus-visible { box-shadow: inset 0 0 0 1.5px var(--adm-primary); }

  @media (pointer: coarse) {
    .dp__pop { --dp-cell: 44px; }
  }
</style>
