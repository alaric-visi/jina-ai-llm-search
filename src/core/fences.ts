/** Fenced code blocks. Everything that edits Markdown line by line has to leave them alone. */
const FENCE = /^\s{0,3}(`{3,}|~{3,})/;

export interface MarkdownLine { text: string; isCode: boolean }

/** Marks which lines are code (fences included), and says which fence, if any, is still open at the end. */
export function scanLines(markdown: string): { lines: MarkdownLine[]; openFence: string | null } {
  let open: string | null = null;
  const lines = markdown.split('\n').map((text): MarkdownLine => {
    const marker = FENCE.exec(text)?.[1];
    if (open) {
      if (marker?.startsWith(open)) open = null; // same character, at least as long
      return { text, isCode: true };
    }
    open = marker ?? null;
    return { text, isCode: Boolean(marker) };
  });
  return { lines, openFence: open };
}

/** Pushes headings down so a page's own headings nest under the heading it is placed beneath. */
export function demoteHeadings(markdown: string, by: number): string {
  return scanLines(markdown).lines
    .map(({ text, isCode }) => (isCode ? text : text.replace(/^#{1,6}(?=\s)/, (hashes) => '#'.repeat(Math.min(6, hashes.length + by)))))
    .join('\n');
}
