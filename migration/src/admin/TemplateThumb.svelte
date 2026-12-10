<script lang="ts" module>
  /** A drawn background as a small picture, painted once for each kind and set of colours. */
  const drawn = new Map<string, string>();
</script>

<script lang="ts">
  // A brand template's card picture (Prompt 54): its background (the picture it stores, or the one drawn in code for a starter look) over the
  // page's three tones, and under it the three tones as a strip. Shown on the Templates tab and in the "Use an industry template" dialog.
  import { artLookOf, draftFromTemplate } from '../lib/brand/brand-studio.js';
  import { artUrl } from '../lib/brand/asset-image.js';

  let { template }: { template: unknown } = $props();

  const look = $derived(draftFromTemplate(template));
  const art = $derived.by(() => { try { return artLookOf(look); } catch { return artLookOf(draftFromTemplate({})); } });
  const tones = $derived(art.tones);
  const picture = $derived.by(() => {
    if (look.assets.background || !art.art) return look.assets.background;
    const key = JSON.stringify(art);
    if (!drawn.has(key)) drawn.set(key, artUrl(art));
    return drawn.get(key)!;
  });
</script>

<span class="thumb" style:background-image={`${picture ? `url("${picture}"), ` : ''}linear-gradient(${tones.join(', ')})`} style:background-position={look.focus ? `${look.focus.x}% ${look.focus.y}%` : undefined}></span>
<span class="tones" aria-hidden="true">{#each tones as tone}<span style:background={tone}></span>{/each}</span>

<style>
  .thumb {
    display: block;
    aspect-ratio: 16 / 9;
    background-size: cover;
    background-position: center;
  }

  .tones {
    display: flex;
    height: 0.5rem;
  }

  .tones span {
    flex: 1;
  }
</style>
