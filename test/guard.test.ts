import assert from 'node:assert/strict';
import { test } from 'node:test';
import { distance, judge, type Rules } from '../src/guard.ts';

const rules: Rules = {
  minAgeDays: 30,
  minWeekly: 500,
  popular: ['cross-env', 'electron', 'express'],
  allow: [],
  now: new Date('2026-12-10T12:00:00Z'),
};

test('refuses a name that is not on npm', () => {
  assert.deepEqual(judge({ name: 'jscodeshift-react', found: false }, rules).reasons, [
    'not on npm',
  ]);
});

test('refuses a package created days ago, even with downloads', () => {
  const v = judge(
    { name: 'fresh', found: true, created: '2026-12-08T10:00:00Z', weekly: 900 },
    rules,
  );
  assert.deepEqual(v.reasons, ['created 2 days ago']);
});

test('refuses an old package almost nobody downloads', () => {
  const m = { name: 'react-codeshift', found: true, created: '2026-01-14T21:02:51Z', weekly: 11 };
  assert.deepEqual(judge(m, rules).reasons, ['11 downloads last week']);
});

test('refuses a name one edit from a popular package', () => {
  assert.equal(distance('crossenv', 'cross-env'), 1);
  assert.equal(distance('electorn', 'electron'), 1);
  const m = { name: 'electorn', found: true, created: '2020-10-01T00:00:00Z', weekly: 5000 };
  assert.deepEqual(judge(m, rules).reasons, ['one edit from electron']);
});

test('lets an established package through, and anything a person allowed', () => {
  assert.equal(judge({ name: 'express', found: true, weekly: 225_047_261 }, rules).ok, true);
  const allowed = { ...rules, allow: ['react-codeshift'] };
  assert.equal(judge({ name: 'react-codeshift', found: true, weekly: 11 }, allowed).ok, true);
});

test('misses an old squat whose downloads are padded: the limit', () => {
  const m = { name: 'pumped-squat', found: true, created: '2025-03-01T00:00:00Z', weekly: 2400 };
  assert.equal(judge(m, rules).ok, true);
});
