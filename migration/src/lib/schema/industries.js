// Deloitte's six industries (the owner, 9 Dec 2026; Prompt 52, Phase 3): the one list of the words a client's Industry and a guest's Industry choose
// from. The client's drawers (lib/admin/client-tags.js), the guest screens and the guest CSV read it; an older or imported word is still kept as it is.
// No list or column is named here (lib/schema/pms-schema.js), and no page but the admin's imports it.

export const INDUSTRIES = Object.freeze([
  'Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care',
  'Technology, Media & Telecommunications',
]);
