<script lang="ts">
  // Add user (Prompt 21, Phase 2; board 4): search the firm's directory (or type a full email), then add the person. Adding gives them no access to
  // any client: they are given access from their own page afterwards. Prompt 56 (design page 72): the shared dialog (admin/ui/Modal.svelte), the
  // chosen person in a card marked Selected, and the note that adding gives no access on the green wash.
  import * as dataService from '../lib/data/dataService.js';
  import { addPerson } from '../lib/access/people-ops.js';
  import { SITE_ACCESS_ADD_USER } from '../lib/access/access-words.js';
  import { errorText } from '../lib/admin/session-notice.js';
  import UserPicker from './UserPicker.svelte';
  import Modal from './ui/Modal.svelte';
  import Icon from './Icon.svelte';

  type Chosen = { email: string; name: string; loginName: string; jobTitle: string; source: 'Directory' | 'Typed' };
  let { access, onDone, onCancel, giving = false }: {
    access: unknown;
    /** (Prompt 38) Opened from Give access: the next step is the person's access, said in the title and the button. */
    giving?: boolean;
    /** The key of the person added, or of the one who was there already. */
    onDone: (key: string, already: boolean) => void;
    onCancel: () => void;
  } = $props();

  let chosen = $state<Chosen | null>(null);
  let busy = $state(false);
  let error = $state('');

  async function add() {
    if (!chosen || busy) return;
    busy = true;
    error = '';
    try {
      const done = await addPerson(dataService, access, chosen);
      onDone(done.key, done.already);
    } catch (cause) {
      error = errorText(cause, 'Could not add this person.');
      busy = false;
    }
  }
</script>

<Modal title={giving ? 'Give access' : 'Add user'} lead="Search the firm directory or enter a full email address." {busy} testid="user-add" onClose={onCancel}>
  {#if chosen}
    <div class="add__chosen" data-testid="user-chosen">
      <div class="add__who">
        <strong>{chosen.name || chosen.email}</strong>
        <span class="muted">{chosen.email}{chosen.jobTitle ? `, ${chosen.jobTitle}` : ''}</span>
        {#if chosen.source === 'Typed'}<span class="muted small">Typed in by hand: this email is not checked against the directory.</span>{/if}
      </div>
      <span class="add__selected"><Icon name="check" size={16} /> Selected</span>
      <button class="add__other" type="button" onclick={() => { chosen = null; error = ''; }} disabled={busy}>Choose someone else</button>
    </div>
  {:else}
    <UserPicker
      onChoose={(person) => { chosen = { email: person.email, name: person.name, loginName: person.loginName, jobTitle: person.jobTitle, source: 'Directory' }; error = ''; }}
      onTyped={(email) => { chosen = { email, name: '', loginName: '', jobTitle: '', source: 'Typed' }; error = ''; }}
      disabled={busy}
      domain={String((access as { person?: { email?: string } } | null)?.person?.email ?? '').split('@')[1] ?? ''}
    />
  {/if}
  <p class="add__note">Adding someone does not give them access. Give them a role separately when they need one.</p>
  <p class="muted small" data-testid="site-access-add">{SITE_ACCESS_ADD_USER}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#snippet actions()}
    <button class="btn" type="button" onclick={onCancel} disabled={busy}>Cancel</button>
    <button class="btn btn--primary" type="button" onclick={() => void add()} disabled={busy || !chosen}>{busy ? 'Adding...' : giving ? 'Next: choose the role' : 'Add user'}</button>
  {/snippet}
</Modal>

<style>
  .add__chosen {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--adm-s2) var(--adm-s3);
    padding: var(--adm-s3) var(--adm-s4);
    border: 1px solid var(--adm-line);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-surface-2);
  }

  .add__who {
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .add__selected {
    display: inline-flex;
    align-items: center;
    gap: var(--adm-s1);
    min-height: 32px;
    padding: 0 var(--adm-s3);
    border: 1px solid var(--adm-primary);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  .add__other {
    grid-column: 1 / -1;
    justify-self: start;
    min-height: 24px;
    padding: 0;
    border: 0;
    background: none;
    color: var(--adm-link);
    font: inherit;
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
    text-decoration: underline;
    cursor: pointer;
  }

  .add__note {
    margin: 0;
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius-sm);
    background: var(--adm-primary-wash);
    color: var(--adm-primary-hover);
    font-size: var(--adm-fs-small);
    font-weight: var(--fw-semibold);
  }

  p {
    margin: 0;
  }
</style>
