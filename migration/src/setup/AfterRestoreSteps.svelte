<script lang="ts">
  // What a restore cannot do, to do by hand, in order (Prompt 73), on the restore card and on the Overview. (Prompt 77) The site groups' step says how
  // many people wait for site access, once that is read (after a restore that brought People, by the Site groups card, or by the Overview's Refresh),
  // and leads to the card that adds them.
  import { GROUPS_STEP, NEXT_STEPS } from '../lib/setup/restore-card.js';
  import { waitingLine } from '../lib/setup/overview.js';
  import { goTo, page } from '../lib/setup/setup-state.svelte.js';

  let { labelledby }: { labelledby?: string } = $props();
</script>

<ol aria-labelledby={labelledby}>
  {#each NEXT_STEPS as step (step)}
    <li>{step}{#if step === GROUPS_STEP}{#if page.waiting !== null}{' '}<strong data-testid="restore-waiting">{waitingLine(page.waiting)}</strong>{/if}{' '}<a href="#site-groups-heading" onclick={(event) => { event.preventDefault(); goTo('site-groups-heading'); }}>Open Site groups</a>{/if}</li>
  {/each}
</ol>
