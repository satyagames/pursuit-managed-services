// Phase 5: the admin's Today and Clients screens, below the browser. The rules (readiness, what is
// live, the confirmation, slugs, the stored theme) are plain functions; the requests are counted
// against the mocked SharePoint REST (scripts/sharepoint-fake.js) and the real local server on a
// scratch copy of server/data. Run: npm run test:admin (also part of npm test).
//
// Like the storage suite this proves the adapter sends the requests it should, in the numbers it
// should. It is not the real tenant: whether SharePoint accepts a batch of 12 column reads is what
// the browser tests against the fake can only assume (QA-TESTING.md section 9).
//
// (Prompt 51, Phase F: the tests are in scripts/admin-today/, by theme, unchanged and in the order they had here: fixtures.js the harness and the
// shared scenes, rules.js, sharepoint.js and local-server.js. This file runs them all in one process, as before, so that its request
// baseline (scripts/request-baseline/test-admin-today.txt) and its last check, that no request reached another list, still see every test.)
import './fresh-page.js';
import './admin-today/fixtures.js';
import './admin-today/rules.js';
import './admin-today/sharepoint.js';
import './admin-today/local-server.js';
