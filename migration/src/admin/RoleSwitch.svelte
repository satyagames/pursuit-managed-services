<script lang="ts">
  // An on/off switch for a role for all clients (Prompt 33, People): role="switch" with aria-checked, its name says the role and the state
  // ("Super admin for all clients: on"), and the state is a word beside the track too. A switch a guard holds is disabled with the guard's
  // reason beside it, never hidden. Prompt 56 (design page 65): the track alone is drawn, 44 by 24; On and Off are still in the button, for a
  // reader and a test, and the thumb's place says it to the eye as well as the colour.
  // (A held switch keeps its reason beside it, never out of sight.) Flipping it only asks the caller (`onflip`); the caller grants, or confirms and removes, as the buttons did.
  let { role, label = '', on, disabled = false, reason = '', busy = false, onflip }: {
    role: string;
    /** The switch's name when it is not a role for all clients ("Admin can add people"). */
    label?: string;
    on: boolean;
    disabled?: boolean;
    /** Why it is disabled, in the guard's own words. */
    reason?: string;
    busy?: boolean;
    onflip: (next: boolean) => void;
  } = $props();

  const uid = $props.id();
</script>

<div class="role-switch">
  <button class="role-switch__button" type="button" role="switch" aria-checked={on} aria-label="{label || `${role} for all clients`}: {on ? 'on' : 'off'}"
    aria-describedby={disabled && reason ? `${uid}-why` : undefined} aria-busy={busy} disabled={disabled || busy} data-testid="role-switch" data-role={role}
    onclick={() => onflip(!on)}>
    <span class="role-switch__track" aria-hidden="true"><span class="role-switch__thumb"></span></span>
    <span class="role-switch__word sr-only" aria-hidden="true">{on ? 'On' : 'Off'}</span>
  </button>
  {#if disabled && reason}<span id="{uid}-why" class="muted role-switch__why" data-testid="role-switch-reason">{reason}</span>{/if}
</div>

<style>
  .role-switch {
    display: grid;
    flex: none;
    justify-items: end;
    gap: 4px;
    text-align: end;
  }

  .role-switch__button {
    display: inline-flex;
    align-items: center;
    min-height: 32px;
    padding: 4px;
    border: 0;
    border-radius: 999px;
    background: transparent;
    cursor: pointer;
  }

  .role-switch__button:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .role-switch__button:focus-visible {
    outline: 2px solid var(--focus);
    outline-offset: 2px;
  }

  .role-switch__track {
    position: relative;
    width: 44px;
    height: 24px;
    border: 2px solid var(--adm-line-strong);
    border-radius: 999px;
    background: var(--adm-line-strong);
  }

  .role-switch__thumb {
    position: absolute;
    inset-block-start: 2px;
    inset-inline-start: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--adm-surface);
    transition: transform var(--motion-duration-quick) var(--motion-ease-standard);
  }

  [aria-checked='true'] .role-switch__track {
    border-color: var(--adm-primary);
    background: var(--adm-primary);
  }

  [aria-checked='true'] .role-switch__thumb {
    transform: translateX(20px);
  }

  .role-switch__why {
    max-width: 18rem;
    font-size: 0.8125rem;
  }

  @media (prefers-reduced-motion: reduce) {
    .role-switch__thumb {
      transition: none;
    }
  }

  @media (forced-colors: active) {
    .role-switch__track {
      border-color: ButtonText;
      background: Canvas;
    }

    .role-switch__thumb {
      background: ButtonText;
    }

    [aria-checked='true'] .role-switch__track {
      background: Highlight;
      border-color: Highlight;
    }

    [aria-checked='true'] .role-switch__thumb {
      background: HighlightText;
    }
  }
</style>
