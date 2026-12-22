// The data layer's write guard (Prompt 21, Phase 1): what lib/data/core.js asks before every write it sends, once a page has installed one
// (dataService.setAccessGuard). It reads the change from the request itself (SharePoint's REST address and X-HTTP-Method, or the local server's
// method and path), finds the list's row of LIST_WRITES in the role matrix, and throws AccessDenied unless can() allows one of its actions for the
// client or session the written item names. Nothing refused is sent. A change it cannot name is refused too (a guardrail allows only what it
// knows). Plain JS with no DOM; the admin page installs it after sign-in. The participant page and Setup install none.
// Prompt 68: it is also the backstop of the planning limits (lib/admin/plan-limits.js): a session that has not ended is written for a day from today,
// the browser's own, to two years ahead (planSession's create, updateSessionPlan's record), in the form's words; and it stops the data layer's -2 when
// two people add one client's session at the same date and time at once. Here, so that the participant page carries none of it.
import { LISTS } from '../schema/pms-schema.js';
import { FIELD_WRITES, LIST_WRITES, LOOK_FIELDS } from './access-matrix.js';
import { AccessDenied } from './access-denied.js';
import { can, storedOverrides } from './can.js';
import { fieldProblem, invalidValue } from './field-values.js';
import { disableProblem, revokeProblem } from './grants.js';
import { UNKNOWN_OWNER, mayRead, newOwners } from './owners.js';
import { knownGroupIds } from './site-access.js';
import { BODY_MAX, MAIL_STATUS, MAIL_WORDS, ONE_ADDRESS, SEND_ACTIONS, SUBJECT_MAX } from './mail-send.js';
import { REPORT_FILE_NAME, reportFileProblem } from '../schema/report-file-rules.js';
import { knownDomains, matchesDomain } from './mail-domains.js';

/** (Prompt 70) SharePoint Server's own SendEmail, as the data layer (lib/data/mail.js) and the local server spell it. */
const SEND_EMAIL = '/SP.Utilities.Utility.SendEmail';
/** The local server's file names that are not a list's key. */
const LOCAL_NAMES = Object.freeze({ participantresponses: 'responses', uploads: 'library' });
const OPS = Object.freeze({ MERGE: 'update', PATCH: 'update', DELETE: 'delete', POST: 'create' });

const header = (headers, name) => Object.entries(headers ?? {}).find(([key]) => key.toLowerCase() === name)?.[1];
/** A quoted part of a REST address ('...', quotes doubled, maybe encoded), as text. */
const unquote = (quoted) => { try { return decodeURIComponent(quoted).replace(/''/g, '\''); } catch { return quoted.replace(/''/g, '\''); } };
/** (Prompt 75) The local server's folder of report files. */
const LOCAL_REPORTS = '/uploads/report';
/** A title as a REST address spells it: getbytitle('<title, quotes doubled, maybe encoded>'). */
const titleIn = (resource) => {
  const quoted = /getbytitle\('((?:''|[^'])+)'\)/.exec(resource)?.[1];
  if (quoted === undefined) return null;
  try { return decodeURIComponent(quoted).replace(/''/g, '\''); } catch { return quoted.replace(/''/g, '\''); }
};

/**
 * What a write request changes: { key, op, id } (key a list's key or `library`), 'none' for a request that changes nothing of the app's (the write
 * token, a search of the directory), or null when it cannot be told.
 */
