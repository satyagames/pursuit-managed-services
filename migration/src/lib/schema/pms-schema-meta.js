// Everything about the app's SharePoint lists that the pages themselves do not need: for each list what it is for, who uses it
// and how fast it grows, and for each column its SharePoint type, whether it must exist, whether it is indexed and unique, the
// words it may hold, its longest value, its default, what it is for, who reads and writes it, and whether it holds personal data
// (Phase 10c-2b). Only Setup, the tests and the generators import this file: `npm run test:bundle` fails if its words are in the
// participant or the admin page. The names themselves are pms-schema.js's, and a test holds the two files to the same lists and
// columns (scripts/test-schema.js). SHAREPOINT-LISTS.md is generated from both.
//
// `secret: true` (Prompt 73) marks a column that is never put in a backup file (lib/setup/backup.js SECRET_COLUMNS): the PIN hash.
// `type` is the column's type as SharePoint reports it (TypeAsString): Text (single line), Note (several lines, plain text),
// Number, DateTime, Boolean (Yes/No). A column of chosen words is Text, and `values` are the words the app writes (schema v2: a
// Choice column would turn every new word into a change to the list). Every column must exist on the list; none but AppId is
// required to hold a value (`required`, SharePoint's "Require that this column contains information"). `reads` and `writes` name the
// pages: participant, admin, setup. `since` is the version of the lists that added a column (none: it was there by version 3), or, on a list, the version that
// added the whole list (Prompt 21: version 5). A Yes/No column defaults to No, and every date column shows Date & Time (`format`). Text of one
// line holds 255 characters at most (`max`: the app's own limit where it is lower). Growth figures are ARCHITECTURE-10.md 4.1's (in git history at 7347c72): an ASSUMPTION of 100 events a year with 60 people
// each, to be replaced with real figures.
import { ID, LIBRARY, LISTS, REPORT_LIBRARY, VERSION } from './pms-schema.js';

const PARTICIPANT = 'participant';
const ADMIN = 'admin';
const SETUP = 'setup';

/** One column. Every property but `type` and `purpose` is optional; what is left out is false, empty or the list's own. */
const column = (type, purpose, more = {}) => ({ type, purpose, ...more });
/** A date and time: shown as "Date & Time", never "Date Only" (a date-only value can come back as the day before, by the site's time zone). */
const when = (purpose, more = {}) => column('DateTime', purpose, { format: 'Date & Time', ...more });
/** A column of chosen words: single-line text, and the words it may hold. */
const words = (purpose, values, more = {}) => column('Text', purpose, { values, max: 255, ...more });
const id = (what) => column('Text', `The record's own id: ${what}.`, { unique: true, required: true, max: 255 });
const text = (purpose, more) => column('Text', purpose, { max: 255, ...more });
const note = (purpose, more) => column('Note', purpose, { max: 60_000, ...more });
const json = (purpose, more) => note(purpose, { default: '[]', ...more });

