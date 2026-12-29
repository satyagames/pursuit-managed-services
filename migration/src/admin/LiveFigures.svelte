<script lang="ts">
  // The wall's three figures (Prompt 56, Phase 5; design page 57): Guests, Finished every activity and Confidence shift. Prompt 60, at the
  // owner's word: a band of their own under the wall's heading, in the band's lighter green (the primary's wash in Light), each figure under
  // its label, sized for the room. The figures are Results' own lead figures (lib/admin/admin-results.js's leadFigures): counts and
  // percentages, never a name. The question's card keeps what is left, and still fits whole (live-display.spec.ts holds both).
  let { figures }: { figures: { key: string; figure: string; label: string }[] } = $props();
</script>

<p class="live__figures" data-testid="wall-figures">
  {#each figures as each (each.key)}<span class="live__figure" data-wall-figure={each.key}>{each.label} <strong>{each.figure}</strong></span>{/each}
</p>

<style>
  /* The band's labels are at least 16 px and its numbers at least 48 px, at every size the wall is drawn (Prompt 79: a room reads them from the back). */
  .live__figures {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: calc(1rem * var(--chart-scale, 1));
    flex: 0 0 auto;
    margin: 0;
    padding: calc(0.6rem * var(--chart-scale, 1)) calc(1.25rem * var(--chart-scale, 1));
    color: var(--wall-ink);
    background: var(--wall-band);
    border-radius: 12px;
    font-size: max(1rem, calc(1rem * var(--chart-scale, 1)));
    font-weight: 600;
    line-height: 1.15;
  }

  .live__figure {
    min-width: 0;
  }

  .live__figure strong {
    display: block;
    color: var(--wall-figure);
    font-size: max(3rem, calc(1.6rem * var(--chart-scale, 1)));
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    line-height: 1.05;
  }

  /* Full screen on a short screen (a 720p projector, a laptop): less of the band around the same figures, for the chart (LiveDisplay.svelte's edge too). */
  @media (max-height: 800px) {
    :global(.live--present) .live__figures { padding-block: calc(0.3rem * var(--chart-scale, 1)); }
  }

  /* (A phone is too narrow for three figures at a room's type: the card alone there, as before.) */
  @media (max-width: 639px) {
    .live__figures { display: none; }
  }
</style>
