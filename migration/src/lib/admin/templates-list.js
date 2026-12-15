// The Templates tab's rules (Prompt 54; the overview, the search and an industry's page, Prompt 58): the brand templates as six sections, one for each industry; the place of an option within its
// industry and what a move writes; a copy of one; what stops a save, in words; the record a save writes; and the tab's addresses. Plain JS
// with JSDoc, no DOM and no request (scripts/test-templates-list.js); admin/AdminTemplates.svelte and admin/TemplateEditor.svelte draw it, the
// "Use an industry template" dialog reads its sections, and lib/admin/templates-ops.js does the writing. The six industries are the schema's
// (lib/schema/industries.js): one list of them, used here and by a client's Industry.

import { copyTitle } from '../data/dataService.js';
import { themeOfTemplate } from '../brand/brand-studio.js';
import { INDUSTRIES, RETIRED_INDUSTRY_NAMES, officialIndustry } from '../schema/industries.js';

export { INDUSTRIES };

/** An industry may hold any number of options; past this many its section says a shorter list is easier to choose from. */
export const SOFT_LIMIT = 12;
/** The longest name of a template. */
export const MAX_TEMPLATE_NAME = 80;

const placeOf = (template) => (Number.isFinite(template?.order) ? template.order : 0);
const byPlace = (a, b) => placeOf(a) - placeOf(b) || String(a.name ?? '').localeCompare(String(b.name ?? '')) || String(a.id).localeCompare(String(b.id));
// (Prompt 62: a template stored under a retired spelling of an industry is filed under the name it became.)
const within = (templates, industry) => templates.filter((template) => officialIndustry(template.industry) === industry).sort(byPlace);

/**
 * The sections of the list: the six industries in their order, each with its options in theirs, and a last one, Other, only when a template
 * names an industry that is none of the six (so that it is never lost). `activeOnly` leaves out the ones that are not offered to apply.
 * @param {any[]} templates @param {{ activeOnly?: boolean }} [options]
 * @returns {{ industry: string, options: any[], note: string }[]}
 */
export function sectionsOf(templates, { activeOnly = false } = {}) {
  const shown = activeOnly ? templates.filter((template) => template.status === 'Active') : templates;
  const section = (industry, options) => ({
    industry, options, note: options.length > SOFT_LIMIT ? `${options.length} options. A shorter list is easier to choose from.` : '',
  });
  const other = shown.filter((template) => !INDUSTRIES.includes(officialIndustry(template.industry))).sort(byPlace);
  return [...INDUSTRIES.map((industry) => section(industry, within(shown, industry))), ...(other.length ? [section('Other', other)] : [])];
}

/** The place of a new option: last in its industry. @param {any[]} templates @param {string} industry */
export const nextOrder = (templates, industry) => within(templates, industry).reduce((most, template) => Math.max(most, placeOf(template)), 0) + 1;

/**
 * What Move up (-1) or Move down (1) writes: the industry's options numbered from 1 with the two neighbours swapped, and only the ones whose
 * place changes. None at either end, or for a template that is not there.
 * @param {any[]} templates @param {string} id @param {-1 | 1} step @returns {{ id: string, order: number }[]}
 */
export function moveChanges(templates, id, step) {
  const moved = templates.find((template) => template.id === id);
  if (!moved) return [];
  const list = within(templates, moved.industry);
  const from = list.indexOf(moved);
  const to = from + step;
  if (to < 0 || to >= list.length) return [];
  [list[from], list[to]] = [list[to], list[from]];
  return list.map((template, at) => ({ id: template.id, order: at + 1, was: placeOf(template) })).filter((entry) => entry.order !== entry.was).map(({ id: each, order }) => ({ id: each, order }));
}

/** Whether a move does anything. @param {any[]} templates @param {string} id @param {-1 | 1} step */
export const canMove = (templates, id, step) => moveChanges(templates, id, step).length > 0;

/** A new template's id: `tpl-` and twelve letters and digits (its picture is named for them). @param {string} [uuid] */
export const newTemplateId = (uuid = crypto.randomUUID()) => `tpl-${uuid.replaceAll('-', '').slice(0, 12).toLowerCase()}`;

/**
 * The record a save writes, from the fields and the draft: the look alone (themeOfTemplate: no logo, no welcome picture, no words, no tokens),
 * the version one higher. A new one is Active, Custom and not yet placed.
 * @param {any} fields @param {import('../brand/brand-studio.js').Draft} draft
 */
export const recordOf = (fields, draft) => ({
  id: fields.id, name: String(fields.name ?? '').trim(), industry: fields.industry, status: fields.status === 'Hidden' ? 'Hidden' : 'Active',
  order: placeOf(fields), kind: fields.kind === 'Starter' ? 'Starter' : 'Custom', starterKey: fields.kind === 'Starter' ? fields.starterKey ?? '' : '',
  themeVersion: (Number.isInteger(fields.themeVersion) ? fields.themeVersion : 0) + 1, theme: themeOfTemplate(draft),
});

