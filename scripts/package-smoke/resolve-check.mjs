// The raw SVG and package.json subpaths resolve for import and require alike.
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import pkg from 'merki-icons/package.json' with { type: 'json' };
import { ok, report } from './icons.mjs';

const require = createRequire(import.meta.url);
for (const spec of ['merki-icons/svg/calendar.svg', 'merki-icons/package.json']) {
  const viaImport = fileURLToPath(import.meta.resolve(spec));
  const viaRequire = require.resolve(spec);
  ok(`import.meta.resolve("${spec}")`, existsSync(viaImport), viaImport);
  ok(`require.resolve("${spec}")`, existsSync(viaRequire) && viaRequire === viaImport, viaRequire);
}
const svg = readFileSync(require.resolve('merki-icons/svg/calendar.svg'), 'utf8');
ok('calendar.svg is an svg with viewBox 0 0 16 16', /^<svg[^>]*viewBox="0 0 16 16"/.test(svg), svg.slice(0, 200));
ok('import of merki-icons/package.json (with type json)', pkg.name === 'merki-icons' && pkg.version === require('merki-icons/package.json').version, pkg.name);
report();
