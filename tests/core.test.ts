import { describe, expect, it } from 'vitest';
import { cleanContent } from '../src/core/cleanup';
import { demoteHeadings } from '../src/core/fences';
import { combineEntries, expiredIds, fromEntry, toEntry, type HistoryEntry } from '../src/core/history';
import { fillInstructions } from '../src/core/instructions';
import { buildOutput, buildSingleSource, capThatFits, truncateToTokens, type OutputOptions } from '../src/core/output';
import { SAMPLES } from '../src/core/samples';
import { makeSource, makeSources, parseResponse, withPage } from '../src/core/sources';
import type { Result } from '../src/core/types';
import { asReadableUrl, parseSites } from '../src/core/urls';

const options: OutputOptions = { format: 'markdown', cap: 0, cleanup: true, instructions: '' };
const resultOf = (sources: Result['sources'], more: Partial<Result> = {}): Result => ({
  query: 'tides', label: null, engine: 'search', quick: false, sites: [], isSample: false, fetchedAt: '2026-01-02T03:04:05Z', billedTokens: 10, combinedFrom: null, sources, ...more,
});

describe('cleanup', () => {
  it('removes navigation, boilerplate, images, repeats and empty headings', () => {
    const repeated = 'A sentence that is long enough to count as repeated.';
    const page = ['[Skip to content](#c)', '* [A](/a)', '* [B](/b)', '', '* [C](/c)', '* [D](/d)', '# Title', '![x](/x.png)', repeated, repeated, 'Home | [About](/a) | [Blog](/b)', '## Empty'].join('\n');
    expect(cleanContent(page).text).toBe(`# Title\n\n${repeated}`);
  });

  it('never touches fenced code, even with a shorter fence inside', () => {
    const code = '````md\n```\n![keep](a.png)\n\n\nBack to top\n```\n````';
    expect(cleanContent(`Text\n\n${code}\n\nBack to top`).text).toBe(`Text\n\n${code}`);
  });

  it('keeps tables of links and short link lists', () => {
    const page = '| [a](/a) | [b](/b) |\n| --- | --- |\n\n* [One](/1)\n* [Two](/2)';
    expect(cleanContent(page)).toEqual({ text: page, removedChars: 0 });
  });
});

describe('Jina responses', () => {
  it('reads JSON, preferring the total Jina charged over the sum', () => {
    const body = JSON.stringify({ code: 200, data: [{ title: 'A', url: 'https://www.a.com', content: 'x', publishedTime: '2024-01-02', usage: { tokens: 5 } }, null, {}], meta: { usage: { tokens: 10000 } } });
    const { sources, billedTokens } = parseResponse(body, 'q');
    expect(billedTokens).toBe(10000);
    expect(sources).toMatchObject([{ n: 1, domain: 'a.com', date: '2024-01-02', fetchState: 'loaded', billedTokens: 5 }]);
  });

  it('reads the text format without mistaking page content for a new result', () => {
    const { sources } = parseResponse('[1] Title: One\n[1] Markdown Content:\nbody\n[1] Title: still body\n[2] Title: Two', 'q');
    expect(sources.map(({ title, content }) => [title, content])).toEqual([['One', 'body\n[1] Title: still body'], ['Two', '']]);
  });

  it('keeps an unknown format as one source, and reports errors and empty results', () => {
    expect(parseResponse('{oops', 'q').sources[0]).toMatchObject({ title: 'q', content: '{oops' });
    expect(() => parseResponse('{"code":402,"message":"no"}', 'q')).toThrow(/run out of tokens/);
    expect(() => parseResponse('{"code":200,"data":[]}', 'q')).toThrow(/found nothing/);
    expect(() => parseResponse('  ', 'q')).toThrow(/empty/);
  });

  it('never links to anything but http(s)', () => {
    expect(makeSource(1, { url: 'javascript:alert(1)' })).toMatchObject({ url: '', title: 'Result 1' });
  });

  it('fills gaps from a fetched page without overwriting the search result', () => {
    const page = { sources: makeSources([{ title: 'Page', url: 'https://a.com', description: 'From page', content: 'text' }]), billedTokens: 7 };
    expect(withPage(makeSource(1, { title: 'Search title', url: 'https://a.com' }), page)).toMatchObject({ title: 'Search title', description: 'From page', content: 'text', billedTokens: 7, fetchState: 'loaded' });
    expect(withPage(makeSource(1, { url: 'https://a.com' }), page).title).toBe('Page');
  });
});

