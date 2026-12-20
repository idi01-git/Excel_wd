import { createHash } from 'node:crypto';

const base = 'http://localhost:3000/api/';
const routes = ['publications', 'publications?category=Poems', 'search?q=life', 'events', 'activities', 'community/members','community/alumni'];
const digest = value => createHash('sha256').update(JSON.stringify(value, (_, v) =>
  v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v
)).digest('hex').slice(0, 12);

async function read(route) {
  const start = performance.now();
  const response = await fetch(base + route, { redirect: 'error' });
  const body = await response.text();
  const ms = Math.round(performance.now() - start);
  const data = JSON.parse(body);
  if (!response.ok || !data.success) throw Error('HTTP ' + response.status);
  return { ms, data, hash: digest(data), bytes: Buffer.byteLength(body) };
}

const slug = (await read('publications')).data.publications[0]?.slug;
if (slug) routes.push('publications/' + encodeURIComponent(slug));
for (const route of routes) {
  const label = route.startsWith('publications/') ? 'article' : route;
  try {
    const first = await read(route);
    const times = [];
    for (let i = 0; i < 5; ++i) {
      const sample = await read(route);
      if (sample.hash !== first.hash) console.warn(label, 'response changed during test');
      times.push(sample.ms);
    }
    console.log(label, 'first', first.ms, 'median', [...times].sort((a,b)=>a-b)[2], 'samples', times.join(','), 'bytes', first.bytes, first.hash);
  } catch (error) {
    console.error(label, error.message);
    process.exitCode = 1;
  }
}
