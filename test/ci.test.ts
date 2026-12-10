import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { added } from '../src/lockfile.ts';

const lock = (...names: string[]) =>
  JSON.stringify({
    lockfileVersion: 3,
    packages: Object.fromEntries([
      ['', {}],
      ...names.map((n) => [
        `node_modules/${n}`,
        { resolved: `https://registry.npmjs.org/${n}/-/x.tgz` },
      ]),
    ]),
  });

test('lists only the packages the lockfile gained', () => {
  assert.deepEqual(added(lock('express'), lock('express', 'zod', 'react-codeshift')), [
    'react-codeshift',
    'zod',
  ]);
});

test('the CI step fails on a new package the guard refuses', () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'guard-ci-'));
  const git = (...a: string[]) => execFileSync('git', a, { cwd: dir });
  git('init', '-q');
  writeFileSync(path.join(dir, 'package-lock.json'), lock('express'));
  git('add', '.');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
  writeFileSync(path.join(dir, 'package-lock.json'), lock('express', 'zod', 'crossenv'));
  const r = spawnSync('node', [path.resolve('src/ci.ts'), '--base', 'HEAD'], {
    cwd: dir,
    encoding: 'utf8',
    env: {
      ...process.env,
      GUARD_FIXTURES: path.resolve('fixtures/registry.json'),
      GUARD_NOW: '2026-12-10T12:00:00Z',
    },
  });
  assert.equal(r.status, 1);
  assert.match(r.stdout, /2 packages new since HEAD, 1 refused/);
  assert.match(r.stdout, /✖ crossenv: 3 downloads last week, one edit from cross-env/);
});
