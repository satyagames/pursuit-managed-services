# Results: AFTER

Measured by `npm run perf:results` (`scripts/perf-results.js`): the built admin page in Chromium on the local PCOE site (the mocked SharePoint behind real HTTP), scenario `results-design`, signed in with the PIN (every client), 400 ms added to every REST request. It is the fake, not the real site; times move a few hundredths of a second from run to run, the counts do not.

| Journey | Requests | Lists read | Longest chain | kB received | Session list (s) | First card (s) | First chart (s) | Network quiet (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (a) Open Results (Sessions) | 12 | 19 | 4 | 9.5 | 0.47 | 1.74 | 1.74 | 1.70 |
| (b) Open the Dashboard | 4 | 4 | 3 | 3.9 |  | 0.87 | 0.87 | 1.27 |
| (c) Sessions to Dashboard | 4 | 4 | 3 | 3.9 |  | 0.88 | 0.88 | 1.27 |
| (c) Dashboard back to Sessions | 12 | 19 | 1 | 9.5 | 0.07 | 0.07 | 0.07 | 1.70 |
| (d) Open a second session (ended) | 6 | 7 | 3 | 4.7 |  | 1.30 | 1.30 | 1.27 |
| (e) Refresh | 17 | 25 | 4 | 14.2 |  |  |  | 1.69 |
| (f) Leave Results and come back | 12 | 19 | 1 | 9.5 | 0.07 | 0.07 | 0.07 | 1.71 |

The waterfalls (each line a request: its depth in the chain, then the lists it read; a `$batch` reads several):

**(a) Open Results (Sessions)**

```
1: AppSettings
1: ClientSessions + Clients
2: ClientSessions
2: Participants
2: ParticipantAnswers
2: ClientSessions
2: GuestQRCodes
3: Activities
3: Activities + Clients
3: ClientSessions + Participants + ParticipantAnswers + Activities
4: ActivityQuestions + AnswerOptions
4: ActivityQuestions + AnswerOptions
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
2: ClientSessions
2: Participants
2: ParticipantAnswers
2: ClientSessions
2: GuestQRCodes
3: Activities
3: Activities + Clients
3: ClientSessions + Participants + ParticipantAnswers + Activities
4: ActivityQuestions + AnswerOptions
4: ActivityQuestions + AnswerOptions
```

**(d) Open a second session (ended)**

```
1: ClientSessions
1: Participants
1: ParticipantAnswers
1: GuestQRCodes
2: Activities
3: ActivityQuestions + AnswerOptions
```

**(e) Refresh**

```
1: AppSettings
1: ClientSessions + Clients
2: ClientSessions
2: Participants
2: ParticipantAnswers
2: ClientSessions
2: ClientSessions
2: Participants
2: ParticipantAnswers
2: GuestQRCodes
3: Activities
3: Activities + Clients
3: ClientSessions + Participants + ParticipantAnswers + Activities
3: Activities
4: ActivityQuestions + AnswerOptions
4: ActivityQuestions + AnswerOptions
4: ActivityQuestions + AnswerOptions
```

**(f) Leave Results and come back**

```
1: AppSettings
1: ClientSessions + Clients
2: ClientSessions
2: Participants
2: ParticipantAnswers
2: ClientSessions
2: GuestQRCodes
3: Activities
3: Activities + Clients
3: ClientSessions + Participants + ParticipantAnswers + Activities
4: ActivityQuestions + AnswerOptions
4: ActivityQuestions + AnswerOptions
```

| Opening Results, no delay, CPU slowed 4x | First chart (s) | Script (ms) | Style (ms) | Layout (ms) | All tasks (ms) | Chart cards | Elements | SVGs |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| The design's session: 8 questions, 9 guests | 0.70 | 272 | 75 | 77 | 778 | 6 | 459 | 6 |
| A long session: 36 questions, 60 guests | 1.23 | 691 | 64 | 176 | 1474 | 36 | 3601 | 21 |

<!-- data: {"delay":400,"journeys":[{"name":"(a) Open Results (Sessions)","requests":12,"parts":19,"chain":4,"bytes":9743,"list":466,"card":1735,"chart":1735,"quietMs":1701},{"name":"(b) Open the Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":871,"chart":872,"quietMs":1266},{"name":"(c) Sessions to Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":879,"chart":879,"quietMs":1270},{"name":"(c) Dashboard back to Sessions","requests":12,"parts":19,"chain":1,"bytes":9740,"list":70,"card":70,"chart":71,"quietMs":1695},{"name":"(d) Open a second session (ended)","requests":6,"parts":7,"chain":3,"bytes":4813,"card":1300,"chart":1300,"quietMs":1266},{"name":"(e) Refresh","requests":17,"parts":25,"chain":4,"bytes":14542,"quietMs":1687},{"name":"(f) Leave Results and come back","requests":12,"parts":19,"chain":1,"bytes":9739,"list":66,"card":66,"chart":68,"quietMs":1712}],"render":[{"label":"The design's session: 8 questions, 9 guests","firstChart":699,"script":272,"style":75,"layout":77,"task":778,"cards":6,"nodes":459,"svg":6},{"label":"A long session: 36 questions, 60 guests","firstChart":1227,"script":691,"style":64,"layout":176,"task":1474,"cards":36,"nodes":3601,"svg":21}]} -->
