<script lang="ts">
  // Setup's bar (Prompt 50): the admin page's 64 px black bar, its brand on the left (the Deloitte wordmark and "PMS Setup"), and the links to the
  // other two pages on the right. It holds no action.
  import DeloitteWordmark from '../components/DeloitteWordmark.svelte';
  import { APP_NAME, APP_SHORT_NAME } from '../lib/common/app-name.js';
</script>

<header class="shell__bar setup-bar">
  <div class="shell__brand">
    <div class="shell__wordmark"><DeloitteWordmark /></div>
    <strong class="shell__title" data-testid="setup-title"><span aria-hidden="true">{APP_SHORT_NAME} Setup</span><span class="sr-only">{APP_NAME} Setup</span></strong>
  </div>
  <nav class="setup-bar__links" aria-label="{APP_NAME} pages"><a href="admin.html">Admin</a><a href="index.html">Participant</a></nav>
</header>