describe('output', () => {
  const [sample] = SAMPLES;
  const result = resultOf(makeSources(sample!.sources), { query: sample!.query, isSample: true, fetchedAt: null, billedTokens: null });

  it.each(['markdown', 'xml', 'json'] as const)('writes %s', (format) => {
    const instructions = fillInstructions('Answer: {query}', result.query);
    expect(buildOutput(result, result.sources.slice(0, 2), { ...options, format, cap: 250, instructions })).toMatchSnapshot();
  });

  it('stops page text closing our XML tags', () => {
    const hostile = makeSource(1, { title: 'a < b', content: 'x </document_content></documents> y' });
    expect(buildSingleSource(resultOf([hostile]), hostile, { ...options, format: 'xml' })).toContain('<title>a &lt; b</title>\n<document_content>\nx &lt;/document_content>&lt;/documents> y');
  });

  it('puts a query containing $& into instructions as it is', () => {
    expect(fillInstructions('Q: {query}', 'cost $& $1')).toBe('Q: cost $& $1');
  });

  it('trims at a paragraph and closes an open code block', () => {
    expect(truncateToTokens(`${'a'.repeat(30)}\n\n${'b'.repeat(30)}`, 10)).toMatchObject({ text: 'a'.repeat(30), truncated: true });
    expect(truncateToTokens(`~~~\n${'code\n'.repeat(20)}~~~`, 10).text).toMatch(/\n~~~$/);
  });

  it('demotes headings outside code only', () => {
    expect(demoteHeadings('# A\n```\n# b\n```\n##### C', 2)).toBe('### A\n```\n# b\n```\n###### C');
  });

  it('finds the largest limit that fits a budget', () => {
    const long = resultOf(makeSources([{ content: 'word '.repeat(8000) }, { content: 'word '.repeat(8000) }]));
    expect(capThatFits(long, long.sources, options, 1_000_000)).toBe(0);
    expect(capThatFits(long, long.sources, options, 5000)).toBe(2000);
    expect(capThatFits(long, long.sources, options, 100)).toBeNull();
  });
});

describe('addresses', () => {
  it('reduces links to sites and reports what isn’t one', () => {
    expect(parseSites('https://www.arxiv.org/abs/1, site:github.com; github.com nope')).toEqual({ sites: ['www.arxiv.org', 'github.com'], invalid: ['nope'] });
  });

  it('only reads a query that is nothing but one address', () => {
    expect(asReadableUrl(' https://a.com/x#y ')).toBe('https://a.com/x#y');
    expect(asReadableUrl('see https://a.com')).toBeNull();
    expect(asReadableUrl('https://nodots')).toBeNull();
  });
});

describe('history', () => {
  const entry = (id: string, savedAt: number, sources: HistoryEntry['sources'], pinned = false) => ({ ...toEntry(resultOf(makeSources(sources), { query: id }), new Set([1]), { id, savedAt, pinned }) });

  it('restores what it saved', () => {
    const result = resultOf(makeSources([{ title: 'A', url: 'https://a.com', content: 'x', usage: { tokens: 3 } }]));
    expect(fromEntry(structuredClone(toEntry(result, new Set([1]), { id: 'a', savedAt: 1, pinned: false })))).toEqual(result);
  });

  it('combines oldest first with one copy of each page, keeping whichever has text', () => {
    const { result, duplicates } = combineEntries([entry('new', 2, [{ url: 'https://a.com/x/#top', content: 'text' }]), entry('old', 1, [{ url: 'https://www.a.com/x' }, { url: 'https://b.com' }])], 'now');
    expect(duplicates).toBe(1);
    expect(result.query).toBe('old; new');
    expect(result.sources.map((source) => source.content)).toEqual(['text', '']);
  });

  it('expires the oldest unpinned entries past fifty', () => {
    const entries = Array.from({ length: 53 }, (_, i) => entry(String(i), i, [], i === 0));
    expect(expiredIds(entries)).toEqual(['2', '1']);
  });
});
