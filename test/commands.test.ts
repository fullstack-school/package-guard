import assert from 'node:assert/strict';
import { test } from 'node:test';
import { packageName, packagesIn } from '../src/commands.ts';

test('finds the packages in each install and run command an agent writes', () => {
  assert.deepEqual(packagesIn('npm install express zod@^4'), ['express', 'zod']);
  assert.deepEqual(packagesIn('npm i -D @types/node@24 typescript'), ['@types/node', 'typescript']);
  assert.deepEqual(packagesIn('npx react-codeshift --transform=hooks src/'), ['react-codeshift']);
  assert.deepEqual(packagesIn('npx -y -p @scope/tool tool --help'), ['@scope/tool']);
  assert.deepEqual(packagesIn('pnpm add -w hono && pnpm dlx create-foo app'), [
    'hono',
    'create-foo',
  ]);
  assert.deepEqual(packagesIn('yarn add left-pad; bunx cowsay hi'), ['left-pad', 'cowsay']);
  assert.deepEqual(packagesIn('cd app && CI=1 npm add some-lib'), ['some-lib']);
  assert.deepEqual(packagesIn('npm i lodash-es@npm:lodash@4'), ['lodash']);
});

test('ignores commands that install nothing new from the registry', () => {
  assert.deepEqual(packagesIn('npm install'), []);
  assert.deepEqual(packagesIn('npm ci && npm test'), []);
  assert.deepEqual(packagesIn('npm run build -- --install foo'), []);
  assert.deepEqual(packagesIn('npm i ./local-pkg ../other git+https://x/y.git user/repo'), []);
  assert.equal(packageName('https://example.com/pkg.tgz'), null);
});
