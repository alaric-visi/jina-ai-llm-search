/** Short confirmations, and the copy and download actions that report through them. */
import { byId, el } from './dom';

const toast = byId('toast');
let timer: ReturnType<typeof setTimeout> | undefined;

export function showToast(text: string, tone: 'ok' | 'error' = 'ok'): void {
  clearTimeout(timer);
  toast.textContent = text;
  toast.dataset.tone = tone;
  toast.hidePopover();
  toast.showPopover(); // shown afresh, so it is above any dialog that opened since
  timer = setTimeout(() => toast.hidePopover(), tone === 'error' ? 5000 : 2500);
}

export async function copyText(text: string, message: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
    showToast(message);
  } catch {
    showToast('Your browser blocked clipboard access. Open the Output tab and select the text.', 'error');
  }
}

export function download(fileName: string, content: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  el('a', { href: url, download: fileName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000); // revoking at once can cancel the download
  showToast(`Downloaded ${fileName}`);
}
