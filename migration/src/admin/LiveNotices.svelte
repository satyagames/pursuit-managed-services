<script lang="ts">
  // What the Live display says above the wall: a lost connection, and answers that could not be read (Prompt 78: the Names shown switch and the
  // export message went with the page's names and its step cards; the names are never on the wall, and the files say what they made in their dialog).
  let { message, unreadableText }: {
    message: string;
    /** lib/admin/live-view.js unreadableText: how many answers could not be read, on the wall; '' when every answer was read. */
    unreadableText: string;
  } = $props();
</script>

{#if message}<p class="live__status" role="status">{message}</p>{/if}
{#if unreadableText}<p class="notice live__unreadable" role="status" data-testid="unreadable-notice"><strong>{unreadableText}</strong></p>{/if}

<style>
  .live__status {
    margin: 0;
    padding: 0.75rem 1rem;
    color: var(--adm-ink); /* (on the wall, whose words are white) */
    background: var(--adm-card);
    border: 1px solid var(--adm-line);
    border-radius: 0.5rem;
  }

  .live__unreadable {
    margin: 0;
    color: var(--adm-ink);
  }
</style>
