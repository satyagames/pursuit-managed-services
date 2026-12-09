<script lang="ts">
  // The v2 design's toast (Prompt 52; design pages 6 and 29): 370 px at the window's bottom right, 40 px in, the primary green with a
  // wash disc holding a tick, the message in 15 px bold white and, when given, one line under it. An error is the danger red with an
  // alert mark, and stays longer (the timing is the page's, AdminApp.svelte). It is a status region, so a screen reader reads it once.
  import Icon from '../Icon.svelte';

  let { message, detail = '', kind = 'info' }: { message: string; detail?: string; kind?: 'info' | 'success' | 'error' } = $props();
</script>

<div class="toast toast--{kind} toast--show" role="status" data-testid="toast">
  <span class="toast__mark" aria-hidden="true"><Icon name={kind === 'error' ? 'alert-octagon' : 'check'} /></span>
  <span class="toast__words">
    <strong class="toast__message">{message}</strong>
    {#if detail}<span class="toast__detail">{detail}</span>{/if}
  </span>
</div>

<style>
  .toast.toast--show {
    position: fixed;
    inset: auto var(--adm-s7) var(--adm-s7) auto;
    z-index: 100;
    display: flex;
    align-items: center;
    gap: var(--adm-s4);
    box-sizing: border-box;
    width: min(370px, calc(100vw - 2 * var(--adm-s4)));
    max-width: none;
    min-height: 80px;
    padding: var(--adm-s4);
    border-radius: var(--adm-radius);
    background: var(--adm-primary);
    color: var(--adm-on-primary);
    box-shadow: var(--adm-shadow-dialog);
    opacity: 1;
    transform: none;
  }

  .toast.toast--error {
    background: var(--adm-danger);
  }

  .toast__mark {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--adm-primary-wash);
    color: var(--adm-primary);
  }

  .toast--error .toast__mark {
    background: var(--adm-danger-wash);
    color: var(--adm-danger);
  }

  .toast__words {
    display: grid;
    gap: var(--adm-s1);
    min-width: 0;
  }

  .toast__message {
    font-size: var(--adm-fs-row);
    line-height: var(--adm-lh-row);
    font-weight: var(--fw-bold);
  }

  .toast__detail {
    font-size: var(--adm-fs-small);
    line-height: var(--adm-lh-small);
  }

  @media (max-width: 599px) {
    .toast.toast--show {
      inset: auto var(--adm-s4) var(--adm-s4) var(--adm-s4);
      width: auto;
    }
  }
</style>
