// Prompt 75, Phase 2: the rules and words of the results email (lib/access/results-mail.js): who it may go to (an address on an allowed domain, R2),
// the subject and body it starts with and how the edited body becomes HTML, the links to the report files, and the limits on files.
// Run: node --test scripts/test-results-mail.js (part of npm test, group admin).
//
// What this holds: the domain check's edge cases (a look-alike domain, a trailing dot, upper case, a display name, two addresses in one field); the
// recipients' parse (split, trim, de-duplicate, at most 10, each refusal in words); the body escaped with its line breaks and the app's own links
// only; the limits refused before anything is made. What it does not hold: what a mail server does with a message (QA-TESTING.md).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BODY_MAX, DEFAULT_DOMAINS, FILE_MAX, FILES_MAX, RECIPIENTS_MAX, RESULTS_WORDS, SUBJECT_MAX, TOTAL_MAX, bodyHtml, bodyProblem, countProblem, defaultBody,
  defaultSubject, domainProblem, domainsOf, domainsRowTitle, fileLinks, filesProblem, matchesDomain, parseRecipients, subjectProblem, whoCannotOpen,
} from '../migration/src/lib/access/results-mail.js';

const DELOITTE = ['deloitte.com'];

describe('matchesDomain: an address on an allowed domain, and nothing that looks like one (R2)', () => {
  it('a plain address on the domain, in any case', () => {
    assert.equal(matchesDomain('ada.lee@deloitte.com', DELOITTE), true);
    assert.equal(matchesDomain('Ada.Lee@DELOITTE.COM', DELOITTE), true, 'the domain in upper case is the same domain');
  });

  it('a subdomain only when it is listed itself', () => {
    assert.equal(matchesDomain('ada@us.deloitte.com', DELOITTE), false);
    assert.equal(matchesDomain('ada@us.deloitte.com', ['deloitte.com', 'us.deloitte.com']), true);
  });

  it('look-alikes, a trailing dot, a display name, two addresses, and things that are not addresses are refused', () => {
    for (const text of ['a@deloitte.com.evil.test', 'a@evil-deloitte.com', 'a@deloitte.com.', 'a@xdeloitte.com', '"x" <a@deloitte.com>', 'x <a@deloitte.com>',
      '<a@deloitte.com>', 'a@deloitte.com,b@deloitte.com', 'a@deloitte.com;b@deloitte.com', 'a@deloitte.com b@deloitte.com', 'a@deloitte.com\r\nBcc: e@evil.test',
      'a@b@deloitte.com', '@deloitte.com', 'a@', 'deloitte.com', '', ' a@deloitte.com', 'a@deloitte..com', 'a@.deloitte.com']) {
      assert.equal(matchesDomain(text, DELOITTE), false, JSON.stringify(text));
    }
  });

  it('no domain listed: nothing is allowed', () => {
    assert.equal(matchesDomain('a@deloitte.com', []), false);
  });
});

describe('parseRecipients: what the To box takes', () => {
  it('splits on commas, semicolons, spaces and line breaks; trims; lower-cases the domain only; drops a repeat', () => {
    const { ok, bad } = parseRecipients('Ada.Lee@DELOITTE.com; sam@deloitte.com,\n  ada.lee@deloitte.com   kim@deloitte.com', DELOITTE);
    assert.deepEqual(ok, ['Ada.Lee@deloitte.com', 'sam@deloitte.com', 'kim@deloitte.com']);
    assert.deepEqual(bad, []);
  });

  it('says why each refused one is refused, in words', () => {
    const { ok, bad } = parseRecipients('a@gmail.com, not-an-address, "x" <b@deloitte.com>', DELOITTE);
    assert.deepEqual(ok, []);
    assert.deepEqual(bad, [
      { text: 'a@gmail.com', why: 'is not on an allowed domain: deloitte.com' },
      { text: 'not-an-address', why: 'is not one email address' },
      { text: '"x"', why: 'is not one email address' },
      { text: '<b@deloitte.com>', why: 'is not one email address' },
    ]);
    assert.equal(parseRecipients('a@gmail.com', ['deloitte.com', 'us.deloitte.com']).bad[0].why, 'is not on an allowed domain: deloitte.com, us.deloitte.com');
  });

  it('at most 10 recipients: the 11th and later are refused', () => {
    const many = Array.from({ length: 12 }, (_, at) => `p${at}@deloitte.com`).join(', ');
    const { ok, bad } = parseRecipients(many, DELOITTE);
    assert.equal(RECIPIENTS_MAX, 10);
    assert.equal(ok.length, 10);
    assert.deepEqual(bad.map((one) => one.why), ['is one more than the 10 an email may go to', 'is one more than the 10 an email may go to']);
    assert.equal(parseRecipients('p10@deloitte.com', DELOITTE, { already: ok }).bad[0].why, 'is one more than the 10 an email may go to', 'counting the chips already there');
    assert.deepEqual(parseRecipients('p1@deloitte.com', DELOITTE, { already: ok }), { ok: [], bad: [] }, 'one already there is dropped, not refused');
  });

  it('empty text is nothing', () => {
    assert.deepEqual(parseRecipients('  ,;\n ', DELOITTE), { ok: [], bad: [] });
  });
});

