<script lang="ts">
  // The wall's three figures (Prompt 56, Phase 5; design page 55): Guests, Finished every activity and Confidence shift, on the line of the
  // question's place, at its right. The design draws them as a band of their own across the wall; here they take no room of their own, so
  // the question's card keeps the size the room reads (the wall's type sizes and its fit are pinned by live-display.spec.ts). The figures
  // are Results' own lead figures (lib/admin/admin-results.js's leadFigures): counts and percentages, never a name.
  let { figures }: { figures: { key: string; figure: string; label: string }[] } = $props();
</script>

<span class="live__figures" data-testid="wall-figures">
  {#each figures as each (each.key)}<span class="live__figure" data-wall-figure={each.key}>{each.label} <strong>{each.figure}</strong></span>{/each}
</span>

<style>
  /* (It never makes the line wrap: it takes what room is left and is cut short with an ellipsis before it would.) */
  .live__figures {
    flex: 1 1 0;
    min-width: 0;
    overflow: hidden;
    font-weight: 400;
    letter-spacing: 0;
    text-align: end;
    text-overflow: ellipsis;
    text-transform: none;
    white-space: nowrap;
  }

  .live__figure + .live__figure::before {
    content: '·';
    margin-inline: 0.6em;
  }

  .live__figure strong {
    color: var(--wall-figure, inherit);
    font-variant-numeric: tabular-nums;
    font-weight: 700;
  }

  /* (A phone or a small tablet as the wall: the place alone.) */
  @media (max-width: 1099px) {
    .live__figures { display: none; }
  }
</style>