function changeOf(method, resource, headers, keyOfTitle) {
  const path = String(resource).split('?')[0];
  if (path === '/contextinfo') return 'none';
  if (/clientPeoplePickerSearchUser$/.test(path)) return 'none'; // (a search of the directory: it changes nothing)
  if (path === SEND_EMAIL) return { key: 'sendemail', op: 'create', id: null }; // (Prompt 70: an email, through the site's own SendEmail)
  // (Prompt 75: a file named as a report file is the report library's, whichever folder it names; the guard then holds it to that library.)
  const adding = /GetFolderByServerRelativeUrl\('((?:''|[^'])*)'\)\/Files\/add\(url='((?:''|[^'])+)'/.exec(path);
  if (adding && /^r-/.test(unquote(adding[2]))) return { key: 'reportfiles', op: 'create', id: null, name: unquote(adding[2]), folder: unquote(adding[1]) };
  if (/\/Files\/add\(/.test(path)) return { key: 'library', op: 'create', id: null };
  const recycling = /GetFileByServerRelativeUrl\('((?:''|[^'])*)'\)\/recycle\(\)$/.exec(path);
  if (recycling && /^r-/.test(unquote(recycling[1]).split('/').pop() ?? '')) return { key: 'reportfiles', op: 'delete', id: null };
  if (/\/recycle\(\)$/.test(path)) return { key: 'library', op: 'delete', id: null };
  if (path === LOCAL_REPORTS || path.startsWith(`${LOCAL_REPORTS}/`)) {
    const name = new URLSearchParams(String(resource).split('?')[1] ?? '').get('name') ?? '';
    return { key: 'reportfiles', op: String(method).toUpperCase() === 'POST' && path === LOCAL_REPORTS ? 'create' : 'delete', id: null, name, folder: null };
  }
  // (Prompt 27, Part 4: a person put on the site before an add, and an add to or removal from a site group, named by its id. A group's other calls
  // are not named here, so they are refused.)
  if (path === '/web/ensureuser') return { key: 'sitegroup', op: 'create', id: null, group: null };
  const member = /^\/web\/sitegroups\/getbyid\((\d+)\)\/users(\/removebyid\(\d+\))?$/.exec(path);
  if (member) return { key: 'sitegroup', op: member[2] ? 'delete' : 'create', id: null, group: Number(member[1]) };
  const title = titleIn(path);
  if (title !== null) {
    const key = keyOfTitle.get(title);
    if (!key || !/\/items(\(\d+\))?$/.test(path)) return null;
    const verb = String(header(headers, 'x-http-method') ?? method).toUpperCase();
    return { key, op: OPS[verb] ?? null, id: null };
  }
  const [name, id] = path.replace(/^\/+/, '').split('/');
  const key = LOCAL_NAMES[name] ?? name;
  return keyOfTitle.has(key) || key === 'library' ? { key, op: OPS[String(method).toUpperCase()] ?? null, id: id ? decodeURIComponent(id) : null } : null;
}

/**
 * The client or session the written item names, from its columns (SharePoint) or fields (local): a client's own id on the clients list, a
 * session's on the sessions list. An item that names only its owner's id (a question's activity, an option's question, a session's start) gets
 * the client from what the page has read (owners.js, Phase 4); an owner not known is the client no assignment names (UNKNOWN_OWNER), so a
 * scoped role is held to a real client, and a global role is not asked for one.
 */
function targetOf({ key, id }, body, owners) {
  const item = body && typeof body === 'object' && !(typeof Blob !== 'undefined' && body instanceof Blob) ? body : {};
  const own = item.AppId ?? item.id ?? id ?? undefined;
  const sessionId = (key === 'sessions' ? own : undefined) ?? item.SessionId ?? item.sessionId ?? undefined;
  const sectionId = (key === 'sections' ? own : undefined) ?? item.SectionId ?? item.sectionId ?? undefined;
  const questionId = (key === 'questions' ? own : undefined) ?? item.QuestionId ?? item.questionId ?? undefined;
  let clientId = (key === 'clients' ? own : undefined) ?? item.ClientId ?? item.clientId ?? undefined;
  // (A write with no body, a SharePoint delete, names nothing: it is held to the list, as before; Phase 7 hardens the lists themselves.)
  if (!clientId && body !== undefined) {
    if (key === 'options') clientId = owners.clientOfQuestion(questionId) ?? UNKNOWN_OWNER;
    else if (key === 'questions') clientId = owners.clientOfQuestion(questionId) ?? owners.clientOfSection(sectionId) ?? UNKNOWN_OWNER;
    else if (key === 'sections') clientId = owners.clientOfSection(sectionId) ?? UNKNOWN_OWNER;
    else if (sessionId && (key === 'sessions' || BY_SESSION_WRITES.has(key))) clientId = owners.clientOfSession(sessionId) ?? UNKNOWN_OWNER;
  }
  return { ...(clientId ? { clientId } : {}), ...(sessionId ? { sessionId } : {}) };
}
/** Lists whose items belong to a session: a write that names one is held to the session's client. */
const BY_SESSION_WRITES = new Set(['tracks', 'uservisitlogs', 'qrtokens', 'visitorroster']);
/** A stored value as text: empty (null, undefined, '') is '', an object its JSON. */
const textOf = (value) => (value === null || value === undefined || value === '' ? '' : typeof value === 'string' ? value : JSON.stringify(value));

/**
 * Prompt 22: the guarded columns a write names (access-matrix.js FIELD_WRITES), by field (local) or column (SharePoint): each value must be one its rule
 * allows (field-values.js), and the person must hold its action for the item's place. Throws before anything is sent.
 */
function checkFields(access, { key, op }, body, target, now) {
  const guarded = FIELD_WRITES[key] ?? {};
  if (!body || typeof body !== 'object') return;
  for (const [field, action] of Object.entries(guarded)) {
    const column = LISTS[key]?.fields[field]?.column;
    const named = Object.hasOwn(body, field) ? field : column && Object.hasOwn(body, column) ? column : null;
    if (named === null) continue;
    // (Prompt 66: the grid named as the page last read it, or empty with nothing stored, changes nothing. Only the grid's stored value is known
    // here, read to apply it; the other guarded columns stay checked whatever they hold, an empty one being a real clear.)
    if (field === 'accessOverrides' && textOf(body[named]) === textOf(storedOverrides())) continue;
    const words = fieldProblem(key, field, body[named]);
    if (words) throw invalidValue(words);
    if (!can(access, action, target, { now })) throw new AccessDenied(action);
  }
  const field = (name) => body[name] ?? body[name[0].toUpperCase() + name.slice(1)];
  // (Prompt 65: a role given here is never Super admin or Admin, nor for all clients, without roles.global, nor the giver's own, but the site
  // owner's own Super admin row, decision I.)
  if (key === 'roleassignments' && op === 'create') {
    const role = field('role');
    if ((/^(Super admin|Admin)$/.test(role) || /^(global|period)$/.test(field('scopeType'))) && !can(access, 'roles.global', {}, { now })) throw new AccessDenied('roles.global');
    if (field('userKey') === access?.person?.key && !(access.owner && role === 'Super admin')) throw new AccessDenied('roles.global', 'You cannot change your own roles.');
  }
}

/** The action of the first guarded column a write names (FIELD_WRITES), or null. */
function guardedAction(change, body) {
  if (!change || !body || typeof body !== 'object') return null;
  const found = Object.entries(FIELD_WRITES[change.key] ?? {}).find(([field]) => Object.hasOwn(body, field) || Object.hasOwn(body, LISTS[change.key]?.fields[field]?.column ?? field));
  return found ? found[1] : null;
}

/**
 * (Prompt 69, Prompt 70) The backstop of a mail log row the app makes (lib/access/mail-send.js checks the same first): its status is one the app
 * writes, its copy empty or the sender's own, its subject and body within the limits. Throws in mail-send.js's words.
 */
function checkMail(access, body) {
  if (!body || typeof body !== 'object') return;
  const field = (name, column) => String(body[name] ?? body[column] ?? '');
  const refuse = (words, code) => { throw Object.assign(new Error(words), { code }); };
  if (!MAIL_STATUS.includes(field('status', 'Status'))) refuse(`A message is logged ${MAIL_STATUS.join(', ')}.`, 'status');
  const cc = field('ccEmail', 'CcEmail').trim().toLowerCase();
  if (cc && cc !== String(access?.person?.email ?? '').trim().toLowerCase()) refuse(MAIL_WORDS.cc, 'cc');
  if (field('subject', 'Subject').length > SUBJECT_MAX || field('bodyHtml', 'BodyHtml').length > BODY_MAX) refuse(MAIL_WORDS.tooLong, 'too-long');
}

/**
 * (Prompt 70) The backstop of an email the page asks SharePoint to send (mail-send.js checks the same first): exactly one address in To, a copy and a
 * Reply-To of none or the sender's own, no From (the farm sends from its own address), a subject of one line within the limit, a body within its
 * limit, and no header but the content type and Reply-To (a Bcc could not be slipped in). Throws in mail-send.js's words; nothing is sent.
 */
function checkSendEmail(access, body) {
  const properties = body && typeof body === 'object' ? /** @type {any} */ (body).properties : null;
  const refuse = (words, code) => { throw Object.assign(new Error(words), { code }); };
  if (!properties || typeof properties !== 'object') refuse('This is not a message the app sends.', 'kind');
  const sender = String(access?.person?.email ?? '').trim().toLowerCase();
  const to = properties.To?.results;
  if (!Array.isArray(to) || to.length !== 1 || !ONE_ADDRESS.test(String(to[0]))) refuse(MAIL_WORDS.address, 'address');
  const cc = properties.CC?.results ?? [];
  if (!Array.isArray(cc) || cc.length > 1 || cc.some((address) => String(address).trim().toLowerCase() !== sender)) refuse(MAIL_WORDS.cc, 'cc');
  if ('From' in properties || 'BCC' in properties || 'Bcc' in properties) refuse('The app sets no From and no Bcc.', 'kind');
  const subject = String(properties.Subject ?? '');
  if (!subject.trim() || subject.length > SUBJECT_MAX || /[\r\n]/.test(subject) || String(properties.Body ?? '').length > BODY_MAX) refuse(MAIL_WORDS.tooLong, 'too-long');
  for (const entry of properties.AdditionalHeaders?.results ?? []) {
    const key = String(entry?.Key ?? '').toLowerCase();
    const value = String(entry?.Value ?? '');
    if (key === 'content-type' && value === 'text/html') continue;
    if (key === 'reply-to' && value.trim().toLowerCase() === sender) continue;
    refuse('The app sends no header but the content type and a Reply-To to you.', 'cc');
  }
}

/** (Prompt 75) The only markup a results email's body carries (results-mail.js bodyHtml): line breaks, one list, its items, and links. */
const RESULTS_TAGS = new Set(['br', 'ul', 'li', 'a']);
const TAG = /<\s*(\/?)\s*([a-z0-9]+)([^>]*)>/gi;
const ENTITIES = Object.freeze({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': '\'' });
const unescapeHtml = (text) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ENTITIES[name]);
const segment = (part) => { try { return decodeURIComponent(part); } catch { return null; } };

