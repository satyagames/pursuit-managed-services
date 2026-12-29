# The access email's Send: SharePoint Server's own SendEmail

Prompt 70 (it replaces Prompt 69's mail outbox and Power Automate flow). On the admin page, **Give access** and **Add user** in People, and a client's
team, show the access email after a change (the person, their role, where and until when). **Send** asks the site's own SharePoint Server to send
that message at once, through the farm's outgoing e-mail, then writes one row to the mail log (`PMSMailOutbox`) saying what SharePoint answered.
**Open email draft** and **Copy message** stay as the fallback. Setup's **Email sending** card says whether sending works, sends a test to the site
owner, asks the farm administrator for what is missing, and deletes old log rows.

Why this way, and not a flow or Microsoft Graph, is in [DECISIONS.md](DECISIONS.md#the-access-email-is-sent-through-sharepoint-servers-own-sendemail-prompt-70).
The list's columns are in [SHAREPOINT-LISTS.md](../SHAREPOINT-LISTS.md).

## What Send does

The code is `migration/src/lib/data/mail.js` (the one request and what its answer means; passed on by the staff pages' door
`migration/src/lib/data/staffService.js`, not by `dataService.js`, so the participant page carries none of it), `migration/src/lib/access/mail-send.js` (the rules and
words), `migration/src/admin/EmailPanel.svelte` (the admin page's panel) and `migration/src/setup/EmailSendingCard.svelte` (Setup's card).

**A press of Send** (`sendMail`), for a person who may give access (`team.assign` or `users.manage`: Super admins and Admins):

1. Refuses, in words, before anything is sent: a kind it does not know; not one address ("This is not one email address, so the app does not send to
   it. Use Open email draft instead.": no list, no `;` or `,`, no space or line break, so a header cannot be slipped in); a copy to anyone but the
   sender ("The copy goes to you or to no one."); a subject over 200 characters or of two lines, or a body over 8,000 ("This message is too long to
   send. Shorten it, or use Open email draft."); a recipient who is not in PMSUsers at that address ("This person is not in People with this email
   address, so the app does not send to it. Use Open email draft instead."). A test goes only to the person who sends it.
2. Sends a press once. The same RequestId again (a double click, while the first is still sending, or later) is the first result; the log is read
   once (one `$batch`, by `RequestId` and by `ToEmail`, both indexed, naming their columns), and a row with this press's RequestId is that result.
   The same kind and subject to the same person, not Failed, within two minutes (in this page's memory or in the log) is refused: "This message is
   already on its way."
3. Sends it: `POST {site}/_api/SP.Utilities.Utility.SendEmail`, verbose JSON, with the request digest: To one address, CC the sender (or none), the
   subject, the HTML body, the header `content-type: text/html`, and the header `Reply-To` the sender. **Never a From**: the farm sends from its own
   outgoing address, and one of our own could be refused or would be a spoof. A stale digest (403 "security validation") is renewed and the message
   sent once more; there is no other try, for a second could mail twice.
4. Writes one log row, `AppId` `mail-` and the RequestId: `Sent`, `Failed` (SharePoint's words in `Error`) or `Unconfirmed`. If the row cannot be
   written after a message went, Send still says it went, and adds "Sent, but the record could not be saved."
5. Writes one audit line (`access-email`): Detail "Sent to mail server", "Send failed" or "Send unconfirmed". People's history shows "Email sent to
   mail server" and so on. Nothing says "delivered".

## What SharePoint's answer means

| SharePoint answers | It means | The log | The panel says | Send again |
|---|---|---|---|---|
| 200, `{"d":{"SendEmail":null}}` (what PCOE answered, 17 Dec 2026), or anything but false | the farm accepted the message for its mail server | Sent | "Sent to the mail server for *address* at *10:42*. It should arrive within a few minutes; check Junk if it does not." The button says Sent. | after 2 minutes, "Send again sends a second copy." |
| 200, `{"d":{"SendEmail":false}}` or `{"value":false}` | refused | Failed | "Not sent: SharePoint did not accept the notification email." | at once |
| 403 "Access denied" (`UnauthorizedAccessException`) | the account may not send (on PCOE only site owners and site collection admins could, QA 329) | Failed | "Not sent: SharePoint on this site lets only its owners send mail. Ask a site owner to send it, or use Open email draft." | at once |
| any other 4xx (a 429 too) | refused | Failed | "Not sent: *SharePoint's words*." | at once |
| a 500 whose words mention e-mail or SMTP | the farm has no outgoing e-mail (ASSUMED wording until a farm shows it) | Failed | "Email sending is not set up on this server yet. Ask the farm administrator to turn on outgoing e-mail, or use Open email draft." | at once |
| 404 or 410 | there is no SendEmail here: the site may have moved to SharePoint Online | Failed | the same; Setup says why | at once |
| any other 5xx, a dropped connection, a time-out, a reply that is not JSON | the farm may or may not have sent it | Unconfirmed | "Could not confirm that it was sent. Check with *address* before you send it again." | after 2 minutes |

A press refused before it was sent says why: "Your access does not allow sending this." for anyone the write guard refuses, or the check's words
above. The panel says each state in words and an icon in a `role="status"` line, never by colour alone.

**"Sent" is "sent to the mail server".** A 200 means the farm accepted the message for its SMTP server. It does not mean it arrived: the mail server
may queue, refuse or file it as Junk. The app never says "delivered" or "arrived" ("should arrive" is a promise of when, not a claim).

**The sender.** The person sees the farm's outgoing From address (set by the farm administrator), not the admin's. So the message names the admin in
its own text, the admin is copied, and `Reply-To` is the admin, so that a reply goes to them. **Reply-To is ASSUMED** until it is tried: a farm may
drop it ([QA-TESTING.md](../QA-TESTING.md)). On 17 Dec 2026 a message the site's owner sent to their own address showed them as the sender; what
another recipient sees is not known yet.

**The write guard** (`lib/access/guard.js`) asks the same at the request: a `POST` to `SP.Utilities.Utility.SendEmail` only for those who may give
access (everyone else gets `AccessDenied`, and nothing is sent), one address in To, a copy and a Reply-To of none or the sender, no From and no Bcc,
no other header, a one-line subject, the lengths. A log row may only be added (`team.assign`), as `Sent`, `Failed` or `Unconfirmed`; nobody changes
or deletes one through the admin page.

## What the farm needs

- **Outgoing e-mail** for the web application that hosts the site: Central Administration > Application Management > Manage web applications >
  select it > Outgoing E-Mail, with an SMTP server and a From address.
- **The SMTP server lets the SharePoint front-end servers relay** to the firm's addresses.
- **Who may send**: SharePoint decides. On PCOE (4 Nov 2026) an Admin who was not a site owner got 403 even as a Super admin; Send then says so in
  plain words. To let Admins send, the farm or site owner must give them what SendEmail asks for; the app changes no permission for it.

When outgoing e-mail is off, Setup's card shows this request for the farm administrator, with a Copy button: "Please configure Outgoing E-mail
Settings for the web application that hosts this site (Central Administration > Application Management > Manage web applications > Outgoing
E-Mail), with a From address, and allow the SharePoint front-end servers to relay through the SMTP server."

## Setup's Email sending card

In the Set up group, after Admins. Only a site owner may use it (the gate of the Manage cards, `lib/setup/destructive.js`). **Read the state** reads
the log whole and lists the newest 10 messages (to, kind, status, time); **Send a test email** sends a test to the signed-in owner's own address,
with no copy, says the result in the panel's words, and adds the farm's version when `/_api/contextinfo` gives it (`LibraryVersion`). The card says
one of:

| State | When | The overview's rail |
|---|---|---|
| Not set up | the log list is not there ("Apply the lists first.") | Optional |
| Not tested | no test row, or the newest is Sent but older than 30 days | Optional |
| Ready | the newest test row is Sent and under 30 days old | Ready |
| Not working | the newest test row is Failed or Unconfirmed (its reason is shown) | Needs attention, with the next step "Email sending is not working: look at the newest test email's reason." |

**Tidy up** deletes log rows older than 30 days, whatever their status, but never the newest Sent row, with a preview first (Setup's usual
destructive pattern; no backup).

## The list and who may use it

`PMSMailOutbox` (schema version 13, unchanged by Prompt 70 but for the words Status may hold): AppId, RequestId, ToEmail, CcEmail, Subject, BodyHtml,
Kind, TargetUser, RequestedBy, RequestedAt, Status, SentAt, Error. Status is Sent, Failed or Unconfirmed; Kind is given, changed, removed, off, on,
team-added, test or (Prompt 75) results. The participant page's build leaves the list out.

Setup's **Lists** card makes the list. In the Admins card, **Site groups and permissions** gives "PMS access managers" the **PMS add only** level
(add and read, never change or delete) on it. When Setup makes the list it also asks for item-level read security (`ReadSecurity` 2, "Read items
that were created by the user"), so each sender reads only their own rows. **That setting is ASSUMED until it is tried on the PCOE site**: if the
site refuses it, set Read access in the list's Advanced settings by hand.

## Results email (Prompt 75)

Results → Sessions → **Download** (and the Live display's Download, the same dialog) has **Send by email**, and Results → **Dashboard** has **Send by email** beside Export report. Both open the same
compact dialog (`migration/src/admin/ResultsEmail.svelte` in `admin/ui/Modal.svelte`, drawn as its `SEND_DIALOG` says; Prompt 80). **Send email** is alone
in its bottom row, an X closes it, and from Download **Back to downloads** at the top left goes back to the files.

**Open as Outlook draft** is a button of the Download dialog, beside **Send by email**: it makes the draft with every file the dialog offers, the
sender copied and no recipient, and the line under it says how many. The leader report and All answers name guests, so it asks first: **Leave them out**
makes the draft with the other three, **Include them** with all five. With Hide names on, and always on the Live display, it does not ask. The Dashboard has no Download dialog, so its Send by email dialog says "Send emails a link. Open as Outlook draft attaches the files
themselves." and carries the button itself. Neither button shows to a person without `results.export` there (`mayEmailResults`).

**Why two ways.** SharePoint Server's SendEmail carries a subject, an HTML body, To and CC, and **no attachment**. So **Send** stores the chosen files
in the report library and emails each recipient links to them; **Open as Outlook draft** makes an `.eml` file with the files themselves attached,
which the person opens in Outlook and sends from their own mailbox. The owner's decisions R1 to R5 are in
[DECISIONS.md](DECISIONS.md#results-by-email-prompt-75).

**Who may send** (R3): whoever may download that session's results, `results.export` for its client, session and day; for the Dashboard's report,
`results.export` anywhere. No cell of the role matrix changed. The write guard opens a "results window" for that place
(`guard.results(target)`, asked by the data layer's `sendResultsEmail`), and only while it is open does it hold SendEmail to the results email's
rules instead of the access email's.

**To whom** (R2): one plain address each, on a domain Setup lists (Setup → Email sending → **Allowed email domains**; `deloitte.com` when none is
listed). A subdomain is allowed only when it is listed itself: `us.deloitte.com` is refused until it is listed. Look-alikes (`deloitte.com.evil.test`,
`evil-deloitte.com`), a trailing dot, a display name and two addresses are refused. A recipient need not be in People. The list is one item of the
settings list (`PMSAppSettings`, AppId `mail-domains`, JSON in its Title), read when the step opens (`migration/src/lib/access/mail-domains.js`);
a list that cannot be read is the default. Up to 10 recipients, up to 6 files, each at most 25 MB and 40 MB together.

**Names** (R4): the files are the Download's files, made the same way. The PDF pack, the PowerPoint pack and the summary CSV never hold a guest's
name. The leader report and All answers do: they are off at first, say "Includes names", and ticking one asks once. With **Hide names** on, those
files number everyone Guest 1, Guest 2, as the Download does.

**A press of Send:**

1. Checks the press: a recipient, a subject of one line, a body within 8,000 characters, one to six files, and no web address typed into the text
   (a mail program would make it a link). Then reads People once, to say who cannot open the links ("X can't open the links: they don't have access
   to the results site."), with **Send anyway** and **Send an Outlook draft instead**; a read that is refused only says the app could not check.
2. Makes the files in the browser, then stores them in the report library (`storeReportFiles`, the staff door): the library's folder and the write
   token are asked for together, then one upload each, under a name made from the file's bytes (`r-<10 hex>-<10 hex>.<pdf|pptx|csv>`), so the
   same file is stored once and an upload sent twice writes the same bytes.
3. Sends one message to each recipient, one after another, a second apart (`sendToEach` in `migration/src/lib/access/mail-send.js`), each through
   the access email's own `sendMail`: a RequestId each (a double press is the first press), the two-minute rule, a stale digest renewed once and no
   other try. To one address; CC the sender on the first message that goes, with **Copy me** (on at first); Reply-To the sender; never a From or a
   Bcc. The body is the person's text, every character escaped and its line breaks kept, then a list of the links with each file's name and size
   (`bodyHtml` in `migration/src/lib/access/results-mail.js`).
4. Writes one log row for each recipient (Kind `results`, TargetUser the session's id or `dashboard`) and one audit line for the press
   (`results-email`), counts only: "2 sent to the mail server, 0 failed, 0 unconfirmed".
5. Says each recipient's line in the access email's words: "Sent to the mail server for *address* at *time*", "Not sent: *why*", or "Could not
   confirm that it was sent. Check with *address* before you send it again." Never "delivered". **Send again** goes only to those that failed or
   were unconfirmed, and asks first when any was unconfirmed.

**The guard's backstop**, while the results window is open: every rule of the access email (one address in To, the copy and Reply-To the sender's
own, no From or Bcc, no other header, the lengths), and To on an allowed domain, a body whose only markup is line breaks, one list and links, every
link a report file in the report library (on this page's own site, when the page has one), and no other web address in the text.

**The report library** (`PMSReportFiles`, under the copy's prefix): a document library Setup's **Lists → Create** makes. Its permissions (Setup's
**Site groups and permissions**): PMS staff Contribute, PMS leadership Read, the participants none; so a link opens only for staff and leadership,
with their own sign-in. Setup's Email sending card says whether it is there and how many files it holds, and moves the files made more than 30 days
ago to the site's recycle bin. **ASSUMED** until tried on the PCOE site: the library is made by `/web/lists` with BaseTemplate 101, its folder is
read by its title, and a link of the form `{site}/<library>/<name>` opens the file for a member of PMS staff (QA-TESTING.md, Prompt 75).

**Open as Outlook draft** (`migration/src/lib/exports/eml-draft.js`): an `.eml` named `results-draft-<client>-<date>.eml`, `X-Unsent: 1`, To
and Cc when there are any, the subject (RFC 2047 when it is not plain ASCII), no From, Date or Message-ID, the text ("The files are attached."),
and each file base64 with its name (RFC 2231 when it is not plain ASCII), CRLF throughout. Outlook for Windows opens it as a new message
(**ASSUMED** for the new Outlook, Outlook on the web and Mac Mail, which may open it as a file instead: the step says so). It is logged as one
audit line, `results-email-draft`, and nothing is sent. With no recipients, To is left for Outlook and the address check does not run.

**On the local server** the files go to the server's report folder (`report-files` beside its data, not committed) and the links to
`/api/uploads/report/<name>`; the allowed domains are the default. The tests: `scripts/test-results-mail.js` (the words, the domains, the body),
`scripts/test-results-guard.js` (the guard), `scripts/test-results-send.js` (each recipient on the mocked SharePoint), `scripts/test-report-files.js`
(the library), `scripts/test-eml-draft.js` (the draft, read back), `scripts/test-results-email-step.js` (the step's rules),
`scripts/test-results-email-dialog.js` (the compact dialog, its openers, the draft from the Download dialog),
`scripts/test-mail-domains-setting.js` (Setup's half) and `scripts/migration-tests/results-email.spec.ts` (the step in a browser).

## The fallback, and SharePoint Online

**Open email draft** and **Copy message** always work: the sender's own mail program sends the message. They are the way when the farm has no
outgoing e-mail, when SharePoint refuses the sender, and when a message is Unconfirmed.

`SP.Utilities.Utility.SendEmail` works on SharePoint Server (on premises). On SharePoint Online Microsoft retired it for custom callers on 31 Oct
2025; if the site moves there, Send answers 404 or 410 and the card says so. Prompt 69's design is the way back: the page adds a row to the outbox
and one Power Automate flow, a site owner's, sends it (in git history: `docs/MAIL-FLOW.md` at commit `b3c374b`, and `lib/access/mail-queue.js`).
Cloud flows cannot reach an on-premises SharePoint, which is why it is not used now.

No PIN, QR code, participant link or another person's data is ever in a message: the access email names the person's own role, places and dates.

## On the local server

`server/send-email.js` stands in for SendEmail, under the local server's `/api`: `POST /api/contextinfo` hands out a write token, and
`POST /api/SP.Utilities.Utility.SendEmail` checks it and the body's shape, and appends each message to `mail-sent.jsonl` beside the data. It sends no
mail. `PMS_SEND_EMAIL` chooses the answer: `send` (the default, `{"d":{"SendEmail":null}}`), `not-configured` (500, the farm's e-mail words), `error`
(500, other words), `bad-digest` (403 once, then send), `refuse` (`{"d":{"SendEmail":false}}`), `unreadable` (200, not JSON), `drop` (the connection
closes), `slow` (send, after 3 seconds) or `gone` (404). The server says which at start-up. The mocked SharePoint (`scripts/sharepoint-fake.js`)
answers through the same stand-in (`fake.mail.mode`, `fake.mail.sent`). The tests are `scripts/test-send-email.js` (the request and each answer),
`scripts/test-mail-send.js` (the rules, the panel's and the card's states and words) and the list's `scripts/test-schema-13.js`.
