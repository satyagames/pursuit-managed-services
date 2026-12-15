<script lang="ts">
  // The Deloitte brand check (Prompt 62, Phase 4): one chip that says whether a template's look keeps the Deloitte brand rules
  // (lib/brand/deloitte-brand-rules.js): "Matches the Deloitte brand", or "Needs a look: " and the first thing found. A mark and words, never colour
  // alone. Drawn on each card of the Templates tab (the stored look) and in Brand Studio's template mode (the draft as it is now). It informs, and
  // never stops a save. On a client's Brand customization a look outside the palette is "Mixed brand: " (`mixed`), shown as information.
  import Icon from './Icon.svelte';

  let { verdict }: { verdict: { ok: boolean; mixed?: boolean; words: string } } = $props();
</script>

<span class="chip brand-check {verdict.ok ? 'chip--ok' : verdict.mixed ? 'chip--info' : 'chip--warn'}" data-testid="brand-check" data-ok={verdict.ok}><Icon name={verdict.ok ? 'check-circle' : 'info'} size={16} /><span>{verdict.words}</span></span>

<style>
  .brand-check {
    max-width: 100%;
    align-self: flex-start;
    white-space: normal;
    overflow-wrap: anywhere;
  }
</style>
