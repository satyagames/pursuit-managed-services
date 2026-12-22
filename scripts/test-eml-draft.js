// Prompt 75, Phase 5: Open as Outlook draft (lib/exports/eml-draft.js). SharePoint's SendEmail cannot attach a file, so the second way makes an
// .eml file the person opens in Outlook and sends from their own mailbox: X-Unsent: 1 (Outlook for Windows opens it as a new message), the
// recipients, the subject, the text and the files themselves. Run: node --test scripts/test-eml-draft.js (group exports).
//
// What this holds, read back with a small MIME reader of its own (below, test-only: nothing of it is in the page): CRLF line ends and no bare LF or
// CR; X-Unsent: 1 and no From, Date or Message-ID (the mail program sets them); a subject in plain ASCII as it is and any other in RFC 2047 encoded
// words that decode to it, never splitting a character; file names in RFC 2231 (filename*=utf-8''...) when they are not plain ASCII; base64 bodies
// in lines of at most 76 characters that decode to exactly the bytes made; no line of the message's own headers over 78 characters; a line break in a subject or an address
// refused (a header cannot be slipped in); the boundary in no part; the download's name. What it does not hold: what each mail program does with
// the file (QA-TESTING.md).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { draftFileName, emlDraft, encodeHeaderWords } from '../migration/src/lib/exports/eml-draft.js';

const bytes = (length, seed = 7) => Uint8Array.from({ length }, (_, at) => (at * 31 + seed) % 256);
const PDF = { name: 'Vine Street Partners - Leader report - 2026-10-15.pdf', mime: 'application/pdf', bytes: bytes(5000) };
const CSV = { name: 'Café Société - summary - 2026-10-15.csv', mime: 'text/csv;charset=utf-8', bytes: new TextEncoder().encode('\uFEFFActivity,Answers\r\nKick-off,12\r\n') };
const BASE = { to: ['sam@deloitte.com', 'kim@deloitte.com'], cc: ['pat@deloitte.com'], subject: 'Results: Vine Street Partners, Kick-off', text: 'Hello,\n\nThe files are attached.\n\nPat Roe', files: [PDF, CSV], boundary: 'PMS-test-boundary-0123456789' };

// ---- the test's own MIME reader ----------------------------------------------------------------------------------------------------------------

/** Headers (unfolded, by lower-case name; a name may repeat) and the body after the first empty line. */
function readPart(text) {
  const at = text.indexOf('\r\n\r\n');
  const head = at < 0 ? text : text.slice(0, at);
  const body = at < 0 ? '' : text.slice(at + 4);
  const headers = [];
  for (const line of head.split('\r\n')) {
    if (/^[ \t]/.test(line)) headers[headers.length - 1][1] += line.replace(/^[ \t]+/, ' ');
    else { const colon = line.indexOf(':'); headers.push([line.slice(0, colon).toLowerCase(), line.slice(colon + 1).trim()]); }
  }
  return { headers, header: (name) => headers.find(([key]) => key === name)?.[1], body, rawHead: head };
}
/** RFC 2047 encoded words (B and Q) to text; the whitespace between two encoded words is dropped, as the RFC says. */
const decodeWords = (value) => {
  const decoder = new TextDecoder('utf-8', { fatal: true });
  const chunks = [];
  const joined = value.replace(/\?=\s+=\?/g, '?==?');
  return joined.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_, charset, kind, data) => {
    assert.equal(charset.toLowerCase(), 'utf-8');
    const raw = kind.toUpperCase() === 'B' ? Buffer.from(data, 'base64') : Buffer.from(data.replace(/_/g, ' ').replace(/=([0-9A-F]{2})/gi, (__, hex) => String.fromCharCode(parseInt(hex, 16))), 'latin1');
    chunks.push(raw);
    return decoder.decode(raw);
  });
};
/** A parameter of a header value (name="x", or RFC 2231 name*=utf-8''pct). */
const param = (value, name) => {
  const extended = new RegExp(`(?:^|;)\\s*${name}\\*=utf-8''([^;\\s]+)`, 'i').exec(value);
  if (extended) return decodeURIComponent(extended[1]);
  const quoted = new RegExp(`(?:^|;)\\s*${name}="((?:\\\\.|[^"\\\\])*)"`, 'i').exec(value);
  return quoted ? quoted[1].replace(/\\(.)/g, '$1') : null;
};
/** The message's parts, each { headers, header, body } with `data` the decoded bytes of a base64 body. */
function readMessage(text) {
  const top = readPart(text);
  const boundary = param(top.header('content-type'), 'boundary');
  const pieces = top.body.split(`--${boundary}`);
  assert.equal(pieces.at(-1).replace(/\r\n$/, ''), '--', 'the closing boundary ends the message');
  const parts = pieces.slice(1, -1).map((piece) => {
    assert.ok(piece.startsWith('\r\n') && piece.endsWith('\r\n'), 'a part sits between CRLFs');
    const part = readPart(piece.slice(2, -2));
    return { ...part, data: /base64/i.test(part.header('content-transfer-encoding') ?? '') ? Buffer.from(part.body.replace(/\r\n/g, ''), 'base64') : null };
  });
  return { top, boundary, parts };
}

