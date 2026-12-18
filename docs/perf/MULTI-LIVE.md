# Many sessions live at once: what it costs (Prompt 72, Phase 6)

Measured on the mocked SharePoint (`scripts/sharepoint-fake.js`), which counts every request. It is the fake, not the real site: how fast the
farm answers is [QA-TESTING.md](../../QA-TESTING.md)'s to see. The design and each phase's record are in [docs/MULTI-LIVE.md](../MULTI-LIVE.md).

## The load rehearsal

`npm run load:multilive` (`scripts/load-multilive.js`): 10 sessions live, 50 iPads in each, every iPad a page of its own (its own copy of the
data layer), all opening within one minute, then five minutes of waiting and five questions, a minute each. Time is compressed: the run takes
about ten seconds. The figures of one run (the waits are jittered, so the looks and the peaks move a little from run to run):

| What | Measured |
|---|---|
| Sessions live at once | 10 (limit 10; one more: refused: "The limit of 10 live sessions is reached. End one first, or ask a Super admin to raise the limit in Setup.") |
| iPads | 500 (50 in each session), each a page of its own, opening within 60 s |
| Requests to open the page on its session, each iPad | 6 |
| Requests to start a visit, each iPad (the first of a session also marks it in progress) | 4 to 6 |
| Looks a minute while waiting, each iPad (POLL: 3, at most 4) | 3.10 on average, 3.40 at most |
| Looks a minute on a question, each iPad (POLL: 1) | 0.90 on average |
| Requests for each look | 1 |
| Requests to save five answers, each iPad | 5 |
| Reads of the settings item by a look or a save | 0 |
| Most requests in one second: opening / waiting / answering | 119 / 42 / 29 |
| Requests in all | 17524 over 12 minutes of the rehearsal's clock (3.8 s to run) |
| Answer rows, each carrying its own session | 500 of 500 |
| Ending client-3-2026-12-18 | 2 writes, all its own; the other 9 sessions untouched |
| Today's refresh with 9 sessions live | 1 request |
| Setup's Live sessions with 9 sessions live | 2 requests |

"Most requests in one second" counts all the requests of an iPad's step in the second the step began, so the opening minute reads higher than
a real farm would see it: 500 iPads opening inside one minute is about 5,500 requests (6 to open, 4 to 6 to start a visit), 92 a second on
average. Spread over five minutes, as a room really fills, it is 18 a second.

The rehearsal fails, with the sentence, when any of these does not hold: every answer row carries its own session; each session has exactly
its own iPads and answers; ending one session writes only its own row and its own unused codes, and the other nine are as they were; no iPad
looks more often than `POLL` allows and every look is one request; no look and no save reads the settings item; with the limit reached one
more Go live is refused; Today's refresh is one request and Setup's Live sessions two, however many sessions are live.

## The arithmetic

- **Waiting**: 3 looks a minute, one request each. 500 iPads: 1,500 requests a minute, 25 a second.
- **On a question**: 1 look a minute and a save for each answer (one request; the first of a visit carries the write token with it, once
  per page). 500 iPads answering a question a minute: about 8 looks a second and about 8 saves a second.
- **Opening**: 6 requests to open the page on its session and 4 to start a visit (6 for the first iPad of a session, which marks it in
  progress). 500 iPads: about 5,500 requests, once.
- **The admin's screens** do not grow with the number of live sessions: Today's refresh is one request, Results' live refresh one
  (two when more than one session is live), the Live display's one feed of the session it shows.
- **No hot row**: Go live, Stop live and End write the session's own row. The participant's timer and saves never read the settings item;
  the page reads it once as it opens, for the lists' version.

## The journeys, before and after

`npm run perf` on `main` (before) and on this branch (after), 400 ms on every request. Only the rows that moved by more than a rounding:

| Journey | Requests before | after | kB before | after |
|---|---:|---:|---:|---:|
| Welcome, its first minute | 13 | 12 | 18.0 | 13.8 |
| The hub: Welcome, hub, quiz, hub, finale | 12 | 12 | 17.3 | 16.6 |
| Participant boot, a QR scan | 10 | 10 | 14.3 | 14.2 |
| Today | 4 | 4 | 56.0 | 55.9 |
| Results, Sessions, 20 sessions | 9 | 9 | 28.5 | 28.6 |
| Live display, one refresh | 2 | 2 | 9.9 | 10.0 |

`npm run perf -- --check` exits 1 on `main` and on this branch: the targets of [TARGETS.md](TARGETS.md) it misses were missed before this
work. This branch misses none that `main` meets, and meets two that `main` misses (Welcome's first minute: 12 requests for "at most 12", and
its bytes). The look of a waiting page is one read lighter: the settings item is no longer in it.

## Every query on a timer or as a page opens, and its index

SharePoint Server refuses a filtered query over a list of more than the list view threshold (5,000 items by default) unless the filter's
column is indexed. `AppId` is every list's key: indexed and unique. The lists that grow with use are `PMSParticipants` and
`PMSParticipantAnswers` (one row a visit: about 500 on a day of 10 sessions of 50), `PMSGuestQRCodes`, `PMSVisitLog` and `PMSActivities`
(a session owns a copy of its activities).

| Who, when | List | Filter | Index |
|---|---|---|---|
| Participant, opening | PMSAppSettings | AppId | key |
| Participant, opening and each look | PMSClientSessions | AppId (the session of its link or its visit) | key |
| Participant, opening with the plain link, and each look while it waits | PMSClientSessions | IsLive eq 1 | **IsLive, new, indexed** |
| Participant, opening | PMSClients | AppId | key |
| Participant, opening and each look on the hub | PMSActivities | ClientId | indexed |
| Participant, each look | PMSParticipants | AppId (its own visit) | key |
| Participant, a save | PMSParticipantAnswers | none: its own item, by the item's address | none needed |
| Today, each refresh | PMSClientSessions | IsLive eq 1 | indexed |
| Today, each refresh and its load | PMSParticipants | SessionId, of every live session together | indexed |
| Results, live refresh | PMSParticipantAnswers, PMSParticipants | SessionId | indexed |
| Results, live refresh with several live | PMSClientSessions | IsLive eq 1 | indexed |
| Live display, each refresh | PMSParticipantAnswers, PMSParticipants | SessionId | indexed |
| Guests & QR | PMSGuestList, PMSGuestQRCodes | SessionId | indexed |
| Setup, Live sessions | PMSClientSessions | IsLive eq 1 | indexed |
| Go live | PMSClientSessions | AppId, then IsLive eq 1 for the limit | key, indexed |
| End | PMSGuestQRCodes | SessionId | indexed |

Not filtered at all, as before this work: Today's load and Clients read `PMSClients`, `PMSClientSessions` and `PMSActivities` whole, in
pages. A whole list read in pages is not refused by the threshold, but it grows with every session made; it is an open item for the owner,
not changed here.

`IsLive eq 1` is how the data layer filters a Yes/No column, and the mocked SharePoint answers it; that the farm answers it the same way,
and from the index, is a check for the real site ([QA-TESTING.md](../../QA-TESTING.md)).