/**
 * (Prompt 75) Whether a link of a results email is a report file in the report library: on SharePoint a file named by the rule whose folder is the
 * library's own (its last part is `reportTitle`), on this page's own site when the page has one (`origin`); on the local server (no `reportTitle`) a
 * file of its report folder.
 */
function isReportLink(href, reportTitle, origin) {
  let url;
  try { url = new URL(unescapeHtml(href)); } catch { return false; }
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.search || url.hash) return false;
  if (origin && url.origin !== origin) return false;
  const parts = url.pathname.split('/').map(segment);
  const [name, folder] = [parts.at(-1), parts.at(-2)];
  if (!name || !REPORT_FILE_NAME.test(name)) return false;
  if (reportTitle) return String(folder ?? '').toLowerCase() === String(reportTitle).toLowerCase();
  return url.pathname.endsWith(`${LOCAL_REPORTS}/${name}`);
}

/**
 * (Prompt 75) The backstop of a results email (lib/access/mail-send.js checks the same first): the access email's every rule (one address in To, the
 * sender's own copy and Reply-To, no From or Bcc, no other header, the lengths), and then To on an allowed domain (R2, mail-domains.js), and a body
 * whose only markup is results-mail.js's (line breaks, a list, links), whose every link is a report file in the report library, and whose text holds
 * no web address of its own (a mail program would make it a link). Throws in mail-send.js's words; nothing is sent.
 */
