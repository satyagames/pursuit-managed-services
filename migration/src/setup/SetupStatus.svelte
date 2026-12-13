<script lang="ts">
  // Setup's one status line (Prompt 50): the words of what an action is doing or did, as info, success or error, in a `role="status"` line that a
  // screen reader announces politely. Every card's `setup-status` line is this component, so they look and speak alike.
  // Prompt 56, Phase 6: with words it is a notice of the admin's design, on the wash of its kind with a mark before the words (never colour
  // alone); with none it is an empty line that takes no room.
  import Icon from '../admin/Icon.svelte';

  let { text, kind = 'info', testid, role = 'status' }: {
    text: string;
    kind?: 'info' | 'success' | 'error';
    testid?: string;
    /** 'status' is announced politely; 'alert' at once; 'none' is a line that was there when the card was drawn and is not announced. */
    role?: 'status' | 'alert' | 'none';
  } = $props();
</script>

<p class="setup-status setup-status--{kind}" class:setup-status--shown={Boolean(text)} role={role === 'none' ? undefined : role} aria-live={role === 'status' ? 'polite' : undefined} data-testid={testid}>{#if text}<Icon name={kind === 'success' ? 'check-circle' : kind === 'error' ? 'alert-triangle' : 'info'} size={16} /><span>{text}</span>{/if}</p>
