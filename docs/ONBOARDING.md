# Adding a person: the app's role and the SharePoint site are two steps

A role in **People** (Producer, Designer, Admin, Leadership, Super admin) decides what a person may do **inside** the app. It does not give them access to the
PCOE SharePoint site, where the pages (`index.html`, `admin.html`, `setup.html`) and the eighteen lists live. A person needs both. The app does not do the
second step: a Super admin does, in the app's own SharePoint groups (Prompt 27). Those groups are made once, by a site owner, with **Apply** on the Setup page.
The site also holds other, unrelated content, so nobody belongs in the site's built-in Members or Visitors for the sake of this app.

*(Every SharePoint step of Prompt 27 is ASSUMED until tried on the real site: [QA-TESTING.md](../QA-TESTING.md).)*

## Which message means what

| What the person sees | Where | What it means | What to do |
|---|---|---|---|
| "Sorry, this item hasn't been shared with you" | SharePoint's own page, before the app loads | They are not on the PCOE site (or not at a level that opens the page). The app never started. | Add them to the site: the steps below. A role in People does not fix this. |
| "You do not have access to *the app* yet" | The app's No access screen | They can open the site, but have no role in People. | A Super admin gives them a role (People, then Give access). |
| "Your access to *the app* is turned off" / "has changed" | The app's No access screen | Their row is turned off, or has no current role, or the end date passed. | A Super admin turns the row on or gives a role again. |
| The page opens but a screen is empty or refuses to save | The app | Usually a role that does not cover that client or session, or site access too low for the lists. | Check the role's client; then the site level below. |

A person who sees the app's No access screen already has site access.

## Add a person to the site

1. Give them their role in the app: **People**, the person, **Give access**. An Admin stops here: the person now shows under **Waiting for site access** until a Super admin finishes.
2. A Super admin opens the person in **People**. With Setup's switch on, **Check and fix** (or any change a Super admin makes there) adds them to the right groups, and you are done. Otherwise, press **Open site groups**. It copies the person's email and opens the group's SharePoint page.
3. Choose **New**, paste the email, and choose **Share**. Ask them to reload the page they were trying to open.

