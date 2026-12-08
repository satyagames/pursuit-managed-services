<script lang="ts">
  // Two Manage tools that delete nothing (Prompt 50, Phase B), each through the same safety pattern (setup/DestructiveAction.svelte). Clear the live
  // session: the way out when a session was left live by mistake; the settings item stays and names none, so participants see that no session is live
  // (typed: CLEAR LIVE SESSION). Expire unused guest codes: the codes nobody scanned of the ended sessions are marked used and expired, as Go live and
  // End session do; a preview first, then the run, which Stop ends part way.
  import { liveLine } from '../lib/setup/overview.js';
  import { CLEAR_LIVE_PHRASE } from '../lib/setup/destructive.js';
  import { clearLiveSession, expireCodes, previewExpiry } from '../lib/setup/session-tools.js';
  import { readLiveNames, readSiteSettings } from '../lib/setup/setupData.js';
  import { ensureOwner, page } from '../lib/setup/setup-state.svelte.js';
  import DestructiveAction from './DestructiveAction.svelte';

  let { local, allowed }: { local: boolean; allowed: boolean } = $props();

  const refused = 'Ask a site owner. These tools delete data.';

  async function liveNow() {
    if (!(await ensureOwner(local))) return { count: 0, words: '', refused };
    const { settings } = await readSiteSettings();
    const names = settings ? await readLiveNames(settings) : null;
    const live = Boolean(settings?.activeSessionId);
    return { count: live ? 1 : 0, words: live ? `Live now: ${liveLine(settings, names)}.` : 'No session is live.', refused: '' };
  }

  async function clearNow() {
    await clearLiveSession();
    if (page.settings) page.settings = { ...page.settings, activeSessionId: '', activeClientId: '' };
    page.liveNames = null;
    return { state: 'done' as const, words: 'The live session was cleared. Participants now see that no session is live; the session and its answers are kept.' };
  }

  async function codesNow() {
    if (!(await ensureOwner(local))) return { codes: [], sessions: 0, count: 0, words: '', refused };
    return previewExpiry();
  }
</script>

<section class="setup-subcard" aria-labelledby="live-fixes-heading">
  <h3 id="live-fixes-heading">The live session and guest codes</h3>
  <p class="setup-lead">These change items but delete nothing.</p>

  <h4>Clear the live session</h4>
  <p class="setup-lead">For a session left live by mistake: no session is live afterwards. The session and its answers stay.</p>
  <DestructiveAction
    what="Clear the live session" testid="clear-live" {allowed} previewLabel="Show the live session" label={() => 'Clear the live session'}
    phrase={() => CLEAR_LIVE_PHRASE} preview={liveNow} run={clearNow}
  />

  <h4>Expire unused guest codes</h4>
  <p class="setup-lead">The codes nobody scanned of ended sessions are marked used and expired, as End session does. A printed code of those sessions stops working.</p>
  <DestructiveAction
    what="Expire unused guest codes" testid="expire-codes" {allowed} tone="primary" previewLabel="Count unused codes"
    label={(found) => `Expire ${found.count} guest code${found.count === 1 ? '' : 's'}`} preview={codesNow}
    run={(found, control) => expireCodes(found, control)}
  />
</section>
