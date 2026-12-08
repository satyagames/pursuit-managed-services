<script lang="ts">
  // Where every tool that deletes sits on Setup (Prompt 50, Phase B): folded by default (the admin page's Fold), edged in the danger red on its left,
  // headed "Deletes data for good", with the line that there is no undo. What is inside reads nothing until it is used.
  import type { Snippet } from 'svelte';
  import Fold from '../admin/ui/Fold.svelte';
  import { DANGER } from '../lib/setup/destructive.js';

  let { open = $bindable(false), summary = '', testid = 'danger-zone', children }: { open?: boolean; summary?: string; testid?: string; children?: Snippet } = $props();
</script>

<div class="setup-danger">
  <Fold title={DANGER.heading} {summary} bind:open {testid}>
    <p class="setup-danger__line">{DANGER.line}</p>
    {@render children?.()}
  </Fold>
</div>