export const META = {
  clients: {
    purpose: 'One item for each client: its name, its slug and its look.',
    reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, SETUP],
    growth: { perEvent: '0 or 1', perYear: 'new clients only (tens)' },
    columns: {
      AppId: id('c-<slug>'),
      Name: text('The client\'s name, as every screen shows it. The built-in Title holds a copy.'),
      LogoUrl: text('The address of the older logo; read only when the theme has no logo of its own.', { reads: [ADMIN] }),
      PrimaryColor: text('The client\'s main colour as #rrggbb, written from the theme on every save; read by the Live display and the exports.', { reads: [ADMIN] }),
      SecondaryColor: text('A second colour as #rrggbb, written from the theme on every save.', { reads: [ADMIN] }),
      CreatedAt: when('When the client was made; with the id, it is how a sample client is recognised.'),
      Slug: text('The client\'s short name (a-z, 0-9 and single hyphens, at most 40): the first part of each of its sessions\' ids and of its pictures\' names. Locked once the client has a session.', { max: 40, default: 'made from the name when empty' }),
      ThemeJson: note('The client\'s look and words as JSON: { version, primary, accent, plate?, tokens, assets, copy, sample? }. About 800 characters.', { max: 60_000 }),
      ThemeVersion: column('Number', 'Raised by one on every save of the look; a participant page does not trust tokens stored for another version.'),
      Status: words('Whether the client can go live: an archived client is shown to nobody.', ['active', 'archived'], { default: 'empty reads as active' }),
      Industry: text('The client\'s industry, an optional tag the Leadership dashboard filters by, in the page (Prompt 21, Phase 5). ASSUMED free text (open item 4), at most 60 characters, set on the client\'s page by whoever has clients.manage (Prompt 22).', { default: 'empty: no industry', reads: [ADMIN], writes: [ADMIN], since: 8 }),
      Region: text('The client\'s region, an optional tag like Industry (Prompt 21, Phase 5). ASSUMED free text (open item 4), set like Industry (Prompt 22).', { default: 'empty: no region', reads: [ADMIN], writes: [ADMIN], since: 8 }),
    },
  },
  sessions: {
    purpose: 'One item for each session: what participants join when it is live. A client may have several in one day (Prompt 21, Phase 3).',
    reads: [PARTICIPANT, ADMIN], writes: [ADMIN, PARTICIPANT],
    growth: { perEvent: '1', perYear: '100' },
    columns: {
      AppId: id('<slug>-<yyyy-mm-dd>-<hhmm> for a session planned on the client\'s page (version 6), then -2, -3 when that id is taken; <slug>-<yyyy-mm-dd> for one Go live made, which keeps working. Opaque: nothing reads a date or a time out of it'),
      ClientId: text('The client the session is for (a Clients.AppId).'),
      SessionDate: when('The day of the session, stored as <date>T00:00:00Z and read back as YYYY-MM-DD.'),
      SectionIds: json('The session\'s activities as a JSON list of Sections.AppId, in order: results are counted over it.'),
      ActiveSectionId: text('Not used by this app any more; written as empty when a session is made.', { default: 'empty' }),
      Status: words('Where the session is: not started, in progress (its first visit), or completed (End session).', ['not-started', 'in-progress', 'completed'], { default: 'not-started', writes: [ADMIN, PARTICIPANT] }),
      EndedAt: when('When the facilitator ended the session; empty while it is open.'),
      ParticipationMode: words('How people are identified: by their own sign-in (staff), or by a personal QR code each (client-visit).', ['staff', 'client-visit'], { default: 'staff' }),
      ActivityFlow: words('Whether each activity waits for the one before it (sequential) or all are open.', ['sequential', 'open'], { default: 'sequential' }),
      ConfidenceCheck: column('Boolean', 'Whether the session asks the client\'s confidence check before the first activity and after the last (Phase 20). A new session says Yes when its client has a check with a question; one made before version 4 says No.', { default: 'No', writes: [ADMIN], since: 4 }),
      Title: text('The session\'s title, shown beside its date and time; needed when its client has another session that day. This IS the built-in Title column: a session made before version 6 holds its id here, which reads as no title.', { default: 'the id, for a session made before version 6', writes: [ADMIN] }),
      StartTime: text('When the session starts, as HH:mm (24-hour clock, the site\'s local time), from the New session form.', { max: 5, default: 'empty for a session made before version 6', writes: [ADMIN], since: 6 }),
      Sequence: column('Number', 'The session\'s place among its client\'s sessions that day, in the order they were planned (1, 2...). The screens say "1 of 2 today" by start time.', { default: 'empty for a session made before version 6', writes: [ADMIN], since: 6 }),
      Period: text('The fiscal period of the session\'s date, like FY27-Q2, from PMSAppSettings.FiscalYearStartMonth when it was planned. Not indexed until a screen filters on it (the Leadership dashboard).', { max: 20, default: 'empty for a session made before version 6: the screens show the period of its date', writes: [ADMIN], since: 6 }),
      PlannedDate: when('When an Admin planned the session (ASSUMED: the brief names the column, not what it holds).', { writes: [ADMIN], since: 6 }),
      EndTime: text('When the session ends, as HH:mm (24-hour clock, the site\'s local time), optional: a session with none shows its start alone. Never before StartTime: the data layer refuses that (Prompt 52, Phase 3).', { max: 5, default: 'empty: no end time', reads: [ADMIN], writes: [ADMIN], since: 10 }),
      IsLive: column('Boolean', 'Whether the session is live (Prompt 72): Go live says Yes on the session\'s own row, End session and Setup\'s Stop live say No. A session is live when this is Yes, it has not ended and now is before LiveUntil; Yes past LiveUntil reads "Left open" on every screen until a person ends it. Several sessions can be live together. Indexed: the live sessions are read by it.', { default: 'No', reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, SETUP], since: 14 }),
      LiveSince: when('When Go live was pressed on the session (Prompt 72); kept when a session left open is continued.', { default: 'empty: never live', reads: [ADMIN, SETUP], writes: [ADMIN, SETUP], since: 14 }),
      LiveUntil: when('The end of the facilitator\'s local day when Go live was pressed (Prompt 72): after it guests see "This session has ended" and the session takes no new guest, though nothing is written.', { default: 'empty: never live', reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, SETUP], since: 14 }),
    },
  },
  sections: {
    purpose: 'The activities: each belongs to one client and holds its questions in order.',
    reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, SETUP],
    growth: { perEvent: '0 (content is per client)', perYear: 'about 2 to 5 per new client, and copies' },
    columns: {
      AppId: id('free-form; a copy is <source id>~<client id>'),
      Title: text('The activity\'s title, unique within its client. This IS the built-in Title column.', { max: 100 }),
      SortOrder: column('Number', 'The activity\'s place among its client\'s activities (1, 2, 3...); sorted in the browser. Not called Order: SharePoint keeps that name for itself.'),
      Enabled: column('Boolean', 'Whether participants see the activity.', { default: 'No' }),
      IndustryTags: json('Tags, as a JSON list of words; copied with an activity, read by nothing else.'),
      QuestionIds: json('The activity\'s questions as a JSON list of Questions.AppId, in order.'),
      ClientId: text('The client the activity belongs to (a Clients.AppId). An activity with none is shown to nobody.'),
      Description: note('The one-line subtitle under the activity\'s title.'),
      Kind: words('What the activity is: one of the client\'s activities, or its confidence check (Phase 20), the one question asked before the first activity and after the last, which is never in the guest\'s list of activities. A client has one check at most.', ['activity', 'confidence-check'], { default: 'empty reads as activity', since: 4 }),
      SessionId: text('The session the activity belongs to (a Sessions.AppId): a session is given its own copy of its client\'s activities when it is planned, and Activities edits that copy alone (Prompt 52, Phase 3, the owner\'s decision 3). Empty: the activity is one of the client\'s template, which new sessions copy. Indexed: a session\'s activities are read by it.', { default: 'empty: the client\'s template', since: 10 }),
    },
  },
  questions: {
    purpose: 'The questions of every activity.',
    reads: [PARTICIPANT, ADMIN], writes: [ADMIN, SETUP],
    growth: { perEvent: '0', perYear: 'about 9 per new client' },
    columns: {
      AppId: id('free-form, as an activity\'s'),
      SectionId: text('The activity the question is in (a Sections.AppId); the other way round from Sections.QuestionIds, which is what is read.'),
      QuestionType: words('The kind of question.', ['single-select', 'multi-select', 'true-false', 'confidence-continuum', 'ranked-voting', 'open-text-feedback', 'art-of-the-possible']),
      Prompt: note('The question\'s words.'),
      OptionIds: json('The question\'s answers as a JSON list of Options.AppId, in order.'),
      SortOrder: column('Number', 'The question\'s place in its activity. Not called Order: SharePoint keeps that name for itself.'),
      Layout: words('How the answers are laid out: a list of pills, or a grid of picture tiles.', ['text-list', 'image-grid'], { default: 'empty reads as a list' }),
      Criteria: json('An Art of the Possible question\'s criteria as a JSON list of { id, label, hint, direction } (Prompt 23): 2 to 6, at most 1,800 characters. Its sub-processes are its answers (PMSAnswerOptions). Empty on every other question.', { max: 1800, reads: [PARTICIPANT, ADMIN], writes: [ADMIN], since: 9 }),
    },
  },
  options: {
    purpose: 'The answers a question offers, including which one is right.',
    reads: [PARTICIPANT, ADMIN], writes: [ADMIN, SETUP],
    growth: { perEvent: '0', perYear: 'about 32 per new client' },
    columns: {
      AppId: id('free-form, as an activity\'s'),
      QuestionId: text('The question the answer belongs to (a Questions.AppId).'),
      Label: text('The answer\'s words.'),
      OptionValue: text('A value, as text; a whole number is read back as a number (the place on a confidence scale).'),
      Correct: column('Boolean', 'Whether this is the right answer. Every participant\'s device reads it: answers are marked on the device.', { default: 'No' }),
      ImageUrl: text('The address of the answer\'s picture tile (http(s) or a path on this site); empty shows the answer in words.'),
    },
  },
  tracks: {
    purpose: 'One item for each visit: one person on one device in one session.',
    reads: [PARTICIPANT, ADMIN], writes: [PARTICIPANT, ADMIN],
    growth: { perEvent: '60', perYear: '6,000' },
    columns: {
      AppId: id('a UUID, the visit\'s id'),
      SessionId: text('The session of the visit (a Sessions.AppId).'),
      ClientId: text('The client of the visit (a Clients.AppId).'),
      JoinedVia: words('How the visit began: a QR code, or the begin button.', ['qr', 'manual']),
      QrTokenId: text('The QR code that began the visit (a QRTokens.AppId), if one did.'),
      VisitorId: text('The guest whose code began the visit (a VisitorRoster.AppId), if any.'),
      ParticipantName: text('The guest\'s name, copied from the guest list when the code was scanned.', { personal: true }),
      SharePointUserId: text('The number SharePoint gives the signed-in account, in staff mode: how a person finds their earlier visit.', { personal: true }),
      CreatedAt: when('When the visit began: the order people joined in.'),
      ResumeCount: column('Number', 'How many times the visit was taken up again after a reload.', { default: '0' }),
      LastResumedAt: when('When the visit was last taken up again.'),
      RestartedAt: when('When the facilitator last sent the visit back to a start: the device sees it change and follows.', { writes: [ADMIN] }),
      RestartSectionId: text('The activity the visit was sent back to (a Sections.AppId), or empty for the very beginning.', { writes: [ADMIN] }),
    },
  },
  qrtokens: {
    purpose: 'One item for each single-use QR code.',
    reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, PARTICIPANT],
    growth: { perEvent: 'up to 60 in guest mode', perYear: 'up to 6,000' },
    columns: {
      AppId: id('a UUID: the value inside the QR code'),
      ClientId: text('The client of the code (a Clients.AppId).'),
      SessionId: text('The session the code joins (a Sessions.AppId).'),
      VisitorId: text('The guest the code is for (a VisitorRoster.AppId); empty for a staff code.'),
      Used: column('Boolean', 'Whether the code was scanned, or retired: a code is used once.', { default: 'No' }),
      CreatedAt: when('When the code was made.'),
      UsedAt: when('When the code was scanned.'),
      ExpiredAt: when('When the code was retired without being scanned (its session ended, or another went live).'),
      ClientTrackId: text('The visit the code began (a Tracks.AppId); the other way round from Tracks.QrTokenId.'),
    },
  },
  appsettings: {
    purpose: 'One item, `default`: the version of the lists and the site\'s settings (until version 13 also which session was live; since Prompt 72 that is on each session\'s own row). Every page reads it as it opens. Setup writes it when it makes the lists; nobody makes it by hand. A second item, `site-groups`, holds the ids of the PMS groups as JSON in its Title, written by Setup\'s Apply (Prompt 27); the participant page never reads it.',
    reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, SETUP],
    growth: { perEvent: '0', perYear: '2 in total' },
    columns: {
      AppId: id('default, or site-groups'),
      ActiveSessionId: text('Until version 13, the one live session (a Sessions.AppId). Since Prompt 72 live is on the session\'s own row (PMSClientSessions.IsLive): nothing writes this, and only Setup reads it, once, to stamp that session when it raises a site of version 13, and in its health check.'),
      ActiveClientId: text('Until version 13, the live session\'s client (a Clients.AppId). Not written or read since Prompt 72, but by Setup\'s health check.'),
      ActivatedAt: when('Until version 13, when Go live was last pressed. Not written since Prompt 72; Setup\'s one-time stamp copies it to the session\'s LiveSince.'),
      SchemaVersion: column('Number', `The version of these lists (${VERSION}). Setup writes it when it makes the lists, and raises an earlier version once the check of this one is clean; every page reads it with the item and stops on another version. Never written by hand.`, { writes: [SETUP] }),
      FiscalYearStartMonth: column('Number', 'The month the firm\'s fiscal year starts in, 1 to 12 (Prompt 21): quarters and periods are counted from it. Empty reads as June (6): Deloitte\'s fiscal year runs 1 June to 31 May and is named by the year it ends in (FY27 = June 2026 to May 2027); confirmed from Deloitte\'s published FY2026 results (year ended 31 May 2026), 16 Dec 2026. A Super admin sets it on Reporting settings (Prompt 22).', { default: 'empty reads as 6 (June)', reads: [ADMIN], writes: [ADMIN], since: 5 }),
      MinSample: column('Number', 'The fewest answers a leader\'s figure is shown for without a "low sample" mark (Prompt 21, used from Phase 5). ASSUMED 10 until the manager confirms it; a Super admin sets it on Reporting settings, a whole number of 1 or more (Prompt 22).', { default: 'empty reads as 10', reads: [ADMIN], writes: [ADMIN], since: 5 }),
      AccessOverrides: note('The site owner\'s changes to the role matrix (Prompt 65), as JSON: { v: 1, rev, cells: { action: { role: yes, view, option or no } }, by, at }. Only the cells that differ from the code\'s defaults (lib/access/access-matrix.js MATRIX); empty is the defaults. Written on Setup\'s Access management only, by the site owner; the admin page applies it at sign-in and every five minutes, and its write guard refuses the column for every role. A value that cannot be read, or a cell outside the limits, is ignored (lib/access/access-overrides.js). The participant page never reads it.', { max: 60_000, default: 'empty: the defaults', reads: [ADMIN, SETUP], writes: [SETUP], since: 12 }),
      MaxLiveSessions: column('Number', 'The most sessions that can be live at once (Prompt 72), a whole number from 1 to 30, set by the site owner on Setup. Go live refuses when that many are live. A soft limit: two people pressing Go live in the same moment may pass it by one.', { default: 'empty reads as 10', reads: [ADMIN, SETUP], writes: [SETUP], since: 14 }),
    },
  },
  visitorroster: {
    purpose: 'The guest list: one item for each named guest of a session.',
    reads: [PARTICIPANT, ADMIN], writes: [ADMIN],
    growth: { perEvent: 'up to 60 in guest mode', perYear: 'up to 6,000' },
    columns: {
      AppId: id('a UUID, not the guest\'s name'),
      SessionId: text('The guest\'s session (a Sessions.AppId).'),
      GuestName: text('The guest\'s name, cut to 60 letters by the screen. Called DisplayName until version 3: SharePoint gives every list item a property of that name, and the real site would not return a column called DisplayName by name (15 Oct 2026).', { max: 60, personal: true }),
      Enabled: column('Boolean', 'Whether the guest\'s code may still be used.', { default: 'No' }),
      GuestGroup: text('An optional tag for the guest (a team, a company, a delegation), set when the guest is added or imported, cut to 60 letters by the screen. The Guest filter of the leader\'s dashboard reads it. Not indexed until a screen filters on it (Phase 5).', { max: 60, default: 'empty', writes: [ADMIN], since: 7 }),
      PictureUrl: text('The address of the guest\'s optional picture in the picture library (Prompt 23): a face, so personal data, shown only where names may be shown. Its file name holds no name of a person; the file is removed with the picture, the guest or the session.', { default: 'empty: the guest shows the silhouette', writes: [ADMIN], since: 9, personal: true }),
      Industry: text('The guest\'s industry, an optional tag: one of Deloitte\'s six industries (lib/schema/industries.js), or free text from an import, cut to 60 letters (Prompt 52, Phase 3). Not indexed: nothing filters on it.', { default: 'empty: no industry', reads: [ADMIN], writes: [ADMIN], since: 10 }),
      Region: text('The guest\'s region, an optional tag like Industry: free text, cut to 60 letters (Prompt 52, Phase 3). Not indexed.', { default: 'empty: no region', reads: [ADMIN], writes: [ADMIN], since: 10 }),
    },
  },
  uservisitlogs: {
    purpose: 'The visit log: one row for each browser tab that opened the participant page. Results read it for names, and Delete session removes a session\'s rows.',
    // (Phase 16: the admin page deletes a session's rows, Results → Delete session..., so facilitators need Contribute here, which includes deleting.)
    reads: [ADMIN], writes: [PARTICIPANT, ADMIN],
    growth: { perEvent: '60 or more', perYear: '6,000 to 9,000' },
    columns: {
      AppId: id('the tab\'s visit key: a retry never makes a second row'),
      SessionId: text('The session (a Sessions.AppId).'),
      ClientId: text('The client (a Clients.AppId); not read back.', { reads: [] }),
      Page: text('The page that was opened: participant. Not read back.', { reads: [] }),
      EntryMode: words('How the person was identified. Not read back.', ['staff', 'client-visit'], { reads: [] }),
      SharePointUserId: text('The number SharePoint gives the signed-in account.', { personal: true }),
      SignedInName: text('The signed-in account\'s name, in staff mode: how Results and the leader report name a member of staff. Called DisplayName until version 3: SharePoint gives every list item a property of that name, and the real site refused every read of this list that named it (15 Oct 2026).', { personal: true }),
      VisitorId: text('The guest (a VisitorRoster.AppId), in guest mode.'),
      VisitorName: text('The guest\'s name, in guest mode.', { personal: true }),
      TrackId: text('The visit (a Tracks.AppId).'),
      VisitedAt: when('When the page was opened, by the device\'s clock. Not read back.', { reads: [] }),
    },
  },
  adminusers: {
    purpose: 'The facilitators who may unlock the admin page: a name and a hash of a PIN each.',
    reads: [ADMIN], writes: [SETUP],
    growth: { perEvent: '0', perYear: 'a handful in total' },
    columns: {
      AppId: id('free-form, such as admin-1'),
      PinHash: text('The SHA-256 of the facilitator\'s PIN, 64 hex characters: never the PIN itself. The whole list reaches the admin page, so the list\'s permission is the real lock.', { max: 64, secret: true }),
      Name: text('The facilitator\'s name, shown in the admin bar.', { personal: true }),
    },
  },
  responses: {
    purpose: 'The answers: one item for each visit, holding all of that person\'s answers.',
    reads: [PARTICIPANT, ADMIN], writes: [PARTICIPANT, ADMIN, SETUP],
    growth: { perEvent: '60', perYear: '6,000' },
    columns: {
      AppId: id('the visit\'s id (a Tracks.AppId), the same as TrackId: one item for each person'),
      SessionId: text('The session (a Sessions.AppId): how a session\'s answers are read together.'),
      ResponsesJson: json('The person\'s answers as a JSON list of { questionId, answer, firstAnswer, attempts, correct, answeredAt }. A written answer is 1,000 characters at most and the whole list 60,000.', { personal: true }),
      TrackId: text('The visit (a Tracks.AppId): how a person\'s own device finds its answers.'),
      ClientId: text('The client (a Clients.AppId).'),
    },
  },
  users: {
    purpose: 'One item for each person who may use the admin page (Prompt 21): who they are and whether they are active. Adding a person gives them no access; their assignments do.',
    reads: [ADMIN, SETUP], writes: [ADMIN, SETUP], since: 5,
    growth: { perEvent: '0', perYear: 'tens of people in total' },
    columns: {
      AppId: id('the person\'s email in lower case'),
      FullName: text('The person\'s name as the directory gives it ("Last, First").', { personal: true }),
      Email: text('The person\'s email, in lower case: how a signed-in account finds its row.', { personal: true }),
      LoginName: text('The account\'s SharePoint login name (i:0#.f|membership|<email>), when the directory gave one.', { personal: true }),
      JobTitle: text('The person\'s job title, when the directory gave one.', { personal: true }),
      Status: words('Whether the person may sign in: a leaver is disabled, never deleted (decision J), and every role stops at once.', ['Active', 'Disabled'], { default: 'Active' }),
      Source: words('Where the person came from: the directory search, or an email typed by hand (unverified).', ['Directory', 'Typed']),
      AddedBy: text('Who added the person (a Users.AppId).', { personal: true }),
    },
  },
  roleassignments: {
    purpose: 'One item for each person, role and place (Prompt 21, decision H): roles only allow, and they add up. A duplicate grant is refused by its unique AppId.',
    reads: [ADMIN, SETUP], writes: [ADMIN, SETUP], since: 5,
    growth: { perEvent: '0 to 5 (a client\'s team)', perYear: 'hundreds at most' },
    columns: {
      AppId: id('user|role|scope|place: the person\'s key, the role, the scope and the client, the session or the period (from..to), empty when global'),
      UserKey: text('The person (a Users.AppId): how a signed-in account finds its roles.', { personal: true }),
      Role: words('The role given, one of the five of the role matrix (lib/access/access-matrix.js).', ['Super admin', 'Admin', 'Producer', 'Designer', 'Leadership']),
      ScopeType: words('Where the role applies: everywhere, one client, one session, or every client\'s sessions dated inside a period (Leadership only).', ['global', 'client', 'session', 'period']),
      ClientId: text('The client (a Clients.AppId), when the scope is a client or a session; empty when global.'),
      SessionId: text('The session (a Sessions.AppId), when the scope is a session.'),
      PeriodFrom: when('The first day of the period, when the scope is a period.'),
      PeriodTo: when('The last day of the period, when the scope is a period.'),
      ValidUntil: when('The last day the role works, if it ends (Prompt 21, decision G); empty: it does not end.'),
      Extras: text('What an Option cell of the role matrix is switched on for this assignment, comma-separated: content.edit (a Designer may also edit activities), users.manage (an Admin may also add people).', { default: 'empty: no extra' }),
      GrantedBy: text('Who gave the role (a Users.AppId).', { personal: true }),
    },
  },
  auditlog: {
    purpose: 'One line for each grant, removal, added person and disable (Prompt 21, decision J), and for each change of a reporting setting or of a client\'s Industry or Region (Prompt 22). Lines are only ever added; none holds an answer.',
    reads: [ADMIN, SETUP], writes: [ADMIN, SETUP], since: 5,
    growth: { perEvent: '0 to 5', perYear: 'hundreds' },
    columns: {
      AppId: id('audit-<UUID>'),
      Actor: text('Who did it (a Users.AppId).', { personal: true }),
      Action: words('What was done; settings (a reporting setting) and client (a client\'s Industry or Region) since Prompt 22, in this text column, so no new version; template (a brand template made, changed, removed or applied) since Prompt 54; content (activities copied from another client) since Prompt 58; access-grid (the access grid changed or reset on Setup) since Prompt 65; results-email (a press of Send on a results email: its counts only) and results-email-draft (an Outlook draft of one made) since Prompt 75.',['grant', 'revoke', 'add-user', 'disable', 'enable', 'migrate', 'settings', 'client', 'picture', 'site-add', 'site-remove', 'access-email', 'template', 'content', 'access-grid', 'results-email', 'results-email-draft']),
      TargetUser: text('To whom (a Users.AppId).', { personal: true }),
      Role: text('The role, for a grant or a removal.'),
      ClientId: text('The client, when the role was for one.'),
      SessionId: text('The session, when the role was for one.'),
      Detail: text('A few words more, 255 characters at most, never an answer.'),
      OccurredAt: when('When it was done, by the clock of the device that did it; SharePoint\'s own Created says the same by the site\'s clock.'),
    },
  },
  sessionsummary: {
    purpose: 'One item for each session that has ended (Prompt 21, Phase 5): its totals, written when it ends and by the dashboard\'s Rebuild, so that the Leadership dashboard reads one item a session and never every answer. Its numbers are the leader report\'s (first answers only); it holds no answer but a few Survey feedback comments.',
    reads: [ADMIN], writes: [ADMIN], since: 8,
    growth: { perEvent: '1', perYear: 'one for each session (hundreds)' },
    columns: {
      AppId: id('the session\'s id (a Sessions.AppId): one summary a session, written again when it is rebuilt'),
      ClientId: text('The session\'s client (a Clients.AppId): a dashboard scoped to clients reads their summaries by it.'),
      Period: text('The session\'s fiscal period, like FY27-Q2 (its stored Period, else its date\'s): a Leadership role for a period reads the summaries by it.', { max: 20 }),
      SessionDate: when('The session\'s day: the dashboard\'s Month and Custom filters.'),
      Guests: column('Number', 'Everyone who opened the session (the leader report\'s participants).'),
      Answers: column('Number', 'Answers to the session\'s activities, first answers only (the confidence check is not an activity).'),
      Completed: column('Number', 'Guests who gave a final answer to every question of every activity switched on.'),
      BeforeCount: column('Number', 'Guests who gave the confidence check\'s Before; 0 when the session does not ask it.'),
      AfterCount: column('Number', 'Guests who gave its After; 0 when the session does not ask it.'),
      PairedCount: column('Number', 'Guests who gave both.'),
      MeanBefore: column('Number', 'The mean of every Before score; empty when there is none.', { default: 'empty: not measured' }),
      MeanAfter: column('Number', 'The mean of every After score (the confidence index\'s mean); empty when there is none.', { default: 'empty: not measured' }),
      SummaryJson: note('The rest as JSON (lib/results/session-summary.js): the title, start time and writer, the paired means and scale, moved to confident, the Before and After steps, first choices, kinds of question, guest groups, Survey feedback themes and up to five comments with their author. A few thousand characters at most.', { default: '{}' }),
    },
  },
  brandtemplates: {
    purpose: 'One item for each brand template (Prompt 54): an industry look, colours and a background, that a Producer copies onto a client in Brand customization. A copy is a copy: changing or deleting a template never changes a client that used it.',
    reads: [ADMIN, SETUP], writes: [ADMIN, SETUP], since: 11,
    growth: { perEvent: '0', perYear: 'tens in total (43 starter looks, and what Super admins and Admins add)' },
    columns: {
      AppId: id('tpl-<starter key> for a starter look Setup installs, tpl-<10 random characters> for one made on the Templates tab'),
      Title: text('The look\'s name, as its card shows it ("Fresh Green"): the built-in Title.', { max: 60 }),
      Industry: words('The industry the look is filed under, one of Deloitte\'s six (lib/schema/industries.js).', ['Consumer', 'Energy, Resources & Industrials', 'Financial Services', 'Government & Public Services', 'Life Sciences & Health Care', 'Technology, Media & Telecom']),
      SortOrder: column('Number', 'The look\'s place among its industry\'s looks, lowest first.'),
      Status: words('Whether the look is offered in Brand customization: a hidden one is kept, and shown on the Templates tab only.', ['Active', 'Hidden'], { default: 'empty reads as Active' }),
      ThemeJson: note('The look as JSON: { primary, accent, plate?, assets: { background, backgroundFocus? }, art? }. No words, no logo and no hero: those are a client\'s own. `art` names a background drawn in code (lib/brand/template-starters.js), used while the look has no picture of its own.', { default: '{}' }),
      ThemeVersion: column('Number', 'Raised by one on every save of the look.'),
      Kind: words('Whether Setup installed the look or a person made it: Setup never writes over a look, and installs only the starters that are missing.', ['Starter', 'Custom']),
      StarterKey: text('A starter look\'s key (consumer-fresh-green): how Install starter templates knows it is there. Empty for a look a person made.', { default: 'empty: not a starter', max: 80 }),
    },
  },
  mailoutbox: {
    purpose: 'The mail log: one row for each access email a Super admin or Admin sends with Send (Prompt 69), each test Setup sends, and (Prompt 75) each recipient of a results email, written once the site\'s own SharePoint Server SendEmail has answered (Prompt 70): Sent (accepted for the farm\'s mail server, which is not delivered), Failed or Unconfirmed (docs/MAIL.md). The app never changes or deletes a row; Setup\'s tidy-up deletes rows older than 30 days.',
    reads: [ADMIN, SETUP], writes: [ADMIN, SETUP], since: 13,
    growth: { perEvent: '0 to 5', perYear: 'hundreds (Setup deletes log rows older than 30 days)' },
    columns: {
      AppId: id('mail-<RequestId>'),
      RequestId: text('A UUID the page makes once for each press of Send: the same press again finds this row and sends nothing.', { max: 64 }),
      ToEmail: text('The recipient, one address: the stored email of a person in PMSUsers, in lower case (for a test, the sender\'s own). The app sends to no one else.', { max: 254, personal: true }),
      CcEmail: text('The copy: empty, or the sender\'s own email. The message\'s Reply-To is the same (when the farm keeps it).', { default: 'empty: no copy', max: 254, personal: true }),
      Subject: text('The subject as the message was made.', { max: 200 }),
      BodyHtml: note('The message as the sender left it, as HTML: every character escaped, new lines as <br>, the admin page\'s link as an <a>. Never a PIN, a QR code, a participant link or anyone else\'s data.', { max: 8_000, personal: true }),
      Kind: words('What the message is about: an access message\'s kind (lib/access/access-message.js), or test (Setup\'s Send a test email), or results (a results email, Prompt 75: one row for each recipient, its TargetUser the session\'s id or dashboard).', ['given', 'changed', 'removed', 'off', 'on', 'team-added', 'test', 'results']),
      TargetUser: text('The PMSUsers AppId of the person it is about (the sender\'s own for a test; for a results email, Prompt 75, the session\'s id or dashboard).', { personal: true }),
      RequestedBy: text('The sender\'s person key. A record only: the row\'s Created By says who wrote it.', { personal: true }),
      RequestedAt: when('When Send was pressed, by the browser\'s clock. A record only.'),
      Status: words('What SharePoint\'s SendEmail answered: Sent (accepted for the farm\'s mail server, which is not delivered), Failed (refused, or outgoing e-mail is not set up) or Unconfirmed (no answer that could be read: it may have gone).', ['Sent', 'Failed', 'Unconfirmed']),
      SentAt: when('When SharePoint accepted it for the mail server, by the browser\'s clock. Empty unless Sent.', { default: 'empty: not sent' }),
      Error: note('Why it was not sent (SharePoint\'s words), or why it is unconfirmed, cut to 500 characters. Empty when Sent.', { default: 'empty', max: 500 }),
    },
  },
};

