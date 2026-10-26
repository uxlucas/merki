// CommonJS consumers: require() gets the .cjs build, with the same exports as the ESM entry.
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

async function main() {
  const { ok, report, svgNames } = await import('./icons.mjs');
  const entry = require.resolve('merki-icons').replace(/\\/g, '/');
  ok('require.resolve("merki-icons") is dist/index.cjs', entry.endsWith('/merki-icons/dist/index.cjs'), entry);
  const cjs = require('merki-icons');
  const loaded = Object.keys(require.cache)
    .map((f) => f.replace(/\\/g, '/'))
    .filter((f) => f.includes('/node_modules/merki-icons/'));
  const notCjs = loaded.filter((f) => !f.endsWith('.cjs'));
  ok('require() loads only .cjs files', notCjs.length === 0, notCjs.slice(0, 5));
  ok(
    `require() loads index, create-icon and ${svgNames.length} icons as CommonJS`,
    loaded.length === svgNames.length + 2 && loaded.some((f) => f.endsWith('/dist/create-icon.cjs')),
    loaded.length,
  );
  const esm = await import('merki-icons');
  const names = (mod) => Object.keys(mod).filter((k) => k !== 'default' && k !== '__esModule').sort();
  const a = names(cjs);
  const b = names(esm);
  const diff = [...a.filter((k) => !b.includes(k)), ...b.filter((k) => !a.includes(k))];
  ok(`require() and import expose the same ${b.length} exports`, b.length > 0 && diff.length === 0, diff.slice(0, 5));
  ok('createIcon is exported from CommonJS', typeof cjs.createIcon === 'function', typeof cjs.createIcon);
  const html = renderToStaticMarkup(createElement(cjs.CalendarIcon, { title: 'Due' }));
  ok(
    'CalendarIcon renders from CommonJS via react-dom/server',
    /^<svg[^>]*class="merki merki-calendar"/.test(html) && /role="img"/.test(html) && /<title>Due<\/title>/.test(html),
    html.slice(0, 300),
  );
  ok('displayName from CommonJS', cjs.CalendarIcon.displayName === 'CalendarIcon', cjs.CalendarIcon.displayName);
  report();
}

main().catch((error) => {
  console.log('FAIL cjs-check threw', JSON.stringify(String((error && error.stack) || error)));
  process.exitCode = 1;
});
