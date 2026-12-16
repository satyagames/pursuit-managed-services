// The read of one mail outbox row after Send (Prompt 69), shared by the admin page's email panel and Setup's Email sending card: after 3, 6 and 10
// seconds, then every 10, for 3 minutes (lib/access/mail-queue.js nextMailWait), one request each; then, with nothing read, a tick every 30 seconds
// so the panel can offer Send again at 10 minutes. Through the page's one timer rule (lib/common/page-watch.ts): nothing is sent while the tab is not
// shown, and stop() ends it for good (the panel closed). It stops by itself once the row is Sent or Failed, or at 10 minutes.
import { createPageWatcher, type PageWatcher } from '../common/page-watch.js';
import { AGAIN_AFTER_PENDING_MS, WATCH_MS, nextMailWait, readMailStatus } from './mail-queue.js';

type Row = { id: string; status: string; sentAt?: string; error?: string };

export function watchMailRow({ api, row, queuedAt, onRow, onTick }: {
  api: { readLists: (queries: unknown[]) => Promise<unknown[][]> };
  row: Row;
  queuedAt: number;
  /** The row as last read. */
  onRow: (row: Row) => void;
  /** The time of each look, read or not (the panel's clock for its states). */
  onTick: (now: number) => void;
}): () => void {
  let current = row;
  let watcher: PageWatcher | null = null;
  const stop = () => { watcher?.stop(); watcher = null; };
  watcher = createPageWatcher({
    wait: () => nextMailWait(Date.now() - queuedAt) ?? 30_000,
    check: async () => {
      const now = Date.now();
      onTick(now);
      const elapsed = now - queuedAt;
      if (current.status === 'Sent' || current.status === 'Failed' || elapsed >= AGAIN_AFTER_PENDING_MS) { stop(); return { requests: 0 }; }
      if (elapsed >= WATCH_MS) return { requests: 0 };
      const read = await readMailStatus(api, current.id);
      if (read) {
        current = { ...current, ...read };
        onRow(current);
        if (current.status === 'Sent' || current.status === 'Failed') stop();
      }
      return { requests: 1 };
    },
  });
  watcher.start();
  return stop;
}
