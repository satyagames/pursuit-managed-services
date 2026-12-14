# Results: AFTER

Measured by `npm run perf:results` (`scripts/perf-results.js`): the built admin page in Chromium on the local PCOE site (the mocked SharePoint behind real HTTP), scenario `results-design`, signed in with the PIN (every client), 400 ms added to every REST request. It is the fake, not the real site; times move a few hundredths of a second from run to run, the counts do not.

| Journey | Requests | Lists read | Longest chain | kB received | Session list (s) | First card (s) | First chart (s) | Network quiet (s) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| (a) Open Results (Sessions) | 12 | 19 | 4 | 9.5 | 0.46 | 1.71 | 1.71 | 1.68 |
| (b) Open the Dashboard | 4 | 4 | 3 | 3.9 |  | 0.87 | 0.87 | 1.27 |
| (c) Sessions to Dashboard | 4 | 4 | 3 | 3.9 |  | 0.89 | 0.89 | 1.28 |
| (c) Dashboard back to Sessions | 12 | 19 | 1 | 9.5 | 0.05 | 0.05 | 0.05 | 1.68 |
| (d) Open a second session (ended) | 6 | 7 | 3 | 4.7 |  | 1.28 | 1.28 | 1.24 |
| (e) Refresh | 17 | 25 | 4 | 14.2 |  |  |  | 1.68 |
| (f) Leave Results and come back | 12 | 19 | 1 | 9.5 | 0.06 | 0.06 | 0.06 | 1.68 |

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
| The design's session: 8 questions, 9 guests | 0.44 | 164 | 59 | 70 | 498 | 6 | 459 | 6 |
| A long session: 36 questions, 60 guests | 0.84 | 369 | 59 | 149 | 1093 | 36 | 3601 | 21 |

<!-- data: {"delay":400,"journeys":[{"name":"(a) Open Results (Sessions)","requests":12,"parts":19,"chain":4,"bytes":9739,"list":457,"card":1709,"chart":1710,"quietMs":1680},{"name":"(b) Open the Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":874,"chart":874,"quietMs":1267},{"name":"(c) Sessions to Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":889,"chart":889,"quietMs":1277},{"name":"(c) Dashboard back to Sessions","requests":12,"parts":19,"chain":1,"bytes":9745,"list":49,"card":49,"chart":50,"quietMs":1679},{"name":"(d) Open a second session (ended)","requests":6,"parts":7,"chain":3,"bytes":4812,"card":1278,"chart":1278,"quietMs":1244},{"name":"(e) Refresh","requests":17,"parts":25,"chain":4,"bytes":14541,"quietMs":1678},{"name":"(f) Leave Results and come back","requests":12,"parts":19,"chain":1,"bytes":9744,"list":59,"card":59,"chart":60,"quietMs":1676}],"render":[{"label":"The design's session: 8 questions, 9 guests","firstChart":440,"script":164,"style":59,"layout":70,"task":498,"cards":6,"nodes":459,"svg":6},{"label":"A long session: 36 questions, 60 guests","firstChart":843,"script":369,"style":59,"layout":149,"task":1093,"cards":36,"nodes":3601,"svg":21}]} -->
