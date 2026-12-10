// What npm's own min-release-age does with the same names: resolves each one in an empty
// project with the cooldown on. --package-lock-only and --ignore-scripts: nothing is run.
//   npm run cooldown [-- days]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const days = process.argv[2] ?? '7';
const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const names = [
  ...(read('../fixtures/fresh.json').packages as { name: string }[]).slice(0, 3).map((p) => p.name),
  ...(read('../fixtures/known.json') as { name: string }[]).map((k) => k.name),
  'jscodeshift-react', // not on npm
];

// #region cooldown
for (const name of names) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'cooldown-'));
  writeFileSync(path.join(dir, 'package.json'), '{"name":"probe","version":"1.0.0"}');
  const r = spawnSync(
    'npm',
    ['install', name, `--min-release-age=${days}`, '--package-lock-only', '--ignore-scripts'],
    { cwd: dir, encoding: 'utf8', env: { ...process.env, npm_config_loglevel: 'error' } },
  );
  const code = `${r.stdout}${r.stderr}`.match(/code (E[A-Z0-9]+)/)?.[1];
  console.log(`${name.padEnd(28)}${r.status === 0 ? 'installed' : `refused (${code})`}`);
}
// #endregion
console.log(
  `\nnpm ${spawnSync('npm', ['-v'], { encoding: 'utf8' }).stdout.trim()}, min-release-age=${days}`,
);
