import { CATEGORY_CONFIG, PORTFOLIO_DATA_URL, getCoverUrl, getProjectUrl } from './config.js';

export function parsePortfolioData(data) {
  if (data?.schema_version !== 1 || !Array.isArray(data.items)) {
    throw new Error('Unsupported portfolio data format.');
  }
  const ids = new Set();
  return data.items.map(item => {
    const title = typeof item?.title === 'string' ? item.title.trim() : '';
    const description = typeof item?.description === 'string' ? item.description.trim() : '';
    const projectUrl = getProjectUrl(item?.project_url);
    if (!item || typeof item.id !== 'string' || !item.id || ids.has(item.id)
      || !CATEGORY_CONFIG.some(category => category.value === item.category)
      || !['draft', 'published'].includes(item.status)
      || !title || Array.from(title).length > 100
      || !description || Array.from(description).length > 5000
      || !Number.isSafeInteger(item.sort_order) || item.sort_order < 0
      || !Number.isFinite(Date.parse(item.created_at))
      || (item.status === 'published' && !projectUrl)
      || (item.project_url != null && item.project_url !== '' && !projectUrl)) {
      throw new Error('Invalid portfolio item.');
    }
    ids.add(item.id);
    return {
      ...item, title, description, project_url: projectUrl,
      cover_url: getCoverUrl(item.cover_path)
    };
  });
}

export async function listPublishedItems({ fetcher = globalThis.fetch } = {}) {
  // No stale fallback: a read failure must remain distinguishable from an empty portfolio.
  const response = await fetcher(PORTFOLIO_DATA_URL, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Portfolio request failed (${response.status}).`);
  return parsePortfolioData(await response.json())
    .filter(item => item.status === 'published')
    .sort((a, b) => a.sort_order - b.sort_order
      || Date.parse(b.created_at) - Date.parse(a.created_at)
      || a.id.localeCompare(b.id));
}
