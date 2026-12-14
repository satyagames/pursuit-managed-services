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
  .live__figures {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: calc(1rem * var(--chart-scale, 1));
    flex: 0 0 auto;
    margin: 0;
    padding: calc(0.25rem * var(--chart-scale, 1)) calc(1.25rem * var(--chart-scale, 1));
    color: var(--wall-ink);
    background: var(--wall-band);
    border-radius: 12px;
    font-size: calc(0.75rem * var(--chart-scale, 1));
    font-weight: 600;
    line-height: 1.15;
  }

  .live__figure {
    min-width: 0;
  }

  .live__figure strong {
    display: block;
    color: var(--wall-figure);
    font-size: calc(1.2rem * var(--chart-scale, 1));
    font-variant-numeric: tabular-nums;
    font-weight: 700;
    line-height: 1.05;
  }

  /* (A phone or a small tablet as the wall: the card alone, as before.) */
  @media (max-width: 1099px) {
    .live__figures { display: none; }
  }
</style>
