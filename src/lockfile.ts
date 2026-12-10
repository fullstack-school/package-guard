// Package names in an npm lockfile (v2 and v3), from its "packages" keys.
export function lockNames(lock: string): string[] {
  const { packages = {} } = JSON.parse(lock) as {
    packages?: Record<string, { link?: boolean; resolved?: string }>;
  };
  const names = new Set<string>();
  for (const [key, entry] of Object.entries(packages)) {
    if (!key.includes('node_modules/') || entry.link) continue;
    if (entry.resolved && !entry.resolved.startsWith('https://registry.npmjs.org/')) continue;
    names.add(key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length));
  }
  return [...names].sort();
}

// #region added
export function added(baseLock: string | null, headLock: string): string[] {
  const before = new Set(baseLock ? lockNames(baseLock) : []);
  return lockNames(headLock).filter((n) => !before.has(n));
}
// #endregion
