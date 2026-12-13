<script lang="ts">
  // Setup's SharePoint self-test card (moved out of SetupApp.svelte by Prompt 50, its words as they were): on a test site, one throwaway answers item
  // made, changed, read back and deleted, and four read-only questions of the site; then the sign-in refusals this page saw (Prompt 19).
  import SetupCard from './SetupCard.svelte';
  import { ask } from '../lib/setup/ask.svelte.js';
  import { runParticipantSelfTest, sessionRefusals, type SelfTestStep } from '../lib/setup/setupData.js';
  import { message, page, record } from '../lib/setup/setup-state.svelte.js';
  import SetupStatus from './SetupStatus.svelte';

  let { blocked, named }: { blocked: boolean; named: Record<string, string> } = $props();

  let steps = $state<SelfTestStep[]>([]);
  let selfTestStatus = $state('');
  /** The sign-in refusals this page saw, shown after the self-test (Prompt 19). */
  let refusals = $state<string[]>([]);
  const kindOf = (text: string) => (/stopped|failed|could not/i.test(text) ? 'error' : /^(complete|passed|done)/i.test(text) ? 'success' : 'info');

  async function selfTest() {
    if (page.busy) return;
    if (!await ask({ title: 'Run the self-test?', lead: `The self-test creates, changes and then deletes one test item in the ${named.responses} list of THIS site. Run it on the test site only.`, confirm: 'Run self-test' })) return;
    page.busy = true;
    steps = [];
    selfTestStatus = 'Running...';
    try {
      const results = await runParticipantSelfTest((step) => { steps = [...steps, step]; });
      const failed = results.filter((step) => !step.pass);
      const requests = results.reduce((sum, step) => sum + step.requests, 0);
      page.selfTest = failed.length === 0 ? 'passed' : 'failed';
      selfTestStatus = failed.length === 0
        ? `Passed: ${results.length} of ${results.length} steps, ${requests} requests.`
        : `Self-test failed: ${failed.map((step) => step.name).join('; ')}.`;
      record('Self-test', selfTestStatus, failed.length === 0 ? 'ok' : 'failed');
    } catch (cause) {
      page.selfTest = 'failed';
      selfTestStatus = `Self-test could not run: ${message(cause)}`;
      record('Self-test', selfTestStatus, 'failed');
    } finally {
      page.busy = false;
      refusals = sessionRefusals();
    }
  }
</script>

<SetupCard id="selftest-heading" title="SharePoint self-test (optional)">
  <p class="setup-lead">
    <strong>Test site only.</strong> Proves that the {named.responses} list behaves the way saving depends on: it creates one test item,
    updates it with a single write, reads it back by TrackId, checks that a second item with the same AppId is refused, lists
    it by session, reads two things in one <code>$batch</code> request (a QR scan relies on that to stay at 8 requests; if it
    fails here the scan still works, at 12), asks the site four read-only questions (whether it accepts a Yes/No filter written three
    ways on <code>{named.qrtokens}.Used</code>, how long a <code>$filter</code> it accepts, which columns it leaves out of a read that
    names none, and which columns it will not return by name; they only report), and deletes everything it&nbsp;made.
  </p>
  <button class="btn" type="button" onclick={() => void selfTest()} disabled={page.busy || blocked}>
    {page.busy && selfTestStatus === 'Running...' ? 'Running...' : 'Run self-test'}
  </button>
  {#if selfTestStatus}<SetupStatus text={selfTestStatus} kind={kindOf(selfTestStatus)} />{/if}
  {#if steps.length > 0}
    <table aria-label="Self-test steps">
      <thead><tr><th scope="col">Step</th><th scope="col">Result</th><th scope="col">Requests</th><th scope="col">Detail</th></tr></thead>
      <tbody>
        {#each steps as step (step.name)}
          <tr><td>{step.name}</td><td>{step.pass ? 'Pass' : 'FAIL'}</td><td>{step.requests}</td><td>{step.detail} ({step.ms} ms)</td></tr>
        {/each}
      </tbody>
    </table>
  {/if}
  {#if refusals.length > 0}
    <p>Sign-in refusals this page saw (the SPRequestGuid is what IT or Microsoft can look up):</p>
    <ul data-testid="session-refusals">{#each refusals as line, index (index)}<li>{line}</li>{/each}</ul>
  {/if}
</SetupCard>
