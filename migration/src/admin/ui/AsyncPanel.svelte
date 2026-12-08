<script lang="ts">
  // The four faces of a screen's read (Prompt 51, Phase C), from its loader (lib/admin/loader.svelte.ts): while nothing is in hand, the skeleton
  // card and its sr-only status line (or the screen's own `skeleton`); an error, its line with role alert (or the screen's own `failed`); rows that
  // are none, the screen's `empty`; else its `content`. It draws only what the screen gives it and the classes the screens already use (adm-card,
  // adm-skeleton, sr-only, error): no element of its own, so each screen's sheet and aria-busy stay where they were.
  import type { Snippet } from 'svelte';

  let { loader, label = '', none = false, skeleton, failed, empty, content }: {
    loader: { loading: boolean; error: string };
    /** The status read aloud while loading ("Loading clients..."). */
    label?: string;
    /** The answer has no rows: `empty` is drawn instead of `content`. */
    none?: boolean;
    skeleton?: Snippet;
    failed?: Snippet<[string]>;
    empty?: Snippet;
    content: Snippet;
  } = $props();
</script>

{#if loader.loading}
  {#if skeleton}{@render skeleton()}{:else}<div class="adm-card adm-skeleton" aria-hidden="true"><span></span><span></span><span></span><span></span></div><p class="sr-only" role="status">{label}</p>{/if}
{:else if loader.error}
  {#if failed}{@render failed(loader.error)}{:else}<p class="error" role="alert">{loader.error}</p>{/if}
{:else if none && empty}{@render empty()}
{:else}{@render content()}{/if}
