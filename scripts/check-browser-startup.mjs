// Execute the actual Vite production entry, not the Vitest/TypeScript module
// graph: Rollup can expose initialization cycles that source tests don't see.
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const html = readFileSync('dist/index.html', 'utf8');
const entryMatch = /<script\b[^>]*\bsrc="([^"]*\/)assets\/(index-[^"]+\.js)"/.exec(html);
const basePath = entryMatch?.[1] ?? '/';
const entry = entryMatch?.[2];
if (!entry) throw new Error('Missing production entry script');
const dom = new JSDOM(html, {
  url: `https://manasakjs.github.io${basePath}`,
  pretendToBeVisual: true,
  virtualConsole: new VirtualConsole(),
});
const { window } = dom;
for (const key of ['window','document','navigator','localStorage','sessionStorage','MutationObserver','HTMLElement','Element','Node','Event','CustomEvent','HTMLCanvasElement','location','history','requestAnimationFrame','cancelAnimationFrame','getComputedStyle','Image']) {
  const value = window[key];
  Object.defineProperty(globalThis, key, {
    configurable: true,
    value: ['requestAnimationFrame','cancelAnimationFrame','getComputedStyle'].includes(key) ? value.bind(window) : value,
  });
}
window.matchMedia = () => ({
  matches: false, addListener() {}, removeListener() {},
  addEventListener() {}, removeEventListener() {},
});
// Serve compiled dist/ static files (such as data/card-catalog.json) to same-origin fetch()
// calls during the Node+JSDOM smoke test without making external network requests.
const origFetch = globalThis.fetch?.bind(globalThis);
globalThis.fetch = async (input, init) => {
  const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const parsed = new URL(rawUrl, window.location.href);
  if (parsed.origin === window.location.origin && parsed.pathname.startsWith(basePath)) {
    const relPath = parsed.pathname.slice(basePath.length);
    const localPath = resolve('dist', relPath);
    if (localPath.startsWith(resolve('dist')) && existsSync(localPath)) {
      const body = readFileSync(localPath);
      const contentType = localPath.endsWith('.json') ? 'application/json; charset=utf-8' : 'application/octet-stream';
      return new Response(body, { status: 200, headers: { 'Content-Type': contentType } });
    }
    return new Response('Not Found', { status: 404 });
  }
  if (origFetch) return origFetch(input, init);
  throw new Error(`Unexpected external fetch during startup smoke test: ${rawUrl}`);
};
// JSDOM does not fetch external stylesheets, so Vite's __vitePreload would wait forever
// on dynamically inserted <link rel="stylesheet"> tags. Verify the CSS exists in dist/
// and fire its load event just like a browser serving dist/.
new window.MutationObserver((records) => {
  for (const record of records) {
    for (const node of record.addedNodes) {
      if (node.nodeName !== 'LINK') continue;
      const link = node;
      if (link.getAttribute('rel') !== 'stylesheet') continue;
      const href = link.getAttribute('href');
      if (!href) continue;
      const parsed = new URL(href, window.location.href);
      if (parsed.origin === window.location.origin && parsed.pathname.startsWith(basePath)) {
        const relPath = parsed.pathname.slice(basePath.length);
        const localPath = resolve('dist', relPath);
        queueMicrotask(() => {
          const eventName = localPath.startsWith(resolve('dist')) && existsSync(localPath) ? 'load' : 'error';
          link.dispatchEvent(new window.Event(eventName));
        });
      }
    }
  }
}).observe(window.document.head, { childList: true });
let startupError;
window.addEventListener('error', event => { startupError = event.error ?? new Error(event.message); });
try {
  await import(pathToFileURL(resolve('dist/assets', entry)).href);
  const deadline = Date.now() + 10000;
  while (!document.querySelector('#root .lobby-main') && !startupError && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  if (startupError) throw startupError;
  if (!document.querySelector('#root .lobby-main') || !document.querySelector('#root .lobby-nav')) {
    throw new Error('Production entry did not mount the lobby and navigation');
  }
  console.log('Production browser entry mounted the lobby and navigation.');
  dom.window.close();
  process.exit(0);
} catch (error) {
  console.error(error);
  dom.window.close();
  process.exit(1);
}
