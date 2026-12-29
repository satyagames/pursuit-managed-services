// The Live display's state and actions (Prompt 51, Phase D: they were admin/LiveDisplay.svelte's script, moved unchanged). It reads, keeps its timer
// through lib/common/page-watch.ts, runs full screen and the exports; its words and small rules are lib/admin/live-view.js. A factory with its state in
// local runes, handed to the markup as getters (and setters for what the markup binds or sets): see lib/admin/today-state.svelte.ts for why not a class.

import { onMount, tick } from 'svelte';
import * as dataService from '../data/dataService.js';
import { liveSections } from '../exports/resultsExport.js';
import { APP_NAME } from '../common/app-name.js';
import type { SessionResults } from './adminData.js';
import { loadLiveStructure, readLive, type LiveRead, type LiveStructure } from './live-session.js';
import { createPageWatcher, type PageWatcher } from '../common/page-watch.js';
import { adminDelay } from '../common/poll-schedule.js';
import { leadFigures, resultRows } from './admin-results.js';
import { wallAddress } from './live-wall.js';
import {
  LIVE_WORDS, crumbLabelOf, liveBrand, metaLineOf, pagerStep, SEVERAL_LIVE, liveChoice, pickerMessage, presentScaleFor, sectionTitleOf,
  shownIndex, stepFrom, unreadableText as unreadableTextOf,
} from './live-view.js';
import { nextFit, scaleOf } from '../results/present-fit.js';
import { answerCounts, chartsOf } from '../results/results-chart-model.js';
import { wallBrandOf, wallTokens } from '../brand/wall-brand.js';

export type Session = { id: string; clientId: string; date?: string; status?: string };
export type Client = { id: string; name: string };
export type Phase = 'loading' | 'picker' | 'display' | 'missing' | 'error';
/** The wall's look (Prompt 34): Dark, or Light for a bright room. */
export type Look = 'dark' | 'light';

export type LiveProps = {
  /** The session to show; '' is the one that is live now (the picker when none is). */
  sessionId: string;
  /** The page "Open in a new tab" opens: the wall display, with no names (the page is the wall now; the address still says so). */
  wallPage?: boolean;
  /** The signed-in person's access: the Download dialog offers Send by email to whom it is shown (lib/access). */
  access?: any;
  onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  /** A session was picked (the address follows it). */
  onOpen: (sessionId: string) => void;
  onBack: () => void;
};