/**
 * The columns an earlier version had and this one does not use (Phase 10i), by list key: the column, the last version that used it, the column
 * that holds its value since, and what that value is. Version 3 renamed both DisplayName columns: SharePoint gives every list item a property called DisplayName,
 * and the real site (PCOE, 15 Oct 2026) would not return a column of that name when a read named it. Setup never deletes a column: on a site of
 * an earlier version it adds the new one, and its plan lists the old one under what it will not touch, as harmless (a site owner may delete it by
 * hand). Nothing reads or writes a retired column, and the strict check does not look at it.
 */
export const RETIRED = Object.freeze({
  visitorroster: Object.freeze([Object.freeze({ name: 'DisplayName', lastIn: 2, now: 'GuestName', holds: 'the guest\'s name' })]),
  uservisitlogs: Object.freeze([Object.freeze({ name: 'DisplayName', lastIn: 2, now: 'SignedInName', holds: 'the signed-in name' })]),
});

/** The retired column of the list `key` named `name` (case aside, as SharePoint compares names), or undefined. */
export const retiredColumn = (key, name) => (RETIRED[key] ?? []).find((column) => column.name.toLowerCase() === String(name).toLowerCase());

/**
 * The names of the columns of the list `key` as Setup made them for `version` (this build's when left out): the columns of version 2 had
 * DisplayName where version 3 has GuestName and SignedInName, and a column a later version added (`since`, Phase 20) is null there, so the
 * names stay aligned with columnsOf(). What the mock builds an older site from.
 * @param {string} key @param {number} [version]
 * @returns {(string | null)[]}
 */
