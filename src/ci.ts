// CI step: checks every package that package-lock.json gained since the base branch.
//   node src/ci.ts [--base origin/main] [--lock package-lock.json]
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { rules } from './config.ts';
import { judge } from './guard.ts';
import { added } from './lockfile.ts';
import { fetcherFromEnv, lookupMany } from './registry.ts';

const { values } = parseArgs({
  options: {
    base: { type: 'string', default: 'origin/main' },
    lock: { type: 'string', default: 'package-lock.json' },
  },
});

// #region ci
function baseLock(): string | null {
  try {
    return execFileSync('git', ['show', `${values.base}:${values.lock}`], { encoding: 'utf8' });
  } catch {
    return null; // no lockfile on the base branch: every package is new
  }
}

const r = rules();
const names = added(baseLock(), readFileSync(values.lock, 'utf8')).filter(
  (n) => !r.allow.includes(n),
);
const verdicts = (await lookupMany(names, fetcherFromEnv(), r.popular)).map((m) => judge(m, r));
const refused = verdicts.filter((v) => !v.ok);

console.log(`${names.length} packages new since ${values.base}, ${refused.length} refused`);
for (const v of refused) console.log(`✖ ${v.name}: ${v.reasons.join(', ')}`);
process.exitCode = refused.length ? 1 : 0;
// #endregion
