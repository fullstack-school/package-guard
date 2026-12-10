// Looks a package up on the npm registry and the downloads API, with a small on-disk cache.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export type Meta = {
  name: string;
  found: boolean;
  created?: string;
  weekly?: number;
  popular?: boolean; // in the top 5,000: not looked up
};

export type Fetch = (url: string) => Promise<{ status: number; json(): Promise<unknown> }>;

const REGISTRY = 'https://registry.npmjs.org';
const DOWNLOADS = 'https://api.npmjs.org/downloads/point/last-week';
// A package with this many downloads a week is not a days-old squat, so we skip its packument
// (a popular package's packument runs to megabytes).
const ESTABLISHED = 10_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function getJson(fetcher: Fetch, url: string): Promise<{ status: number; body?: unknown }> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const res = await fetcher(url);
    if (res.status === 429 || res.status >= 500) {
      await sleep(Math.min(1000 * 2 ** attempt, 60_000));
      continue;
    }
    if (res.status !== 200) return { status: res.status };
    return { status: 200, body: await res.json() };
  }
  throw new Error(`${url}: still rate limited after 8 tries`);
}

const encode = (name: string) => name.replace('/', '%2F');

// The downloads API takes up to 128 unscoped names in one request; scoped names go one by one.
async function weeklyDownloads(names: string[], fetcher: Fetch): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const unscoped = names.filter((n) => !n.startsWith('@'));
  for (let i = 0; i < unscoped.length; i += 128) {
    const batch = unscoped.slice(i, i + 128);
    const res = await getJson(fetcher, `${DOWNLOADS}/${batch.join(',')}`);
    if (res.status !== 200) continue;
    const body = res.body as Record<string, { downloads: number } | null> & { downloads?: number };
    if (batch.length === 1 && typeof body.downloads === 'number') out.set(batch[0], body.downloads);
    else
      for (const n of batch) if (body[n]) out.set(n, (body[n] as { downloads: number }).downloads);
  }
  const scoped = names.filter((x) => x.startsWith('@'));
  for (const n of scoped) {
    if (scoped.length > 5) await sleep(400); // the downloads API rate-limits bursts
    const res = await getJson(fetcher, `${DOWNLOADS}/${encode(n)}`);
    if (res.status === 200) out.set(n, (res.body as { downloads: number }).downloads);
  }
  return out;
}

// #region lookup
export async function lookupMany(
  names: string[],
  fetcher: Fetch = fetch,
  popular: string[] = [],
): Promise<Meta[]> {
  const top = new Set(popular);
  const weekly = await weeklyDownloads(
    names.filter((n) => !top.has(n)),
    fetcher,
  );
  const out: Meta[] = [];
  for (const name of names) {
    if (top.has(name)) {
      out.push({ name, found: true, popular: true });
      continue;
    }
    const w = weekly.get(name);
    if (w !== undefined && w >= ESTABLISHED) {
      out.push({ name, found: true, weekly: w });
      continue;
    }
    // Low or no downloads: ask the registry whether the name exists, and since when.
    const doc = await getJson(fetcher, `${REGISTRY}/${encode(name)}`);
    if (doc.status === 404) out.push({ name, found: false });
    else if (doc.status !== 200) throw new Error(`${name}: registry answered ${doc.status}`);
    else {
      const { time } = doc.body as { time?: { created?: string } };
      out.push({ name, found: true, created: time?.created, weekly: w ?? 0 });
    }
  }
  return out;
}
// #endregion

export const lookup = async (name: string, fetcher: Fetch = fetch) =>
  (await lookupMany([name], fetcher))[0];

export function cached(
  file: string,
  fetcher: Fetch = fetch,
  popular: string[] = [],
  maxAgeMs = 6 * 3600_000,
) {
  const store: Record<string, { at: number; meta: Meta }> = existsSync(file)
    ? JSON.parse(readFileSync(file, 'utf8'))
    : {};
  return async (names: string[]): Promise<Meta[]> => {
    const fresh = (n: string) => store[n] && Date.now() - store[n].at < maxAgeMs;
    const missing = names.filter((n) => !fresh(n));
    for (let i = 0; i < missing.length; i += 128) {
      for (const meta of await lookupMany(missing.slice(i, i + 128), fetcher, popular)) {
        store[meta.name] = { at: Date.now(), meta };
      }
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(store));
    }
    return names.map((n) => store[n].meta);
  };
}

// For tests: answers registry and downloads URLs from a JSON file instead of the network.
// { "downloads": { "<name>": n }, "created": { "<name>": "<ISO date>" } }; a name in neither is a 404.
export function fixtureFetch(file: string): Fetch {
  const fx = JSON.parse(readFileSync(file, 'utf8')) as {
    downloads: Record<string, number>;
    created: Record<string, string>;
  };
  const known = (n: string) => n in fx.downloads || n in fx.created;
  const reply = (status: number, body?: unknown) => ({ status, json: async () => body });
  return async (url: string) => {
    if (url.startsWith(DOWNLOADS)) {
      const names = decodeURIComponent(url.slice(DOWNLOADS.length + 1)).split(',');
      const hits = names.filter(known);
      if (names.length === 1) {
        return hits.length ? reply(200, { downloads: fx.downloads[names[0]] ?? 0 }) : reply(404);
      }
      return reply(
        200,
        Object.fromEntries(
          names.map((n) => [n, known(n) ? { downloads: fx.downloads[n] ?? 0 } : null]),
        ),
      );
    }
    const name = decodeURIComponent(url.slice(REGISTRY.length + 1));
    return known(name) ? reply(200, { time: { created: fx.created[name] } }) : reply(404);
  };
}

export const fetcherFromEnv = (): Fetch =>
  process.env.GUARD_FIXTURES ? fixtureFetch(process.env.GUARD_FIXTURES) : fetch;
