<script lang="ts">
  // Setup's rail (Prompt 50): every area of the page, in groups (Overview; Set up), each with a dot and its state in a word (lib/setup/overview.js:
  // never colour alone). On a laptop it stays beside the cards as the page scrolls; on a narrow window it is a plain list at the top. The item of the
  // card in view carries aria-current. Choosing an item brings its card into view and moves focus to the card's heading. On a ready site the Set up
  // group starts folded (its cards stay on the page); it opens by itself when the settings or the lists need attention.
  import { onMount, untrack } from 'svelte';
  import { AREAS, STATUS_WORDS } from '../lib/setup/overview.js';
  import { goTo } from '../lib/setup/setup-state.svelte.js';

  type State = { state: string; word: string };
  let { statuses, openSetup }: { statuses: Record<string, State>; openSetup: boolean } = $props();

  let setupOpen = $state(untrack(() => openSetup));
  // (It only ever opens by itself: a person who folded it again keeps it folded.)
  $effect(() => { if (openSetup) setupOpen = true; });

  const top = AREAS.filter((area) => area.group === 'overview');
  const setupAreas = AREAS.filter((area) => area.group === 'setup');
  let current = $state(AREAS[0].id);
  /** The item last chosen: it stays marked while its card is on screen (a short card at the foot of the page cannot reach the top). */
  let chosen: string | null = null;

  /** The group's state: the worst of its areas'. */
  const groupState = $derived.by(() => {
    const states = setupAreas.map((area) => statuses[area.id]?.state);
    const state = states.includes('attention') ? 'attention' : states.includes('unchecked') ? 'unchecked' : 'ready';
    return { state, word: STATUS_WORDS[state as keyof typeof STATUS_WORDS] };
  });

  function go(event: Event, area: (typeof AREAS)[number]) {
    event.preventDefault();
    goTo(area.target);
    chosen = area.id;
    current = area.id;
  }

  /** The area whose card is at the top of the window: the last whose card starts above a line just under the bar. */
  function follow() {
    const line = 96;
    const picked = chosen ? document.getElementById(AREAS.find((area) => area.id === chosen)?.target ?? '')?.closest('section')?.getBoundingClientRect() : null;
    if (picked && picked.top < window.innerHeight && picked.bottom > line) return;
    chosen = null;
    let found = AREAS[0].id;
    for (const area of AREAS) {
      const card = document.getElementById(area.target)?.closest('section');
      if (card && card.getBoundingClientRect().top <= line) found = area.id;
    }
    current = found;
  }

  onMount(() => {
    let frame = 0;
    const onScroll = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(follow); };
    window.addEventListener('scroll', onScroll, { passive: true });
    follow();
    return () => { window.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); };
  });
</script>

{#snippet item(area: (typeof AREAS)[number])}
  {@const state = statuses[area.id] ?? { state: 'unchecked', word: STATUS_WORDS.unchecked }}
  <li>
    <a class="setup-rail__link" href="#{area.target}" aria-current={current === area.id ? 'location' : undefined} data-area={area.id} onclick={(event) => go(event, area)}>
      <span class="setup-rail__title">{area.title}</span>
      <span class="setup-rail__state"><span class="setup-dot setup-dot--{state.state}" aria-hidden="true"></span>{state.word}</span>
    </a>
  </li>
{/snippet}

<nav class="setup-rail" aria-label="Setup areas" data-testid="setup-rail">
  <ul class="setup-rail__list">
    {#each top as area (area.id)}{@render item(area)}{/each}
  </ul>
  <div role="group" aria-labelledby="rail-setup">
    <button id="rail-setup" class="setup-rail__group" type="button" aria-expanded={setupOpen} aria-controls="rail-setup-list" onclick={() => { setupOpen = !setupOpen; }}>
      <span class="setup-rail__title">Set up</span>
      <span class="setup-rail__state"><span class="setup-dot setup-dot--{groupState.state}" aria-hidden="true"></span>{groupState.word}</span>
    </button>
    <ul id="rail-setup-list" class="setup-rail__list" hidden={!setupOpen}>
      {#each setupAreas as area (area.id)}{@render item(area)}{/each}
    </ul>
  </div>
</nav>
