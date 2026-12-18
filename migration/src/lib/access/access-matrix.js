// The role matrix (Prompt 21, Phase 1): which role may do what, and how a role's place applies. THE one place access is written down: can() reads it,
// the write guard reads it, and the menus will be built from it (Phase 4). It is reviewed data, the capability matrix of board 10 of the wireframes
// the manager approved on 27 Oct 2026; scripts/test-access.js prints it and fails on any cell that changed, so a change here is a decision, made with
// its test, not a refactor. Plain JS with no DOM; the admin page and Setup import it, the participant page never does (`npm run test:bundle`).
//
// Cells: 'yes' allowed; 'view' read only (canView, never can); 'option' off until the assignment's Extras switches it on (the extra is the action's
// own code: users.manage for an Admin, decision C; content.edit for a Designer, decision A); 'no'. Rules only allow and they add up (decision H).

/** The roles a PMSRoleAssignments row may hold, in the order every screen lists them. */
export const ROLES = Object.freeze(['Super admin', 'Admin', 'Producer', 'Designer', 'Leadership']);

/**
 * What each role can do, in one line (Prompt 38): beside each role where one is picked (Give access, Add user) and in the bar's identity chip. Said from
 * MATRIX's cells below; scripts/test-admin-defaults.js holds each line to them.
 */
export const ROLE_SUMMARY = Object.freeze({
  'Super admin': 'Full access, including managing access and settings, and deleting results',
  Admin: 'Clients, sessions, their teams and their brand, and the brand templates; may also add people',
  Producer: 'Runs the day: sessions, guests, QR codes, content and results; applies a brand template',
  Designer: 'The brand; may also edit activities',
  Leadership: 'Results and their exports, to read',
});

/**
 * The places each role may be given for (decision D: Admin is global; decision F: Leadership "all clients for a period"). Producer and Designer
 * may be global only through Setup's copy of the old admins list (lib/access/migrate-admins.js): ASSUMED, so that a migrated admin keeps working.
 */
export const ROLE_SCOPES = Object.freeze({
  'Super admin': Object.freeze(['global']),
  Admin: Object.freeze(['global']),
  Producer: Object.freeze(['client', 'session', 'global']),
  Designer: Object.freeze(['client', 'session', 'global']),
  Leadership: Object.freeze(['client', 'session', 'period']),
});

/** The actions, in board 10's order: what each lets a person do, in words a refusal can use, and the module of the admin page it belongs to. */
export const ACTIONS = Object.freeze({
  'users.manage': Object.freeze({ what: 'add or disable people', module: 'users' }),
  'users.view': Object.freeze({ what: 'see the list of people', module: 'users' }),
  'roles.global': Object.freeze({ what: 'give Super admin or Admin', module: 'users' }),
  'audit.view': Object.freeze({ what: 'review the history of access changes', module: 'users' }),
  'clients.manage': Object.freeze({ what: 'create or edit clients and sessions', module: 'clients' }),
  'team.assign': Object.freeze({ what: 'pick the team of a client or session', module: 'clients' }),
  'events.run': Object.freeze({ what: 'start or end a session', module: 'events' }),
  'guests.manage': Object.freeze({ what: 'add or remove guests', module: 'events' }),
  'qr.manage': Object.freeze({ what: 'manage QR codes', module: 'events' }),
  'content.edit': Object.freeze({ what: 'edit activities and questions', module: 'content' }),
  'brand.edit': Object.freeze({ what: 'edit the brand', module: 'content' }),
  'templates.manage': Object.freeze({ what: 'create or change brand templates', module: 'content' }),
  'templates.use': Object.freeze({ what: 'apply a brand template or copy another client\'s look', module: 'content' }),
  'results.view': Object.freeze({ what: 'see results', module: 'results' }),
  'results.export': Object.freeze({ what: 'export results', module: 'results' }),
  'results.live': Object.freeze({ what: 'open the Live display', module: 'results' }),
  'results.names': Object.freeze({ what: 'see guests\' names', module: 'results' }),
  'results.delete': Object.freeze({ what: 'delete a session\'s data', module: 'results' }),
  'settings.manage': Object.freeze({ what: 'change the reporting settings', module: 'settings' }),
  'access.configure': Object.freeze({ what: 'change the access grid', module: 'settings' }),
});

