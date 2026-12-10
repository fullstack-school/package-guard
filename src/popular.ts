// Builds src/popular.json: the 5,000 npm packages with the most downloads last month, from
// ecosyste.ms. The lookalike check refuses a name one edit away from any of them.
//   npm run popular
import { writeFileSync } from 'node:fs';

const API = 'https://packages.ecosyste.ms/api/v1/registries/npmjs.org/packages';
const headers = {
  'user-agent': 'package-guard (+https://github.com/fullstack-school/package-guard)',
};
const names: string[] = [];
for (let page = 1; page <= 5; page++) {
  const res = await fetch(`${API}?sort=downloads&order=desc&per_page=1000&page=${page}`, {
    headers,
  });
  if (!res.ok) throw new Error(`ecosyste.ms answered ${res.status}`);
  names.push(...((await res.json()) as { name: string }[]).map((p) => p.name));
}
const built = new Date().toISOString().slice(0, 10);
writeFileSync(
  new URL('./popular.json', import.meta.url),
  `${JSON.stringify({ built, source: API, names: [...new Set(names)] })}\n`,
);
console.log(`${new Set(names).size} names, ${built}`);
