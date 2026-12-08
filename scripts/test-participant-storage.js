// Phase 4: today's client and per-participant responses, proven against the mocked SharePoint REST
// (scripts/sharepoint-fake.js, which counts requests and injects 409, 412, 429 and 503) and against
// the real local server on a scratch copy of server/data.  Run: npm run test:storage
//
// What this can and cannot show: that the adapter sends the requests it should, in the numbers it
// should, and copes with the answers a list can give. It is not the real tenant. The setup page's
// self-test is how the real lists are checked.
//
// (Prompt 51, Phase F: the tests are in scripts/participant-storage/, by theme, unchanged and in the order they had here: fixtures.js the harness,
// budgets.js, races.js, adapters.js, site-checks.js, phase-9a.js and phase-9b-10c.js. This file runs them all in one process, as before, so
// that the local server starts once, its request baseline (scripts/request-baseline/test-participant-storage.txt) is the same, and its last
// check, that no request reached another list, still sees every test.)
import './fresh-page.js';
import './participant-storage/fixtures.js';
import './participant-storage/budgets.js';
import './participant-storage/races.js';
import './participant-storage/adapters.js';
import './participant-storage/site-checks.js';
import './participant-storage/phase-9a.js';
import './participant-storage/phase-9b-10c.js';
