<script lang="ts">
  import { onMount } from 'svelte';
  import { PillButton } from '../components/index.js';
  import { APP_NAME } from '../lib/common/app-name.js';
  import { focusHeading } from '../lib/common/focus.js';
  import { motion } from '../lib/motion/motion.js';
  import { notLiveWords } from '../lib/participant/session-link.js';

  // Shown instead of every participant screen while the page has no live session to show: nothing has been
  // started, the client was archived, the session is over, or (Prompt 72) several sessions are live and the
  // plain link cannot tell whose guest this is. It names no client and wears the default look; its words
  // are lib/participant/session-link.js's. The page keeps checking by itself (a Reopen brings the activities back); the
  // button is for the impatient. The same screen, with the words of an ended session, is what a page that was
  // already open shows on Welcome and the hub when the facilitator presses End session.
  let { reason = null, oncheck, announce = true }: {
    /** Why nothing is shown (experience.reason). An ended session and several live sessions have their own words. */
    reason?: string | null;
    oncheck: () => void;
    /** Move focus to the heading when the screen appears. Off only where it is shown as a sample (the styleguide). */
    announce?: boolean;
  } = $props();

  const words = $derived(notLiveWords(reason));
  let heading = $state<HTMLElement>();
  onMount(() => { if (announce) focusHeading(heading); });
</script>

<svelte:head><title>{APP_NAME}</title></svelte:head>

<section class="pms-notlive" use:motion={{ role: 'card' }}>
  <h1 bind:this={heading} tabindex="-1">{words.title}</h1>
  <p class="pms-notlive-line">{words.line}</p>
  {#if words.check}
    <div class="pms-notlive-action">
      <PillButton variant="secondary" size="md" onclick={oncheck}>Check again</PillButton>
    </div>
  {/if}
</section>

<style>
  .pms-notlive {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: clamp(1rem, 3dvh, 1.75rem);
    text-align: center;
  }

  h1 {
    margin: 0;
    font: normal var(--fw-bold) var(--fs-greeting) / 1.2 var(--font-sans);
    overflow-wrap: anywhere;
  }

  .pms-notlive-line {
    margin: 0;
    font: var(--fw-light) var(--fs-description) / 1.45 var(--font-sans);
  }

  .pms-notlive-action {
    margin-top: clamp(0.5rem, 2dvh, 1.5rem);
  }
</style>
