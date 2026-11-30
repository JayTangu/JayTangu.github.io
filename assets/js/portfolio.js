import { listPublishedItems } from './portfolio-repository.js';
import { PortfolioView } from './portfolio-view.js';

export function mountPortfolio(root, loadItems = listPublishedItems) {
  const view = new PortfolioView(root);
  let request = 0;
  async function refresh() {
    const current = ++request;
    view.setLoading();
    try {
      const items = await loadItems();
      if (current === request) await view.render(items);
    } catch (error) {
      if (current === request) {
        view.showError();
        console.error('Portfolio could not be loaded.', error);
      }
    }
  }
  view.retry.addEventListener('click', refresh);
  // The future editor can request a fresh read after saving, without owning layout code.
  root.addEventListener('portfolio:refresh', refresh);
  return { view, refresh, ready: refresh() };
}

const root = document.querySelector('#portfolio');
if (root) mountPortfolio(root);
