// Finds the registry packages a shell command would install or run.

const MANAGERS: Record<string, { add: string[]; run: string[] }> = {
  npm: { add: ['install', 'i', 'in', 'add', 'isntall'], run: ['exec', 'x'] },
  pnpm: { add: ['add', 'install', 'i'], run: ['dlx'] },
  yarn: { add: ['add'], run: ['dlx'] },
  bun: { add: ['add', 'install', 'i'], run: ['x'] },
};
const RUNNERS = ['npx', 'bunx', 'pnpx'];
// Flags whose next word is a value, not a package.
const VALUE_FLAGS = [
  '--registry',
  '--tag',
  '--prefix',
  '-C',
  '--dir',
  '--filter',
  '--cwd',
  '--workspace',
];
const PACKAGE_FLAGS = ['-p', '--package'];

// "@scope/name@^1.2", "name@latest", "alias@npm:real@1" → the registry name, or null for
// paths, URLs, git and GitHub specs (not on the registry, so not this guard's job).
export function packageName(spec: string): string | null {
  const s = spec.replace(/^['"]|['"]$/g, '');
  if (/^(\.|\/|~|file:|git[+:]|https?:|github:|link:|workspace:)/.test(s)) return null;
  const alias = s.match(/@npm:(.+)$/);
  if (alias) return packageName(alias[1]);
  if (s.startsWith('@')) {
    const m = s.match(/^(@[^/@\s]+\/[^@\s]+)/);
    return m ? m[1].toLowerCase() : null;
  }
  if (s.includes('/')) return null; // user/repo is GitHub shorthand
  const name = s.split('@')[0];
  return /^[a-z0-9][\w.-]*$/i.test(name) ? name.toLowerCase() : null;
}

// #region parse
export function packagesIn(command: string): string[] {
  const found = new Set<string>();
  for (const segment of command.split(/&&|\|\||[;|\n]/)) {
    const words = segment.trim().split(/\s+/).filter(Boolean);
    while (words.length && /^\w+=/.test(words[0])) words.shift(); // FOO=bar npm i x
    const [tool, sub] = words;
    let specs: string[] = [];
    let onlyFirst = false;
    if (RUNNERS.includes(tool)) {
      specs = words.slice(1);
      onlyFirst = true;
    } else if (MANAGERS[tool]?.add.includes(sub)) specs = words.slice(2);
    else if (MANAGERS[tool]?.run.includes(sub)) {
      specs = words.slice(2);
      onlyFirst = true;
    }
    let named = false; // with -p, the first word is the command to run, not a package
    for (let i = 0; i < specs.length; i++) {
      const w = specs[i];
      if (PACKAGE_FLAGS.includes(w)) {
        const name = packageName(specs[++i] ?? '');
        if (name) found.add(name);
        named = true;
        continue;
      }
      if (VALUE_FLAGS.includes(w) || (tool === 'npm' && w === '-w')) i++;
      if (w.startsWith('-')) continue;
      if (w === '--' || (onlyFirst && named)) break;
      const name = packageName(w);
      if (name) found.add(name);
      if (onlyFirst) break; // npx pkg --its-own-args
    }
  }
  return [...found];
}
// #endregion
