<script lang="ts">
  import { LogoTile, OptionPill, PillButton } from '../components/index.js';
  import type { AnswerState } from '../components/index.js';
  import { arrowKeys } from '../lib/participant/roving.js';
  import { motion } from '../lib/motion/motion.js';
  import { MATRIX_TYPE } from '../lib/participant/aop-answer.js';
  import MatrixRating from './MatrixRating.svelte';
  import RankList from './RankList.svelte';
  import {
    MAX_TEXT_LENGTH, gradedOptionState, isGraded, letterFor, showsLetters, usesTiles,
    type Answer, type GradedState, type Question,
  } from '../lib/participant/pager-logic.js';

  let { question, labelledby, graded, draft, preview = false, showKey = false, onchoose, ontoggle, onrank, onorder = () => {}, onclearrank, ontext, onmatrix = () => {} }: {
    question: Question;
    /** Id of the heading that names the group. */
    labelledby: string;
    /** The feedback state of a graded question. */
    graded: GradedState;
    /** What has been picked or typed so far on an ungraded one. */
    draft: Answer | undefined;
    /** Read-only. */
    preview?: boolean;
    /**
     * With `preview`: mark the right answers. Off unless asked, because `index.html?preview=<clientId>` has no PIN and must never carry
     * the answer key (Phase 9b, SEC-1); only the facilitator's Content preview, behind the admin PIN, asks for it.
     */
    showKey?: boolean;
    onchoose: (optionId: string) => void;
    ontoggle: (optionId: string) => void;
    onrank: (optionId: string) => void;
    /** A ranked question's whole list after a move, top choice first (Prompt 63, pager/RankList.svelte). */
    onorder?: (order: string[]) => void;
    onclearrank: () => void;
    ontext: (value: string) => void;
    /** An Art of the Possible question's ratings changed (Prompt 23). */
    onmatrix?: (answer: string[]) => void;
  } = $props();

  const tiles = $derived(usesTiles(question));
  const letters = $derived(showsLetters(question));
  const isGradedQuestion = $derived(isGraded(question));
  const list = $derived(Array.isArray(draft) ? draft : []);

  function stateOf(optionId: string): AnswerState {
    if (preview) return showKey && question.options.find((option) => option.id === optionId)?.correct === true ? 'correct' : 'default';
    if (isGradedQuestion) return gradedOptionState(question, graded, optionId);
    if (question.type === 'multi-select') return list.includes(optionId) ? 'selected' : 'default';
    return draft === optionId ? 'selected' : 'default';
  }

  // The first tap on a graded question is the only one that counts; once it is answered the
  // options stay put (Retry clears them), so a stray second tap changes nothing.
  const locked = $derived(isGradedQuestion && graded.phase !== 'choosing');

  function tap(optionId: string) {
    if (preview) return;
    if (question.type === 'multi-select') ontoggle(optionId);
    else onchoose(optionId);
  }

  const typed = $derived(typeof draft === 'string' ? draft.length : 0);
  const uid = $props.id();
  /** Each answer's part in the screen's motion: what kind of question, and its place among the answers (lib/motion/motion-plan.js decides the rest). */
  const moveOf = (index: number) => ({ role: 'options' as const, type: question.type, index, count: question.options.length });
</script>

{#if question.type === MATRIX_TYPE}
  <!-- (Prompt 23. In a preview the boxes answer to the hand and nothing is written: its pager keeps no draft and saves nothing.) -->
  <MatrixRating {question} {labelledby} draft={list} onchange={onmatrix} />
{:else if question.type === 'open-text-feedback'}
  <textarea
    class="pms-text"
    rows="6"
    maxlength={MAX_TEXT_LENGTH}
    aria-labelledby={labelledby}
    aria-describedby={preview ? undefined : `${uid}-count`}
    placeholder="Share your thoughts..."
    disabled={preview}
    value={typeof draft === 'string' ? draft : ''}
    oninput={(event) => ontext(event.currentTarget.value)}
    use:motion={{ role: 'options', type: question.type }}
  ></textarea>
  {#if !preview}
    <p class="pms-count-text" id="{uid}-count" class:pms-count-full={typed >= MAX_TEXT_LENGTH}>
      {typed} of {MAX_TEXT_LENGTH} characters{typed >= MAX_TEXT_LENGTH ? '. That is the most an answer can hold.' : ''}
    </p>
  {/if}
{:else if question.type === 'ranked-voting'}
  <!-- (Prompt 63) One ordered list: drag a row by its handle, move it with its buttons or the keys, or tap the options in order. A preview keeps its own order. -->
  {#if !preview}<p class="pms-hint">Tap your choices in order, or drag them: the top one is your first choice.</p>{/if}
  <RankList {question} {labelledby} ranked={list} {preview} {onrank} {onorder} />
  {#if !preview && list.length > 0}
    <div class="pms-clear"><PillButton variant="secondary" size="md" onclick={onclearrank}>Clear ranking</PillButton></div>
  {/if}
{:else}
  {#if question.type === 'multi-select' && !preview}
    <p class="pms-hint">Choose all that apply.</p>
  {/if}
  <div class="pms-options" class:pms-grid={tiles} role="group" aria-labelledby={labelledby} inert={preview} use:arrowKeys>
    {#each question.options as option, index (option.id)}
      {#if tiles}
        <LogoTile
          src={option.imageUrl || undefined}
          alt={option.label}
          label={option.label}
          state={stateOf(option.id)}
          announce={false}
          aria-disabled={locked ? 'true' : undefined}
          motion={moveOf(index)}
          onclick={() => tap(option.id)}
        />
      {:else}
        <OptionPill
          label={option.label}
          letter={letters ? letterFor(index) : undefined}
          state={stateOf(option.id)}
          announce={false}
          aria-disabled={locked ? 'true' : undefined}
          motion={moveOf(index)}
          onclick={() => tap(option.id)}
        />
      {/if}
    {/each}
  </div>
{/if}

<style>
  .pms-options {
    display: grid;
    gap: 0.75rem;
    margin-top: clamp(1rem, 3vw, 1.5rem);
  }

  .pms-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: clamp(0.75rem, 3vw, 1.5rem);
  }

  .pms-hint {
    margin: 0.75rem 0 0;
    color: var(--text);
    font: var(--fw-light) var(--fs-body) / 1.4 var(--font-sans);
  }

  .pms-hint + .pms-options {
    margin-top: 0.75rem;
  }

  .pms-clear {
    margin-top: 1rem;
  }

  .pms-text {
    box-sizing: border-box;
    width: 100%;
    min-height: 9rem;
    margin-top: clamp(1rem, 3vw, 1.5rem);
    padding: 0.85rem 1.1rem;
    color: var(--on-plate);
    font: var(--fw-regular) var(--fs-body) / 1.45 var(--font-sans);
    background: var(--plate);
    border: 1px solid var(--surface-border);
    border-radius: 1.25rem;
    resize: vertical;
  }

  .pms-text::placeholder {
    color: color-mix(in srgb, var(--on-plate) 62%, var(--plate));
  }

  .pms-text:disabled {
    opacity: 0.75;
  }

  .pms-count-text {
    margin: 0.5rem 0 0;
    color: var(--text);
    font: var(--fw-light) var(--fs-small) / 1.4 var(--font-sans);
    text-align: right;
  }

  .pms-count-full {
    font-weight: var(--fw-semibold);
  }
</style>
