// A field's open list or calendar, held to its field (Prompt 58): a Svelte action for the popover's element. The popover is fixed to the
// window, so no drawer, dialog or box that scrolls inside itself can cut it; this measures the field, the popover and the window, asks
// lib/admin/popover-place.js where it goes, and asks again whenever anything scrolls or the window changes size. It also sets
// --pop-room (the room on the popover's side), which the popover's own max-height reads, so a long list scrolls inside itself.
import { placePopover } from '../../lib/admin/popover-place.js';

type Options = { anchor: HTMLElement | undefined; /** The popover is at least as wide as its field. */ match?: boolean };

export function floating(node: HTMLElement, options: Options) {
  let current = options;

  function place() {
    const anchor = current.anchor;
    if (!anchor) return;
    const box = anchor.getBoundingClientRect();
    if (current.match) node.style.minWidth = `${box.width}px`;
    const kept = node.scrollTop;
    node.style.removeProperty('--pop-room');
    const at = placePopover({ anchor: box, size: { width: node.offsetWidth, height: node.offsetHeight }, viewport: { width: document.documentElement.clientWidth, height: window.innerHeight } });
    node.style.setProperty('--pop-room', `${at.maxHeight}px`);
    node.style.top = `${at.top}px`;
    node.style.left = `${at.left}px`;
    node.scrollTop = kept;
  }
  /** The popover's own scrolling moves nothing. */
  const onScroll = (event: Event) => { if (!(event.target instanceof Node && node.contains(event.target))) place(); };

  place();
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', place);
  return {
    update(next: Options) { current = next; place(); },
    destroy() {
      document.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', place);
    },
  };
}

/**
 * The words of a label that wraps a field's button, without the field's own words (the open list is inside the label then, and would
 * otherwise be read as part of the name). '' when no label wraps it: a <label for> beside the field names it as it names a native one.
 */
export function labelWords(button: HTMLButtonElement | undefined, own: HTMLElement | undefined) {
  if (!button) return '';
  const words: string[] = [];
  for (const label of button.labels ?? []) {
    if (!label.contains(button)) continue;
    const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) if (!own?.contains(node)) words.push(node.textContent ?? '');
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}
