# Results: BEFORE

Measured by `npm run perf:results` (`scripts/perf-results.js`): the built admin page in Chromium on the local PCOE site (the mocked SharePoint behind real HTTP), scenario `results-design`, signed in with the PIN (every client), 400 ms added to every REST request. It is the fake, not the real site; times move a few hundredths of a second from run to run, the counts do not.

| Journey | Requests | Lists read | Longest chain | kB received | Session list (s) | First card (s) | First chart (s) | Network quiet (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (a) Open Results (Sessions) | 12 | 19 | 6 | 9.5 | 2.55 | 2.55 | 2.55 | 2.50 |
| (b) Open the Dashboard | 4 | 4 | 3 | 3.9 |  | 1.27 | 1.27 | 1.24 |
| (c) Sessions to Dashboard | 4 | 4 | 3 | 3.9 |  | 1.30 | 1.30 | 1.25 |
| (c) Dashboard back to Sessions | 12 | 19 | 6 | 9.5 | 2.50 | 2.50 | 2.50 | 2.48 |
| (d) Open a second session (ended) | 6 | 7 | 4 | 4.7 |  | 1.70 | 1.69 | 1.67 |
| (e) Refresh | 17 | 25 | 6 | 14.2 |  |  |  | 2.50 |
| (f) Leave Results and come back | 12 | 19 | 6 | 9.5 | 2.51 | 2.51 | 2.51 | 2.49 |

The waterfalls (each line a request: its depth in the chain, then the lists it read; a `$batch` reads several):

**(a) Open Results (Sessions)**

```
1: AppSettings
1: ClientSessions + Clients
2: GuestQRCodes
3: ClientSessions
3: Participants
3: ParticipantAnswers
3: ClientSessions
4: Activities
4: Activities + Clients
5: ActivityQuestions + AnswerOptions
5: ActivityQuestions + AnswerOptions
6: ClientSessions + Participants + ParticipantAnswers + Activities
```

**(b) Open the Dashboard**

```
1: AppSettings
2: SessionSummary
2: Clients
3: ClientSessions
```

**(c) Sessions to Dashboard**

```
1: AppSettings
2: SessionSummary
2: Clients
3: ClientSessions
```

**(c) Dashboard back to Sessions**

```
1: AppSettings
1: ClientSessions + Clients
2: GuestQRCodes
3: ClientSessions
3: Participants
3: ParticipantAnswers
3: ClientSessions
4: Activities
4: Activities + Clients
5: ActivityQuestions + AnswerOptions
5: ActivityQuestions + AnswerOptions
6: ClientSessions + Participants + ParticipantAnswers + Activities
```

**(d) Open a second session (ended)**

```
1: GuestQRCodes
2: ClientSessions
2: Participants
2: ParticipantAnswers
3: Activities
4: ActivityQuestions + AnswerOptions
```

**(e) Refresh**

```
1: AppSettings
1: ClientSessions + Clients
2: GuestQRCodes
3: ClientSessions
3: Participants
3: ParticipantAnswers
3: ClientSessions
3: ClientSessions
3: Participants
3: ParticipantAnswers
4: Activities
4: Activities + Clients
4: Activities
5: ActivityQuestions + AnswerOptions
5: ActivityQuestions + AnswerOptions
5: ActivityQuestions + AnswerOptions
6: ClientSessions + Participants + ParticipantAnswers + Activities
```

**(f) Leave Results and come back**

```
1: AppSettings
1: ClientSessions + Clients
2: GuestQRCodes
3: ClientSessions
3: Participants
3: ParticipantAnswers
3: ClientSessions
4: Activities
4: Activities + Clients
5: ActivityQuestions + AnswerOptions
5: ActivityQuestions + AnswerOptions
6: ClientSessions + Participants + ParticipantAnswers + Activities
```

| Opening Results, no delay, CPU slowed 4x | First chart (s) | Script (ms) | Style (ms) | Layout (ms) | All tasks (ms) | Chart cards | Elements | SVGs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| The design's session: 8 questions, 9 guests | 0.51 | 208 | 57 | 58 | 540 | 6 | 433 | 6 |
| A long session: 36 questions, 60 guests | 1.37 | 621 | 172 | 445 | 1870 | 36 | 3495 | 21 |

<!-- data: {"delay":400,"journeys":[{"name":"(a) Open Results (Sessions)","requests":12,"parts":19,"chain":6,"bytes":9743,"card":2548,"chart":2548,"list":2548,"quietMs":2499},{"name":"(b) Open the Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"chart":1268,"card":1269,"quietMs":1239},{"name":"(c) Sessions to Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":1303,"chart":1303,"quietMs":1255},{"name":"(c) Dashboard back to Sessions","requests":12,"parts":19,"chain":6,"bytes":9742,"list":2504,"card":2504,"chart":2504,"quietMs":2481},{"name":"(d) Open a second session (ended)","requests":6,"parts":7,"chain":4,"bytes":4813,"chart":1694,"card":1695,"quietMs":1665},{"name":"(e) Refresh","requests":17,"parts":25,"chain":6,"bytes":14541,"quietMs":2503},{"name":"(f) Leave Results and come back","requests":12,"parts":19,"chain":6,"bytes":9743,"list":2509,"card":2510,"chart":2510,"quietMs":2489}],"render":[{"label":"The design's session: 8 questions, 9 guests","firstChart":511,"script":208,"style":57,"layout":58,"task":540,"cards":6,"nodes":433,"svg":6},{"label":"A long session: 36 questions, 60 guests","firstChart":1367,"script":621,"style":172,"layout":445,"task":1870,"cards":36,"nodes":3495,"svg":21}]} -->
