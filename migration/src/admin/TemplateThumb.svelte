<script lang="ts" module>
  /** A drawn background as a small picture, painted once for each kind and set of colours. */
  const drawn = new Map<string, string>();
</script>

<script lang="ts">
  // A brand template's card picture (Prompt 54): its background (the picture it stores, or the one drawn in code for a starter look) over the
  // page's three tones, and under it the three tones as a strip. Shown on the Templates tab and in the "Use an industry template" dialog.
  import { artLookOf, draftFromTemplate } from '../lib/brand/brand-studio.js';
  import { artUrl } from '../lib/brand/asset-image.js';

  let { template, band = false }: { template: unknown; /** (Prompt 58) The wide picture of a card on the Templates tab: no strip of tones under it. */ band?: boolean } = $props();

  const look = $derived(draftFromTemplate(template));
  const art = $derived.by(() => { try { return artLookOf(look); } catch { return artLookOf(draftFromTemplate({})); } });
  const tones = $derived(art.tones);
  const picture = $derived.by(() => {
    if (look.assets.background || !art.art) return look.assets.background;
    const key = JSON.stringify([art, band]);
    // (Prompt 62: painted at the card's own shape, so the drawing is laid out for it: its full circle and its sector's cue both show.)
    if (!drawn.has(key)) drawn.set(key, band ? artUrl(art, 780, 200) : artUrl(art, 640, 360));
    return drawn.get(key)!;
  });
</script>

<span class="thumb" class:thumb--band={band} style:background-image={`${picture ? `url("${picture}"), ` : ''}linear-gradient(${tones.join(', ')})`} style:background-position={look.focus ? `${look.focus.x}% ${look.focus.y}%` : undefined}></span>
{#if !band}<span class="tones" aria-hidden="true">{#each tones as tone}<span style:background={tone}></span>{/each}</span>{/if}

<style>
  .thumb {
    display: block;
    aspect-ratio: 16 / 9;
    background-size: cover;
    background-position: center;
  }

  .thumb--band {
    aspect-ratio: 39 / 10;
  }

  .tones {
    display: flex;
    height: 0.5rem;
  }

  .tones span {
    flex: 1;
  }
</style>
