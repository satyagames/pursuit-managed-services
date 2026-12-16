<script lang="ts">
  // The admin's own time field (Prompt 58; "Select time" on design pages 19 and 20): Select.svelte with a list of times a quarter of an hour
  // apart, written "9:30 AM" (lib/admin/field-times.js); the value is HH:MM, as a native time field's is. `after` keeps only the times later
  // than it (an end after its start); `none` adds a first row for no time at all ("No end time"); a stored time that is not on a quarter hour
  // keeps a row of its own, so opening a panel never changes it. With nothing chosen the list opens at 9:00 AM. (Prompt 68) `notBefore` keeps only
  // the times from it on, as `after` does (a start time on today, from the current quarter hour).
  import type { ComponentProps } from 'svelte';
  import { timeOptions } from '../../lib/admin/field-times.js';
  import Select from './Select.svelte';

  let { value = $bindable(''), after = '', notBefore = '', step = 15, none = '', placeholder = 'Select time', startAt = '09:00', ...rest }: Omit<ComponentProps<typeof Select<string>>, 'options' | 'value' | 'startAt'> & {
    value: string;
    /** HH:MM: only later times are offered. */
    after?: string;
    /** HH:MM: only this time and later ones are offered. */
    notBefore?: string;
    /** Minutes between rows. */
    step?: number;
    /** The words of a first row that means no time (its value is ''). */
    none?: string;
    startAt?: string;
  } = $props();

  const times = $derived(timeOptions({ step, after, notBefore, value }));
  const options = $derived(none ? [{ value: '', label: none }, ...times] : times);
  /** The first time at or after `startAt` (an end's list may begin later than 9:00 AM). */
  const start = $derived(times.find((time) => time.value >= startAt)?.value);
</script>

<Select bind:value {options} {placeholder} startAt={start} {...rest} />