function checkResultsEmail(access, body, reportTitle, origin) {
  checkSendEmail(access, body);
  const { properties } = /** @type {any} */ (body);
  const refuse = (words, code) => { throw Object.assign(new Error(words), { code }); };
  if (!matchesDomain(String(properties.To.results[0]), knownDomains())) refuse(MAIL_WORDS.domain, 'domain');
  const html = String(properties.Body ?? '');
  for (const [, closing, name, rest] of html.matchAll(TAG)) {
    const tag = name.toLowerCase();
    if (!RESULTS_TAGS.has(tag)) refuse(MAIL_WORDS.links, 'links');
    if (tag === 'a' && !closing) {
      const href = /^\s+href="([^"]*)"\s*$/.exec(rest)?.[1];
      if (href === undefined || !isReportLink(href, reportTitle, origin)) refuse(MAIL_WORDS.links, 'links');
    } else if (!/^\s*\/?\s*$/.test(rest)) refuse(MAIL_WORDS.links, 'links');
  }
  const text = html.replace(TAG, ' ');
  if (/[<>]/.test(text) || /[a-z][a-z0-9+.-]*:\/\/|\bwww\./i.test(unescapeHtml(text))) refuse(MAIL_WORDS.links, 'links');
}

/**
 * (Prompt 75) The backstop of a file stored in the report library (lib/data/report-files.js checks the same first): only by a person who may send
 * results mail (results.export: who may download a session's results or export the dashboard's report), only a new file (the admin page never
 * changes or removes one: Setup's tidy-up does, and Setup has no guard), only a name of the rule, of the type its name says and at most 25 MB, and on
 * SharePoint only into the report library's own folder (its last part is the library's title, `reportTitle`). Throws; nothing is sent.
 */
