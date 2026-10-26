import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Packs merki-icons and installs the tarball into throwaway consumer apps, the way a user
// would, then checks types, SSR, CommonJS, Jest, hydration, tree-shaking and subpaths.
// Usage: npm run smoke:package [-- --keep]   (--keep leaves the temp dir for inspection)

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const ROOT = at('..');
const FIXTURES = at('./package-smoke');

interface Run {
  ok: boolean;
  output: string;
}

interface Result {
  ok: boolean;
  name: string;
  detail: string;
}

// The children must not inherit the npm_* config of the `npm run` that started this script.
const env: NodeJS.ProcessEnv = { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' };
for (const key of Object.keys(env)) if (/^npm_/i.test(key)) delete env[key];

const TIMEOUT_MS = 10 * 60_000;

function finish(label: string, result: SpawnSyncReturns<string>): Run {
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
  if ((result.error as NodeJS.ErrnoException | undefined)?.code === 'ETIMEDOUT') {
    return { ok: false, output: `${output}\nTimed out after ${TIMEOUT_MS / 60_000} min: ${label}` };
  }
  if (result.error) return { ok: false, output: `${output}\n${String(result.error)}` };
  return { ok: result.status === 0, output };
}

/** Node with an args array, no shell: nothing to quote or escape. */
function exec(args: string[], cwd: string): Run {
  const result = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8', maxBuffer: 1 << 26, timeout: TIMEOUT_MS });
  return finish(`node ${args.join(' ')}`, result);
}

// npm goes through the shell so its .cmd shim works on Windows. Args are ours (subcommands,
// flags, temp paths); anything outside the plain set is double-quoted. `^` (cmd.exe's escape
// character) is not in the plain set; `%` and `"` can't be made safe inside cmd.exe quotes,
// so they are refused outright.
const quote = (arg: string) => {
  if (/["%]/.test(arg)) throw new Error(`Refusing to pass ${arg} through the shell`);
  return /^[\w@./:=~+-]+$/.test(arg) ? arg : `"${arg}"`;
};

function npm(args: string[], cwd: string): Run {
  const command = ['npm', ...args].map(quote).join(' ');
  return finish(command, spawnSync(command, { cwd, env, shell: true, encoding: 'utf8', maxBuffer: 1 << 26, timeout: TIMEOUT_MS }));
}

/** A package's bin script, run with this Node, so no PATH or shim decides which copy runs. */
function node(dir: string, pkg: string, binName: string, args: string[], cwd = dir): Run {
  const manifest = JSON.parse(readFileSync(join(dir, 'node_modules', pkg, 'package.json'), 'utf8')) as { bin: string | Record<string, string> };
  const bin = typeof manifest.bin === 'string' ? manifest.bin : manifest.bin[binName];
  return exec([join(dir, 'node_modules', pkg, bin), ...args], cwd);
}

const stripAnsi = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, '');

/** publint --strict fails on errors and warnings; suggestions pass but are shown. */
function publint(tgz: string) {
  const result = node(ROOT, 'publint', 'publint', ['--strict', tgz], ROOT);
  const sections: Record<string, string[]> = {};
  let current = '';
  for (const line of stripAnsi(result.output).split(/\r?\n/)) {
    const header = /^(Suggestions|Warnings|Errors):\s*$/.exec(line);
    if (header) current = header[1];
    else if (current && /^\d+\. /.test(line)) (sections[current] ??= []).push(line.replace(/^\d+\. /, ''));
  }
  const ok = result.ok && !sections.Warnings && !sections.Errors;
  const suggestions = sections.Suggestions ?? [];
  const detail = suggestions.length ? `${suggestions.length} suggestion(s): ${suggestions.join(' | ')}` : 'no suggestions';
  record('publint --strict (errors and warnings fail)', ok, ok ? detail : tail(result.output));
}

const tail = (output: string, lines = 25) => output.trimEnd().split(/\r?\n/).slice(-lines).join('\n');

const results: Result[] = [];

function record(name: string, ok: boolean, detail = '') {
  results.push({ ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail && ok ? `  (${detail})` : ''}`);
  if (!ok && detail) console.log(detail.replace(/^/gm, '      '));
}

/** A tool step: pass on exit code 0 (and `expect`, when given), show its output on failure. */
function tool(name: string, result: Run, expect?: RegExp) {
  const ok = result.ok && (!expect || expect.test(result.output));
  record(name, ok, ok ? (expect?.exec(result.output)?.[0] ?? '') : tail(result.output));
}

/** A fixture script step: it prints its own PASS/FAIL lines, which are echoed indented. */
function check(name: string, dir: string, script: string) {
  const result = exec([script], dir);
  const lines = result.output.split(/\r?\n/).filter((line) => /^(PASS|FAIL) /.test(line));
  record(name, result.ok && lines.length > 0, result.ok ? `${lines.length} checks` : lines.length ? '' : tail(result.output));
  for (const line of lines) console.log(`      ${line}`);
}

const TSCONFIG_BASE = {
  target: 'ES2022',
  lib: ['ES2022', 'DOM'],
  jsx: 'react-jsx',
  strict: true,
  noEmit: true,
  skipLibCheck: false,
  types: [],
};

// node16 also type-checks a CommonJS file, which resolves the "require" types (index.d.cts).
const REQUIRE_TYPES_CTS = `import merki = require('merki-icons');
const icon: merki.MerkiIcon = merki.CalendarIcon;
const props: merki.IconProps = { size: 20, title: 'Due' };
export = { icon, props };
`;

const TS_MODES = {
  bundler: { compilerOptions: { module: 'ESNext', moduleResolution: 'Bundler' }, files: ['main.tsx'] },
  node16: { compilerOptions: { module: 'Node16', moduleResolution: 'Node16' }, files: ['main.tsx', 'require-types.cts'] },
  node10: { compilerOptions: { module: 'CommonJS', moduleResolution: 'Node', esModuleInterop: true }, files: ['main.tsx'] },
} as const;

function typecheck(label: string, dir: string, mode: keyof typeof TS_MODES) {
  const { compilerOptions, files } = TS_MODES[mode];
  writeFileSync(join(dir, `tsconfig.${mode}.json`), JSON.stringify({ compilerOptions: { ...TSCONFIG_BASE, ...compilerOptions }, files }, null, 2));
  tool(`${label}: tsc --noEmit, moduleResolution ${mode}`, node(dir, 'typescript', 'tsc', ['-p', `tsconfig.${mode}.json`]));
}

/** A consumer app in `work/<name>` with the tarball and the fixtures; null if install fails. */
function consumer(work: string, name: string, tarball: string, dependencies: Record<string, string>, devDependencies: Record<string, string>) {
  const dir = join(work, name);
  mkdirSync(dir);
  for (const file of readdirSync(FIXTURES)) copyFileSync(join(FIXTURES, file), join(dir, file));
  writeFileSync(join(dir, 'require-types.cts'), REQUIRE_TYPES_CTS);
  const pkg = {
    name: `merki-smoke-${name}`,
    private: true,
    type: 'module',
    dependencies: { 'merki-icons': `file:../pack/${tarball}`, ...dependencies },
    devDependencies,
  };
  writeFileSync(join(dir, 'package.json'), JSON.stringify(pkg, null, 2));
  const install = npm(['install', '--no-audit', '--no-fund', '--loglevel=error'], dir);
  const versions = Object.keys({ ...dependencies, ...devDependencies }).map((dep) => {
    try {
      return `${dep}@${(JSON.parse(readFileSync(join(dir, 'node_modules', dep, 'package.json'), 'utf8')) as { version: string }).version}`;
    } catch {
      return `${dep}@?`;
    }
  });
  record(`${name}: npm install ${tarball}`, install.ok, install.ok ? versions.join(' ') : tail(install.output));
  return install.ok ? dir : null;
}

function smoke(work: string) {
  // 1. Pack. prepack rebuilds the icons and the package, then copies README and LICENSE in.
  const packDir = join(work, 'pack');
  mkdirSync(packDir);
  const pack = npm(['pack', '--pack-destination', packDir], join(ROOT, 'packages/merki'));
  const tarball = readdirSync(packDir).find((file) => file.endsWith('.tgz'));
  record('npm pack packages/merki (prepack builds fresh)', pack.ok && Boolean(tarball), pack.ok && tarball ? tarball : tail(pack.output));
  if (!tarball) return;
  const tgz = join(packDir, tarball);

  // 2. Package linters on the tarball itself.
  publint(tgz);
  tool('attw (are the types wrong)', node(ROOT, '@arethetypeswrong/cli', 'attw', [tgz], ROOT), /No problems found/);

  // 3. React 19 consumer: every check.
  const esbuild = (JSON.parse(readFileSync(join(ROOT, 'node_modules/esbuild/package.json'), 'utf8')) as { version: string }).version;
  const a = consumer(work, 'react19', tarball, { react: '19', 'react-dom': '19' }, {
    typescript: '5.9',
    '@types/react': '19',
    '@types/react-dom': '19',
    jest: '30',
    jsdom: '26',
    esbuild,
  });
  if (a) {
    typecheck('react19', a, 'bundler');
    typecheck('react19', a, 'node16');
    typecheck('react19', a, 'node10');
    check('react19: Node ESM SSR + a11y', a, 'ssr-check.mjs');
    check('react19: Node CommonJS require()', a, 'cjs-check.cjs');
    tool('react19: Jest 30, default config, CommonJS test', node(a, 'jest', 'jest', ['--ci']), /Tests:\s+1 passed, 1 total/);
    check('react19: hydration in jsdom', a, 'hydrate.mjs');
    check('react19: esbuild tree-shaking from the ESM build', a, 'shake.mjs');
    check('react19: svg and package.json subpaths', a, 'resolve-check.mjs');
  }

  // 4. React 18 consumer: types, SSR, hydration.
  const b = consumer(work, 'react18', tarball, { react: '18', 'react-dom': '18' }, {
    typescript: '5.9',
    '@types/react': '18',
    '@types/react-dom': '18',
    jsdom: '26',
  });
  if (b) {
    typecheck('react18', b, 'bundler');
    check('react18: Node ESM SSR + a11y', b, 'ssr-check.mjs');
    check('react18: hydration in jsdom', b, 'hydrate.mjs');
  }
}

const isMain = Boolean(process.argv[1]) && realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
if (isMain) {
  const keep = process.argv.includes('--keep');
  const started = Date.now();
  const work = mkdtempSync(join(tmpdir(), 'merki-smoke-'));
  console.log(`Package smoke test in ${work}\n`);
  try {
    smoke(work);
  } catch (error) {
    record('smoke runner', false, String((error as Error).stack ?? error));
  } finally {
    if (keep) console.log(`\nKept ${work}`);
    else {
      try {
        rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      } catch (error) {
        console.log(`\nCould not remove ${work}: ${(error as Error).message}`);
      }
    }
  }
  const failed = results.filter((r) => !r.ok);
  console.log(`\nSummary (${Math.round((Date.now() - started) / 1000)}s)`);
  for (const r of results) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
  console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
  process.exitCode = failed.length || results.length === 0 ? 1 : 0;
}
