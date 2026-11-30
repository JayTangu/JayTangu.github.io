import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const browserPath = [process.env.PORTFOLIO_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(path => path && existsSync(path));

async function until(check, message) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (await check()) return;
    await pause(50);
  }
  throw new Error(`Timed out: ${message}`);
}

async function connect(url) {
  const socket = new WebSocket(url);
  const pending = new Map();
  const exceptions = [];
  let nextId = 0;
  socket.addEventListener('message', event => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') exceptions.push(message.params.exceptionDetails);
    const entry = pending.get(message.id);
    if (entry) {
      clearTimeout(entry.timer);
      pending.delete(message.id);
      if (message.error) entry.reject(new Error(message.error.message));
      else entry.resolve(message.result);
    }
  });
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP timed out: ${method}`));
      }, 12000);
      pending.set(id, { resolve, reject, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
    return result.result.value;
  }
  return { socket, send, evaluate, exceptions };
}

test('Portfolio works with real Isotope and GLightbox, including refresh and failures', {
  skip: !browserPath && 'Set PORTFOLIO_BROWSER to an installed Chrome/Edge executable.', timeout: 60000
}, async () => {
  const seed = JSON.parse(await readFile(join(root, 'assets/data/portfolio.json'), 'utf8'));
  let body = seed;
  let httpStatus = 200;
  let coverGate;
  let jsonGate;
  let pendingJSON = 0;
  let client;
  let browser;
  const profile = await mkdtemp(join(tmpdir(), 'portfolio-browser-'));
  const server = createServer(async (request, response) => {
    try {
      const pathname = new URL(request.url, 'http://localhost').pathname;
      if (pathname === '/preview/assets/data/portfolio.json') {
        const snapshot = JSON.stringify(body);
        const status = httpStatus;
        const gate = jsonGate;
        pendingJSON += 1;
        if (gate) await gate.promise;
        response.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        response.end(snapshot);
        return;
      }
      if (pathname.endsWith('/template.jpeg') && coverGate) await coverGate.promise;
      const target = resolve(root, pathname.replace(/^\/preview\//, ''));
      if (!target.startsWith(root + sep)) throw new Error('Outside test root.');
      const content = await readFile(target);
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json',
        '.css': 'text/css', '.jpeg': 'image/jpeg', '.jpg': 'image/jpeg', '.png': 'image/png' };
      response.writeHead(200, { 'Content-Type': types[extname(target)] ?? 'application/octet-stream',
        'Cache-Control': 'no-store' });
      response.end(content);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
  const gate = () => {
    let release;
    const promise = new Promise(resolve => { release = resolve; });
    return { promise, release };
  };
  try {
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;
    browser = spawn(browserPath, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-sandbox',
      '--no-default-browser-check', '--disable-background-networking', '--disable-extensions',
      '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
    let browserError;
    browser.on('error', error => { browserError = error; });
    const devtoolsFile = join(profile, 'DevToolsActivePort');
    await until(() => {
      if (browserError) throw browserError;
      return existsSync(devtoolsFile);
    }, 'browser startup');
    const debugPort = (await readFile(devtoolsFile, 'utf8')).split('\n')[0].trim();
    const tab = await (await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, { method: 'PUT' })).json();
    client = await connect(tab.webSocketDebuggerUrl);
    await client.send('Runtime.enable');
    await client.send('Page.enable');
    await client.send('Network.enable');
    await client.send('Network.setBlockedURLs', { urls: ['*fonts.googleapis.com*', '*fonts.gstatic.com*', '*google.com/maps*'] });
    await client.send('Page.navigate', { url: `http://127.0.0.1:${port}/preview/index.html#portfolio` });
    const evaluate = client.evaluate;
    const ready = () => until(() => evaluate(`document.querySelector('#portfolio')?.getAttribute('aria-busy') === 'false'`), 'portfolio ready');
    const refresh = () => evaluate(`document.querySelector('#portfolio').dispatchEvent(new Event('portfolio:refresh'))`);
    const message = () => evaluate(`document.querySelector('[data-portfolio-message]').textContent`);
    const clickFilter = category => evaluate(`document.querySelector('[data-category="${category}"]').click()`);
    await ready();
    assert.equal(await message(), '尚無已發布作品。');
    assert.deepEqual(await evaluate(`Array.from(document.querySelectorAll('.portfolio-filter'), b => b.textContent)`),
      ['ALL', 'APP', 'PRODUCT', 'PROJECT']);
    await clickFilter('project');
    assert.equal(await message(), '此分類尚無作品。');

    // Real cards load slowly. Filters must stay disabled until the fallback cover has settled.
    body = { schema_version: 1, items: [
      { ...seed.items[0], status: 'published', title: '<img src=x onerror="window.injected=true">',
        project_url: 'https://example.com/app', cover_path: 'assets/img/portfolio/missing.jpg' },
      { ...seed.items[1], status: 'published', project_url: 'https://example.com/product' },
      seed.items[2]
    ] };
    coverGate = gate();
    await refresh();
    await until(() => evaluate(`document.querySelectorAll('.portfolio-item').length === 2`), 'cards inserted');
    assert.equal(await evaluate(`Array.from(document.querySelectorAll('.portfolio-filter')).every(b => b.disabled)`), true);
    await clickFilter('app');
    assert.equal(await evaluate(`document.querySelector('[data-category="project"]').getAttribute('aria-pressed')`), 'true');
    coverGate.release();
    coverGate = null;
    await ready();
    assert.equal(await evaluate(`document.querySelector('.portfolio-item img').getAttribute('src')`), 'assets/img/portfolio/template.jpeg');
    assert.equal(await evaluate(`document.querySelectorAll('.portfolio-item').length`), 2);
    assert.equal(await evaluate(`document.querySelector('.portfolio-item h4').textContent`), body.items[0].title);
    assert.equal(await evaluate(`Boolean(window.injected) || Boolean(document.querySelector('.portfolio-item h4 img'))`), false);
    assert.equal(await evaluate(`document.querySelector('.portfolio-item .details-link').href`), 'https://example.com/app');
    assert.equal(await evaluate(`document.querySelector('.portfolio-cover-link').rel`), 'noopener noreferrer');

    await clickFilter('app');
    await until(() => evaluate(`document.querySelector('.filter-product').style.display === 'none'`), 'APP filter layout');
    await evaluate(`document.querySelector('.filter-app .portfolio-preview').click()`);
    await until(() => evaluate(`Boolean(document.querySelector('.glightbox-container'))`), 'lightbox open');
    await evaluate(`document.querySelector('.gclose').click()`);
    await until(() => evaluate(`!document.querySelector('.glightbox-container')`), 'lightbox closed');

    // A subsequent refresh replaces old elements, retains APP, and shows its empty state.
    body = { schema_version: 1, items: [body.items[1], { ...seed.items[3], category: 'project',
      status: 'published', project_url: 'https://example.com/project' }] };
    await refresh();
    await ready();
    assert.equal(await message(), '此分類尚無作品。');
    assert.equal(await evaluate(`document.querySelector('[data-category="app"]').getAttribute('aria-pressed')`), 'true');
    assert.equal(await evaluate(`Isotope.data(document.querySelector('#portfolio-items')).getItemElements().length`), 2);
    await clickFilter('project');
    await until(() => evaluate(`document.querySelector('.filter-product').style.display === 'none'`), 'PROJECT filter layout');
    await evaluate(`document.querySelector('.filter-project .portfolio-preview').click()`);
    await until(() => evaluate(`Boolean(document.querySelector('.glightbox-container'))`), 'refreshed lightbox open');
    await evaluate(`document.querySelector('.gclose').click()`);
    await until(() => evaluate(`!document.querySelector('.glightbox-container')`), 'refreshed lightbox closed');

    httpStatus = 503;
    await refresh();
    await ready();
    assert.equal(await message(), '作品載入失敗，請稍後重試。');
    assert.equal(await evaluate(`document.querySelector('[data-portfolio-retry]').hidden`), false);
    httpStatus = 200;
    body = { schema_version: 1, items: [] };
    await evaluate(`document.querySelector('[data-portfolio-retry]').click()`);
    await ready();
    await clickFilter('all');
    assert.equal(await message(), '尚無已發布作品。');

    // Late data from an older request must not overwrite a newer completed refresh.
    body = { schema_version: 1, items: [{ ...seed.items[0], status: 'published', project_url: 'https://example.com/stale' }] };
    jsonGate = gate();
    const olderGate = jsonGate;
    const previousRequests = pendingJSON;
    await refresh();
    await until(() => pendingJSON > previousRequests, 'older request received');
    jsonGate = null;
    body = { schema_version: 1, items: [] };
    await refresh();
    await ready();
    olderGate.release();
    await pause(200);
    assert.equal(await evaluate(`document.querySelectorAll('.portfolio-item').length`), 0);

    await client.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await clickFilter('project');
    await evaluate(`document.querySelector('[data-category="project"]').focus()`);
    assert.equal(await evaluate(`document.activeElement.dataset.category`), 'project');
    assert.equal(await evaluate(`document.querySelector('[data-portfolio-filters]').getBoundingClientRect().width <= 390`), true);
    assert.deepEqual(client.exceptions, []);
  } finally {
    coverGate?.release();
    jsonGate?.release();
    if (client) {
      await client.send('Browser.close').catch(() => {});
      client.socket.close();
    }
    if (browser && browser.exitCode === null) browser.kill();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    // Only remove the unique browser profile created by this test inside the OS temp directory.
    assert.equal(dirname(resolve(profile)), resolve(tmpdir()));
    assert.ok(profile.startsWith(join(tmpdir(), 'portfolio-browser-')));
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
