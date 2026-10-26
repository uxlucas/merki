// Shared by the smoke checks. What the packed package should contain: one *Icon export
// per SVG file in the tarball. Each check prints PASS/FAIL lines and sets the exit code.
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = dirname(fileURLToPath(import.meta.resolve('merki-icons/package.json')));
export const svgNames = readdirSync(join(pkgDir, 'svg'))
  .filter((f) => f.endsWith('.svg'))
  .map((f) => f.slice(0, -4));
export const componentName = (name) =>
  `${name
    .split('-')
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join('')}Icon`;
export const iconEntries = (mod) => Object.entries(mod).filter(([k]) => k.endsWith('Icon') && k !== 'createIcon');

const checks = [];
export const ok = (name, cond, got) => checks.push([cond ? 'PASS' : 'FAIL', name, cond ? '' : got]);
export function report() {
  for (const [status, name, got] of checks) console.log(status, name, got === '' ? '' : JSON.stringify(got));
  process.exitCode = checks.length === 0 || checks.some((c) => c[0] === 'FAIL') ? 1 : 0;
}
