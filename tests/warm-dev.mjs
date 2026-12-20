// One pass to compile routes and prime public data. Never sends account cookies.
const port = Number(process.argv[2] || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid local port');
const origin = 'http://localhost:' + port;
const routes = ['/', '/events', '/activities', '/community/gallery', '/community/achievements',
  '/community/library', '/editors-shelf', '/community/members', '/community/alumni', '/publications'];

async function measure(path) {
  const start = performance.now();
  const response = await fetch(origin + path, { signal: AbortSignal.timeout(45000), redirect: 'error' });
  const headers = Math.round(performance.now() - start);
  const html = await response.text();
  if (!response.ok || html.includes('data-dgst=')) throw new Error('Check server logs for ' + path);
  console.log(path.padEnd(26), headers, 'ms to headers,', Math.round(performance.now() - start), 'ms total');
}

try {
  for (const route of routes) await measure(route);
} catch (error) {
  console.error('Warmup stopped. Check the local dev server and database.', error.message);
  process.exitCode = 1;
}
