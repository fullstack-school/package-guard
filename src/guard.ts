// The four checks. Each returns a reason to refuse the package, or nothing.
import type { Meta } from './registry.ts';

export type Rules = {
  minAgeDays: number;
  minWeekly: number;
  popular: string[];
  allow: string[];
  now: Date;
};

export type Verdict = { name: string; ok: boolean; reasons: string[] };

export const DEFAULTS = { minAgeDays: 30, minWeekly: 500 };

// Optimal string alignment distance: insertions, deletions, substitutions and one swap of
// neighbours each cost 1, so "lodahs" is one edit from "lodash".
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// #region checks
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
// #endregion
