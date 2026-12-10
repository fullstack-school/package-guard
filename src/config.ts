import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DEFAULTS, type Rules } from './guard.ts';

const popular: string[] = JSON.parse(
  readFileSync(new URL('./popular.json', import.meta.url), 'utf8'),
).names;

// .package-guard-allow: one package name per line, for the packages a person has vouched for.
export function rules(dir = process.cwd(), now = new Date()): Rules {
  const file = path.join(dir, '.package-guard-allow');
  const allow = existsSync(file)
    ? readFileSync(file, 'utf8')
        .split('\n')
        .map((l) => l.replace(/#.*/, '').trim())
        .filter(Boolean)
    : [];
  return {
    minAgeDays: Number(process.env.GUARD_MIN_AGE_DAYS ?? DEFAULTS.minAgeDays),
    minWeekly: Number(process.env.GUARD_MIN_WEEKLY ?? DEFAULTS.minWeekly),
    popular,
    allow,
    now: process.env.GUARD_NOW ? new Date(process.env.GUARD_NOW) : now,
  };
}
