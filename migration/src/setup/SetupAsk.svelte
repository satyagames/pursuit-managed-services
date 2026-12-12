<script lang="ts">
  // Setup's question, drawn (Prompt 56, Phase 6): the page's own dialog for what lib/setup/ask.svelte.ts asks, with what will happen in words
  // and the action's own word on its confirm button. Cancel and Escape answer no. One of these is in the page (SetupApp.svelte).
  import ConfirmDialog from '../admin/ui/ConfirmDialog.svelte';
  import { answer, asking } from '../lib/setup/ask.svelte.js';
</script>

{#if asking.now}
  <ConfirmDialog title={asking.now.title} lead={asking.now.lead} confirmLabel={asking.now.confirm} onConfirm={() => answer(true)} onCancel={() => answer(false)} />
{/if}
