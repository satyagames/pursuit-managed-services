<script lang="ts">
  // Prompt 47 (design pages 1 and 2): one of Today's two fields, Client or Session: a select-only combobox (not a native select) that opens a
  // listbox of grouped options, each with a status chip on its right. The button keeps the focus while the list is open (aria-activedescendant);
  // arrows, Home and End move, typing jumps to an option (type-ahead), Enter or Space chooses, Esc closes, and the focus stays on the field.
  // The keys' rules are lib/admin/today-sessions.js's (listboxMove, typeAheadIndex). What a choice does is AdminToday's.
  import { listboxMove, typeAheadIndex } from '../lib/admin/today-sessions.js';

  type Option = { id: string; label: string; chip?: string; kind?: string };
  let { id, label, value, text, groups, placeholder, disabled = false, onChoose }: {
    id: string;
    label: string;
    value: string;
    /** The field's words for the chosen option ('' shows the placeholder). */
    text: string;
    /** The options, in groups; a group's label is drawn when it has one. */
    groups: { label?: string; options: Option[] }[];
    placeholder: string;
    disabled?: boolean;
    onChoose: (id: string) => void;
  } = $props();

  let open = $state(false);
  let active = $state(-1);
  let typed = '';
  let typedAt = 0;
  let field = $state<HTMLButtonElement>();
  const all = $derived(groups.flatMap((group) => group.options));
  const optionId = (index: number) => `${id}-option-${index}`;

  function show(at = all.findIndex((option) => option.id === value)) {
    open = true;
    field?.focus(); // (Safari does not focus a button that is clicked: the keys must still reach the field)
    typed = ''; // (each opening starts its own type-ahead)
    active = all.length ? Math.max(at, 0) : -1;
  }

  function choose(index: number) {
    open = false;
    field?.focus();
    if (all[index]) onChoose(all[index].id);
  }

  function onKeydown(event: KeyboardEvent) {
    const { key } = event;
    if (key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); open = false; return; }
    if ((key === 'Enter' || key === ' ') && open) { event.preventDefault(); choose(active); return; }
    if (key === 'Tab') { open = false; return; }
    if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(key)) { event.preventDefault(); show(); return; }
    const moved = listboxMove(key, active, all.length);
    if (moved !== null) { event.preventDefault(); if (!open) show(); active = moved; return; }
    if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      typed = Date.now() - typedAt > 700 ? key : typed + key;
      typedAt = Date.now();
      const found = typeAheadIndex(all.map((option) => option.label), typed, active);
      if (found >= 0) { if (!open) show(found); active = found; }
    }
  }

  $effect(() => {
    if (open && active >= 0) document.getElementById(optionId(active))?.scrollIntoView?.({ block: 'nearest' });
  });
</script>

<div class="pick" onfocusout={(event) => { if (!(event.currentTarget as HTMLElement).contains(event.relatedTarget as Node)) open = false; }}>
  <span class="field__label" id="{id}-label">{label}</span>
  <button
    bind:this={field} {id} class="select pick__field" class:pick__field--empty={!text} type="button" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls="{id}-list"
    aria-labelledby="{id}-label {id}" aria-activedescendant={open && active >= 0 ? optionId(active) : undefined} {disabled}
    onclick={() => (open ? (open = false) : show())} onkeydown={onKeydown}
  >{text || placeholder}</button>
  {#if open}
    <div class="pick__list" id="{id}-list" role="listbox" aria-labelledby="{id}-label">
      {#each groups as group, at (at)}
        {@const first = groups.slice(0, at).reduce((sum, earlier) => sum + earlier.options.length, 0)}
        <div role="group" aria-labelledby={group.label ? `${id}-group-${at}` : undefined}>
          {#if group.label}<div class="pick__group" id="{id}-group-{at}" role="presentation">{group.label}</div>{/if}
          {#each group.options as option, index (option.id)}
            <!-- (The keyboard acts on the field, whose active option this is: the option itself is for a pointer.) -->
            <!-- svelte-ignore a11y_click_events_have_key_events -->
            <div id={optionId(first + index)} class="pick__option" class:pick__option--active={first + index === active} role="option" aria-selected={option.id === value}
              tabindex="-1" onmousedown={(event) => event.preventDefault()} onclick={() => choose(first + index)}>
              <span>{option.label}</span>{#if option.chip}<span class="chip pick__chip" data-kind={option.kind}>{option.chip}</span>{/if}
            </div>
          {/each}
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .pick {
    position: relative;
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .pick__field {
    overflow: hidden;
    color: inherit;
    font: inherit;
    text-align: start;
    white-space: nowrap;
    text-overflow: ellipsis;
    cursor: pointer;
  }

  .pick__field--empty {
    color: var(--adm-muted);
  }

  .pick__list {
    position: absolute;
    top: 100%;
    inset-inline: 0;
    z-index: 5;
    max-height: 22rem;
    margin-top: var(--adm-s1);
    padding: var(--adm-s1);
    overflow-y: auto;
    border: 1px solid var(--adm-line);
    border-radius: 0.65rem;
    background: var(--adm-surface);
    box-shadow: var(--adm-shadow-pop);
  }

  .pick__group {
    padding: var(--adm-s2) var(--adm-s3) var(--adm-s1);
    color: var(--adm-muted);
    font-size: var(--adm-fs-label);
    font-weight: var(--fw-semibold);
    text-transform: uppercase;
  }

  .pick__option {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--adm-s2);
    min-height: 44px;
    padding: var(--adm-s1) var(--adm-s3);
    border-radius: 6px;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  .pick__option--active,
  .pick__option:hover {
    background: var(--adm-primary-wash);
    outline: 2px solid var(--adm-ink);
    outline-offset: -2px;
  }

  .pick__option[aria-selected='true'] {
    font-weight: var(--fw-semibold);
  }

  .pick__chip {
    flex: none;
    text-transform: none;
  }
</style>
