<script lang="ts" module>
  /** `hint`: the row is a prompt, not an answer ("Select an industry" with the value ''): the closed field writes it in the placeholder's ink. */
  export type SelectOption<T> = { value: T; label: string; disabled?: boolean; hint?: boolean };
</script>

<script lang="ts" generics="T extends string | number | null">
  // The admin's own dropdown (Prompt 58; the design's selects on pages 13 to 20, 39, 62, 66 and 88, and the open list extended from page 45's
  // menu): FieldButton as a combobox that owns a listbox of options. The focus stays on the button and aria-activedescendant names the row
  // the keys are on (the Today picker's pattern). Keys: Down and Up (stepping over a row that is off), Home, End, typing the start of a row's
  // words, Enter or Space to choose, Tab to choose and move on, Escape to close and change nothing (and it never reaches the drawer or
  // dialog around it). A press outside closes it. The list is fixed to the window by floating.ts, so nothing cuts it. `value` binds as a
  // native select's does and `onchange` is called once for each new choice. Its name comes from a <label for>, `label` or `labelledby`.
  import { tick } from 'svelte';
  import { listboxMove, typeAheadIndex } from '../../lib/admin/listbox.js';
  import Icon, { type IconName } from '../Icon.svelte';
  import FieldButton from './FieldButton.svelte';
  import { floating, labelWords } from './floating.js';

  let { id = undefined, value = $bindable(), options, placeholder = '', disabled = false, invalid = false, required = false, label = '', labelledby = undefined,
    describedby = undefined, size = 44, wide = true, icon = undefined, startAt = undefined, testid = undefined, onchange = undefined, class: extra = '' }: {
    id?: string;
    value: T;
    options: readonly SelectOption<T>[];
    /** Shown while no option has the value. */
    placeholder?: string;
    disabled?: boolean;
    invalid?: boolean;
    required?: boolean;
    /** The field's name where no <label for> gives one. */
    label?: string;
    labelledby?: string;
    describedby?: string;
    size?: 36 | 40 | 44;
    wide?: boolean;
    /** An icon before the words (page 39's client field). */
    icon?: IconName;
    /** The row the list opens on while nothing is chosen (the times open at 9:00 AM). */
    startAt?: T;
    testid?: string;
    onchange?: (value: T) => void;
    class?: string;
  } = $props();

  const uid = $props.id();
  const listId = $derived(`${id ?? uid}-list`);
  let button = $state<HTMLButtonElement>();
  let own = $state<HTMLElement>();
  let list = $state<HTMLElement>();
  let open = $state(false);
  let active = $state(-1);
  let named = $state('');
  let typed = '';
  let typedAt = 0;

  const chosen = $derived(options.findIndex((option) => option.value === value));
  const off = $derived(options.map((option) => Boolean(option.disabled)));

  $effect(() => { if (!label && !labelledby) named = labelWords(button, own); });

  /** Brings the active row into the list's view (the list scrolls, never the page). */
  function reveal(centre = false) {
    const row = list?.children[active] as HTMLElement | undefined;
    if (!list || !row) return;
    const top = row.offsetTop - list.clientTop;
    if (centre) list.scrollTop = top - (list.clientHeight - row.offsetHeight) / 2;
    else if (top < list.scrollTop) list.scrollTop = top - 4;
    else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight + 4;
  }

  async function show() {
    if (disabled || open) return;
    const start = chosen >= 0 ? chosen : startAt === undefined ? -1 : options.findIndex((option) => option.value === startAt);
    active = start >= 0 && !off[start] ? start : off.indexOf(false);
    open = true;
    await tick();
    reveal(true);
  }

  function hide() {
    open = false;
    typed = '';
  }

  function choose(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    hide();
    if (option.value !== value) {
      value = option.value;
      onchange?.(option.value);
    }
  }

  function move(to: number | null) {
    if (to === null || to < 0 || off[to]) return;
    active = to;
    void tick().then(() => reveal());
  }

  function type(letter: string) {
    const now = Date.now();
    typed = now - typedAt > 600 ? letter : typed + letter;
    typedAt = now;
    move(typeAheadIndex(options.map((option) => option.label), typed, active));
  }

  async function onKey(event: KeyboardEvent) {
    if (disabled || event.ctrlKey || event.metaKey) return;
    const { key } = event;
    const letter = key.length === 1 && (key !== ' ' || (typed !== '' && Date.now() - typedAt <= 600));
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Home', 'End'].includes(key) || letter) {
        event.preventDefault();
        await show();
        if (key === 'Home' || key === 'End') move(listboxMove(key, active, options.length, off));
        else if (letter) type(key);
      }
      return;
    }
    if (key === 'Escape') { event.preventDefault(); event.stopPropagation(); hide(); }
    else if (key === 'Tab') choose(active);
    else if (letter) { event.preventDefault(); type(key); }
    else if (key === 'Enter' || key === ' ' || (key === 'ArrowUp' && event.altKey)) { event.preventDefault(); choose(active); }
    else if (key === 'PageDown' || key === 'PageUp') {
      event.preventDefault();
      let to = active;
      for (let step = 0; step < 8; step += 1) to = listboxMove(key === 'PageDown' ? 'ArrowDown' : 'ArrowUp', to, options.length, off) ?? to;
      move(to);
    } else {
      const to = listboxMove(key, active, options.length, off);
      if (to !== null) { event.preventDefault(); move(to); }
    }
  }

  function onOutside(event: PointerEvent) {
    if (open && !own?.contains(event.target as Node)) hide();
  }