function checkReportFile(access, change, body, reportTitle, now) {
  if (change.op !== 'create') throw new AccessDenied('results.export', 'Report files are removed in Setup only.');
  if (!can(access, 'results.export', {}, { now })) throw new AccessDenied('results.export');
  const refuse = (words) => { throw Object.assign(new Error(words), { code: 'invalid-value' }); };
  if (!REPORT_FILE_NAME.test(change.name ?? '')) refuse('That is not a report file name this page makes.');
  const problem = reportFileProblem(typeof Blob !== 'undefined' && body instanceof Blob ? body : null, change.name);
  if (problem) refuse(problem);
  if (change.folder !== null) {
    const last = String(change.folder).replace(/\/+$/, '').split('/').pop() ?? '';
    if (!reportTitle || last.toLowerCase() !== String(reportTitle).toLowerCase()) throw new AccessDenied('results.export', 'Report files are stored only in the report library.');
  }
}

/** (Prompt 68) plan-limits.js's PLAN_AHEAD_YEARS, which this layer may not import; scripts/test-plan-limits.js holds the words equal. */
const AHEAD_YEARS = 2;
const pad = (value) => String(value).padStart(2, '0');
const localDayOf = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * (Prompt 68) Refuses a day before today or past the limit for a session that has not ended (an ended one's date is a correction); its code is
 * the data layer's kind, 'date-in-past'. @param {string} date yyyy-mm-dd @param {string | undefined} status @param {Date} now
 */
function checkPlanDay(date, status, now) {
  if (!date || status === 'completed') return;
  const last = new Date(now.getFullYear() + AHEAD_YEARS, now.getMonth(), now.getDate(), 12);
  const words = date < localDayOf(now) ? 'Choose today or a later date.' : date > localDayOf(last) ? `Choose a date within ${AHEAD_YEARS} years.` : '';
  if (words) throw Object.assign(new Error(words), { code: 'date-in-past' });
}

/** (Prompt 68) A session's when, from a record or a write's body (the local server's fields or SharePoint's columns). */
const whenOf = (item) => [item.clientId ?? item.ClientId, item.date ?? String(item.SessionDate ?? '').slice(0, 10), item.startTime ?? item.StartTime ?? ''].join('|');

/** What an allowed write tells the page about owners: a session's, an activity's and a question's, so that what it makes next is held to them. */
function noteWrite(owners, { key, op }, body) {
  if (op !== 'create' || !body || typeof body !== 'object') return;
  const id = body.AppId ?? body.id;
  if (!id) return;
  if (key === 'sessions' && (body.ClientId ?? body.clientId)) owners.sessions.set(id, { clientId: body.ClientId ?? body.clientId, date: body.date ?? String(body.SessionDate ?? '').slice(0, 10) });
  else if (key === 'sections' && (body.ClientId ?? body.clientId)) owners.sections.set(id, body.ClientId ?? body.clientId);
  else if (key === 'questions' && (body.SectionId ?? body.sectionId)) owners.questions.set(id, body.SectionId ?? body.sectionId);
}

/**
 * The guard for one access. Its `record(change)` is the check that needs rows (Phase 2: never the last Super admin, never your own roles, an Admin
 * never touches a Super admin or Admin row): the data layer's people calls (lib/data/access-people.js) hand it the row and both lists before a change. `titles` are the list titles by key under this page's settings (dataService.sharePointListTitles()).
 * @param {any} access @param {Record<string, string>} titles @param {{ now?: () => Date }} [options]
 * @returns {(method: string, resource: string, headers?: Record<string, string>, body?: unknown) => void}
 */
export function writeGuard(access, titles, { now = () => new Date(), origin = globalThis.location?.origin } = {}) {
  // (Prompt 75: `reportLibrary`, the report library's title, is not a list: it is named here only to hold report files to its folder.)
  const { reportLibrary: reportTitle = null, ...listTitles } = titles;
  const keyOfTitle = new Map(Object.entries(listTitles).map(([key, title]) => [title, key === 'logoLibrary' ? 'library' : key]));
  for (const key of Object.keys(LIST_WRITES)) if (key !== 'library') keyOfTitle.set(key, key); // (the local server's paths name the key)
  const owners = newOwners();
  /** (Prompt 68) Each session's client, day and time as this page last knew it: read, planned (never over what it knew) or moved. */
  const plans = new Map();
  /** Prompt 54: the clients whose look is being applied now (guard.look), and the only names such a write may carry: a look's fields or their columns. */
  const looks = new Set();
  const lookNames = new Set(LOOK_FIELDS.flatMap((field) => [field, LISTS.clients.fields[field].column]));
  /** Prompt 75: how many results emails are being sent now (guard.results): while one is, SendEmail is held to the results email's rules. */
  let resultsOpen = 0;
  const pageOrigin = origin && origin !== 'null' ? origin : null;
  const guard = (method, resource, headers = {}, body = undefined) => {
    const change = changeOf(method, resource, headers, keyOfTitle);
    if (change === 'none') return;
    if (change?.key === 'sendemail' && resultsOpen) { // (Prompt 75: a results email, opened by guard.results for a person who may send it)
      checkResultsEmail(access, body, reportTitle, pageOrigin);
      return;
    }
    if (change?.key === 'sendemail') { // (Prompt 70: only those who may give access; no cell of the matrix is changed)
      if (!SEND_ACTIONS.some((action) => can(access, action, {}, { now: now() }))) throw new AccessDenied(SEND_ACTIONS[0]);
      checkSendEmail(access, body);
      return;
    }
    if (change?.key === 'reportfiles') { // (Prompt 75: the results email's files; no cell of the matrix is changed)
      checkReportFile(access, change, body, reportTitle, now());
      return;
    }
    // (Prompt 75: a results email's log row is written by those who may send it, results.export, the row's kind `results` alone; the list's own
    // rule, team.assign, is unchanged for every other row.)
    if (change?.key === 'mailoutbox' && change.op === 'create' && String(body?.kind ?? body?.Kind ?? '') === 'results' && can(access, 'results.export', {}, { now: now() })) {
      checkMail(access, body);
      return;
    }
    const allowed = change?.op ? LIST_WRITES[change.key]?.[change.op] : undefined;
    if (allowed === 'anyone' && access) return;
    const target = change ? targetOf(change, body, owners) : {};
    if (Array.isArray(allowed) && allowed.some((action) => can(access, action, target, { now: now() }))) {
      // (Only the three managed groups whose ids the page read from Setup's row: never the owners, PMS super admins or PMS participants.)
      if (change.key === 'sitegroup' && change.group !== null && !knownGroupIds().has(change.group)) throw new AccessDenied('roles.global', 'This group is not one the app may change.');
      checkFields(access, change, body, target, now());
      if (change.key === 'mailoutbox' && change.op === 'create') checkMail(access, body);
      if (change.key === 'sessions' && change.op === 'create' && body && typeof body === 'object') {
        checkPlanDay(body.date ?? String(body.SessionDate ?? '').slice(0, 10), body.status ?? body.Status, now());
        // (Prompt 68: planSession tries <id>-2 only after SharePoint refused <id>. If this page knew <id> as another day or time, a moved session
        // holds it and -2 is right; if it knew it only as the same client, day and time, from its own try, someone just added that session.)
        const id = String(body.AppId ?? body.id ?? '');
        const base = /-[2-9]$/.test(id) ? id.slice(0, -2) : '';
        if (base && plans.get(base) === whenOf(body)) throw Object.assign(new Error('Another session was just added at that time. Choose another start time.'), { code: 'session-time-taken' });
        if (!plans.has(id)) plans.set(id, whenOf(body));
      }
      noteWrite(owners, change, body);
      return;
    }
    // (Prompt 54, the apply path: a client's update the list's rule refuses is let through while that client's look is being applied, when it
    // names the look's columns alone. Anything else in it is the brand's or the client's to edit, and is refused as it always was.)
    if (change?.key === 'clients' && change.op === 'update' && looks.size && (target.clientId === undefined || looks.has(target.clientId))) {
      if (body && typeof body === 'object' && Object.keys(body).every((name) => lookNames.has(name))) return;
      throw new AccessDenied('brand.edit');
    }
    // (Prompt 72: a write that names a guarded column is refused in that column's action, the one the person lacks: Go live is events.run.)
    throw new AccessDenied(guardedAction(change, body) ?? (Array.isArray(allowed) && allowed.length ? allowed[0] : 'unknown'));
  };
  /**
   * Prompt 54: asked by dataService.applyClientLook before it writes a client's look (a template applied, or another client's look copied). Throws
   * AccessDenied unless the person may apply a look to that client (templates.use) or edit its brand; returns what closes the path again.
   * @param {string} clientId
   */
  guard.look = (clientId) => {
    const target = { clientId }; const options = { now: now() };
    if (!can(access, 'templates.use', target, options) && !can(access, 'brand.edit', target, options)) throw new AccessDenied('templates.use');
    looks.add(clientId);
    return () => { looks.delete(clientId); };
  };
  /**
   * Prompt 72: asked by the data layer before it makes a session live, takes it off live or ends it (goLive, stopLive, endSession). SharePoint's
   * write of a session names no client, so the place is given here: the session's client as the caller read it, else as this page learned it.
   * @param {string} sessionId @param {string} [clientId]
   */
  guard.live = (sessionId, clientId) => {
    const target = { clientId: clientId ?? owners.clientOfSession(sessionId) ?? UNKNOWN_OWNER, sessionId };
    if (!can(access, 'events.run', target, { now: now() })) throw new AccessDenied('events.run');
  };
  /**
   * Prompt 75: asked by the data layer before it sends a results email (lib/data/mail.js sendResultsEmail): throws AccessDenied unless the person may
   * send results mail for `target` (results.export: a session's client, session and day; {} for the Dashboard's report, anywhere). While it is open,
   * SendEmail is held to the results email's rules (checkResultsEmail); returns what closes it again.
   * @param {{ clientId?: string, sessionId?: string, date?: string }} target
   */
  guard.results = (target = {}) => {
    if (!can(access, 'results.export', target ?? {}, { now: now() })) throw new AccessDenied('results.export');
    resultsOpen += 1;
    let open = true;
    return () => { if (open) { open = false; resultsOpen -= 1; } };
  };
  /** Phase 4: asked before a read of a list that belongs to places (the data layer's readLists, queryItems and listItems); throws AccessDenied for a scoped role that would fetch a place it does not hold. */
  guard.read = (list, where) => {
    if (!mayRead(owners, access, list, where, { now: now() })) throw new AccessDenied('results.view', 'You can open only the clients and sessions you have been given. Ask an admin if you need more.');
  };
  /** Phase 4: told what a read found, so that the owners of sessions, activities and questions are known to later reads and writes. */
  guard.learn = (list, rows) => {
    if (list === 'sessions' && Array.isArray(rows)) for (const row of rows) if (row?.id) plans.set(row.id, whenOf(row));
    return owners.learn(list, rows);
  };
  /** @param {{ key: string, op: string, row: any, changes?: any, users: any[], assignments: any[] }} change */
  guard.record = ({ key, op, row, changes, users, assignments }) => {
    if (!row) return;
    const options = { now: now() };
    // (Prompt 49: a session's plan is changed by those who plan it. Asked here, by updateSessionPlan: the list's rule lets a Producer write a
    // session to run it (its status and settings), so who plans is asked here, where the row is known.)
    if (key === 'sessions' && !can(access, 'clients.manage', { clientId: row.clientId, sessionId: row.id }, options)) throw new AccessDenied('clients.manage');
    if (key === 'sessions' && changes && ('date' in changes || 'startTime' in changes)) {
      checkPlanDay(changes.date ?? row.date, row.status, options.now);
      plans.set(row.id, whenOf({ ...row, ...changes }));
    }
    let words = null;
    if (key === 'roleassignments') words = revokeProblem(access, row, assignments, options);
    else if (key === 'users' && op === 'update' && changes?.status === 'Disabled') words = disableProblem(access, row.id, assignments, users, options);
    if (words) throw new AccessDenied(key === 'users' ? 'users.manage' : 'roles.global', words);
  };
  return guard;
}