// ---- the tests ----------------------------------------------------------------------------------------------------------------------------------

describe('the draft is a message Outlook opens as a new one', () => {
  const eml = emlDraft(BASE);
  const { top, boundary, parts } = readMessage(eml);

  it('CRLF line ends only: no bare LF and no bare CR', () => {
    assert.ok(!/[^\r]\n/.test(eml) && !/\r[^\n]/.test(eml));
    assert.ok(eml.endsWith('\r\n'));
  });

  it('X-Unsent: 1 first; To, Cc and Subject; MIME 1.0, multipart/mixed; no From, Date, Message-ID, Bcc or Reply-To', () => {
    assert.deepEqual(top.headers[0], ['x-unsent', '1']);
    assert.equal(top.header('to'), 'sam@deloitte.com, kim@deloitte.com');
    assert.equal(top.header('cc'), 'pat@deloitte.com');
    assert.equal(top.header('subject'), BASE.subject);
    assert.equal(top.header('mime-version'), '1.0');
    assert.match(top.header('content-type'), /^multipart\/mixed; boundary="PMS-test-boundary-0123456789"$/);
    for (const name of ['from', 'date', 'message-id', 'bcc', 'reply-to', 'sender']) assert.equal(top.header(name), undefined, name);
  });

  it('the text first, as UTF-8, then each file as an attachment with its type, its name and exactly its bytes', () => {
    assert.equal(parts.length, 3);
    assert.match(parts[0].header('content-type'), /^text\/plain; charset=utf-8$/i);
    assert.equal(parts[0].data.toString('utf8'), BASE.text.replace(/\n/g, '\r\n'));
    for (const [at, file] of BASE.files.entries()) {
      const part = parts[at + 1];
      assert.equal(part.header('content-type').split(';')[0], file.mime.split(';')[0]);
      assert.match(part.header('content-disposition'), /^attachment;/);
      assert.equal(param(part.header('content-disposition'), 'filename'), file.name);
      assert.equal(param(part.header('content-type'), 'name'), file.name);
      assert.deepEqual(new Uint8Array(part.data), file.bytes, file.name);
    }
  });

  it('a name that is not plain ASCII is RFC 2231; a plain one is quoted', () => {
    assert.match(parts[2].header('content-disposition'), /filename\*=utf-8''Caf%C3%A9%20Soci%C3%A9t%C3%A9/);
    assert.match(parts[1].header('content-disposition'), /filename="Vine Street Partners - Leader report - 2026-10-15\.pdf"/);
  });

  it('base64 lines are at most 76 characters; no line of the message\'s own headers is over 78, and no line at all over 998; the boundary is in no part', () => {
    for (const part of parts) for (const line of part.body.split('\r\n')) assert.ok(line.length <= 76, `${line.length}`);
    for (const line of top.rawHead.split('\r\n')) assert.ok(line.length <= 78, line);
    // (A file's RFC 2231 name is one parameter: it is not folded, so a part's own header line may pass 78, never the hard limit.)
    for (const line of eml.split('\r\n')) assert.ok(line.length <= 998, `${line.length}`);
    for (const part of parts) assert.ok(!part.body.includes(boundary));
  });
});

