<script lang="ts">
  // The closed face of the admin's own fields (Prompt 58; design pages 13 to 20, 39, 62, 66, 75, 76 and 88): a white button with a 1 px line
  // and 8 px corners, 36 px high in a toolbar, 40 px in People's filter card and 44 px in a panel; its words at the left (the secondary ink
  // while they are a placeholder), a mark at the right (the chevron of a Select, the calendar of a DatePicker) and, where the design
  // draws one, an icon before the words. Select.svelte and DatePicker.svelte give it its role, its name and its keys; it only draws.
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { type IconName } from '../Icon.svelte';

  let { el = $bindable(), size = 44, wide = true, invalid = false, empty = false, icon, mark = 'chevron-down', wordsId = undefined, children, class: extra = '', ...rest }: HTMLButtonAttributes & {
    el?: HTMLButtonElement;
    /** The field's height in px. */
    size?: 36 | 40 | 44;
    /** Fills its column, as a field in a panel does; false is as wide as its words. */
    wide?: boolean;
    invalid?: boolean;
    /** The words are a placeholder. */
    empty?: boolean;
    icon?: IconName;
    mark?: IconName;
    /** An id for the words, where the field's value is read as its description (the DatePicker). */
    wordsId?: string;
    children: Snippet;
  } = $props();
</script>

<button bind:this={el} type="button" class={['fld', `fld--${size}`, extra]} class:fld--wide={wide} class:fld--empty={empty} class:fld--invalid={invalid} {...rest}>
  {#if icon}<span class="fld__icon"><Icon name={icon} size={16} /></span>{/if}
  <span class="fld__words" id={wordsId}>{@render children()}</span>
  <span class="fld__mark"><Icon name={mark} size={16} /></span>
</button>

<style>
  .fld {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    box-sizing: border-box;
    min-width: 0;
    max-width: 100%;
    height: 44px;
    min-height: 0;
    margin: 0;
    padding: 0 12px;
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm, 8px);
    background: var(--adm-surface);
    color: var(--adm-ink);
    font: inherit;
    font-size: 16px;
    font-weight: 400;
    line-height: 1.25;
    text-align: left;
    cursor: pointer;
  }

  .fld--36 { height: var(--adm-control-h, 36px); font-size: 14px; }
  .fld--40 { height: var(--adm-field-h, 40px); font-size: 14px; }
  .fld--wide { display: flex; width: 100%; }

  .fld:hover:not(:disabled) { border-color: var(--adm-line-strong, var(--adm-ink-2)); }
  .fld[aria-expanded='true'] { border-color: var(--adm-primary); }
  .fld--invalid { border-color: var(--adm-danger); }

  .fld:disabled {
    background: var(--adm-disabled-bg);
    color: var(--adm-disabled-text);
    cursor: not-allowed;
  }

  .fld__words {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .fld--empty:not(:disabled) .fld__words { color: var(--adm-ink-2); }

  .fld__icon,
  .fld__mark {
    display: inline-flex;
    flex: none;
    color: var(--adm-ink-2);
  }

  .fld:disabled .fld__icon,
  .fld:disabled .fld__mark { color: inherit; }
</style>
