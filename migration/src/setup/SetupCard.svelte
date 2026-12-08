<script lang="ts">
  // One area of Setup (Prompt 50): a card with its heading, one line of what it is for, then its controls. The heading is where focus goes when the
  // rail or a next step chooses this area (lib/setup/setup-state.svelte.ts goTo(), through focusHeading), and the card comes into view under the bar.
  import { onMount, type Snippet } from 'svelte';
  import { focusHeading } from '../lib/common/focus.js';
  import { GO_EVENT } from '../lib/setup/setup-state.svelte.js';

  let { id, title, lead = '', extra = '', children }: {
    /** The heading's id, kept from the page before the rail (tests name them). */
    id: string;
    title: string;
    /** The one line of what the area is for; a card with words of its own in its body leaves it empty. */
    lead?: string;
    /** Another class for the card (CopyPanel's `copy`, which tests name). */
    extra?: string;
    children?: Snippet;
  } = $props();

  let heading = $state<HTMLElement>();

  onMount(() => {
    const go = (event: Event) => {
      if ((event as CustomEvent<string>).detail !== id || !heading) return;
      heading.scrollIntoView({ block: 'start' });
      focusHeading(heading);
    };
    window.addEventListener(GO_EVENT, go);
    return () => window.removeEventListener(GO_EVENT, go);
  });
</script>

<section class="setup-card {extra}" aria-labelledby={id}>
  <h2 {id} tabindex="-1" bind:this={heading}>{title}</h2>
  {#if lead}<p class="setup-lead">{lead}</p>{/if}
  {@render children?.()}
</section>
