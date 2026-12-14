# Measuring Results on the real site

How to see, on the real SharePoint site, how long the Results tab takes and what it asks for. It writes nothing. The numbers of the fake are in
[RESULTS-BEFORE.md](RESULTS-BEFORE.md) (`npm run perf:results`); the general method is [../DEVTOOLS-NETWORK.md](../DEVTOOLS-NETWORK.md).

## The requests and the waterfall (Edge or Chrome)

1. Open `admin.html` on the site and sign in. Stay on **Today**.
2. Press **F12**, choose **Network**. Tick **Preserve log** and **Disable cache**, press **Fetch/XHR**, type `_api` in the filter box.
3. Press the **Clear** button of the Network panel (the circle with a line), then click the **Results** tab of the page.
4. When the charts are drawn, read the foot of the panel: **requests** and **kB transferred**. Write both down.
5. Look at the **Waterfall** column. Bars side by side cost one wait; bars one after another are a chain. Count the steps of the longest chain
   (the fake's was 6 before Prompt 59's Phase 3 and is 4 after it).
6. A `$batch` is one request for several lists: click it, **Payload** lists the reads inside.
7. To keep the evidence: right-click any request, **Save all as HAR with content**, and send the file. It holds list rows, so treat it as the
   site's data.

Repeat steps 3 to 5 for each journey, clearing first every time:

| Journey | What to do after Clear |
|---|---|
| (a) Open Results | Click **Results** from Today. |
| (b) Open the Dashboard | Reload the page at `admin.html#results/dashboard`. |
| (c) Sessions to Dashboard and back | Click **Dashboard**, read the foot, Clear, click **Sessions**. |
| (d) A second session | Click another session of the list. |
| (e) Refresh | Press **Refresh** with a session shown. |
| (f) Leave and come back | Click **Today**, Clear, click **Results**. |

## The time to the first card and the first chart

1. **F12**, **Performance**. Press the gear and set **CPU: 4x slowdown** to stand in for the iPad (leave it off for the laptop's own time).
2. Press **Record**, click **Results**, wait for the charts, press **Stop**.
3. In the **Network** lane the first `_api` request marks the start. In the **Screenshots** strip (tick **Screenshots** before recording) find
   the first frame with the session's card, and the first with a chart: the time under each, less the start, is the figure.
4. The **Summary** tab under the recording gives **Scripting**, **Rendering** and **Painting** in milliseconds for the part selected: select from
   the click to the last chart.

## What to send

For each journey: requests, kB, the longest chain, and the two times; the browser and whether it was the laptop or the iPad; how many sessions the
site has and how many questions and guests the session shown has (the long tail of both is what the fake cannot show).
