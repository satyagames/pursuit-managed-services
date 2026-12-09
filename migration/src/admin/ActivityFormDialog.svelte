<script lang="ts">
  import { onMount } from 'svelte';
  import { MAX_ACTIVITY_TITLE, cleanTitle, titleProblem } from '../lib/admin/admin-content.js';
  import Drawer from './ui/Drawer.svelte';

  // Adding an activity, or renaming one and editing its description (Prompt 52, Phase 5: the v2 design's drawer, pages 24 and 25). The name must
  // read differently from the other activities of the same owner, the session or the client's template (copying skips an activity whose title
  // the owner already has). An edit of a live activity says that participants see it at once.
  let { mode, title = '', description = '', siblings, ignoreId = null, clientName, forSession = true, live = false, busy = false, onSave, onCancel }: {
    mode: 'add' | 'edit';
    title?: string;
    description?: string;
    /** The owner's other activities, for the "already has an activity called" check. */
    siblings: { id: string; title?: string }[];
    ignoreId?: string | null;
    clientName: string;
    /** The activity is (or will be) one session's; false for the client's template. */
    forSession?: boolean;
    /** The activity edited is live. */
    live?: boolean;
    busy?: boolean;
    onSave: (title: string, description: string) => void;
    onCancel: () => void;
  } = $props();

  let name = $state('');
  let about = $state('');
  let submitted = $state(false);
  const problem = $derived(titleProblem(name, siblings, ignoreId));

  onMount(() => {
    name = title;
    about = description;
  });

  function submit(event: SubmitEvent) {
    event.preventDefault();
    submitted = true;
    if (problem || busy) return;
    onSave(cleanTitle(name), about.trim());
  }
</script>

<Drawer eyebrow="{clientName} / Activities" title={mode === 'add' ? 'Add activity' : 'Edit activity'} {busy} testid="activity-drawer" onClose={onCancel}
  lead={mode === 'edit' ? 'Update the name and description for this activity.' : forSession ? 'Create an activity for the selected session.' : 'Create an activity for the client template.'}>
  <form id="activity-form" class="activity-form" onsubmit={submit} novalidate>
    <div class="field">
      <label class="field__label" for="activity-name">Activity name <span class="field__star" aria-hidden="true">*</span><span class="sr-only">(required)</span></label>
      <input id="activity-name" class="input" bind:value={name} maxlength={MAX_ACTIVITY_TITLE} autocomplete="off" placeholder="Enter an activity name" disabled={busy} aria-invalid={submitted && Boolean(problem)} aria-describedby={submitted && problem ? 'activity-name-problem' : undefined} />
      {#if submitted && problem}<span id="activity-name-problem" class="error small" role="alert">{problem}</span>{/if}
    </div>
    <div class="field">
      <label class="field__label" for="activity-description">Description (optional)</label>
      <textarea id="activity-description" class="input" rows="3" bind:value={about} placeholder="Describe what participants will do" disabled={busy}></textarea>
    </div>
    {#if mode === 'add'}
      <div class="activity-form__note"><strong>Next: add questions</strong><span>After creating the activity, open it to add questions. It is not live until you switch it on.</span></div>
    {:else if live}
      <div class="activity-form__note activity-form__note--warn"><strong>Live activity</strong><span>Participants will see saved changes straight away.</span></div>
    {/if}
  </form>
  {#snippet footer()}
    <button class="btn" type="button" onclick={onCancel} disabled={busy}>Cancel</button>
    <button class="btn btn--primary" type="submit" form="activity-form" disabled={busy}>{busy ? 'Saving...' : mode === 'add' ? 'Add activity' : 'Save changes'}</button>
  {/snippet}
</Drawer>

<style>
  .activity-form {
    display: grid;
    gap: var(--adm-s5);
  }

  .activity-form__note {
    display: grid;
    gap: var(--adm-s1);
    padding: var(--adm-s3) var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-surface-2);
  }

  .activity-form__note--warn {
    background: var(--adm-warn-wash);
  }
</style>
