// Section 18 (Prompt 75): the report library, PMSReportFiles (under the copy's list prefix): the results email's files. Send stores the files a
// person chose there and emails links to them (lib/access/mail-send.js, kind `results`); Setup lists them, counts them and moves those older than 30
// days to the recycle bin. Its permissions are Setup's (lib/setup/list-permissions.js): PMS staff contribute, PMS leadership read, the participants
// none, so a link opens only for staff and leadership, with their own sign-in.
//
// A file is stored flat in the library under a name made from its bytes (`r-<10 hex>-<10 hex>.<pdf|pptx|csv>`, lib/exports/report-store.js), of the
// type its name says, at most 25 MB (lib/schema/report-file-rules.js, checked here before anything is sent; the write guard holds the same at the
// request). The same name is the same bytes, so writing it over is safe, and so is sending it twice after a 503. No state here (core.js holds the
// page's): the library's folder is read once for each batch of files. On the local server the files are server/api.js's report folder.
//
// Passed on by the staff pages' door, staffService.js, not by dataService.js: the participant page carries none of it.
import { spLiteral, spTitleIn } from './encoding.js';
import { request, sharePoint, spDigest, spHttp, spSite } from './core.js';
import { REPORT_FILE_NAME, reportFileProblem, reportTitleOf } from '../schema/report-file-rules.js';

/** The local server's folder of report files, under its /api. */
const LOCAL_REPORTS = '/uploads/report';
const failure = (code, message) => Object.assign(new Error(message), { code });

/** The report library's title on this site: PMSReportFiles under the copy's prefix (the one its PMSUsers list carries). Nothing is asked of the site. */
export const reportLibraryTitle = (settings = sharePoint) => reportTitleOf(spTitleIn(settings, 'users'));

/** The library's folder (its server-relative address), one read. A library that is not there is refused in words, as `report-library-missing`. */
async function spReportFolder() {
  try {
    const { data } = await spHttp('GET', `/web/lists/getbytitle(${spLiteral(reportLibraryTitle())})/RootFolder?$select=ServerRelativeUrl`);
    return data.ServerRelativeUrl;
  } catch (error) {
    if (error?.status === 404) throw failure('report-library-missing', `The report library ${reportLibraryTitle()} is not on this site yet. A site owner makes it in Setup → Lists.`);
    throw error;
  }
}

/**
 * Stores files in the report library and resolves to their links, in order: [{ name, url }]. Each `file` is a Blob of the type its name says;
 * `name` is the stored name. Refused in words, sending nothing, when any file or name breaks the rule (the guard asks again at each request).
 * @param {{ blob: Blob, name: string }[]} files
 * @param {{ signal?: AbortSignal }} [options]
 * @returns {Promise<{ name: string, url: string }[]>}
 */
export async function storeReportFiles(files, { signal } = {}) {
  for (const { blob, name } of files) {
    const problem = reportFileProblem(blob, name);
    if (problem) throw failure('invalid-value', problem);
  }
  const stored = [];
  if (!sharePoint) {
    for (const { blob, name } of files) {
      if (signal?.aborted) throw new DOMException('Stopped.', 'AbortError');
      const { url } = await request('POST', `${LOCAL_REPORTS}?name=${encodeURIComponent(name)}`, blob);
      stored.push({ name, url: new URL(url, globalThis.location?.href ?? 'http://localhost/').href });
    }
    return stored;
  }
  // The folder and the write token are independent, so they are asked for together.
  const [folder] = await Promise.all([spReportFolder(), spDigest()]);
  for (const { blob, name } of files) {
    if (signal?.aborted) throw new DOMException('Stopped.', 'AbortError');
    const { data } = await spHttp('POST', `/web/GetFolderByServerRelativeUrl(${spLiteral(folder)})/Files/add(url=${spLiteral(name)},overwrite=true)`, { body: blob, idempotent: true });
    stored.push({ name, url: new URL(data.ServerRelativeUrl, spSite()).href });
  }
  return stored;
}

/**
 * The report library's files, for Setup (its tidy-up and its count): [{ name, url, created }] with `created` an ISO time. Null when the library is not
 * there. Only names of the rule are listed: anything else in the library is not the app's.
 * @returns {Promise<{ name: string, url: string, created: string }[] | null>}
 */
export async function listReportFiles() {
  if (!sharePoint) {
    const rows = await request('GET', LOCAL_REPORTS);
    return rows.filter((row) => REPORT_FILE_NAME.test(row.name));
  }
  let folder;
  try { folder = await spReportFolder(); } catch (error) { if (error?.code === 'report-library-missing') return null; throw error; }
  const rows = [];
  for (let address = `/web/GetFolderByServerRelativeUrl(${spLiteral(folder)})/Files?$select=Name,ServerRelativeUrl,TimeCreated`; address;) {
    const { data } = await spHttp('GET', address);
    rows.push(...(data?.results ?? data?.value ?? []));
    address = data?.__next ?? null;
  }
  return rows.filter((row) => REPORT_FILE_NAME.test(row.Name)).map((row) => ({ name: row.Name, url: new URL(row.ServerRelativeUrl, spSite()).href, created: row.TimeCreated }));
}

/**
 * Moves one report file to the site's recycle bin (Setup's tidy-up; a site owner's, so it can be restored), by its name. A name not of the rule is
 * never touched. Resolves to whether it was moved; a file already gone is false.
 * @param {string} name
 */
export async function recycleReportFile(name) {
  if (!REPORT_FILE_NAME.test(String(name))) return false;
  try {
    if (!sharePoint) {
      await request('DELETE', `${LOCAL_REPORTS}/${encodeURIComponent(name)}`);
      return true;
    }
    const folder = await spReportFolder();
    await spHttp('POST', `/web/GetFileByServerRelativeUrl(${spLiteral(`${folder}/${name}`)})/recycle()`);
    return true;
  } catch (error) {
    if (error?.status === 404) return false;
    throw error;
  }
}
