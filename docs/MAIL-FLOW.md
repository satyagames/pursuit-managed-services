# The access email's Send: the mail outbox and its flow

Prompt 69. On the admin page, **Give access** and **Add user** in People show the access email after a change (the person, their role, where and
until when). **Send** puts that message in a SharePoint list, the mail outbox (`PMSMailOutbox`, schema version 13); one Power Automate flow, which a
site owner builds once, sends it from its owner's mailbox and marks the row **Sent** or **Failed**. **Open email draft** and **Copy message** stay as
the fallback. Setup's **Email sending** card reads the state, sends a test to the site owner, gives the flow's recipe with this site's names filled in,
and deletes old sent rows.

Why an outbox and a flow, and not another way, is in [DECISIONS.md](DECISIONS.md#the-access-email-is-sent-through-a-mail-outbox-and-one-flow-prompt-69).
The list's columns are in [SHAREPOINT-LISTS.md](../SHAREPOINT-LISTS.md).

## What the app does

The code is `migration/src/lib/access/mail-queue.js` (the rules and words), `migration/src/lib/access/mail-watch.ts` (the reads after a press),
`migration/src/admin/EmailPanel.svelte` (the admin page's panel) and `migration/src/setup/EmailSendingCard.svelte` (Setup's card).

**A press of Send** (`queueMail`), for a person who holds `team.assign` (Super admin and Admin, the "PMS access managers" group):

1. Refuses, in words, before it writes: a kind it does not know; a copy to anyone but the sender ("The copy goes to you or to no one."); a subject
   over 200 characters or a body over 8,000 ("This message is too long to send. Shorten it, or use Open email draft."); a recipient who is not in
   PMSUsers at that address ("This person is not in People with this email address, so the app does not send to it. Use Open email draft
   instead."). A test goes only to the person who sends it.
2. Reads the outbox once (one `$batch`, by `RequestId` and by `ToEmail`, both indexed). A row with this press's `RequestId` is returned as it is, so a
   press that is retried never makes a second row. The same kind and subject to the same person, still Queued or Sending, asked for less than two
   minutes ago, is refused: "This message is already on its way."
3. Adds one row, `Status` Queued, `AppId` `mail-` and the request id (a 409 on it is read back). Then it writes one audit line, Detail "Queued to
   send" (People's history shows "Email queued to send").

A person who is turned off keeps their PMSUsers row (a person is never removed), so a removal or turn-off notice passes the same check.

**After the press** the panel reads the row's `Status`, `SentAt` and `Error` (one request naming those columns) at 3, 6 and 10 seconds, then every
10 seconds, for 3 minutes, through the page's one timer rule (`lib/common/page-watch.ts`), and stops once the row is Sent or Failed. What it says:

| The row | The panel says | Send again |
|---|---|---|
| Queued or Sending, under 3 minutes | "Queued. It should arrive within a minute." | not offered |
| Queued or Sending, 3 minutes or more | "Not confirmed yet. The mail flow may be slow or off, and the message may still arrive. Check before you send it again. Open email draft is the fallback." | after 10 minutes |
| Sent | "Sent to *address* at *10:42*." (the browser's time) | after 2 minutes |
| Failed | "Not sent: *the flow's error*." | at once |

Send again is a new press with a new request id, so it sends a second copy, and says so: "Send again sends a second copy." The panel never says a
message arrived: Sent means Outlook accepted it.

**What stops a press**, in words: no `team.assign` ("Your access does not allow sending this."); the list missing, or SharePoint refusing it (403 or
404), or the site's lists older than version 13 ("Email sending is not set up on this site yet."); anything else ("Not sent: *what SharePoint said*.
Open email draft is the fallback.").

**The admin page's write guard** (`lib/access/guard.js`) refuses, as a backstop, any update or delete of an outbox row through the app, a new row
that is not Queued ("A message is added Queued; only the mail flow marks it."), a copy to anyone but the sender, and a long subject or body. These
checks stop honest mistakes. **They are not the boundary**: anyone who may add rows to the list can skip the page. The flow's checks are the boundary.

## The list and who may use it

`PMSMailOutbox`: AppId, RequestId, ToEmail, CcEmail, Subject, BodyHtml, Kind, TargetUser, RequestedBy, RequestedAt, Status, SentAt, Error. Status is
Queued, Sending, Sent or Failed; Kind is given, changed, removed, off, on, team-added or test. The participant page's build leaves the list out.

Setup's **Lists** card makes the list (**Create**). In the Admins card, **Site groups and permissions**, **Apply** stops it inheriting the site's
permissions and gives "PMS access managers" the **PMS add only** level (add and read, never change or delete); **Remove the site's groups**, a
separate step, then takes away everyone else, so only the site's owners keep Full Control. The flow runs as an owner. When Setup makes the list it
also asks SharePoint for item-level read security (`ReadSecurity` 2, "Read items that were created by the user"), so each access manager reads only the rows
they made. **That setting is ASSUMED until it is tried on the PCOE site** ([QA-TESTING.md](../QA-TESTING.md)): if the site refuses it, set Read
access in the list's Advanced settings by hand. The self-test's permission probe checks the group's level on the list.

## Build the flow

Setup's card shows these steps with this copy's site address and list titles filled in (`flowRecipe`). Here they are with the expressions to copy;
`PMSMailOutbox` and `PMSUsers` stand for this copy's titles, which a prefix or a settings file may change.

1. **Make the flow.** Power Automate > Create > Automated cloud flow. Trigger: SharePoint, **When an item is created**. Site address: the site.
   List name: `PMSMailOutbox`.
2. **One at a time.** In the trigger's Settings, turn **Concurrency control** on and set its degree of parallelism to **1**, so mail leaves one
   message at a time, in order, under Exchange's per-minute limit.
3. **Claim the row.** Add a Condition: `Status` is equal to `Queued`. If no, stop (Terminate, Succeeded). If yes, Update item: `Status` = `Sending`.
   A run that is retried or doubled then finds Sending and sends nothing.
4. **Try and Catch.** Put the next three steps in a Scope named `Try`. Add a second Scope named `Catch`, and in its Configure run after tick
   "has failed" and "has timed out" on `Try`.
5. **Check the recipient (the only real guard).** Anyone who can write the list can skip the page's checks, so the flow checks again.
   - Kind `test`: allowed only when the recipient is the row's Created By:
     `toLower(triggerOutputs()?['body/ToEmail'])` equals `toLower(triggerOutputs()?['body/Author/Email'])`.
   - Any other kind: Get items from `PMSUsers`, Filter Query
     `AppId eq '@{replace(toLower(triggerOutputs()?['body/ToEmail']), '''', '''''')}'`, Top Count 1; the count must be 1. AppId is the person's
     email in lower case; the doubled apostrophe keeps an address like `o'brien@` from breaking the filter.
   - The copy: `toLower(coalesce(triggerOutputs()?['body/CcEmail'], ''))` must be empty or equal the Created By address above.
   - Optional: the recipient ends with your organisation's domain (type it on the card and the step names it).
   - When a check fails: Update item `Status` = `Failed`, `Error` = `Not a known person.`, then Terminate (Cancelled). Do not Terminate as Failed
     first: Terminate ends the whole run, so Catch would never record it.
6. **Send it.** Office 365 Outlook, **Send an email (V2)**: To `ToEmail`; Cc `CcEmail`; Reply To `CcEmail` (a reply goes to the sender, not to the
   flow's owner); Subject `Subject`; Body `BodyHtml` followed by
   `<hr>Sent by the Pursuit Managed Services app for @{triggerOutputs()?['body/Author/DisplayName']}.` (the flow adds it, so a message never claims
   to come from someone else); Is HTML Yes; leave From (Send as) empty, so it goes from the flow owner's own mailbox.
7. **Mark it Sent.** Update item: `Status` = `Sent`, `SentAt` = `utcNow()`.
8. **Record a failure.** In `Catch`: a Filter array named `Find_the_failure`, From `result('Try')`, where `item()?['status']` is equal to `Failed`.
   Then Update item: `Status` = `Failed`, `Error` =
   `take(coalesce(first(body('Find_the_failure'))?['outputs']?['body']?['message'], first(body('Find_the_failure'))?['error']?['message'], 'The flow failed without a message.'), 500)`.
   Never read the error from the send action's own body: when another action failed it is empty.
9. **Who owns it.** The flow's owner needs Full Control on `PMSMailOutbox` and Read on `PMSUsers`. Turn the flow on, and add a co-owner so mail does
   not stop when one person leaves. The Outlook connection belongs to its owner and expires when their password or sign-in changes: open the flow,
   fix the connection, and press Send a test email again.
10. **Test it.** On Setup's card press **Send a test email**. It should say Sent within a minute, and the message should be in your Inbox.

## Setup's Email sending card

In the Set up group, after Admins. Only a site owner may use it (the gate of the Manage cards, `lib/setup/destructive.js`). **Read the state** reads the outbox whole and lists the
newest 20 rows; **Send a test email** queues a test to the signed-in owner, with no copy, and watches it like the panel does. The card says one of:

| State | When | The overview's rail |
|---|---|---|
| Not set up | the list is not there ("Apply the lists first.") | Optional |
| Waiting for the flow | no row Sent in the last 30 days | Optional |
| Ready | a row Sent in the last 30 days | Ready |
| Failing | the newest finished row Failed (its error is shown) | Needs attention, with the next step "Email sending is failing: look at the newest message's error." |

**Tidy up** deletes sent rows older than 30 days, never a Queued, Sending or Failed one and never the newest Sent row, with a preview first (Setup's
usual destructive pattern; no backup, since a sent message is in the flow owner's Sent Items).

## Limits

- Mail is sent from the flow owner's mailbox, with a line saying who it was sent for, and a copy to the sender.
- A data-loss-prevention policy may block the Outlook connector: the card then stays on Waiting for the flow, and Open email draft and Copy message
  still work.
- A message goes only to people already in People, and a test only to the person who sends it.
- The flow, not this app, decides delivery: Sent means Outlook accepted it.
- No PIN, QR code, participant link or another person's data is ever in a message: the access email names the person's own role, places and dates.

## On the local server

`server/mail-flow.js` stands in for the flow: it sends no mail. Every half second it takes each Queued row asked for at least two seconds before,
claims it (Sending), checks the recipient as the flow does (a person in `users.json`, or the sender for a test; the copy empty or the sender's), then
marks it Sent and appends the message to `mail-sent.jsonl` beside the data, or marks it Failed with the reason. The local server has no sign-in, so
`RequestedBy` stands for Created By. `PMS_MAIL_FLOW` chooses: `send` (the default), `fail` (every row Failed, with an error) or `off` (rows stay
Queued, to see "Not confirmed yet"). The server says which at start-up. Its tests are `scripts/test-mail-flow-standin.js`; the rules' are
`scripts/test-mail-queue.js` and the list's `scripts/test-schema-13.js`.
