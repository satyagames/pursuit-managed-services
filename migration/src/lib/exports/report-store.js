// The name a report file is stored under in the report library (Prompt 75): `r-<10 hex>-<10 hex>.<ext>`, both parts from the SHA-256 of its bytes,
// as the picture library names its files (lib/brand/asset-names.js). Made from the content, the name cannot be guessed without the file, and the
// same file is stored once (a second Send of it writes the same name over itself). The rule it must meet is lib/schema/report-file-rules.js. Plain JS.
import { sha256Hex } from '../brand/asset-names.js';
import { REPORT_FILE_NAME } from '../schema/report-file-rules.js';

/** @param {Uint8Array} bytes @param {'pdf' | 'pptx' | 'csv'} extension */
export function reportStoredName(bytes, extension) {
  const hash = sha256Hex(bytes);
  const name = `r-${hash.slice(0, 10)}-${hash.slice(10, 20)}.${extension}`;
  if (!REPORT_FILE_NAME.test(name)) throw new Error('That is not a report file this page makes.');
  return name;
}

/** A made file's extension, from its name ("leader-report-x.pdf" is pdf). @param {string} fileName */
export const extensionOfName = (fileName) => /** @type {'pdf' | 'pptx' | 'csv'} */ (String(fileName).split('.').pop()?.toLowerCase() ?? '');