describe('the allowed domains: Setup\'s list, kept in the settings item mail-domains', () => {
  it('a domain is checked; at least one; the default is deloitte.com', () => {
    assert.deepEqual(DEFAULT_DOMAINS, ['deloitte.com']);
    assert.equal(domainProblem('deloitte.com'), '');
    assert.equal(domainProblem('us.deloitte.com'), '');
    for (const text of ['deloitte', 'deloitte.com.', '.deloitte.com', 'del oitte.com', 'a@deloitte.com', '-x.com', 'x-.com', 'x..com', '*.deloitte.com', '']) assert.notEqual(domainProblem(text), '', text);
  });

  it('the row\'s Title is JSON of the lower-cased list; a row missing or unreadable is the default', () => {
    assert.equal(domainsRowTitle(['Deloitte.com', 'us.deloitte.com']), '{"domains":["deloitte.com","us.deloitte.com"]}');
    assert.deepEqual(domainsOf({ Title: '{"domains":["deloitte.com","us.deloitte.com"]}' }), ['deloitte.com', 'us.deloitte.com']);
    assert.deepEqual(domainsOf({ title: '{"domains":["deloitte.com"]}' }), ['deloitte.com'], 'the local server\'s field');
    assert.deepEqual(domainsOf(null), DEFAULT_DOMAINS);
    assert.deepEqual(domainsOf({ Title: 'not json' }), DEFAULT_DOMAINS);
    assert.deepEqual(domainsOf({ Title: '{"domains":[]}' }), DEFAULT_DOMAINS, 'never none');
    assert.deepEqual(domainsOf({ Title: '{"domains":["deloitte.com","bad domain"]}' }), ['deloitte.com'], 'a stored word that is not a domain is left out');
    assert.throws(() => domainsRowTitle([]), /at least one/i);
    assert.throws(() => domainsRowTitle(['bad domain']), /not a domain/i);
    assert.throws(() => domainsRowTitle(Array.from({ length: 30 }, (_, at) => `d${at}.example-firm.com`)), /too many/i, 'the Title column holds 255 characters');
  });
});

