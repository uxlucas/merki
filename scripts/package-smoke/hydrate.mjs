// Server-render every icon, then hydrate in jsdom: no mismatches, no recoverable errors.
import { JSDOM } from 'jsdom';
import { createElement as h, act } from 'react';
import { renderToString } from 'react-dom/server';
import * as M from 'merki-icons';
import { iconEntries, ok, report } from './icons.mjs';

const icons = iconEntries(M).map(([, I]) => I);
const App = () =>
  h('div', null, ...icons.map((I, i) => h(I, { key: i, title: i % 2 ? 'x' : undefined, size: i % 3 ? 20 : '1.5rem', absoluteStrokeWidth: i % 5 === 0 })));
const html = renderToString(h(App));
const dom = new JSDOM(`<!doctype html><div id="root">${html}</div>`);
Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
const errors = [];
const orig = console.error;
console.error = (...a) => errors.push(a.map(String).join(' '));
const { hydrateRoot } = await import('react-dom/client');
await act(async () => {
  hydrateRoot(document.getElementById('root'), h(App), { onRecoverableError: (e) => errors.push('recoverable: ' + e.message) });
});
console.error = orig;
const svgs = document.querySelectorAll('svg').length;
ok(`hydrated ${icons.length} icons, one svg each`, icons.length > 0 && svgs === icons.length, svgs);
ok('0 hydration errors', errors.length === 0, errors.slice(0, 3).map((e) => e.slice(0, 300)));
report();
