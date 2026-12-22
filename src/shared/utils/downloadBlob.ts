import { setExportInProgress } from '../pwa/formDrafts';

/**
 * How long the object URL outlives the click. Safari (iOS) and Firefox read the blob after the
 * click handler returns, so revoking in the same task gives an empty or failed download.
 */
export const DOWNLOAD_URL_TTL_MS = 60_000;

let activeDownloads = 0;

/** Save a blob as a file. The silent app update waits until the URL is released (updateSafety). */
export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  activeDownloads += 1;
  setExportInProgress(true);
  const release = () => {
    URL.revokeObjectURL(url);
    activeDownloads -= 1;
    if (activeDownloads === 0) setExportInProgress(false);
  };
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.hidden = true;
    // Firefox ignores a click on a link that is not in the document.
    document.body.appendChild(a);
    a.click();
    a.remove();
  } catch (error) {
    release();
    throw error;
  }
  setTimeout(release, DOWNLOAD_URL_TTL_MS);
}
