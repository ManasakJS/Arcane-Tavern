// Execute the actual Vite production entry, not the Vitest/TypeScript module
// graph: Rollup can expose initialization cycles that source tests don't see.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { JSDOM, VirtualConsole } from 'jsdom';

const html = readFileSync('dist/index.html', 'utf8');
const entry = /<script\b[^>]*\bsrc="[^"]*\/assets\/(index-[^"]+\.js)"/.exec(html)?.[1];
if (!entry) throw new Error('Missing production entry script');
const dom = new JSDOM(html, {
  url: 'https://manasakjs.github.io/Arcane-Tavern/',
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