**Check site access** on the People page (a Super admin's) lists who is waiting, who has more access than the role says, and who is in a group but not in People. It only reads.

## The group each role needs

| Role in the app | Group | Why |
|---|---|---|
| Super admin, Admin | **PMS staff** and **PMS access managers** | The admin page writes sessions, content and the visit log; these two also write the people lists. |
| Producer, Designer | **PMS staff** | The admin page writes sessions, content and the visit log, and the library for pictures. |
| Leadership | **PMS leadership** | Leadership reads results, the dashboard and the exports; nothing is written. |
| Participants (iPads, the participant link) | **PMS participants**, by a site owner or as IT's directory group | The participant page saves answers and the visit log. It cannot read the five secret lists. |

**PMS super admins** owns the three groups a Super admin changes; a site owner alone chooses who is in it, and in PMS participants. What each group holds on each list is printed on the Setup page and in [SHAREPOINT.md](SHAREPOINT.md#who-may-do-what).

## Email the person

Every screen that changes a person's access (Give access, Make Super admin or Admin, Remove, Turn access off and on, the switch of an extra, and a
client's Add to team and Remove) offers one box: **Email them about this**. It is unticked every time the screen opens, and nothing remembers it; only
a Super admin or an Admin sees it. Nobody types an address: the line under the box shows the person's (from People) and says a copy comes to you
(your sign-in's).

Ticked, the message appears under the change once it has saved, never before, in a box you may edit. **Send** (Prompt 70) asks the
site's own SharePoint Server to send it at once, to the person, with a copy to you ([MAIL.md](MAIL.md)). It comes from the farm's own From
address, so the message names you in its text, and a reply goes to you when the farm keeps the Reply-To. The line under the buttons says "Sent to
the mail server for *address* at *10:42*. It should arrive within a few minutes; check Junk if it does not.", "Not sent: *the reason*." or
"Could not confirm that it was sent. Check with *address* before you send it again."; Send again comes two minutes after a message that went, so
the person is not mailed twice by accident. On PCOE SharePoint let only site owners send mail (tested 4 Nov 2026): anyone else sees "Not sent:
SharePoint on this site lets only its owners send mail. Ask a site owner to send it, or use Open email draft." When the farm has no outgoing
e-mail, Send says "Email sending is not set up on this server yet." **Open email draft** opens the message in your own mail program, to the person
with a copy to you: you press Send, so it comes from your own address under your own name. **Copy message** puts it on the clipboard for Teams or
anywhere else. Each press writes one line in the person's history ("Email sent to mail server", "Email send failed", "Email send unconfirmed",
"Email draft opened", "Email message copied"); none says the message was delivered.

| Change | What the message says |
|---|---|
| A role given (Give access, Make Super admin, Make Admin) | who gave which role, what the role lets them do, which clients, any end date, the admin page's link |
| A role changed (an extra switched) | the role it is now, what it lets them do, the link |
| A role removed | which role was removed and who to ask; no link |
| Access turned off | that it was turned off and who to ask; no link |
| Access turned on | that it is on again, their roles, the link |
| Added to a client's team | the role on the team, the client or sessions, the link |

A message with the link says to sign in with the work account it came to, that opening the link does not give access (SharePoint decides who may
enter), and to ask a Super admin if SharePoint says "Sorry, this item hasn't been shared with you". When **Check site access** has just found the
person waiting for their groups, it adds that they may not be able to open it until a Super admin adds them; nothing is read to know it. A message
never holds a PIN, a QR code, a participant link or anyone else's details. A long client list becomes a count, so that the draft fits; the box says so.

## A site that already has people: the existing PCOE site

Apply removes nobody: people who reach the app through the site's Members or Visitors keep working. When ready, the owner moves them into the PMS groups (**Check site access** lists them as waiting, whichever other group they are in), then presses **Remove the site's groups** on the Setup page. That takes the site's own groups off the app's lists and folder only; it changes nothing else on the site, and until it is pressed anyone in Members can still read the five secret lists.

## What the person sees once they are in

Their role is beside their name in the admin page's bar: "Producer · Kroger", "Admin · All clients", and "Ends 12 Dec" when it ends within 14 days.
Pressing it opens **Your access**: what they can do, what is not available to them and who does it, and "Need a different role? Ask a Super admin.",
with **Copy my details** to paste into a message. A first visit, and the first visit after a change of role, starts with a one-line welcome saying the
same. A role given in People shows when their page next reads their access (a reload, or a tab opened five minutes or more after the last read); nothing about it reaches the site's groups (the two steps above).

## When a role does more or less than this page says (Prompt 65)

A site owner can change what each role may do, on Setup's **Access management** (README.md, "Access management"). A person's **Your access**
names what their role does on this site, with "(view only)" beside what they may look at but not change, and People marks a role the site
changed with "(changed on this site)". A change made there reaches a page that is already open within five minutes. If a person says a tab or a
button is missing that this page describes, ask the site owner whether the grid was changed, before changing their role.

## Giving and removing roles in People (Prompt 33)

Open the person in **People**. **Super admin** and **Admin** for all clients are switches: turning one on gives the role at once; turning one off asks
first, naming the person and the role. A switch you cannot move (your own roles, the last Super admin, or you are not a Super admin) is greyed with the
reason beside it. A role for one client is removed with the round red minus beside it, which also asks first. The person's **History of changes** is
folded at the foot of their page: press it to read it; it is closed again on your next visit.

## Showing results in the room (Prompt 34)

Open **Results**, a session, then **Live**. Follow the three steps: check how many have answered (**Refresh** reads again), choose the wall's look
(**Dark** for a projector, **Light** for a bright room) and press **Show the wall full screen**; for a second screen, **Open the wall in a new tab**.
The wall never shows a name. For leaders, choose the packs' look under **Download** (Light prints well) and press **Download PDF pack** or
**Download PowerPoint pack**; **Download CSV** is the table. The same files are under **Downloads** on the session's own page in **Results**,
with the leader report (a PDF; there is no leader report in PowerPoint).

## What a guest does in the Art of Possibility (Prompt 35)

On a laptop or an iPad held sideways the guest sees every sub-process and criterion at once; on a phone or an iPad held upright, one sub-process at a
time. A tap on a box rates it Low, then Medium, then High, then clears it; pressing and holding a box opens the choices. **Next empty box** finds
the next one to rate; **Clear all** is under the three dots and can be undone for eight seconds. Once every box is rated the guest sees their own
ratings at a glance, then presses **Send**.

## Several sessions live at once (Prompt 72)

A Producer goes live with each session from **Today**; several can be live together, up to the limit a site owner sets in Setup (Manage,
Sessions, **Live sessions**; 10 unless changed). Each live session has its own link and QR code (Today's share panel, for the session
chosen): give a room the link of its own session. A guest who opens the plain address with several sessions live is told "Several sessions
are live. Use the link or QR code your facilitator gave you." and sees no list. A session nobody ended takes no guests after its day and
says "Left open" until someone presses End. More: [MULTI-LIVE.md](MULTI-LIVE.md).

## If the error stays

- Ask them to sign out of Microsoft 365 in that browser and sign in with the work account they were added with (a personal account, or a second
  work account, is a different person to SharePoint).
- Press **Check site access**; a person added to the app's People list is in no group until a Super admin adds them.
- A link copied from someone else's browser opens the same page, but still asks SharePoint who you are: the link itself never grants access.
- Wait a few minutes after a change, then reload. Send IT the **Details** (the SPRequestGuid) from the error page if it persists.
  A tenant's sign-in rules can differ: [SHAREPOINT.md](SHAREPOINT.md#sessions-tokens-and-the-403).

## The honest limit

With Setup's switch on, a Super admin's changes put the person in or take them out of the PMS groups by themselves, and their page says **Site access** and which groups. With it off, or when SharePoint does not let that Super admin change a group, the person's page offers **Open site groups** instead. An Admin's changes never touch the site: the person waits for a Super admin.
