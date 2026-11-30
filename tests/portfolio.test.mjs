import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DEFAULT_COVER, getCoverUrl, getProjectUrl } from '../assets/js/config.js';
import { listPublishedItems, parsePortfolioData } from '../assets/js/portfolio-repository.js';

function item(overrides = {}) {
  return {
    id: 'test-item', title: '作品', category: 'app', description: '作品介紹',
    status: 'published', project_url: 'https://example.com/work', cover_path: null,
    sort_order: 0, created_at: '2026-11-30T00:00:00Z', ...overrides
  };
}

const data = items => ({ schema_version: 1, items });
const fetchData = items => async () => ({ ok: true, json: async () => data(items) });

test('unfinished legacy examples remain drafts and are absent from the public list', async () => {
  const source = JSON.parse(await readFile(new URL('../assets/data/portfolio.json', import.meta.url), 'utf8'));
  const items = parsePortfolioData(source);
  assert.equal(items.length, 6);
  assert.ok(items.every(value => value.status === 'draft' && value.project_url === null));
  assert.deepEqual(await listPublishedItems({ fetcher: fetchData(items) }), []);
});

test('only absolute HTTP(S) URLs without credentials can become project links', () => {
  for (const value of ['javascript:alert(1)', 'data:text/html,test', '//example.com', '/work',
    'https://user:password@example.com', 'not a URL', null, 'https://' ]) {
    assert.equal(getProjectUrl(value), null, String(value));
  }
  assert.equal(getProjectUrl(' https://example.com/work?q=中文 '), 'https://example.com/work?q=%E4%B8%AD%E6%96%87');
  assert.equal(getProjectUrl('http://example.com'), 'http://example.com/');
});

test('missing and unsafe covers use the shared default', () => {
  for (const value of [null, '', 'javascript:alert(1)', '../private.png', 'assets/img/portfolio/test.svg']) {
    assert.equal(getCoverUrl(value), DEFAULT_COVER);
  }
  assert.equal(getCoverUrl('assets/img/portfolio/app-1.jpg'), 'assets/img/portfolio/app-1.jpg');
  assert.equal(getCoverUrl('https://example.com/cover.webp'), 'https://example.com/cover.webp');
});

test('public reads exclude drafts and sort by order, then newest creation time', async () => {
  const values = [
    item({ id: 'late-order', sort_order: 10 }),
    item({ id: 'older', created_at: '2026-11-29T00:00:00Z' }),
    item({ id: 'draft', status: 'draft', project_url: null }),
    item({ id: 'newer' })
  ];
  let requestOptions;
  const result = await listPublishedItems({ fetcher: async (url, options) => {
    requestOptions = options;
    return fetchData(values)();
  } });
  assert.deepEqual(result.map(value => value.id), ['newer', 'older', 'late-order']);
  assert.equal(requestOptions.cache, 'no-store');
});

test('invalid records fail visibly rather than looking like an empty portfolio', () => {
  const invalid = [
    { category: 'all' }, { category: 'branding' }, { status: 'unknown' },
    { title: '  ' }, { title: '字'.repeat(101) }, { description: '' },
    { description: '字'.repeat(5001) }, { sort_order: -1 }, { sort_order: 0.5 },
    { created_at: 'invalid' }, { project_url: null }, { project_url: 'javascript:alert(1)' }
  ];
  for (const overrides of invalid) {
    assert.throws(() => parsePortfolioData(data([item(overrides)])));
  }
  assert.throws(() => parsePortfolioData(data([item(), item()])));
  assert.throws(() => parsePortfolioData({ schema_version: 2, items: [] }));
});

test('network, HTTP, and JSON failures propagate for the retry UI', async () => {
  await assert.rejects(listPublishedItems({ fetcher: async () => { throw new Error('offline'); } }));
  await assert.rejects(listPublishedItems({ fetcher: async () => ({ ok: false, status: 503 }) }), /503/);
  await assert.rejects(listPublishedItems({ fetcher: async () => ({ ok: true,
    json: async () => { throw new SyntaxError('invalid JSON'); } }) }));
  assert.deepEqual(await listPublishedItems({ fetcher: fetchData([]) }), []);
});
