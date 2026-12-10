// Runs every check on four sets of names against the live registry and prints what each caught.
//   npm run measure
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import { rules } from './config.ts';
import { checks, judge } from './guard.ts';
import { lockNames } from './lockfile.ts';
import { cached } from './registry.ts';

const read = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'));
const runs = read('../results/agent-runs.json').runs as { packages: string[] }[];
const lockDir = new URL('../fixtures/lockfiles/', import.meta.url);
const lockfiles = new Set<string>();
for (const f of readdirSync(lockDir)) {
  for (const n of lockNames(readFileSync(new URL(f, lockDir), 'utf8'))) lockfiles.add(n);
}
const known = read('../fixtures/known.json') as { name: string; kind: string }[];
const fresh = read('../fixtures/fresh.json').packages as { name: string }[];

const sets: [string, string[]][] = [
  ['agent answers', [...new Set(runs.flatMap((r) => r.packages))]],
  ['4 lockfiles', [...lockfiles]],
  ['known squats', known.map((k) => k.name)],
  ['new this week', fresh.map((f) => f.name)],
];

const r = rules();
const look = cached(new URL('../.cache/registry.json', import.meta.url).pathname, fetch, r.popular);
const cols = ['missing', `<${r.minAgeDays} days`, `<${r.minWeekly}/wk`, 'lookalike', 'refused'];
const pad = (s: string | number, n: number) => String(s).padEnd(n);
console.log(`${pad('set', 15)}${pad('names', 6)}${cols.map((c) => pad(c, 10)).join('')}`.trimEnd());

const out: Record<string, unknown> = {};
const details: string[] = [];
for (const [label, names] of sets) {
  const metas = await look(names);
  const count = (f: (m: (typeof metas)[0]) => string | null) => metas.filter((m) => f(m)).length;
  const verdicts = metas.map((m) => judge(m, r));
  const row = [
    count(checks.exists),
    count((m) => checks.age(m, r)),
    count((m) => checks.downloads(m, r)),
    count((m) => checks.lookalike(m, r)),
    verdicts.filter((v) => !v.ok).length,
  ];
  console.log(
    `${pad(label, 15)}${pad(names.length, 6)}${row.map((x) => pad(x, 10)).join('')}`.trimEnd(),
  );
  out[label] = {
    names: names.length,
    counts: Object.fromEntries(cols.map((c, i) => [c, row[i]])),
    verdicts,
  };
  if (label !== 'new this week') {
    for (const v of verdicts.filter((x) => !x.ok || label === 'known squats')) {
      details.push(`${pad(label, 15)}${pad(v.name, 18)}${v.ok ? 'allowed' : v.reasons.join(', ')}`);
    }
  }
}
console.log(`\n${details.join('\n')}`);
const machine = `${os.type().toLowerCase()} ${os.release()} ${os.arch()}, Node ${process.version}`;
console.log(`\n${new Date().toISOString().slice(0, 10)}, ${machine}`);
writeFileSync(
  new URL('../results/measure.json', import.meta.url),
  `${JSON.stringify({ at: new Date().toISOString(), machine, rules: { ...r, popular: r.popular.length }, sets: out }, null, 1)}\n`,
);
