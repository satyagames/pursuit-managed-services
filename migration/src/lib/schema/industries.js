// Deloitte's six industries (the owner, 9 Dec 2026; Prompt 52, Phase 3): the one list of the words a client's Industry and a guest's Industry choose
// from. The client's drawers (lib/admin/client-tags.js), the guest screens and the guest CSV read it; an older or imported word is still kept as it is.
// Prompt 62: spelled exactly as the language guide names them (p. 16), which made "Technology, Media & Telecommunications" "Technology, Media &
// Telecom". A record stored with the older spelling is read as the name it became wherever the screens file by industry (`officialIndustry`);
// nothing is rewritten for it but the starter looks Setup refreshes (lib/setup/starter-templates.js).
// No list or column is named here (lib/schema/pms-schema.js), and no page but the admin's and Setup's imports it.

export const INDUSTRIES = Object.freeze([
  'Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care',
  'Technology, Media & Telecom',
]);

/** Spellings an industry was stored with before Prompt 62, and its official name now. */
export const RETIRED_INDUSTRY_NAMES = Object.freeze({ 'Technology, Media & Telecommunications': 'Technology, Media & Telecom' });

/** The official name of a stored industry word: a retired spelling as the name it became, anything else as it is. @param {unknown} word */
export const officialIndustry = (word) => (typeof word === 'string' && Object.hasOwn(RETIRED_INDUSTRY_NAMES, word) ? RETIRED_INDUSTRY_NAMES[word] : word);
