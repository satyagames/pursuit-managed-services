<script lang="ts">
  // Setup's one status line (Prompt 50): the words of what an action is doing or did, as info, success or error, in a `role="status"` line that a
  // screen reader announces politely. Every card's `setup-status` line is this component, so they look and speak alike.
  let { text, kind = 'info', testid }: { text: string; kind?: 'info' | 'success' | 'error'; testid?: string } = $props();
</script>

<p class="setup-status setup-status--{kind}" role="status" aria-live="polite" data-testid={testid}>{text}</p>
