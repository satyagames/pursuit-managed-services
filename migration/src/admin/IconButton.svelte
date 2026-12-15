<script lang="ts">
  // A button that is only an icon (Prompt 33, rule 6): its words are its accessible name (`label`, which names what it acts on: "Remove Producer
  // for Kroger from Aedla, Rajeshwar"), and a short tooltip (`tip`) shows them on hover and on focus. The target is 44 px. `danger` paints the
  // icon in the danger red; the icon's own shape says the same, so colour is never the only cue. What it does (a confirmation first, for a
  // removal) is the caller's.
  import Icon, { type IconName } from './Icon.svelte';
  import InfoPopover from './ui/InfoPopover.svelte';

  let { icon, label, tip, danger = false, disabled = false, testid, onclick }: {
    icon: IconName;
    label: string;
    tip: string;
    danger?: boolean;
    disabled?: boolean;
    testid?: string;
    onclick: () => void;
  } = $props();
</script>

<span class="icon-btn info-pop-host">
  <button class="btn btn--icon icon-btn__button" class:icon-btn__button--danger={danger} type="button" aria-label={label} {disabled} data-testid={testid} {onclick}>
    <Icon name={icon} size={24} />
  </button>
  <InfoPopover layer="anchor" aria-hidden="true" lines={[tip]} />
</span>

<style>
  .icon-btn {
    position: relative;
    display: inline-flex;
  }

  .icon-btn__button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: var(--adm-control-h);
    padding: 0;
  }

  .icon-btn__button--danger {
    color: var(--danger);
    border-color: var(--adm-bad-line);
  }
</style>