const row = (superAdmin, admin, producer, designer, leadership) => Object.freeze({
  'Super admin': superAdmin, Admin: admin, Producer: producer, Designer: designer, Leadership: leadership,
});
/** Board 10, cell by cell. */
export const MATRIX = Object.freeze({
  'users.manage': row('yes', 'option', 'no', 'no', 'no'),
  'users.view': row('yes', 'view', 'no', 'no', 'no'),
  'roles.global': row('yes', 'no', 'no', 'no', 'no'),
  // (Prompt 21, Phase 7: the audit review, read only, is a Super admin's alone; an Admin sees a person's own history in their detail.)
  'audit.view': row('yes', 'no', 'no', 'no', 'no'),
  'clients.manage': row('yes', 'yes', 'no', 'no', 'no'),
  'team.assign': row('yes', 'yes', 'no', 'no', 'no'),
  'events.run': row('yes', 'no', 'yes', 'no', 'no'),
  'guests.manage': row('yes', 'no', 'yes', 'no', 'no'),
  'qr.manage': row('yes', 'no', 'yes', 'no', 'no'),
  'content.edit': row('yes', 'no', 'yes', 'option', 'no'),
  // (Prompt 54, decision 3: an Admin edits a client's brand too. A Producer still only looks at it, and changes it by applying a look: templates.use.)
  'brand.edit': row('yes', 'yes', 'view', 'yes', 'no'),
  // (Prompt 54: the library of industry looks is kept by Super admins and Admins; everyone who works on a client's look may apply one, or copy
  // another client's. Leadership neither. The data layer writes a client's look for templates.use through the apply path alone: guard.js `look`.)
  'templates.manage': row('yes', 'yes', 'no', 'no', 'no'),
  'templates.use': row('yes', 'yes', 'yes', 'yes', 'no'),
  'results.view': row('yes', 'no', 'yes', 'no', 'yes'),
  'results.export': row('yes', 'no', 'yes', 'no', 'yes'),
  'results.live': row('yes', 'no', 'yes', 'no', 'no'),
  // (Decision B: Leadership sees guests' names; the Hide names switch is Phase 5's.)
  'results.names': row('yes', 'no', 'yes', 'no', 'yes'),
  // (Decision E: only a Super admin deletes a session's results.)
  'results.delete': row('yes', 'no', 'no', 'no', 'no'),
  // (Prompt 22: the reporting settings, the fiscal-year start month and the minimum sample, are a Super admin's alone.)
  'settings.manage': row('yes', 'no', 'no', 'no', 'no'),
  // (Prompt 65, the owner, 15 Dec 2026: the access grid's overrides are the site owner's, changed on Setup, which installs no guard; on the admin page
  // nobody writes them, a Super admin included, so the write guard refuses the column for every role: FIELD_WRITES below. A locked row: no override opens it.)
  'access.configure': row('no', 'no', 'no', 'no', 'no'),
});

/** The extras an assignment may carry: each switches on the Option cell of the action of the same code. */
export const EXTRAS = Object.freeze({
  'content.edit': Object.freeze({ role: 'Designer', words: 'may also edit activities' }),
  'users.manage': Object.freeze({ role: 'Admin', words: 'may also add people' }),
});

/**
 * Not a role anyone is given: an admin who unlocked the admin page with a PIN from PMSAdminUsers, before Setup copied them into the new lists
 * (the switch-over). They keep everything the Phase 20 admin page did, Delete session included, so that nothing changes for an existing admin
 * until then; nothing about people. Once copied, they are Admin, Producer and Designer on all clients, and Delete session is a Super admin's.
 */
export const LEGACY_ADMIN = 'Legacy admin';
export const LEGACY_ACTIONS = Object.freeze(['clients.manage', 'events.run', 'guests.manage', 'qr.manage', 'content.edit', 'brand.edit', 'results.view',
  'results.export', 'results.live', 'results.names', 'results.delete']);

/**
 * Every write the app can make, by list key (the picture library is `library`) and change: the actions any one of which allows it. 'anyone' is
 * anyone whose access is known (the audit list's new lines); [] is nobody, on the admin page. The participant page and Setup install no guard: a
 * guest has no sign-in, and Setup is the site owner's (its writes are held by the lists' permissions). ASSUMED until Phase 4 hands the guard the
 * client of every write: a write whose item names no client or session is allowed when the role has the action anywhere.
 */
