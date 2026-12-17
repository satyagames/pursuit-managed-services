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
team-added or test. The participant page's build leaves the list out.

Setup's **Lists** card makes the list. In the Admins card, **Site groups and permissions** gives "PMS access managers" the **PMS add only** level
(add and read, never change or delete) on it. When Setup makes the list it also asks for item-level read security (`ReadSecurity` 2, "Read items
that were created by the user"), so each sender reads only their own rows. **That setting is ASSUMED until it is tried on the PCOE site**: if the
site refuses it, set Read access in the list's Advanced settings by hand.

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