/**
 * Why a template cannot be saved, in words; none when it can. A contrast check that fails stops it (a look that is applied must never make
 * words unreadable); an accent too faint to draw does not, as it is then not drawn.
 * @param {{ name?: string, industry?: string }} fields @param {{ rows: { id: string, label: string, pass: boolean, ratio: number, need: number }[] }} report
 * @returns {string[]}
 */
export function templateProblems(fields, report) {
  const name = String(fields.name ?? '').trim();
  const problems = [];
  if (!name) problems.push('Enter a template name to continue.');
  else if (name.length > MAX_TEMPLATE_NAME) problems.push(`A template's name is ${MAX_TEMPLATE_NAME} characters at most.`);
  if (!INDUSTRIES.includes(fields.industry)) problems.push('Choose one of the six industries.');
  for (const row of report.rows) {
    if (!row.pass && !row.id.startsWith('accent')) problems.push(`${row.label} have ${row.ratio.toFixed(1)}:1 and need ${row.need}:1. Choose a darker primary, or press Auto-fix, before you save.`);
  }
  return problems;
}

/**
 * A copy of a template: a Custom option of the same industry, last in it, under a name that is free there, with a look of its own (its
 * picture is copied to a file of its own by whoever writes it).
 * @param {any} template @param {any[]} templates @param {string} id The copy's id.
 */
export const duplicateOf = (template, templates, id) => ({
  id, name: copyTitle(template.name, templates.filter((each) => each.industry === template.industry).map((each) => each.name)).slice(0, MAX_TEMPLATE_NAME),
  industry: template.industry, status: template.status === 'Hidden' ? 'Hidden' : 'Active', order: nextOrder(templates, template.industry),
  kind: 'Custom', starterKey: '', themeVersion: 1, theme: JSON.parse(JSON.stringify(template.theme ?? {})),
});

/** How many of an industry's templates the overview shows; the rest are on the industry's own page (Prompt 58, design pages 87 and 90). */
export const FIRST = 3;

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const spoken = (query) => String(query ?? '').trim().replace(/\s+/g, ' ');
const found = (options, query, industry = '') => {
  const wanted = spoken(query).toLowerCase();
  return wanted ? options.filter((each) => `${each.name ?? ''} ${industry}`.toLowerCase().includes(wanted)) : options;
};

/**
 * The overview (Prompt 58): each industry with the templates it shows (the first three; with a search, every match), how many it has, and
 * whether View all is offered; and the count in words. A search matches a name or an industry and leaves only the sections with a match.
 * @param {any[]} templates @param {string} [query]
 */
export function overviewOf(templates, query = '') {
  const asked = spoken(query);
  const sections = sectionsOf(templates).map((section) => {
    const options = found(section.options, asked, section.industry);
    const all = !!asked || section.industry === 'Other';
    return { ...section, total: options.length, shown: all ? options : options.slice(0, FIRST), more: !all && options.length > FIRST };
  }).filter((section) => !asked || section.total);
  const total = sections.reduce((sum, section) => sum + section.total, 0);
  const words = total
    ? `${count(total, 'template')} across ${count(sections.filter((section) => section.total).length, 'industry', 'industries')}`
    : asked ? `No templates match "${asked}"` : 'No templates yet';
  return { sections, words };
}

/** One industry's page (design page 91): all of its templates, or the ones a search finds, and the count. @param {any[]} templates @param {string} industry @param {string} [query] */
export function industryPageOf(templates, industry, query = '') {
  const options = found(within(templates, industry), query);
  return { options, words: options.length || !spoken(query) ? count(options.length, 'template') : `No templates match "${spoken(query)}"` };
}

/** An industry's name in an address: lower case, dashes. @param {string} industry */
export const industrySlug = (industry) => String(industry ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** The address of one industry's page. @param {string} industry */
export const industryHash = (industry) => `#templates/industry/${industrySlug(industry)}`;

/** The tab's address: the list, one option, or a new one in an industry. @param {string} [id] @param {string} [industry] */
export const templateHash = (id = '', industry = '') => `#templates${id ? `/${encodeURIComponent(id)}` : ''}${id === 'new' && industry ? `?industry=${encodeURIComponent(industry)}` : ''}`;

/**
 * What an address of the tab asks for; null when it is not the tab's. An industry's page carries `page: 'industry'`.
 * @param {string} hash @returns {{ id: string | null, industry: string, page?: 'industry' } | null}
 */
export function templateOfHash(hash) {
  const [path, query = ''] = String(hash ?? '').split('?');
  if (path !== '#templates' && !path.startsWith('#templates/')) return null;
  const rest = path.slice('#templates/'.length);
  if (rest.startsWith('industry/')) {
    const slug = rest.slice('industry/'.length);
    const named = INDUSTRIES.find((each) => industrySlug(each) === slug) ?? Object.entries(RETIRED_INDUSTRY_NAMES).find(([old]) => industrySlug(old) === slug)?.[1];
    return named ? { id: null, industry: named, page: 'industry' } : { id: null, industry: '' };
  }
  const id = decodeURIComponent(rest) || null;
  const industry = new URLSearchParams(query).get('industry') ?? '';
  return { id, industry: INDUSTRIES.includes(industry) ? industry : '' };
}
