import { CATEGORY_CONFIG, DEFAULT_COVER, getCoverUrl, getProjectUrl } from './config.js';

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function loadCover(image, source, preview) {
  return new Promise(resolve => {
    let usingDefault = source === DEFAULT_COVER;
    let timer;
    function finish() {
      clearTimeout(timer);
      image.removeEventListener('load', finish);
      image.removeEventListener('error', fail);
      resolve();
    }
    function fail() {
      clearTimeout(timer);
      if (usingDefault) return finish();
      usingDefault = true;
      preview.href = DEFAULT_COVER;
      image.src = DEFAULT_COVER;
      timer = setTimeout(finish, 5000);
    }
    image.addEventListener('load', finish);
    image.addEventListener('error', fail);
    timer = setTimeout(fail, 12000);
    image.src = source;
    if (image.complete) {
      if (image.naturalWidth) finish();
      else fail();
    }
  });
}

function createCard(item) {
  const card = element('div', `col-lg-4 col-md-6 portfolio-item isotope-item filter-${item.category}`);
  card.dataset.id = item.id;
  const content = element('div', 'portfolio-content h-100');
  const projectUrl = getProjectUrl(item.project_url);
  const coverUrl = getCoverUrl(item.cover_url);
  const coverLink = element('a', 'portfolio-cover-link');
  coverLink.href = projectUrl;
  coverLink.target = '_blank';
  coverLink.rel = 'noopener noreferrer';
  coverLink.setAttribute('aria-label', `前往作品：${item.title}`);
  const image = element('img', 'img-fluid');
  image.alt = `${item.title} 作品封面`;
  image.width = 1200;
  image.height = 900;
  coverLink.append(image);

  const info = element('div', 'portfolio-info');
  const summary = Array.from(item.description);
  info.append(element('h4', '', item.title), element('p', '', summary.length > 80
    ? summary.slice(0, 80).join('') + '…' : item.description));
  const preview = element('a', 'portfolio-preview preview-link');
  preview.href = coverUrl;
  preview.dataset.gallery = `portfolio-gallery-${item.category}`;
  // GLightbox treats its title option as HTML; keep untrusted titles out of that option.
  preview.setAttribute('aria-label', `放大封面：${item.title}`);
  preview.append(element('i', 'bi bi-zoom-in'));
  const link = element('a', 'details-link');
  link.href = projectUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.title = '前往作品';
  link.setAttribute('aria-label', `前往作品：${item.title}`);
  link.append(element('i', 'bi bi-link-45deg'));
  info.append(preview, link);
  content.append(coverLink, info);
  card.append(content);
  return { card, ready: loadCover(image, coverUrl, preview) };
}

export class PortfolioView {
  constructor(root) {
    this.root = root;
    this.container = root.querySelector('[data-portfolio-items]');
    this.filters = root.querySelector('[data-portfolio-filters]');
    this.status = root.querySelector('[data-portfolio-status]');
    this.message = root.querySelector('[data-portfolio-message]');
    this.retry = root.querySelector('[data-portfolio-retry]');
    this.activeFilter = 'all';
    this.revision = 0;
    this.items = [];
    this.buttons = new Map();
    this.filters.replaceChildren();
    for (const category of [{ value: 'all', label: 'ALL' }, ...CATEGORY_CONFIG]) {
      const button = element('button', 'portfolio-filter', category.label);
      button.type = 'button';
      button.dataset.category = category.value;
      button.setAttribute('aria-controls', this.container.id);
      button.setAttribute('aria-pressed', String(category.value === this.activeFilter));
      button.disabled = true;
      button.addEventListener('click', () => this.setFilter(category.value));
      const li = element('li', category.value === 'all' ? 'filter-active' : '');
      li.append(button);
      this.filters.append(li);
      this.buttons.set(category.value, button);
    }
  }

  setLoading() {
    this.revision += 1;
    this.root.setAttribute('aria-busy', 'true');
    this.container.hidden = true;
    this.setStatus('作品載入中…');
    for (const button of this.buttons.values()) button.disabled = true;
  }

  setStatus(message, error = false) {
    this.status.hidden = !message;
    this.message.textContent = message;
    this.retry.hidden = !error;
  }

  showError() {
    this.revision += 1;
    this.root.setAttribute('aria-busy', 'false');
    this.container.hidden = true;
    this.setStatus('作品載入失敗，請稍後重試。', true);
  }

  async render(items) {
    this.setLoading();
    const revision = this.revision;
    this.items = items.filter(item => item.status === 'published' && getProjectUrl(item.project_url)
      && CATEGORY_CONFIG.some(category => category.value === item.category));
    const cards = this.items.map(createCard);
    this.container.replaceChildren(...cards.map(({ card }) => card));
    await Promise.all(cards.map(({ ready }) => ready));
    if (revision !== this.revision) return;
    this.container.hidden = false;
    if (!this.isotope) {
      this.isotope = new window.Isotope(this.container, {
        itemSelector: '.portfolio-item', layoutMode: 'masonry',
        sortBy: 'original-order', transitionDuration: '0.3s'
      });
      this.isotope.on('arrangeComplete', () => window.AOS?.refresh());
    } else {
      this.isotope.reloadItems();
    }
    if (this.lightbox) this.lightbox.reload();
    else this.lightbox = window.GLightbox({ selector: '#portfolio .portfolio-preview' });
    this.root.setAttribute('aria-busy', 'false');
    for (const button of this.buttons.values()) button.disabled = false;
    this.setFilter(this.activeFilter);
  }

  setFilter(category) {
    if (this.root.getAttribute('aria-busy') === 'true' || !this.buttons.has(category)) return;
    this.activeFilter = category;
    for (const [value, button] of this.buttons) {
      button.setAttribute('aria-pressed', String(value === category));
      button.parentElement.classList.toggle('filter-active', value === category);
    }
    this.isotope.arrange({ filter: category === 'all' ? '*' : `.filter-${category}` });
    const visible = this.items.filter(item => category === 'all' || item.category === category);
    this.setStatus(visible.length ? '' : category === 'all' ? '尚無已發布作品。' : '此分類尚無作品。');
    window.AOS?.refreshHard();
  }
}
