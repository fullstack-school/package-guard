import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

const env = {
  ...process.env,
  GUARD_FIXTURES: new URL('../fixtures/registry.json', import.meta.url).pathname,
  GUARD_NOW: '2026-12-10T12:00:00Z',
};
const hook = (command: string) =>
  spawnSync('node', ['src/hook.ts'], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command }, cwd: process.cwd() }),
    encoding: 'utf8',
    env,
  });

test('the hook blocks a made-up, a new and an unused package with exit 2 and a reason', () => {
  const r = hook('npm install express jscodeshift-react fresh-squat && npx react-codeshift');
  assert.equal(r.status, 2);
  assert.match(r.stderr, /refused jscodeshift-react: not on npm/);
  assert.match(r.stderr, /refused fresh-squat: created 2 days ago, 74 downloads last week/);
  assert.match(r.stderr, /refused react-codeshift: 11 downloads last week/);
  assert.doesNotMatch(r.stderr, /express/);
});

test('the hook lets established packages and other commands through', () => {
  assert.equal(hook('npm i express zod').status, 0);
  assert.equal(hook('npm test && git status').status, 0);
});
