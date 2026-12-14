# Results: BEFORE

Measured by `npm run perf:results` (`scripts/perf-results.js`): the built admin page in Chromium on the local PCOE site (the mocked SharePoint behind real HTTP), scenario `results-design`, signed in with the PIN (every client), 400 ms added to every REST request. It is the fake, not the real site; times move a few hundredths of a second from run to run, the counts do not.

| Journey | Requests | Lists read | Longest chain | kB received | First card (s) | First chart (s) | Network quiet (s) |
|---|---:|---:|---:|---:|---:|---:|---:|
| (a) Open Results (Sessions) | 12 | 19 | 6 | 9.5 | 2.82 | 2.82 | 2.52 |
| (b) Open the Dashboard | 4 | 4 | 3 | 3.9 | 1.31 | 1.31 | 1.26 |
| (c) Sessions to Dashboard | 4 | 4 | 3 | 3.9 | 1.32 | 1.33 | 1.28 |
| (c) Dashboard back to Sessions | 12 | 19 | 6 | 9.5 | 2.80 | 2.80 | 2.49 |
| (d) Open a second session (ended) | 6 | 7 | 4 | 4.7 | 1.86 | 1.86 | 1.79 |
| (e) Refresh | 17 | 25 | 6 | 14.2 |  |  | 2.55 |
| (f) Leave Results and come back | 12 | 19 | 6 | 9.5 | 2.80 | 2.80 | 2.48 |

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
4: Activities + Clients
4: Activities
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
| The design's session: 8 questions, 9 guests | 0.52 | 172 | 57 | 58 | 565 | 6 | 433 | 6 |
| A long session: 36 questions, 60 guests | 0.94 | 363 | 116 | 390 | 1404 | 36 | 3495 | 21 |

<!-- data: {"delay":400,"journeys":[{"name":"(a) Open Results (Sessions)","requests":12,"parts":19,"chain":6,"bytes":9745,"card":2816,"chart":2816,"quietMs":2522},{"name":"(b) Open the Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":1311,"chart":1311,"quietMs":1260},{"name":"(c) Sessions to Dashboard","requests":4,"parts":4,"chain":3,"bytes":4035,"card":1325,"chart":1326,"quietMs":1276},{"name":"(c) Dashboard back to Sessions","requests":12,"parts":19,"chain":6,"bytes":9741,"card":2798,"chart":2798,"quietMs":2490},{"name":"(d) Open a second session (ended)","requests":6,"parts":7,"chain":4,"bytes":4812,"card":1863,"chart":1864,"quietMs":1787},{"name":"(e) Refresh","requests":17,"parts":25,"chain":6,"bytes":14545,"quietMs":2548},{"name":"(f) Leave Results and come back","requests":12,"parts":19,"chain":6,"bytes":9744,"card":2802,"chart":2802,"quietMs":2477}],"render":[{"label":"The design's session: 8 questions, 9 guests","firstChart":515,"script":172,"style":57,"layout":58,"task":565,"cards":6,"nodes":433,"svg":6},{"label":"A long session: 36 questions, 60 guests","firstChart":935,"script":363,"style":116,"layout":390,"task":1404,"cards":36,"nodes":3495,"svg":21}]} -->