export function createLive(props: LiveProps) {
  const sessionId = $derived(props.sessionId);
  const wallPage = $derived(props.wallPage ?? false);
  const onOpen = $derived(props.onOpen);
  const onBack = $derived(props.onBack);
  // The facilitator's live results display (it was the participant page's Master screen until Phase 7): a live tally for each
  // question of the session, the number of answers and of iPads, in the client's own colours, and a Full screen view for projecting
  // it. It reads ONE request every 12 s on SharePoint (lib/admin/live-session.ts) and nothing while the tab is hidden. The CSV, PDF and
  // An answer item that cannot be read is left out of the tally and said so at the top (Phase 9b, DI-6), here and in the exports' own message.
  // In full screen it shows ONE question at a time, sized so the whole card is on the screen (a projector has no scroll wheel and the
  // pointer is hidden): Previous and Next, and an Auto-advance switch (the page has them too), and the arrow keys. None of that reads anything.
  //
  // Since Phase 11a each question is a chart of its own kind (admin/charts/, its numbers from lib/results/results-chart-model.js), in Deloitte's colours.
  // Since Prompt 78 the page is the wall alone: one question at a time (full screen or not), its charts made from a model given no names (rule 7),
  // and a graded question's answer marked only when the presenter presses Show answer. The toolbar's Display options and Download are popups
  // (admin/LiveDisplayOptions.svelte, admin/ReportExports.svelte); the wall's colours are lib/brand/wall-brand.js's.
  //

  let phase = $state<Phase>('loading');
  let message = $state(LIVE_WORDS.loading);
  let structure = $state<LiveStructure | null>(null);
  let results = $state<SessionResults | null>(null);
  let updated = $state('');
  let sessions = $state<Session[]>([]);
  let clients = $state<Client[]>([]);
  let presenting = $state(false);
  /** In full screen, after a few seconds with no pointer, key or touch, the way out fades and the pointer hides: a projector shows the results and nothing else. */
  let idle = $state(false);
  let idleTimer: number | undefined;
  let presentScale = $state(1);
  let viewHeight = $state(0);
  /** Full screen shows one question at a time: its id (so a change in the list keeps it) and its place (for when it has gone). */
  let shownId = $state('');
  let shownAt = $state(0);
  let autoAdvance = $state(false);
  /** 1, or less when the card on screen would not fit at the size the window asks for (a very long question): the type shrinks until it does. */
  let fitFactor = $state(1);
  /** The card on screen does not fit even at the smallest type (eight long answers on a phone held upright): it is as tall as it needs and the screen
   *  scrolls as one page, with "More below" while there is more (Phase 11a-2; never a scrolling box inside the card). */
  let spill = $state(false);
  /** The screen is scrolled to its end (only while it spills). */
  let atEnd = $state(true);
  /** The height of the controls at the foot of the screen, which stay in view while it spills: what scrolling into view keeps clear of. */
  let footHeight = $state(0);
  let stage = $state<HTMLElement>();
  let root = $state<HTMLElement>();
  let watcher: PageWatcher | undefined;
  let active = false;
  let nativeFullscreen = false;
  // A logo that cannot be loaded leaves no empty chip behind: the client's name is the heading anyway.
  let failedLogo = $state('');
  /** Prompt 34: the wall's look (dark for a projector, light for a bright room) and the packs' (light prints well). In memory for this visit only. */
  let wallLook = $state<Look>('dark');
  /** Each question's open answer (its names) or chosen word, by question id: a refresh keeps them. In memory only. */
  let selected = $state<Record<string, string | null>>({});
  /** The questions whose answer the presenter has shown on the wall, by question id. In memory only. */
  let revealed = $state<Record<string, boolean>>({});

  const local = !dataService.isSharePointMode();

  // The client's colours as the Master screen has always taken them: the stored theme's when it has one, the older fields otherwise.
  const brand = $derived(liveBrand(structure?.client ?? null, APP_NAME));
  const sections = $derived(results ? liveSections(results) as SessionResults['sections'] : []);
  const questions = $derived(sections.flatMap((section) => section.questions));
  /** "N answers from M iPads": the visits that answered (Phase 11a-2), over the questions on the display. */
  const answered = $derived(answerCounts(questions));
  const count = $derived(questions.length);
  /** The page is the wall (Prompt 78): no participant's name is in it, in full screen or not. */
  const wall = true;
  const chartSections = $derived(results ? chartsOf({ sections }, { names: null }) : []);
  /** The wall's colours in the client's brand, with the contrast guard (lib/brand/wall-brand.js); the note is the first move it made, if any. */
  // (Prompt 79: a client with no colour of its own is drawn in the Deloitte dark green, lib/brand/wall-brand.js's wallBrandOf.)
  const wallColours = $derived(wallTokens(wallBrandOf(structure?.client ?? null), wallLook));
  const contrastNote = $derived(wallColours.adjustments.map((each) => each.reason).join(' '));
  const charts = $derived(new Map(chartSections.flatMap((section) => section.charts.map((chart) => [chart.id, chart]))));
  // Who, if some saved answers could not be read: on the wall, how many and nothing else.
  const unreadableText = $derived(unreadableTextOf(results, wall));
  const at = $derived(shownIndex(questions, shownId, shownAt));
  const current = $derived(questions[at]);
  /** The question on screen, by its id: a refresh hands the page new objects for the same question, and the effects below must not take that for a
   *  new question (Phase 11a-2: each refresh put the type back to full size and, once the screen could scroll, the screen back to its top). */
  const currentId = $derived(current?.id ?? '');
  const currentChart = $derived(current ? charts.get(current.id) ?? null : null);
  const currentTitle = $derived(sectionTitleOf(sections, current?.id));
  // The type, and the steps that make it smaller for a card that does not fit, are lib/results/present-fit.js (Phase 11a-3): never below SMALLEST, and past
  // it the card spills.
  // (Prompt 79: the page is the wall, so its type is the room's too: the same size by the window's width, and the fit only in full screen.)
  const scale = $derived(presenting ? scaleOf(presentScale, fitFactor) : presentScale);

  // ---- Opening ----------------------------------------------------------------------------------------------------

  function apply(read: LiveRead) {
    if (!active) return;
    if (read.gone) {
      results = null;
      structure = null;
      phase = 'missing';
      message = LIVE_WORDS.missing;
      return;
    }
    structure = read.structure;
    results = read.results;
    phase = 'display';
    message = '';
    updated = new Date().toLocaleTimeString();
  }

  async function open() {
    try {
      let id = sessionId;
      // (Prompt 72: one session live opens by itself; several are listed to choose from, as the display is one session's. A role that holds only
      // some places is refused the plain read of live sessions by the data layer's read check, and chooses from the sessions it holds, below.)
      if (!id) {
        const choice = liveChoice(await (dataService.listLiveSessions() as Promise<Session[]>).catch(() => []), dataService.serverNow() as number);
        id = choice.open ?? '';
        if (choice.choose.length) {
          const nextClients = await dataService.listClients() as Client[];
          if (!active) return;
          sessions = choice.choose;
          clients = nextClients;
          phase = 'picker';
          message = SEVERAL_LIVE;
          return;
        }
      }
      if (!id) {
        const [nextSessions, nextClients] = await Promise.all([dataService.listSessions() as Promise<Session[]>, dataService.listClients() as Promise<Client[]>]);
        if (!active) return;
        sessions = nextSessions;
        clients = nextClients;
        phase = 'picker';
        message = pickerMessage(sessions.length);
        return;
      }
      const held = await loadLiveStructure(id);
      if (!active) return;
      if (!held) {
        phase = 'missing';
        message = LIVE_WORDS.missing;
        return;
      }
      structure = held;
      apply(await readLive(held));
      watcher?.start();
    } catch (cause) {
      if (!active) return;
      console.warn('The live display could not load', cause);
      phase = 'error';
      message = LIVE_WORDS.failed;
    }
  }

  async function check() {
    const held = structure;
    if (!held) return;
    try {
      const read = await readLive(held);
      apply(read);
      return { requests: read.requests };
    } catch (cause) {
      if (active && phase === 'display') message = LIVE_WORDS.lost;
      throw cause;
    }
  }

  /** Reads the activities, questions and options again, then the feed (the timer does it every 5 minutes by itself). */
  function refreshStructure() {
    if (structure) structure = { ...structure, readAt: 0 };
    void watcher?.checkNow();
  }

  onMount(() => {
    active = true;
    watcher = createPageWatcher({
      check,
      enabled: () => phase === 'display' && structure !== null,
      local,
      wait: ({ requests, failures, retryAfterMs, local: onLocal }) => adminDelay({ local: onLocal, requests, failures, retryAfterMs }),
    });
    // The browser's own full screen can end without this page asking (Escape): the display follows it.
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange);
    void open();
    return () => {
      active = false;
      watcher?.stop();
      watcher = undefined;
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', onFullscreenChange);
      leave();
    };
  });

  // ---- Full screen ------------------------------------------------------------------------------------------------

  // Full screen is the page's own: the display covers the window, the admin bar and tabs are taken out of reach, and the type is
  // larger (the cards and the chart text both scale with the window). Where the browser offers the Fullscreen API it also takes the
  // whole screen; where it does not (iPad Safari does not for every element) the cover alone is the full screen. Escape, or the
  // button that appears when the pointer moves, leaves it.
  const fullscreenElement = () => document.fullscreenElement ?? (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement ?? null;

  const IDLE_MS = 3000;
  function wake() {
    idle = false;
    window.clearTimeout(idleTimer);
    if (presenting) idleTimer = window.setTimeout(() => { idle = true; }, IDLE_MS);
  }

  const AUTO_ADVANCE_MS = 15_000;

  /** Moves to the previous (-1) or the next (1) question, and round again at either end. */
  function go(step: number) {
    if (count === 0) return;
    const next = stepFrom(at, step, count);
    shownAt = next;
    shownId = questions[next].id;
    fitFactor = 1;
  }

  async function enter() {
    presenting = true;
    shownId = '';
    shownAt = 0;
    autoAdvance = false;
    fitFactor = 1;
    spill = false;
    wake();
    await tick();
    const target = root as (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }) | undefined;
    try {
      if (target?.requestFullscreen) await target.requestFullscreen({ navigationUI: 'hide' });
      else await target?.webkitRequestFullscreen?.();
      nativeFullscreen = fullscreenElement() === target;
    } catch {
      nativeFullscreen = false; // the cover alone is the full screen
    }
  }

  function leave(native = true) {
    presenting = false;
    autoAdvance = false;
    window.clearTimeout(idleTimer);
    idle = false;
    if (native && nativeFullscreen && fullscreenElement()) {
      const doc = document as Document & { webkitExitFullscreen?: () => Promise<void> | void };
      void Promise.resolve(document.exitFullscreen ? document.exitFullscreen() : doc.webkitExitFullscreen?.()).catch(() => {});
    }
    nativeFullscreen = false;
  }

  function onFullscreenChange() {
    // The browser left full screen by itself (Escape, or the person's own gesture): so does the display.
    if (nativeFullscreen && !fullscreenElement()) {
      nativeFullscreen = false;
      presenting = false;
      autoAdvance = false;
      window.clearTimeout(idleTimer);
      idle = false;
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (!presenting) return;
    const step = pagerStep(event);
    if (event.key === 'Escape') leave();
    else if (step !== null) {
      event.preventDefault();
      go(step);
    }
  }

  $effect(() => {
    // While presenting, the admin's bar and tabs are out of reach of the keyboard and of assistive technology.
    const chrome = [...document.querySelectorAll('.shell__bar, .shell__nav')];
    for (const element of chrome) element.toggleAttribute('inert', presenting);
    return () => { for (const element of chrome) element.removeAttribute('inert'); };
  });

  $effect(() => {
    // Larger type for a projector: 1.2 on a laptop, up to 2.4 on a wide screen. The page is the wall too (Prompt 79), so it is measured always.
    const measure = () => {
      presentScale = presentScaleFor(window.innerWidth);
      viewHeight = window.innerHeight;
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  });

  // Auto-advance: the next question every 15 seconds, and round again, in full screen or not (the page is the wall, and a second screen may show it as
  // a plain tab). Entering or leaving full screen turns it off. It waits while the tab is hidden and starts a fresh 15 seconds when
  // the tab is shown, and a move by hand (Previous, Next, a key) starts the 15 seconds again, so the question you went to is not taken away.
  $effect(() => {
    if (!autoAdvance || count < 2) return;
    void at;
    let timer: number | undefined;
    const arm = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== 'hidden') timer = window.setTimeout(() => go(1), AUTO_ADVANCE_MS);
    };
    arm();
    document.addEventListener('visibilitychange', arm);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', arm);
    };
  });

  // The card fits the room it is given (CSS), and this is the guard for a question that cannot: a very long prompt leaves the chart less than its
  // least height, so the type is made smaller, a step at a time, until the card is whole on the screen. A new question or window starts from full size.
  // Past the smallest type the card spills: it is as tall as it needs and the screen scrolls as one page (Phase 11a-2: it used to be cut at its edge).
  $effect(() => {
    void currentId;
    void presentScale;
    void viewHeight;
    fitFactor = 1; // (a write only: reading it here would make this undo each step of the effect below)
    spill = false;
    if (root) root.scrollTop = 0;
  });
  $effect(() => {
    if (!presenting || !stage) return;
    void currentId;
    void presentScale;
    void viewHeight;
    let stale = false;
    let running = false;
    let watch: ResizeObserver | undefined;
    /** Looks at the card after the screen has been drawn for the size it has now, and makes the type a step smaller while it does not fit. */
    async function fitCard() {
      if (running) return;
      running = true;
      try {
        for (let step = 0; step < 12 && !stale; step += 1) {
          await tick();
          const card = stage?.querySelector<HTMLElement>('.result-card');
          if (stale || !card || spill || card.scrollHeight <= card.clientHeight + 1) return;
          const next = nextFit(presentScale, fitFactor);
          if (next === null) {
            spill = true;
            return;
          }
          fitFactor = next;
        }
      } finally {
        running = false;
      }
    }
    void fitCard().then(() => document.fonts?.ready).then(() => (stale ? undefined : fitCard()));
    // What the card shows can change under the same question (its numbers in place of its chart): look again when its contents need more room.
    void tick().then(() => {
      const body = stage?.querySelector('.result-card__body');
      if (stale || !body || typeof ResizeObserver === 'undefined') return;
      watch = new ResizeObserver(() => { if (!stale) void fitCard(); });
      watch.observe(body);
    });
    return () => {
      stale = true;
      watch?.disconnect();
    };
  });

  function noteScroll() {
    if (root) atEnd = root.scrollTop + root.clientHeight >= root.scrollHeight - 2;
  }

  $effect(() => {
    if (!presenting || !spill) {
      atEnd = true;
      return;
    }
    void tick().then(noteScroll);
    window.addEventListener('resize', noteScroll);
    return () => window.removeEventListener('resize', noteScroll);
  });

  // The session files are made by the one dialog (admin/ReportExports.svelte): Download in the toolbar, as Results has it.

  const newTabAddress = $derived(structure ? wallAddress(window.location.href, structure.session.id) : '#');
  /** "48 answers from 6 iPads · updated 11:59:18", or what the page is doing. */
  /** The wall's three figures (Prompt 56): Results' lead figures for this session; counts, no names. */
  const figures = $derived(results ? leadFigures(resultRows(results, undefined, { hide: true }), results.confidenceCheck ?? null) : []);
  const metaLine = $derived(metaLineOf(Boolean(results), answered, updated, message));
  /** The breadcrumb's session: its client and its date (Prompt 34: "Results › Kroger · 2026-09-18 › Live"). */
  const crumbLabel = $derived(crumbLabelOf(Boolean(structure), brand.name, structure?.session.date));

  function select(questionId: string, id: string | null) {
    selected = { ...selected, [questionId]: id };
  }

  function toggleAnswer(questionId: string) {
    revealed = { ...revealed, [questionId]: !revealed[questionId] };
  }

  // What the markup reads (and sets), and the actions it calls.
  return {
    get phase() { return phase; }, get message() { return message; }, get structure() { return structure; }, get results() { return results; },
    get sessions() { return sessions; }, get clients() { return clients; },
    get presenting() { return presenting; }, get idle() { return idle; },
    get autoAdvance() { return autoAdvance; }, set autoAdvance(value) { autoAdvance = value; }, get spill() { return spill; },
    get atEnd() { return atEnd; }, get footHeight() { return footHeight; }, set footHeight(value) { footHeight = value; },
    get stage() { return stage; }, set stage(value) { stage = value; }, get root() { return root; }, set root(value) { root = value; },
    get failedLogo() { return failedLogo; }, set failedLogo(value) { failedLogo = value; },
    get wallLook() { return wallLook; }, set wallLook(value) { wallLook = value; },
    get selected() { return selected; },
    get revealed() { return revealed; }, get brand() { return brand; }, get questions() { return questions; }, get answered() { return answered; },
    get count() { return count; }, get wall() { return wall; }, get chartSections() { return chartSections; },
    get wallTokens() { return wallColours.tokens; }, get contrastNote() { return contrastNote; },
    get unreadableText() { return unreadableText; }, get at() { return at; }, get current() { return current; },
    get currentChart() { return currentChart; }, get currentTitle() { return currentTitle; }, get scale() { return scale; }, refreshStructure,
    wake, go, enter, leave, onKeydown, noteScroll, get newTabAddress() { return newTabAddress; }, get metaLine() { return metaLine; }, get figures() { return figures; },
    get crumbLabel() { return crumbLabel; }, select, toggleAnswer, get wallPage() { return wallPage; }, get onOpen() { return onOpen; },
    get updated() { return updated; },
    get onBack() { return onBack; },
  };
}
