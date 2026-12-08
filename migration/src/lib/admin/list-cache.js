// What Clients and Content last read, held in this page's memory (Prompt 26): the screen is drawn from it at once and reads behind it, and draws again only if something
// differs. So another person's change shows at the next read, as it always did. Any write this page has sent since makes what is held no longer good (`writes`: the data
// layer's writesSent()). Never in browser storage: nothing outlives the page.

const held = new Map();

/** What was read under `key`, if no write has been sent since; else null. @param {string} key @param {number} writes */
export function heldRead(key, writes) {
  const entry = held.get(key);
  return entry && entry.writes === writes ? entry.rows : null;
}

/** Holds a read. Resolves to whether it differs from what was held (a screen draws again only then). With `keep` false (Prompt 48: no clients) nothing stays held under `key`, and it is to be drawn. @param {string} key @param {unknown} rows @param {number} writes @param {boolean} [keep] */
export function holdRead(key, rows, writes, keep = true) {
  if (!keep) { held.delete(key); return true; }
  const text = JSON.stringify(rows);
  const changed = held.get(key)?.text !== text;
  held.set(key, { rows, text, writes });
  return changed;
}

/**
 * (Prompt 48) Whether Clients reads no clients once more before it believes them (lib/admin/loader-core.js, `again`): for a role that reaches every
 * client, or with no access to go by; not for a role that reaches only some, as it may truly hold none.
 * @param {{ all: boolean } | null} reach
 */
export const readsEmptyAgain = (reach) => !reach || reach.all;

/** (Prompt 48, for the warning) Watches the browser's own list of requests; call the answer to stop, and learn whether a $batch went out meanwhile. */
export function watchForBatch() {
  let sent = false;
  const note = (entries) => { sent ||= entries.some((entry) => entry.name.endsWith('/$batch')); };
  const observer = new PerformanceObserver((list) => note(list.getEntries()));
  observer.observe({ type: 'resource' });
  return () => { note(observer.takeRecords()); observer.disconnect(); return sent; };
}

/** Forgets everything (a test's). */
export const forgetReads = () => held.clear();
