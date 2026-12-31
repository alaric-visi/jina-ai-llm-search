/** Boots the real page and app: there is no way in without an accepted key, and the main journeys work. */
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const page = readFileSync('index.html', 'utf8').replace(/^[\s\S]*<body>|<script type="module"[\s\S]*$/g, '');
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const field = (id: string) => $<HTMLInputElement>(id);

type Reply = { status?: number; body: unknown };
let search: Reply;
let reader: Reply;
const calls = () => vi.mocked(fetch).mock.calls.map(([url, init]) => ({ url: String(url), init: init!, headers: new Headers(init!.headers) }));

const RESULTS = [
  { title: 'One', url: 'https://a.com/1', content: 'First page about tides.' },
  { title: 'Two', url: 'https://a.com/2', content: 'Second page.\n\n<img src=x onerror=alert(1)>' },
];

async function boot(hash = ''): Promise<void> {
  vi.resetModules();
  document.body.innerHTML = page;
  window.history.replaceState(null, '', `/${hash}`);
  await import('../src/main');
}

function submitKey(key: string): void {
  field('key-input').value = key;
  $('key-form').dispatchEvent(new Event('submit', { cancelable: true }));
}

const isLocked = () => !$('key-gate').hidden && $('studio').hidden && $('studio').inert;

async function bootUnlocked(): Promise<void> {
  sessionStorage.setItem('llm-search:jinaKey', 'jina_good');
  await boot();
}

function type(id: string, value: string): void {
  field(id).value = value;
  field(id).dispatchEvent(new Event('input'));
}

function tick(id: string, on: boolean): void {
  field(id).checked = on;
  field(id).dispatchEvent(new Event('change'));
}

async function runQuery(query: string): Promise<void> {
  type('query', query);
  $('btn-run').click();
  await vi.waitFor(() => expect($('results').hidden).toBe(false));
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  search = { body: { code: 200, data: RESULTS, meta: { usage: { tokens: 10000 } } } };
  reader = { body: { code: 200, data: { title: 'Page', url: 'https://example.com', content: 'Fetched text' } } };
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {} }));
  HTMLElement.prototype.showPopover = () => {};
  HTMLElement.prototype.hidePopover = () => {};
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const { status = 200, body } = url.startsWith('https://s.') ? search : reader;
    return new Response(JSON.stringify(body), { status });
  }));
});