describe('headers that are not plain ASCII, long, or unsafe', () => {
  it('a subject in another script is RFC 2047 words that decode to it, each at most 75 characters, never splitting a character', () => {
    const subject = 'Résultats : Société Générale, atelier — 東京 kick-off 😀 '.repeat(3).trim();
    const { top } = readMessage(emlDraft({ ...BASE, subject }));
    assert.equal(decodeWords(top.header('subject')), subject);
    for (const word of top.header('subject').match(/=\?[^?]+\?[bB]\?[^?]*\?=/g)) assert.ok(word.length <= 75, word);
    assert.equal(encodeHeaderWords('Plain words'), 'Plain words');
  });

  it('a long ASCII subject and a long list of recipients are folded, and read back the same', () => {
    const subject = `Results: ${'Vine Street Partners '.repeat(9).trim()}`;
    const to = Array.from({ length: 10 }, (_, at) => `recipient.number.${at}@deloitte.com`);
    const eml = emlDraft({ ...BASE, subject, to });
    const { top } = readMessage(eml);
    assert.equal(top.header('subject'), subject);
    assert.equal(top.header('to'), to.join(', '));
    for (const line of top.rawHead.split('\r\n')) assert.ok(line.length <= 78, line);
  });

  it('no recipients: no To line at all (the person fills it in Outlook); no copy: no Cc line', () => {
    const { top } = readMessage(emlDraft({ ...BASE, to: [], cc: [] }));
    assert.equal(top.header('to'), undefined);
    assert.equal(top.header('cc'), undefined);
  });

  it('a line break in the subject, an address or a file name is refused: nothing is made', () => {
    assert.throws(() => emlDraft({ ...BASE, subject: 'Results\r\nBcc: e@evil.test' }), /one line/);
    assert.throws(() => emlDraft({ ...BASE, to: ['sam@deloitte.com\r\nBcc: e@evil.test'] }), /not one email address/);
    assert.throws(() => emlDraft({ ...BASE, to: ['"Sam" <sam@deloitte.com>'] }), /not one email address/);
    assert.throws(() => emlDraft({ ...BASE, files: [{ ...PDF, name: 'a\r\nb.pdf' }] }), /file name/);
  });

  it('a name with a quote or a backslash is still one quoted parameter', () => {
    const { parts } = readMessage(emlDraft({ ...BASE, files: [{ ...PDF, name: 'Kick-off "day 1" \\ notes.pdf' }] }));
    assert.equal(param(parts[1].header('content-disposition'), 'filename'), 'Kick-off "day 1" \\ notes.pdf');
  });
});

describe('the draft\'s file', () => {
  it('results-draft-<client>-<date>.eml, the client as letters and dashes', () => {
    assert.equal(draftFileName('Vine Street Partners', '2026-10-15'), 'results-draft-vine-street-partners-2026-10-15.eml');
    assert.equal(draftFileName('Café / Société', '2026-10-15'), 'results-draft-cafe-societe-2026-10-15.eml');
    assert.equal(draftFileName('', '2026-10-15'), 'results-draft-2026-10-15.eml');
  });

  it('a boundary made for each draft when none is given, in no part', () => {
    const a = readMessage(emlDraft({ ...BASE, boundary: undefined }));
    const b = readMessage(emlDraft({ ...BASE, boundary: undefined }));
    assert.notEqual(a.boundary, b.boundary);
    assert.equal(a.parts.length, 3);
  });
});
