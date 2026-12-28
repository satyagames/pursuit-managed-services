// The Outlook draft, from the press to the saved .eml (Prompt 75's draft; one function for its places since Prompt 80): "Download session results"
// makes it with every available file, and the Send by email dialog where it still offers one (the dashboard's report, and "Send an Outlook draft
// instead" for a recipient who cannot open the links). The files are made, their sizes checked, the message built (lib/admin/results-email.js
// draftOf), saved by the browser's own download, and logged as one audit line, counts only. Nothing is sent. Only the admin page imports it.
import { saveBlob } from '../exports/summary-csv.js';
import { draftOf, sized } from './results-email.js';

/**
 * Makes, saves and logs one draft; resolves to the name it was saved under. A stop (AbortError) or a file too big rejects, with nothing saved.
 * @param {{ recipients: string[], copyMe: boolean, sender: string, subject: string, text: string, client: string, date: string }} step
 * @param {{ make: () => Promise<any[]>, log: (detail: string) => void, save?: (blob: Blob, name: string) => void }} doors
 */
export async function downloadDraft(step, { make, log, save = saveBlob }) {
  const files = sized(await make());
  const { blob, name } = await draftOf({ ...step, files });
  save(blob, name);
  log(`${files.length} files, ${step.recipients.length} recipients`);
  return name;
}
