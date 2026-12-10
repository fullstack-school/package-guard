// Claude Code PreToolUse hook: refuses a Bash command that would install a package the guard
// doesn't trust. Exit 2 blocks the call and hands stderr to the agent as the reason.
import { readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { packagesIn } from './commands.ts';
import { rules } from './config.ts';
import { judge } from './guard.ts';
import { cached, fetcherFromEnv } from './registry.ts';

// #region hook
const input = JSON.parse(readFileSync(0, 'utf8'));
const names = input.tool_name === 'Bash' ? packagesIn(input.tool_input?.command ?? '') : [];
if (names.length === 0) process.exit(0);

const r = rules(input.cwd);
const look = process.env.GUARD_FIXTURES
  ? cached(path.join(os.tmpdir(), `guard-${process.pid}.json`), fetcherFromEnv(), r.popular)
  : cached(path.join(os.homedir(), '.cache', 'package-guard.json'), fetch, r.popular);
let metas: Awaited<ReturnType<typeof look>>;
try {
  metas = await look(names.filter((n) => !r.allow.includes(n)));
} catch (err) {
  console.error(`package-guard: couldn't reach the npm registry (${err}). Not installing.`);
  process.exit(2);
}
const refused = metas.map((m) => judge(m, r)).filter((v) => !v.ok);
if (refused.length === 0) process.exit(0);

for (const v of refused) console.error(`package-guard: refused ${v.name}: ${v.reasons.join(', ')}`);
console.error(
  'Check the name against the project you meant (its README or repo). If a person confirms it, ' +
    'they add it to .package-guard-allow.',
);
process.exit(2);
// #endregion