export const columnNamesAt = (key, version = VERSION) => Object.entries(META[key].columns)
  .map(([name, spec]) => (Math.max(spec.since ?? 0, META[key].since ?? 0) > version ? null
    : (RETIRED[key] ?? []).find((column) => column.now === name && version <= column.lastIn)?.name ?? name));

/** The picture library: its title before any prefix, and what it holds. */
export const LIBRARY_META = {
  title: LIBRARY,
  purpose: 'The clients\' pictures (hero badge, logo, background, answer tiles), each stored once under a name made from its content.',
  // Setup reads the library's files and adds the sample clients' pictures (Phase 10f, "Seed sample clients").
  reads: [PARTICIPANT, ADMIN, SETUP], writes: [ADMIN, SETUP],
  naming: '<client slug>-<hero|logo|background|tile>-<10 hex of the SHA-256 of the file>.<png|webp|jpg>, flat in the library\'s root folder; a brand template\'s own background is t-<template id>-bg-<10 hex>.<ext> (Prompt 54)',
};

/** (Prompt 75) The report library: its title before any prefix, and what it holds. Not a list of the schema: no VERSION is tied to it. */
export const REPORT_LIBRARY_META = {
  title: REPORT_LIBRARY,
  purpose: 'The results email\'s files (Results: Send by email), linked from each message; read by PMS staff and PMS leadership only. Setup deletes files older than 30 days.',
  reads: [ADMIN, SETUP], writes: [ADMIN, SETUP],
  naming: 'r-<10 hex>-<10 hex>.<pdf|pptx|csv>, both from the SHA-256 of the file, flat in the library\'s root folder; at most 25 MB',
};

/**
 * META's columns of one list, each with its name, what it leaves out filled in from the list, and what pms-schema.js says of it: the
 * field of a record it holds (null for a participant's AppId, which the data layer writes itself), its kind, and whether it is indexed
 * (the data layer's own list of what it filters on: an index is written down there, once).
 */
export function columnsOf(key) {
  const list = META[key];
  const fields = Object.entries(LISTS[key].fields);
  return Object.entries(list.columns).map(([name, spec]) => {
    const [field = null, { kind = 'text', indexed = name === ID } = {}] = fields.find(([, each]) => each.column === name) ?? [];
    return {
      name, field, kind, indexed, mustExist: true, required: false, unique: false, values: null, max: null, default: null, format: null, personal: false,
      reads: list.reads, writes: list.writes, ...spec,
    };
  });
}

/** The local server keeps each list in server/data/<key>.json; the answers are the one list kept under another name. */
export const LOCAL_FILE = Object.freeze({ responses: 'participantresponses' });
