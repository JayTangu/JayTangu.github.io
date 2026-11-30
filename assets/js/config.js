export const CATEGORY_CONFIG = Object.freeze([
  Object.freeze({ value: 'app', label: 'APP' }),
  Object.freeze({ value: 'product', label: 'PRODUCT' }),
  Object.freeze({ value: 'project', label: 'PROJECT' })
]);

export const DEFAULT_COVER = 'assets/img/portfolio/template.jpeg';
export const PORTFOLIO_DATA_URL = 'assets/data/portfolio.json';

export function getProjectUrl(value) {
  if (typeof value !== 'string' || !/^https?:\/\//i.test(value.trim())) return null;
  if (value.trim().length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

// Stage one uses local cover paths; a Storage adapter can resolve object paths later.
export function getCoverUrl(value) {
  if (typeof value !== 'string') return DEFAULT_COVER;
  if (/^assets\/img\/portfolio\/[a-z\d_-]+\.(?:jpe?g|png|webp)$/i.test(value)) return value;
  return getProjectUrl(value) ?? DEFAULT_COVER;
}
