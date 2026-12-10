# package-guard

[![ci](https://github.com/fullstack-school/package-guard/actions/workflows/ci.yml/badge.svg)](https://github.com/fullstack-school/package-guard/actions/workflows/ci.yml) [![Node 24.7+](https://img.shields.io/badge/node-24.7%2B-2f6f4f)](https://nodejs.org) [![Article](https://img.shields.io/badge/article-fullstack.school-2f6f4f)](https://fullstack.school/slopsquatting/) [![Open in Codespaces](https://img.shields.io/badge/open_in-Codespaces-24292f?logo=github&logoColor=white)](https://codespaces.new/fullstack-school/package-guard)

A Claude Code hook and a CI lockfile check that refuse an npm package that doesn't exist, is under 30 days old, gets under 500 downloads a week, or sits one edit from a top 5,000 name.

```console
$ echo '{"tool_name":"Bash","tool_input":{"command":"npm i express apex-agent jscodeshift-react && npx react-codeshift"}}' | node src/hook.ts
package-guard: refused apex-agent: created 0 days ago, 0 downloads last week
package-guard: refused jscodeshift-react: not on npm
package-guard: refused react-codeshift: 25 downloads last week
Check the name against the project you meant (its README or repo). If a person confirms it, they add it to .package-guard-allow.
```

## What it shows

Measured on 10 December 2026 against the live npm registry, on an AMD EPYC 7B13 (8 cores), Linux 6.12, Node 24.23.0, npm 11.21.3. The article is [Catch slopsquatting before your coding agent runs npm install](https://fullstack.school/slopsquatting/).

- Claude Opus 5.5 and Claude Haiku 5.5, answering 110 coding requests from memory (80 of them the npm prompts of the USENIX Security 2025 package hallucination paper), suggested 264 packages, 135 different names. None was missing from npm.
- The guard refused all 7 known slopsquat and typosquat names and all 10 packages created that week. It refused 0 of the 652 packages in four fresh app lockfiles (Next.js, Astro, Express with Prisma, Vite with React) and 1 of the 135 agent suggestions: `@types/q`, a real package one edit from `@types/qs`.
- npm's own `min-release-age=7` refused the new packages and installed all 7 known squat names, because every one is months or years old.

```console
$ npm run -s measure
set                 names  not on npm  <30 days    <500/week   lookalike   refused     
agent suggestions   135    0           0           0           1           1           
4 app lockfiles     652    0           0           0           0           0           
known squats        7      0           0           6           2           7           
created this week   10     0           10          8           0           10          
…
```

## Run it

Needs Node 24.7 or later. The tests use recorded registry answers in `fixtures/registry.json`, so they run offline.

<!-- run -->
```console
$ npm test
…
ℹ pass 12
ℹ fail 0
…
```

`npm run measure` reruns the table against the live registry and writes `results/measure.json`. `npm run cooldown` resolves the same names with `npm install --min-release-age=7 --package-lock-only --ignore-scripts`, so nothing runs. `npm run popular` refreshes the top 5,000 list from ecosyste.ms.

## Use it in your project

Copy `src/` into your repo (it has no dependencies), then add the hook to `.claude/settings.json` as this repo does. `onFailure: "block"` makes a timeout or a crash refuse the command instead of letting it through. In CI, copy `.github/workflows/guard.yml`. And set `min-release-age=7` in `.npmrc` as well.

<!-- include: src/guard.ts#checks -->
```ts
export const checks = {
  exists: (m: Meta) => (m.found ? null : 'not on npm'),

  age: (m: Meta, r: Rules) => {
    if (!m.created) return null;
    const days = (r.now.getTime() - Date.parse(m.created)) / 86_400_000;
    return days < r.minAgeDays ? `created ${Math.floor(days)} days ago` : null;
  },

  downloads: (m: Meta, r: Rules) =>
    m.found && !m.popular && (m.weekly ?? 0) < r.minWeekly
      ? `${m.weekly ?? 0} downloads last week`
      : null,

  lookalike: (m: Meta, r: Rules) => {
    if (m.name.length < 5 || r.popular.includes(m.name)) return null;
    const near = r.popular.find((p) => distance(p, m.name) === 1);
    return near ? `one edit from ${near}` : null;
  },
};

export function judge(m: Meta, r: Rules): Verdict {
  if (r.allow.includes(m.name)) return { name: m.name, ok: true, reasons: [] };
  const reasons = [
    checks.exists(m),
    checks.age(m, r),
    checks.downloads(m, r),
    checks.lookalike(m, r),
  ].filter((x) => x !== null);
  return { name: m.name, ok: reasons.length === 0, reasons };
}
```

## How it works

| File | What it does |
|---|---|
| [`src/commands.ts`](src/commands.ts) | Finds the registry packages in a shell command: `npm install`, `npx`, `npm exec`, `pnpm add` and `dlx`, `yarn add` and `dlx`, `bun add`, `bunx`. Paths, git URLs and GitHub shorthand are skipped |
| [`src/registry.ts`](src/registry.ts) | Weekly downloads from api.npmjs.org (128 unscoped names per request), then the packument's `time.created` only for packages under 10,000 a week. Names in the top 5,000 skip the network |
| [`src/guard.ts`](src/guard.ts) | The four checks and the verdict |
| [`src/hook.ts`](src/hook.ts) | The PreToolUse hook: exit 2 and a reason on stderr; caches answers for 6 hours in `~/.cache/package-guard.json` |
| [`src/ci.ts`](src/ci.ts) | Diffs `package-lock.json` against the base branch and checks the names it gained |
| [`src/measure.ts`](src/measure.ts), [`src/cooldown.ts`](src/cooldown.ts) | The numbers above |
| [`results/agent-runs.json`](results/agent-runs.json) | Every prompt and every package the two models suggested |

## What the tests prove

- `test/commands.test.ts`: the parser finds the packages in install and run commands from npm, pnpm, yarn and bun, including scoped names, versions, aliases and chained commands, and finds none in `npm ci` or a path.
- `test/guard.test.ts`: each check refuses its case (missing, 2 days old, 11 downloads, one edit from `electron`), an established package and an allowed one pass, and an old squat with 2,400 downloads a week passes too: the limit.
- `test/hook.test.ts`: the hook exits 2 with a reason per refused package and 0 for established packages and other commands.
- `test/ci.test.ts`: the CI step checks only what the lockfile gained, and fails on `crossenv`.

## Limits

- An old squat with real downloads passes every check. Read what a new dependency is before you merge it.
- The thresholds are a choice: `unused-imports`, an npm security holder, got 344 downloads that week, and a 100 a week floor would let it through. Set them with `GUARD_MIN_AGE_DAYS` and `GUARD_MIN_WEEKLY`.
- The lookalike list is 5,000 names. A typo of a package below that rank isn't compared, and short scoped names collide (`@types/q`).
- The hook reads the command text. A `package.json` edited by hand and installed with a bare `npm install` passes it; the CI step catches that.
- npm only. The parser knows pnpm, yarn and bun commands, but the registry checks are npm's.
- The models answered without search, from one prompt each. That is how an agent fills in an install line it remembers, not a full agent session.

MIT licence. Questions and corrections: [open an issue](https://github.com/fullstack-school/package-guard/issues).
