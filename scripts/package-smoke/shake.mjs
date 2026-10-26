// Tree-shaking from the published ESM files: one named import ships one icon definition.
import { build } from 'esbuild';
import { gzipSync } from 'node:zlib';
import * as M from 'merki-icons';
import { iconEntries, ok, report } from './icons.mjs';

// Each icon module is `createIcon("name", [["tag", {...}], ...])`. Minification renames
// createIcon but keeps the string literals, so count the `("name",[["tag",` calls.
const DEFINITION = /\("([a-z0-9-]+)",\[\["(?:path|circle|rect|line)",/g;
const definitions = (code) => [...code.matchAll(DEFINITION)].map((m) => m[1]);

async function bundle(contents) {
  const result = await build({
    stdin: { contents, resolveDir: process.cwd(), loader: 'js' },
    bundle: true,
    write: false,
    minify: true,
    format: 'esm',
    platform: 'browser',
    external: ['react', 'react-dom'],
    metafile: true,
    logLevel: 'silent',
  });
  const code = result.outputFiles[0].text;
  const files = Object.keys(result.metafile.inputs).filter((f) => f.includes('node_modules/merki-icons/'));
  return { code, files, gzip: gzipSync(code).length };
}

const total = iconEntries(M).length;
const one = await bundle("import { CalendarIcon } from 'merki-icons'; console.log(CalendarIcon);");
const all = await bundle("import * as I from 'merki-icons'; console.log(I);");
const files = [...one.files, ...all.files];
ok('bundles resolve the ESM build (.js), never .cjs', one.files.length > 0 && files.every((f) => f.endsWith('.js')), files.filter((f) => !f.endsWith('.js')).slice(0, 5));
ok(`import { CalendarIcon }: exactly 1 icon definition (${one.gzip} B gzip)`, JSON.stringify(definitions(one.code)) === '["calendar"]', definitions(one.code).slice(0, 5));
ok(`import * as I: all ${total} icon definitions (${all.gzip} B gzip)`, total > 0 && new Set(definitions(all.code)).size === total, definitions(all.code).length);
report();
