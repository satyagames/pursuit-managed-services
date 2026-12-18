<script lang="ts">
  // Manage tools that delete nothing. Live sessions (Prompt 72, Phase 5: setup/LiveSessionsCard.svelte): where "Clear the live session" was, which
  // emptied the settings item's pointer; a session left live by mistake is now stopped on its own row, one at a time, and the others stay live.
  // Expire unused guest codes (Prompt 50, Phase B), through the safety pattern (setup/DestructiveAction.svelte): the codes nobody scanned of the
  // ended sessions are marked used and expired, as End session does; a preview first, then the run, which Stop ends part way.
  import { expireCodes, previewExpiry } from '../lib/setup/session-tools.js';
  import { ensureOwner } from '../lib/setup/setup-state.svelte.js';
  import DestructiveAction from './DestructiveAction.svelte';
  import LiveSessionsCard from './LiveSessionsCard.svelte';

  let { local, allowed }: { local: boolean; allowed: boolean } = $props();

  const refused = 'Ask a site owner. These tools delete data.';

  async function codesNow() {
    if (!(await ensureOwner(local))) return { codes: [], sessions: 0, count: 0, words: '', refused };
    return previewExpiry();
  }
</script>

<LiveSessionsCard {local} {allowed} />

<section class="setup-subcard" aria-labelledby="live-fixes-heading">
  <h3 id="live-fixes-heading">Guest codes</h3>
  <p class="setup-lead">This changes items but deletes nothing.</p>

  <h4>Expire unused guest codes</h4>
  <p class="setup-lead">The codes nobody scanned of ended sessions are marked used and expired, as End session does. A printed code of those sessions stops working.</p>
  <DestructiveAction
    what="Expire unused guest codes" testid="expire-codes" {allowed} tone="primary" previewLabel="Count unused codes"
    label={(found) => `Expire ${found.count} guest code${found.count === 1 ? '' : 's'}`} preview={codesNow}
    run={(found, control) => expireCodes(found, control)}
  />
</section>
