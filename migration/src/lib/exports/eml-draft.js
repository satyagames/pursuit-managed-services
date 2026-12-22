// Open as Outlook draft (Prompt 75): the results email's second way. SharePoint Server's only mail call (SendEmail) carries no attachment, so this
// makes the message as an .eml file the person opens in Outlook and sends from their own mailbox, with the files themselves attached. Nothing is
// sent by the app: the person sees the message in Outlook and presses Send there (docs/MAIL.md, "Results email").
//
// The file is one MIME message (RFC 5322 and 2045-2049), every line ended by CRLF: X-Unsent: 1 first, which Outlook for Windows reads as "open as a
// new message to send" (ASSUMED for the new Outlook, Outlook on the web and Mac Mail, which may open it as a file instead: QA-TESTING.md); To and Cc
// when there are any; the subject (RFC 2047 encoded words when it is not plain ASCII, never splitting a character); no From, Date or Message-ID,
// which the mail program sets; then multipart/mixed: the text as UTF-8, and each file with its type and its name (RFC 2231 when the name is not plain
// ASCII), its bytes in base64 lines of 76 characters. A line break in the subject, an address or a file name is refused, so no header can be slipped
// in. Plain JS with no DOM; the admin page imports it (scripts/test-eml-draft.js reads every draft back with a MIME reader of its own).
import { PLAIN_ADDRESS, addressDomain } from '../access/mail-domains.js';

/** The longest line of a message's own headers (RFC 5322's SHOULD). */
const HEADER_LINE = 78;
/** The bytes of one RFC 2047 word: 42 bytes are 56 base64 characters, and a word of 68 fits after "Subject: " within 78. */
const WORD_BYTES = 42;
/** A base64 line of 76 characters holds 57 bytes. */
const LINE_BYTES = 57;
const PLAIN = /^[\x20-\x7e]*$/;

const refuse = (words) => { throw Object.assign(new Error(words), { code: 'invalid-value' }); };

/** Bytes as base64, in lines of at most 76 characters joined by CRLF. @param {Uint8Array} bytes */
function base64Lines(bytes) {
  const lines = [];
  for (let at = 0; at < bytes.length; at += LINE_BYTES) {
    lines.push(btoa(String.fromCharCode(...bytes.subarray(at, at + LINE_BYTES))));
  }
  return lines.join('\r\n');
}

/**
 * A header's text: as it is when it is plain ASCII (and holds no "=?"), else RFC 2047 encoded words (UTF-8, base64), each of whole characters,
 * joined by CRLF and a space (a folded line).
 * @param {string} text
 */
export function encodeHeaderWords(text) {
  const value = String(text ?? '');
  if (PLAIN.test(value) && !value.includes('=?')) return value;
  const encoder = new TextEncoder();
  const words = [];
  let bytes = [];
  const flush = () => { if (bytes.length) words.push(`=?utf-8?B?${btoa(String.fromCharCode(...bytes))}?=`); bytes = []; };
  for (const character of value) {
    const encoded = [...encoder.encode(character)];
    if (bytes.length + encoded.length > WORD_BYTES) flush();
    bytes.push(...encoded);
  }
  flush();
  return words.join('\r\n ');
}

/** One header, folded at its spaces so that each line is at most 78 characters where a space allows it. @param {string} name @param {string} value */
function header(name, value) {
  if (value.includes('\r\n')) return `${name}: ${value}`; // (already folded: encoded words)
  const lines = [];
  let line = `${name}:`;
  for (const token of value.split(' ')) {
    if (line.length + 1 + token.length > HEADER_LINE && line.length > name.length + 1) { lines.push(line); line = ''; }
    line += ` ${token}`;
  }
  lines.push(line);
  return lines.join('\r\n');
}

/** The addresses as one header's value: each one plain address, refused otherwise. @param {string[]} addresses */
function addressList(addresses) {
  for (const address of addresses) if (!PLAIN_ADDRESS.test(String(address)) || addressDomain(address) === null) refuse(`"${String(address).replace(/[\r\n]+/g, ' ')}" is not one email address.`);
  return addresses.join(', ');
}

/** A parameter of a part's header: quoted when the value is plain ASCII, RFC 2231 (name*=utf-8''...) otherwise. @param {string} name @param {string} value */
function parameter(name, value) {
  if (PLAIN.test(value)) return `${name}="${value.replace(/(["\\])/g, '\\$1')}"`;
  return `${name}*=utf-8''${encodeURIComponent(value).replace(/['()*!]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`)}`;
}

const newBoundary = () => `----=_PMS_${globalThis.crypto.randomUUID().replace(/-/g, '')}`;

/**
 * The draft as text (CRLF line ends). `to` may be empty (the person fills it in Outlook); `cc` is the sender's own address or nothing. Throws in words,
 * making nothing, for a subject of more than one line, a recipient that is not one plain address, or a file name with a line break.
 * @param {{ to: string[], cc?: string[], subject: string, text: string, files: { name: string, mime: string, bytes: Uint8Array }[], boundary?: string }} draft
 */
export function emlDraft({ to, cc = [], subject, text, files, boundary = newBoundary() }) {
  if (/[\r\n]/.test(String(subject ?? ''))) refuse('The subject must be one line.');
  for (const file of files) if (/[\r\n\0]/.test(String(file.name))) refuse(`"${String(file.name).replace(/[\r\n\0]+/g, ' ')}" is not a file name the app makes.`);
  const head = [header('X-Unsent', '1')];
  if (to.length) head.push(header('To', addressList(to)));
  if (cc.length) head.push(header('Cc', addressList(cc)));
  head.push(header('Subject', encodeHeaderWords(subject)), header('MIME-Version', '1.0'), `Content-Type: multipart/mixed; boundary="${boundary}"`);
  const body = new TextEncoder().encode(String(text ?? '').replace(/\r?\n/g, '\r\n'));
  const parts = [
    ['Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', base64Lines(body)].join('\r\n'),
    ...files.map((file) => {
      const type = String(file.mime).split(';').map((piece) => piece.trim()).filter(Boolean).join('; ');
      return [`Content-Type: ${type}; ${parameter('name', file.name)}`, `Content-Disposition: attachment; ${parameter('filename', file.name)}`, 'Content-Transfer-Encoding: base64', '', base64Lines(file.bytes)].join('\r\n');
    }),
  ];
  return `${head.join('\r\n')}\r\n\r\n${parts.map((part) => `--${boundary}\r\n${part}\r\n`).join('')}--${boundary}--\r\n`;
}

/** The draft as a file to save: message/rfc822. @param {Parameters<typeof emlDraft>[0]} draft */
export const emlBlob = (draft) => new Blob([emlDraft(draft)], { type: 'message/rfc822' });

/**
 * The download's name: results-draft-<client>-<date>.eml, the client in lower-case letters, digits and dashes (accents dropped).
 * @param {string} client @param {string} date yyyy-mm-dd
 */
export function draftFileName(client, date) {
  const slug = String(client ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return `results-draft-${slug ? `${slug}-` : ''}${date}.eml`;
}
