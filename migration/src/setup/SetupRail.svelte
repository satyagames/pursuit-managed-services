<script lang="ts">
  // Setup's rail (Prompt 50): every area of the page, in groups (Overview; Set up; Manage, from Phase B), each with a dot and its state in a word (lib/setup/overview.js:
  // never colour alone). On a laptop it stays beside the cards as the page scrolls; on a narrow window it is a plain list at the top. The item of the
  // card in view carries aria-current. Choosing an item brings its card into view and moves focus to the card's heading. On a ready site the Set up
  // group starts folded (its cards stay on the page); it opens by itself when the settings or the lists need attention. Manage starts open.
  import { onMount, untrack } from 'svelte';
  import { AREAS, STATUS_WORDS } from '../lib/setup/overview.js';
  import { goTo } from '../lib/setup/setup-state.svelte.js';

  type State = { state: string; word: string };
  let { statuses, openSetup }: { statuses: Record<string, State>; openSetup: boolean } = $props();

  let open = $state({ setup: untrack(() => openSetup), manage: true });
  // (It only ever opens by itself: a person who folded it again keeps it folded.)
  $effect(() => { if (openSetup) open.setup = true; });

  const top = AREAS.filter((area) => area.group === 'overview');
  const GROUPS = [
    { id: 'setup', title: 'Set up', areas: AREAS.filter((area) => area.group === 'setup') },
    { id: 'manage', title: 'Manage', areas: AREAS.filter((area) => area.group === 'manage') },
  ] as const;
  let current = $state(AREAS[0].id);
  /** The item last chosen: it stays marked while its card is on screen (a short card at the foot of the page cannot reach the top). */
  let chosen: string | null = null;

  /** A group's state: the worst of its areas'. */
  function groupState(areas: readonly (typeof AREAS)[number][]) {
    const states = areas.map((area) => statuses[area.id]?.state);
    const state = states.includes('attention') ? 'attention' : states.includes('unchecked') ? 'unchecked' : states.every((each) => each === 'optional') ? 'optional' : 'ready';
    return { state, word: STATUS_WORDS[state as keyof typeof STATUS_WORDS] };
  }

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
    // (Phase E) At the foot of the page the last cards cannot reach the line: there, the lowest card that starts on screen is the one in view.
    const atFoot = window.scrollY > 0 && window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
    let lowest = -Infinity;
    for (const area of AREAS) {
      const top = document.getElementById(area.target)?.closest('section')?.getBoundingClientRect().top;
      if (top === undefined) continue;
      if (atFoot ? top < window.innerHeight && top > lowest : top <= line) { found = area.id; if (atFoot) lowest = top; }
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
  {#each GROUPS as group (group.id)}
    {@const state = groupState(group.areas)}
    <div role="group" aria-labelledby="rail-{group.id}">
      <button id="rail-{group.id}" class="setup-rail__group" type="button" aria-expanded={open[group.id]} aria-controls="rail-{group.id}-list" onclick={() => { open[group.id] = !open[group.id]; }}>
        <span class="setup-rail__title">{group.title}</span>
        <span class="setup-rail__state"><span class="setup-dot setup-dot--{state.state}" aria-hidden="true"></span>{state.word}</span>
      </button>
      <ul id="rail-{group.id}-list" class="setup-rail__list" hidden={!open[group.id]}>
        {#each group.areas as area (area.id)}{@render item(area)}{/each}
      </ul>
    </div>
  {/each}
</nav>
