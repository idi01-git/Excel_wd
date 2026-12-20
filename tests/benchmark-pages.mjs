// Anonymous GETs only. No cookies, draft IDs or personal data in the report.
const origin = 'http://localhost:3000/';
async function first(path, key) {
  const response = await fetch(origin + 'api/' + path);
  if (!response.ok) throw new Error('Could not load ' + path);
  return (await response.json())[key]?.[0];
}

async function measure(path) {
  const start = performance.now();
  const response = await fetch(origin + path, { redirect: 'error' });
  const headers = Math.round(performance.now() - start);
  let heading;
  let html = '';
  for await (const bytes of response.body) {
    html += Buffer.from(bytes).toString();
    if (heading === undefined && html.includes('<h1')) heading = Math.round(performance.now() - start);
  }
  if (!response.ok || !heading || html.includes('data-dgst=') || html.includes('NEXT_HTTP_ERROR_FALLBACK')) {
    throw new Error('Missing page content or server error');
  }
  return { headers, heading, total: Math.round(performance.now() - start) };
}

const article = await first('publications', 'publications');
const book = await first('library', 'books');
const event = await first('events', 'events') ?? await first('events?status=past', 'events');
const activity = await first('activities', 'activities');
for (const [name, prefix, key] of [
  ['Profile', 'profile/', article?.author?.username], ['Book', 'community/library/', book?.id],
  ['Event', 'events/', event?.slug], ['Activity', 'activities/', activity?.slug],
  ['Article', 'publications/', article?.slug],
]) {
  if (!key) { console.warn(name, 'no public example available'); continue; }
  try {
    const path = prefix + encodeURIComponent(key);
    const firstVisit = await measure(path);
    const samples = [];
    for (let i = 0; i < 3; i++) samples.push((await measure(path)).heading);
    console.log(name, 'first (ms)', firstVisit, 'repeat heading (ms)', samples.join(','),
      'median', [...samples].sort((a,b) => a-b)[1]);
  } catch (error) {
    console.error(name, error.message);
    process.exitCode = 1;
  }
}
