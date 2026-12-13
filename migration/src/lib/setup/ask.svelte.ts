// Setup's one question before an action that writes (Prompt 56, Phase 6): `ask()` shows the words on the page's own dialog
// (setup/SetupAsk.svelte, which draws admin/ui/ConfirmDialog.svelte) and resolves true on its confirm button, false on Cancel or Escape.
// It took the place of the browser's own question in seven cards, so each card's code reads as it did: ask, and stop on a no.
// One question at a time; a second asked while one is open answers the first no. The focus goes back to what asked (the button pressed)
// when the dialog closes. Only the Setup page imports it.

export type Question = {
  title: string;
  /** What will happen, in a sentence or two. */
  lead: string;
  /** The confirm button's word. */
  confirm: string;
};

type Asked = Question & { resolve: (yes: boolean) => void; from: Element | null };

export const asking = $state<{ now: Asked | null }>({ now: null });

export function ask(question: Question): Promise<boolean> {
  asking.now?.resolve(false);
  const from = typeof document === 'undefined' ? null : document.activeElement;
  return new Promise((resolve) => { asking.now = { ...question, resolve, from }; });
}

export function answer(yes: boolean) {
  const asked = asking.now;
  asking.now = null;
  asked?.resolve(yes);
  const from = asked?.from;
  if (from instanceof HTMLElement) setTimeout(() => { if (from.isConnected) from.focus(); }, 0);
}