describe('the subject and the body', () => {
  it('the default subject names the client and the session, on one line of at most 200 characters', () => {
    assert.equal(defaultSubject('session', 'Vine Street Partners', 'Kick-off, 15 Oct 2026'), 'Results: Vine Street Partners, Kick-off, 15 Oct 2026');
    assert.equal(defaultSubject('dashboard', '', 'FY27 Q2'), 'Leadership dashboard report: FY27 Q2');
    const long = defaultSubject('session', 'V'.repeat(300), 'line one\r\nBcc: e@evil.test');
    assert.ok(long.length <= SUBJECT_MAX && !/[\r\n]/.test(long));
  });

  it('the default body names the client, the session and the sender, says the files are linked below, and names no guest', () => {
    const body = defaultBody({ kind: 'session', client: 'Vine Street Partners', session: 'Kick-off, 15 Oct 2026', sender: 'Lee, Ada', appName: 'Pursuit Managed Services' });
    assert.match(body, /Vine Street Partners/);
    assert.match(body, /Kick-off, 15 Oct 2026/);
    assert.match(body, /Ada Lee/, 'the sender by first and last name');
    assert.match(body, /The files are linked below\./);
    assert.match(body, /Pursuit Managed Services/);
    const dash = defaultBody({ kind: 'dashboard', session: 'FY27 Q2', sender: 'Ada Lee', appName: 'Pursuit Managed Services' });
    assert.match(dash, /leadership dashboard report for FY27 Q2/i);
  });

  it('the body becomes HTML by escaping every character and keeping line breaks; links are made only from the app\'s own file links', () => {
    const links = fileLinks([{ name: 'r-0123456789-abcdef0123.pdf', title: 'Leader report (PDF)', size: 2048 }], 'https://pcoe.deloitte.com/sites/pms/PMSReportFiles');
    assert.deepEqual(links, [{ title: 'Leader report (PDF)', url: 'https://pcoe.deloitte.com/sites/pms/PMSReportFiles/r-0123456789-abcdef0123.pdf', size: 2048 }]);
    const html = bodyHtml('Hello <b>team</b> & "all"\r\nSee https://evil.test/x and <a href="https://evil.test">this</a>', links);
    assert.ok(html.startsWith('Hello &lt;b&gt;team&lt;/b&gt; &amp; &quot;all&quot;<br>See https://evil.test/x and &lt;a href=&quot;https://evil.test&quot;&gt;this&lt;/a&gt;'), html);
    assert.equal((html.match(/<a /g) ?? []).length, 1, 'one link: the file\'s');
    assert.match(html, /<a href="https:\/\/pcoe\.deloitte\.com\/sites\/pms\/PMSReportFiles\/r-0123456789-abcdef0123\.pdf">Leader report \(PDF\)<\/a> \(2 KB\)/);
    assert.doesNotMatch(bodyHtml('x', [{ title: '<script>', url: 'https://a.test/r-0123456789-abcdef0123.pdf"onclick="x', size: 1 }]), /<script>|"onclick/, 'a link\'s words and address are escaped too');
  });

  it('the subject and body limits, in words', () => {
    assert.equal(subjectProblem('Results'), '');
    assert.equal(subjectProblem(''), RESULTS_WORDS.noSubject);
    assert.equal(subjectProblem('a'.repeat(SUBJECT_MAX + 1)), RESULTS_WORDS.subjectLong);
    assert.equal(subjectProblem('one\ntwo'), RESULTS_WORDS.subjectLong);
    assert.equal(bodyProblem('a'.repeat(BODY_MAX)), '');
    assert.equal(bodyProblem('a'.repeat(BODY_MAX + 1)), RESULTS_WORDS.bodyLong);
    assert.equal(BODY_MAX, 8_000);
  });
});

describe('the files: their links and their limits, refused before anything is made or sent', () => {
  it('at most 6 files; each at most 25 MB; together at most 40 MB', () => {
    assert.deepEqual([FILES_MAX, FILE_MAX, TOTAL_MAX], [6, 25 * 1024 * 1024, 40 * 1024 * 1024]);
    assert.equal(countProblem(6), '');
    assert.equal(countProblem(0), RESULTS_WORDS.noFiles);
    assert.equal(countProblem(7), 'Choose at most 6 files.');
    const mb = 1024 * 1024;
    assert.equal(filesProblem([{ title: 'PDF pack', size: 25 * mb }]), '');
    assert.equal(filesProblem([{ title: 'PDF pack', size: 25 * mb + 1 }]), 'PDF pack is over 25 MB, too big to send. Download it instead.');
    assert.equal(filesProblem([{ title: 'A', size: 20 * mb }, { title: 'B', size: 20 * mb + 1 }]), 'These files come to more than 40 MB together. Send fewer files.');
  });
});

describe('who can open the links: whoever reads the report library, staff and leadership', () => {
  const users = [{ id: 'ada@deloitte.com', email: 'ada@deloitte.com', name: 'Lee, Ada', status: 'Active' }, { id: 'sam@deloitte.com', email: 'sam@deloitte.com', name: 'Sam Roe', status: 'Active' }, { id: 'off@deloitte.com', email: 'off@deloitte.com', name: 'Off Person', status: 'Disabled' }];
  const assignments = [{ userKey: 'sam@deloitte.com', role: 'Leadership', scopeType: 'client', clientId: 'vine' }, { userKey: 'off@deloitte.com', role: 'Producer', scopeType: 'global' }];
  it('a recipient in People with a current role can; one with none, turned off, or not in People cannot, in words that name no pronoun', () => {
    const cannot = whoCannotOpen(['ada@deloitte.com', 'sam@deloitte.com', 'off@deloitte.com', 'new@deloitte.com'], { users, assignments }, new Date('2026-12-22T10:00:00Z'));
    assert.deepEqual(cannot.map((one) => one.address), ['ada@deloitte.com', 'off@deloitte.com', 'new@deloitte.com']);
    assert.equal(cannot[0].words, 'Ada Lee can\'t open the links: they don\'t have access to the results site.');
    assert.equal(cannot[2].words, 'new@deloitte.com can\'t open the links: they don\'t have access to the results site.');
  });
});
