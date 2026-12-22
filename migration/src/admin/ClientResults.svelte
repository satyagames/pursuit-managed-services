<script lang="ts">
  // A client's Session results (Prompt 76, S1 and S2): the last item of the client's workspace. It is Results → Sessions for this client only: the
  // one component, AdminResults.svelte, over its one state (lib/admin/results-state.svelte.ts), given the client as its filter. Nothing of the view
  // is copied here: only Results' one Hide names switch (lib/admin/hide-names.js, decision B), read and turned as ResultsTab.svelte does.
  // AdminClients.svelte draws it only while the item shows, and only for a person lib/admin/workspace.js seesClientResults allows.
  import AdminResults from './AdminResults.svelte';
  import { keepHidden, mayNameFor, switchedHidden } from '../lib/admin/hide-names.js';

  let { client, access = null, onToast, onLiveDisplay, onPlan }: {
    client: { id: string; name: string };
    /** The signed-in person's access (lib/access); null where nobody is signed in (the local server's PIN gives a legacy admin's). */
    access?: any;
    onToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
    onLiveDisplay: (sessionId: string) => void;
    /** Opens the client's Sessions & team, from the empty state; absent when the person's role does not draw it. */
    onPlan?: () => void;
  } = $props();

  const mayName = $derived(mayNameFor(access));
  let switched = $state(switchedHidden());
  const hideNames = $derived(switched || !mayName);
  function setHideNames(on: boolean) {
    switched = on;
    keepHidden(on);
  }
</script>

<AdminResults {access} {onToast} {onLiveDisplay} {hideNames} {mayName} onHideNames={setHideNames} clientId={client.id} clientName={client.name} {onPlan} />
