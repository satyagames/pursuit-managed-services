// Using an industry template on a client's brand (Prompt 54; the three steps and the review, Prompt 58): the rules of the "Apply an industry template" dialog (admin/UseTemplateDialog.svelte)
// and of the line on Brand customization that says where a look started (admin/BrandStudio.svelte). Plain JS with JSDoc, no DOM and no request
// (scripts/test-template-use.js). What a look brings is lib/brand/brand-studio.js `applyLookFrom`; the sections are lib/admin/templates-list.js.

import { colourWords, draftFromTemplate } from '../brand/brand-studio.js';
import { INDUSTRIES, officialIndustry } from '../schema/industries.js';

/** The industry the dialog opens on: the client's own when it is one of the six, else the first. @param {string | undefined} industry */
export const openingIndustry = (industry) => (INDUSTRIES.includes(officialIndustry(industry)) ? officialIndustry(industry) : INDUSTRIES[0]);

/** Is this the look the client started from? @param {{ id: string }} template @param {{ templateId: string } | null | undefined} source */
export const isCurrent = (template, source) => Boolean(source) && source.templateId === template.id;

/** The words of the button that opens the dialog. @param {unknown} source The draft's note of its template, if it has one. */
export const useButtonLabel = (source) => (source ? 'Change template' : 'Use industry template');

/**
 * The line that says where a client's look started: the template's name and industry as they were when it was used (a template renamed or
 * changed since never changes a client), "customised since" once a colour or picture was changed by hand, and "(template no longer available)"
 * when the templates were read and it is not among them. Empty for a client that used none.
 * @param {{ templateId: string, name: string, industry: string, customised?: boolean } | null | undefined} source
 * @param {{ id: string }[] | null} templates The templates, once read; null before.
 */
export function startedFromWords(source, templates) {
  if (!source) return '';
  const gone = Array.isArray(templates) && !templates.some((template) => template.id === source.templateId);
  return `Started from: ${source.name} (${source.industry})${source.customised ? ', customised since' : ''}${gone ? ' (template no longer available)' : ''}`;
}

/**
 * Does the client keep its own background when this look is used? Yes when the look has none (no picture and no drawn one) and the client has
 * one: the dialog then says so and offers Replace background. @param {{ assets: { background: string | null } }} draft @param {any} template
 */
export function keepsOwnBackground(draft, template) {
  const look = draftFromTemplate(template);
  return !look.assets.background && !look.art && Boolean(draft.assets.background);
}

/** The audit list's line for a look used on a client. @param {{ name: string, industry: string }} template @param {{ name: string }} client */
export const applyAuditWords = (template, client) => `Applied the template "${template.name}" (${template.industry}) to ${client.name}`;

/** The dialog's three steps (Prompt 58, the 11 Dec design, page 38). */
export const APPLY_STEPS = Object.freeze(['Choose industry', 'Choose a look', 'Review & apply']);

/** The step the dialog is on: the first until a look is chosen, the second then, the third on the review. @param {{ chosen: boolean, reviewing: boolean }} state */
export const stepNow = ({ chosen, reviewing }) => (!chosen ? 1 : reviewing ? 3 : 2);

/** Each industry's icon on its card (admin/icons.js). */
export const INDUSTRY_ICON = Object.freeze(Object.fromEntries(INDUSTRIES.map((industry, at) => [industry, ['ind-consumer', 'ind-energy', 'ind-finance', 'ind-public', 'ind-health', 'ind-tech'][at]])));

/**
 * What the review step says will change, one line each for the colours, the logo plate and the background.
 * @param {{ assets: { background: string | null } }} draft The client's look as it is being edited. @param {any} template
 * @param {{ clientName: string, replaceBackground: boolean }} how
 * @returns {{ label: string, words: string }[]}
 */
export function applySummary(draft, template, { clientName, replaceBackground }) {
  const look = draftFromTemplate(template);
  const own = Boolean(draft.assets.background);
  const background = look.assets.background ? `${template.name}'s picture, copied as ${clientName}'s own file when you save`
    : look.art ? `${template.name}'s drawn background, stored as ${clientName}'s own file when you save`
      : !own ? "None: the page's colours" : replaceBackground ? `${clientName}'s background picture is taken off` : `${clientName}'s own background stays`;
  return [
    { label: 'Colours', words: colourWords(look) },
    { label: 'Logo plate', words: look.plate === 'dark' ? 'Dark' : 'Light' },
    { label: 'Background', words: background },
  ];
}
