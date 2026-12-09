<script lang="ts">
  // A screen's title row (Prompt 44): its icon and title (h2), one line of what the screen is for, and its actions on the right. The markup is
  // the one each screen wrote for itself (`header.panel__head`, the words in its first div); its look is admin.css's `.panel__head`. The
  // heading takes focus when the screen opens (tabindex -1, `heading` bound) where the screen asked for that. `extra` comes under the line of
  // words; `actions` after them (each screen keeps its own wrapper, and its own scoped styles apply to what it passes).
  // Prompt 46: the words are one paragraph, p.page-desc. `lines` (an array of sentences, or a string with a newline) stacks them one per line where
  // the design does (Lines.svelte); `description` is one line of words that wraps softly (styles/admin/text.css).
  // Prompt 52: the v2 design's eyebrow over the title ("Client workspace"), small capitals in the primary, when a screen gives one.
  import type { Snippet } from 'svelte';
  import Icon, { type IconName } from '../Icon.svelte';
  import Lines from './Lines.svelte';

  let { title, eyebrow = '', description = '', lines, icon, id, headClass = '', focusable = false, heading = $bindable(), extra, actions }: {
    title: string; eyebrow?: string; description?: string; lines?: string | readonly string[]; icon?: IconName; id?: string; headClass?: string; focusable?: boolean;
    heading?: HTMLElement; extra?: Snippet; actions?: Snippet;
  } = $props();
</script>

<!-- (The heading's tabindex is -1 or none: focus is given to it, never reached by Tab.) -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<header class="panel__head {headClass}"><div>{#if eyebrow}<p class="page-eyebrow">{eyebrow}</p>{/if}<h2 {id} bind:this={heading} tabindex={focusable ? -1 : undefined}>{#if icon}<Icon name={icon} />{/if}{title}</h2><p class="muted page-desc"><Lines lines={lines ?? [description]} /></p>{@render extra?.()}</div>{@render actions?.()}</header>
