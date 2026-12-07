<script lang="ts">
  // Prompt 46: sentences stacked one per line, where the design stacks them, inside a paragraph the screen owns (`<p><Lines lines={...} /></p>`).
  // Each sentence is a span.line (styles/admin/text.css shows it as its own block, which may wrap by itself at a narrow width); a plain space
  // between the spans keeps the text one sentence run for a screen reader and textContent. `lines` is an array, or a string with \n. A line is
  // never joined to the next; this is the only way copy breaks a line by hand (no <br>).
  import { toLines } from '../../lib/admin/text-wrap.js';

  let { lines }: { lines: string | readonly string[] | null | undefined } = $props();
</script>

{#each toLines(lines) as line, index}{#if index > 0}{' '}{/if}<span class="line">{line}</span>{/each}