</script>

<svelte:document onpointerdown={onOutside} />

<span class="sel" bind:this={own}>
  <FieldButton bind:el={button} {id} {size} {wide} {invalid} {icon} {disabled} class={extra} empty={chosen < 0 || Boolean(options[chosen].hint)} role="combobox" aria-haspopup="listbox" aria-expanded={open}
    aria-controls={listId} aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined} aria-label={label || (labelledby ? undefined : named || undefined)}
    aria-labelledby={labelledby} aria-describedby={describedby} aria-invalid={invalid || undefined} aria-required={required || undefined}
    data-value={String(value ?? '')} data-testid={testid}
    onclick={() => (open ? hide() : void show())} onkeydown={onKey} onkeyup={(event) => { if (event.key === ' ') event.preventDefault(); }}
    onblur={hide}>
    {chosen >= 0 ? options[chosen].label : placeholder}
  </FieldButton>
  {#if open}
    <!-- A press on the list keeps the focus on the field (the rows are not focusable), and never reaches a label that wraps the field. -->
    <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
    <div bind:this={list} id={listId} class="sel__list" role="listbox" aria-label={label || named || undefined} aria-labelledby={labelledby} tabindex="-1"
      use:floating={{ anchor: button, match: true }} onmousedown={(event) => event.preventDefault()} onclick={(event) => event.preventDefault()}>
      {#each options as option, index (index)}
        <!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
        <div id={`${listId}-${index}`} class="sel__row" class:is-active={index === active} role="option" aria-selected={index === chosen}
          aria-disabled={option.disabled || undefined} data-value={String(option.value ?? '')}
          onclick={() => choose(index)} onpointermove={() => { if (!option.disabled && active !== index) active = index; }}>
          <span class="sel__words">{option.label}</span>
          {#if index === chosen}<Icon name="check" size={16} />{/if}
        </div>
      {/each}
    </div>
  {/if}
</span>

<style>
  .sel { display: contents; }

  .sel__list {
    position: fixed;
    z-index: 60;
    top: 0;
    left: 0;
    box-sizing: border-box;
    max-width: calc(100vw - 16px);
    max-height: min(320px, var(--pop-room, 320px));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 4px;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm, 8px);
    background: var(--adm-surface);
    box-shadow: var(--adm-shadow-pop);
    color: var(--adm-ink);
    font-size: 14px;
    font-weight: 400;
    line-height: 1.25;
    text-align: left;
  }

  .sel__row {
    display: flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    min-height: 36px;
    padding: 6px 8px;
    border-radius: 6px;
    cursor: pointer;
  }

  .sel__words {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .sel__row.is-active { background: var(--adm-surface-2); }
  .sel__row[aria-selected='true'] { font-weight: 600; color: var(--adm-primary); }
  .sel__row[aria-disabled='true'] { color: var(--adm-disabled-text); cursor: not-allowed; }

  @media (pointer: coarse) {
    .sel__row { min-height: 44px; }
  }
</style>