const ops = (create, update = create, remove = create) => Object.freeze({ create: Object.freeze(create), update: Object.freeze(update), delete: Object.freeze(remove) });
export const LIST_WRITES = Object.freeze({
  clients: ops(['clients.manage'], ['clients.manage', 'brand.edit'], ['clients.manage']),
  // (Phase 3: an Admin plans a session, a Producer starts it, so making one is clients.manage's alone: Today's Go live makes the day's session only
  // for a person who may plan as well as run. Starting tops up its activities, Content adds activities to the live session; Delete session removes it last.)
  sessions: ops(['clients.manage'], ['clients.manage', 'events.run', 'content.edit'], ['results.delete']),
  // (Prompt 52, Phase 3, the owner, 9 Dec 2026: planning a session writes the session's own copy of the client's activities, so whoever may make a
  // session, clients.manage, may CREATE an activity, a question and an option. Changing and deleting them stays content.edit's; no screen shows an
  // Admin the activities.)
  sections: ops(['content.edit', 'clients.manage'], ['content.edit'], ['content.edit']),
  questions: ops(['content.edit', 'clients.manage'], ['content.edit'], ['content.edit']),
  options: ops(['content.edit', 'clients.manage'], ['content.edit'], ['content.edit']),
  // (A visit is restarted or removed from Results; Delete session removes the rest.)
  tracks: ops(['events.run'], ['events.run'], ['events.run', 'results.delete']),
  qrtokens: ops(['qr.manage', 'events.run'], ['qr.manage', 'events.run'], ['qr.manage', 'results.delete']),
  appsettings: ops(['events.run'], ['events.run'], []),
  visitorroster: ops(['guests.manage'], ['guests.manage'], ['guests.manage', 'results.delete']),
  uservisitlogs: ops(['events.run'], ['events.run'], ['results.delete']),
  adminusers: ops([]),
  responses: ops(['events.run'], ['events.run'], ['events.run', 'results.delete']),
  users: ops(['users.manage'], ['users.manage'], []),
  roleassignments: ops(['roles.global', 'team.assign']),
  auditlog: Object.freeze({ create: 'anyone', update: Object.freeze([]), delete: Object.freeze([]) }),
  // (Prompt 23: a guest's picture is a file of the library too: added by whoever may manage guests, removed with them or with the session's data. No new action.)
  // (Prompt 54: a template's own background, templates.manage's, and the copy of a background a look brings to a client, templates.use's.)
  library: ops(['brand.edit', 'content.edit', 'guests.manage', 'templates.manage', 'templates.use'], ['brand.edit', 'content.edit', 'guests.manage', 'templates.manage', 'templates.use'],
    ['brand.edit', 'content.edit', 'guests.manage', 'results.delete', 'templates.manage', 'templates.use']),
  // (Prompt 21, Phase 5: a session's summary is written by whoever ends the session or rebuilds it, a Producer's or a Super admin's run of it, and deleted
  // with the session's data.)
  // (Prompt 49: an Admin who moves an ended session moves its summary's period and day with it; saveSessionSummary tries a create first.)
  sessionsummary: ops(['events.run', 'clients.manage'], ['events.run', 'clients.manage'], ['results.delete']),
  // (Prompt 27, Part 4: who is in PMS access managers, PMS staff and PMS leadership, and ensureuser before an add, a Super admin's alone; the guard also
  // refuses any group but those three, whose ids lib/access/site-access.js learned. A group's settings and its making stay Setup's.)
  sitegroup: ops(['roles.global'], [], ['roles.global']),
  // (Prompt 54: the brand templates, a Super admin's and an Admin's. Setup, which installs the starter looks, has no guard.)
  brandtemplates: ops(['templates.manage']),
  // (Prompt 69: the mail outbox. Whoever may give access queues the email about it; no one changes or deletes a row through the app: the flow marks
  // it, and Setup, which has no guard, tidies sent mail. No new action and no cell changed.)
  mailoutbox: ops(['team.assign'], [], []),
});

/**
 * Prompt 54, the apply path: the fields of a client a look brings (its theme, the version, and the older colours a save writes from the theme). A person
 * with templates.use and no brand.edit writes these and nothing else of a client, and only through dataService.applyClientLook (guard.js `look`).
 */
export const LOOK_FIELDS = Object.freeze(['theme', 'themeVersion', 'primaryColor', 'secondaryColor']);

/**
 * Prompt 22: the columns a list's rule above does not decide alone, by list key and field: writing one needs this action as well (for the client or
 * session the item names). The settings item takes the live session from a Producer (events.run), but its fiscal-year start month and minimum sample
 * only from settings.manage; a client takes its brand from a Designer (brand.edit), but its Industry and Region only from clients.manage.
 */
export const FIELD_WRITES = Object.freeze({
  appsettings: Object.freeze({ fiscalYearStartMonth: 'settings.manage', minSample: 'settings.manage', accessOverrides: 'access.configure', maxLiveSessions: 'settings.manage' }),
  clients: Object.freeze({ industry: 'clients.manage', region: 'clients.manage' }),
  // (Prompt 72: live is the session's own row. The list's rule lets those who plan a session or edit its activities write it; making it live,
  // or taking it off live, is running it: events.run, for that session's client. No cell of the matrix changed.)
  sessions: Object.freeze({ isLive: 'events.run', liveSince: 'events.run', liveUntil: 'events.run' }),
});

const CELL = Object.freeze({ yes: 'Yes', view: 'View', option: 'Option', no: '-' });
/** The matrix as board 10 prints it: one line per action, its code, then a cell per role. */
export const matrixRows = () => Object.entries(MATRIX).map(([action, cells]) => [action, ...ROLES.map((role) => CELL[cells[role]])]);
