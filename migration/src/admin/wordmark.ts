// The Deloitte wordmark the app already carries, as the shapes of its component, for the leader report's pages (moved out of ReportExports.svelte,
// Prompt 75: the Download dialog and the email step both hand it to lib/exports/session-files.ts, which may not reach preview/). Drawn black on the
// white page; the dot stays green.
import { mount, unmount } from 'svelte';
import { DeloitteWordmark } from '../preview/index.js';
import type { Wordmark } from '../lib/exports/leader-report-pdf.js';

export function wordmark(): Wordmark | null {
  const host = document.createElement('div');
  const component = mount(DeloitteWordmark, { target: host });
  try {
    const svg = host.querySelector('svg');
    if (!svg) return null;
    return {
      viewBox: (svg.getAttribute('viewBox') ?? '').split(/\s+/).map(Number),
      shapes: [...svg.querySelectorAll('path, rect')].map((shape) => (shape.tagName.toLowerCase() === 'path'
        /* data colour: an SVG shape with no fill is black by the SVG rule, and the PDF is given that literal */
        ? { fill: shape.getAttribute('fill') ?? '#000000', d: shape.getAttribute('d') ?? '' }
        : { fill: shape.getAttribute('fill') ?? '#000000', rect: ['x', 'y', 'width', 'height'].map((name) => Number(shape.getAttribute(name))) })),
    };
  } finally {
    void unmount(component);
  }
}
