/** Removes page clutter that costs tokens and tells a model nothing: images, navigation, cookie lines,
    repeats and empty sections. Works line by line and never touches fenced code. */
import { scanLines } from './fences';

const URL_PART = String.raw`\((?:[^()\s]|\([^()\s]*\))*(?:\s+"[^"]*")?\)`;
const LINKED_IMAGE = new RegExp(String.raw`\[\s*!\[[^\]]*\]${URL_PART}\s*\]${URL_PART}`, 'g');
const IMAGE = new RegExp(String.raw`!\[[^\]]*\]${URL_PART}`, 'g');
const LINK = new RegExp(String.raw`\[([^\]]*)\]${URL_PART}`, 'g');
const LIST_MARKER = /^\s*(?:[*+-]|\d+[.)])\s+/;
const HEADING = /^(#{1,6})(?:\s+|$)/;

const BOILERPLATE = [
  /^skip to (main )?(content|search|navigation)$/i,
  /^toggle (navigation|menu)$/i,
  /^(main )?menu$/i,
  /^close( menu)?$/i,
  /^back to top$/i,
  /^share( this)?:?$/i,
  /^(sign|log) ?in$/i,
  /^sign up$/i,
  /^subscribe$/i,
  /^was this (page|article) helpful\??$/i,
  /^(accept|reject|decline)( all)?( cookies)?$/i,
  /^cookie (settings|preferences)$/i,
  /^(we|this (site|website)) uses? cookies\b.{0,200}$/i,
];

/** This many link-only lines in a row counts as navigation. */
const MIN_LINK_RUN = 4;
/** Shorter lines ("Yes", "Example") repeat legitimately. */
const MIN_REPEAT_LENGTH = 20;

interface Row { readonly text: string; readonly isCode: boolean; removed: boolean; linkOnly: boolean }

const withoutImages = (line: string): string => line.replace(LINKED_IMAGE, '').replace(IMAGE, '');
const withoutLinks = (line: string): string => withoutImages(line).replace(LINK, '');
const countLinks = (line: string): number => withoutImages(line).match(LINK)?.length ?? 0;
const countLetters = (text: string): number => text.replace(/[^\p{L}\p{N}]/gu, '').length;
const isBlank = (row: Row): boolean => !row.isCode && !row.text.trim();
const isTableRow = (line: string): boolean => line.trim().startsWith('|');
const headingLevel = (row: Row): number => (row.isCode ? 0 : HEADING.exec(row.text.trim())?.[1]!.length ?? 0);

/** What a reader would see, without Markdown syntax. */
const visibleText = (line: string): string => withoutImages(line)
  .replace(LINK, '$1')
  .replace(/^\s*(?:>\s*)*/, '')
  .replace(LIST_MARKER, '')
  .replace(/^#{1,6}\s*/, '')
  .replace(/[*_`~]/g, '')
  .trim();

/** Nothing but links, list markers and separators. */
const isLinkOnly = (line: string): boolean => countLinks(line) > 0 && countLetters(withoutLinks(line).replace(LIST_MARKER, '')) < 3;

/** "Home | About | Contact": several links and separators, with almost no other text. */
function isNavLine(line: string): boolean {
  const rest = withoutLinks(line);
  return countLinks(line) >= 2 && /[|•·]/.test(rest) && countLetters(rest) <= 15;
}

function removeClutterLines(rows: Row[]): void {
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.isCode || isBlank(row)) continue;
    const text = visibleText(row.text);
    const isHeading = headingLevel(row) > 0;
    if ((!text && !isHeading) || BOILERPLATE.some((pattern) => pattern.test(text))) {
      row.removed = true;
      continue;
    }
    if (isTableRow(row.text)) continue; // content, even when every cell is a link
    row.linkOnly = isLinkOnly(row.text);
    if ((row.linkOnly && countLinks(row.text) >= 2) || isNavLine(row.text)) {
      row.removed = true;
      continue;
    }
    if (isHeading || text.length < MIN_REPEAT_LENGTH) continue;
    const key = text.toLowerCase();
    row.removed = seen.has(key);
    seen.add(key);
  }
}

/** Menus and "related" lists: runs of link-only lines, with or without blank lines between them. */
function removeLinkRuns(rows: Row[]): void {
  let run: Row[] = [];
  const endRun = () => {
    if (run.length >= MIN_LINK_RUN) run.forEach((row) => { row.removed = true; });
    run = [];
  };
  for (const row of rows) {
    if (row.removed || isBlank(row)) continue;
    if (row.linkOnly) run.push(row);
    else endRun();
  }
  endRun();
}

/** Headings with no text, or with nothing before the next heading of the same or a higher level. */
function removeEmptySections(rows: Row[]): void {
  let next: Row | null = null;
  for (const row of rows.filter((candidate) => !candidate.removed && !isBlank(candidate)).reverse()) {
    const level = headingLevel(row);
    const nextLevel = next ? headingLevel(next) : 0;
    if (level) row.removed = !visibleText(row.text) || !next || (nextLevel > 0 && nextLevel <= level);
    next = row;
  }
}

/** Joins what is left, with at most one blank line in a row outside code. */
function joinRows(rows: Row[]): string {
  const out: string[] = [];
  for (const row of rows) {
    if (row.removed) continue;
    if (!isBlank(row)) out.push(row.text);
    else if (out.length && out.at(-1) !== '') out.push('');
  }
  return out.join('\n').trim();
}

export function cleanContent(raw: string): { text: string; removedChars: number } {
  const input = raw.replace(/\r\n?/g, '\n');
  const rows = scanLines(input).lines.map(({ text, isCode }): Row => (
    { text: isCode ? text : withoutImages(text).trimEnd(), isCode, removed: false, linkOnly: false }));
  removeClutterLines(rows);
  removeLinkRuns(rows);
  removeEmptySections(rows);
  const text = joinRows(rows);
  return { text, removedChars: Math.max(0, input.trim().length - text.length) };
}