describe('without a key', () => {
  it('shows only the key page, sends nothing, and keeps samples and links shut', async () => {
    await boot('#q=tides');
    document.querySelector<HTMLElement>('[data-sample]')!.click();
    $('btn-run').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true }));
    submitKey('   ');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(isLocked()).toBe(true);
    expect($('sources-list').childElementCount).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('stays shut when Jina rejects the key, and stores nothing', async () => {
    await boot();
    reader = { status: 401, body: { message: 'Invalid' } };
    submitKey('jina_bad');
    await vi.waitFor(() => expect($('key-problem').textContent).toMatch(/didn’t accept/));
    expect(isLocked()).toBe(true);
    expect(sessionStorage.length + localStorage.length).toBe(0);
  });

  it('stays shut when the key can’t be checked', async () => {
    await boot();
    vi.mocked(fetch).mockRejectedValue(new TypeError('offline'));
    submitKey('jina_good');
    await vi.waitFor(() => expect($('key-problem').hidden).toBe(false));
    expect(isLocked()).toBe(true);
  });

  it('drops keys that earlier versions stored without checking', async () => {
    localStorage.setItem('llm-search:apiKey', 'typed_not_checked');
    await boot();
    expect(isLocked()).toBe(true);
    expect(localStorage.length).toBe(0);
  });

  it('is refused by the client itself', async () => {
    const { searchWeb, readPage } = await import('../src/api/jina');
    const request = { key: '', signal: new AbortController().signal };
    await expect(searchWeb({ ...request, query: 'q', sites: [], quick: false })).rejects.toThrow(/key is required/);
    await expect(readPage('https://a.com', request)).rejects.toThrow(/key is required/);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('with a key', () => {
  it('opens once Jina accepts it, for this tab only, without running a linked query', async () => {
    await boot('#q=tides&site=a.com');
    submitKey('jina_good');
    await vi.waitFor(() => expect($('studio').hidden).toBe(false));
    expect(sessionStorage.getItem('llm-search:jinaKey')).toBe('jina_good');
    expect(localStorage.getItem('llm-search:jinaKey')).toBeNull();
    expect(field('query').value).toBe('tides');
    expect(calls()).toHaveLength(1);
  });

  it('remembers it on this device only when asked, and forgets it on removal', async () => {
    await boot();
    field('key-remember').checked = true;
    submitKey('jina_good');
    await vi.waitFor(() => expect(localStorage.getItem('llm-search:jinaKey')).toBe('jina_good'));
    $('btn-key').click();
    $('key-remove').click();
    expect(isLocked()).toBe(true);
    expect(localStorage.getItem('llm-search:jinaKey')).toBeNull();
  });

  it('locks if Jina stops accepting it', async () => {
    await bootUnlocked();
    search = { status: 401, body: {} };
    type('query', 'tides');
    $('btn-run').click();
    await vi.waitFor(() => expect(isLocked()).toBe(true));
    expect(sessionStorage.getItem('llm-search:jinaKey')).toBeNull();
    expect($('key-problem').hidden).toBe(false);
  });

  it('searches with the key in a header, never the address', async () => {
    await bootUnlocked();
    type('site', 'a.com, b.org');
    await runQuery('high tides');
    const [{ url, headers }] = calls() as [ReturnType<typeof calls>[0]];
    expect(url).toBe('https://s.jina.ai/high%20tides?site=a.com&site=b.org');
    expect(headers.get('Authorization')).toBe('Bearer jina_good');
    expect($('stat-billed').textContent).toBe('10,000');
    expect(document.querySelectorAll('.source')).toHaveLength(2);
    expect(document.querySelector('.source img, .source [onerror]')).toBeNull();
  });

  it('leaves unticked sources out of the output', async () => {
    await bootUnlocked();
    await runQuery('tides');
    const box = document.querySelector<HTMLInputElement>('.source input')!;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    expect($('stat-sources').textContent).toBe('1 of 2');
    expect($('output-text').textContent).not.toContain('First page');
    expect($('output-text').textContent).toContain('Second page');
  });

  it('fetches pages after a quick search', async () => {
    await bootUnlocked();
    search = { body: { code: 200, data: RESULTS.map(({ content: _, ...rest }) => rest) } };
    tick('quick-search', true);
    await runQuery('tides');
    expect(calls()[0]!.headers.get('X-Respond-With')).toBe('no-content');
    expect($('btn-fetch-all').textContent).toBe('Fetch 2 pages');
    $('btn-fetch-all').click();
    await vi.waitFor(() => expect($('output-text').textContent!.match(/Fetched text/g)).toHaveLength(2));
    expect($('btn-fetch-all').hidden).toBe(true);
  });

  it('explains an error and lets you try again', async () => {
    await bootUnlocked();
    search = { status: 500, body: { message: 'boom' } };
    type('query', 'tides');
    $('btn-run').click();
    await vi.waitFor(() => expect($('error').hidden).toBe(false));
    expect($('error').textContent).toContain('Jina said: boom');
    search = { body: { code: 200, data: RESULTS } };
    $('error').querySelector('button')!.click();
    await vi.waitFor(() => expect($('results').hidden).toBe(false));
    expect($('error').hidden).toBe(true);
  });

  it('steps through matches', async () => {
    await bootUnlocked();
    await runQuery('tides');
    type('find-input', 'page');
    await vi.waitFor(() => expect($('find-count').textContent).toBe('1 of 2'));
    $('btn-find-next').click();
    expect($('find-count').textContent).toBe('2 of 2');
  });

  it('saves results, and reopens one without a request', async () => {
    HTMLDialogElement.prototype.showModal = function open() { this.open = true; };
    HTMLDialogElement.prototype.close = function close() { this.open = false; };
    await bootUnlocked();
    await runQuery('a saved search');
    $('btn-clear').click();
    expect($('results').hidden).toBe(true);
    $('btn-history').click();
    const saved = await vi.waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.history-open')].find((node) => node.textContent!.includes('a saved search'));
      expect(found).toBeDefined();
      return found!;
    });
    saved.click();
    expect(document.querySelectorAll('.source')).toHaveLength(2);
    expect(calls()).toHaveLength(1);
  });

  it('has a sample behind every sample button', async () => {
    const { SAMPLES } = await import('../src/core/samples');
    await bootUnlocked();
    const ids = [...document.querySelectorAll<HTMLElement>('[data-sample]')].map((node) => node.dataset.sample);
    expect(ids).toEqual(SAMPLES.map((sample) => sample.id));
  });
});

it('sends the same security headers from Netlify and the Node server', () => {
  const policy = /default-src 'none'[^"]+/;
  expect(readFileSync('netlify.toml', 'utf8').match(policy)![0]).toBe(readFileSync('server.mjs', 'utf8').match(policy)![0]);
  expect(page).not.toMatch(/ style=/); // which the policy would block
});
