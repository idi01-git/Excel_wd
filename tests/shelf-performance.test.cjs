const test = require('node:test');
const assert = require('node:assert/strict');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node' },
});
const {
  snapshotKey, remoteSnapshot, localSnapshots, needsSnapshot, RecentCache,
  canRenderShelf, shadowFrames, disposeBookMaterials,
} = require('../src/lib/shelf-performance.ts');
const { loadOnIntent } = require('../src/lib/load-on-intent.ts');
const { getCenterOutOrder } = require('../src/lib/hardback-image-cache.ts');
const { getResponsiveImageProps } = require('../src/lib/image-optimization.ts');

test('Cloudinary provides sorted widths without multiplying screen density twice', () => {
  const url = 'https://res.cloudinary.com/club/image/upload/w_1200,f_auto/v123/books/cover.jpg';
  const props = getResponsiveImageProps(url, 640, {}, '260px');
  assert.equal(props.sizes, '260px');
  const widths = props.srcSet.split(', ').map(candidate => {
    const [src, descriptor] = candidate.split(' ');
    const width = parseInt(descriptor, 10);
    assert.ok(src.includes('dpr_1,w_' + width + ','));
    assert.ok(src.endsWith('/v123/books/cover.jpg'));
    assert.equal(src.match(/w_\d+/g).length, 1);
    return width;
  });
  assert.deepEqual(widths, [240, 320, 480, 640, 960, 1280]);
});

test('Unsplash keeps the same photo and matches each width descriptor', () => {
  const props = getResponsiveImageProps('https://images.unsplash.com/photo-123?w=1200&ixid=abc', 800);
  for (const candidate of props.srcSet.split(', ')) {
    const [src, descriptor] = candidate.split(' ');
    const url = new URL(src);
    assert.equal(url.pathname, '/photo-123');
    assert.equal(url.searchParams.get('ixid'), 'abc');
    assert.equal(url.searchParams.get('w') + 'w', descriptor);
  }
});

test('local files, documents and unknown providers keep their original URLs', () => {
  for (const src of ['/images/library-banner-v2.svg', 'https://example.org/photo.jpg',
    'https://res.cloudinary.com/club/image/upload/book.PDF?v=2',
    'https://res.cloudinary.com/club/image/upload/logo.svg#mark']) {
    assert.deepEqual(getResponsiveImageProps(src, 800), { src, sizes: undefined, srcSet: undefined });
  }
});

const book = {
  id: 'poems', title: 'Poems', author: 'Author', spineColor: '#111',
  coverImage: 'cover.webp', coverColor: '#222', spineThickness: 0.4,
};

test('reordering, lighting and artwork edits invalidate the correct snapshot', () => {
  const key = snapshotKey(book, 0);
  assert.notEqual(key, snapshotKey(book, 1));
  for (const quality of ['balanced', 'low']) assert.notEqual(key, snapshotKey(book, 0, quality));
  for (const field of ['coverImage', 'coverColor', 'spineColor', 'spineThickness', 'title', 'motif', 'foilColor']) {
    assert.notEqual(key, snapshotKey({ ...book, [field]: 'changed' }, 0), field);
  }
  assert.equal(key, snapshotKey({ ...book, synopsis: 'new text' }, 0));
});

test('a legacy placeholder remains available until a matching versioned image exists', () => {
  const images = { 'poems-cover.webp-#222-idx0': 'legacy.webp' };
  assert.equal(remoteSnapshot(book, 0, images), 'legacy.webp');
  assert.equal(remoteSnapshot(book, 1, images), undefined);
  images[snapshotKey(book, 0)] = 'current.webp';
  assert.equal(remoteSnapshot(book, 0, images), 'current.webp');
});

test('an undecoded remote image can fall back locally, with no repeat capture after success', () => {
  const key = snapshotKey(book, 0);
  const decoded = new Set();
  const failed = new Set();
  assert.equal(needsSnapshot(key, decoded, failed), true);
  decoded.add(key);
  assert.equal(needsSnapshot(key, decoded, failed), false);
  assert.equal(needsSnapshot(snapshotKey(book, 0, 'low'), decoded, failed), true);
  decoded.clear();
  localSnapshots.set(key, 'local');
  assert.equal(needsSnapshot(key, decoded, failed), false);
  localSnapshots.delete(key);
  failed.add(key);
  assert.equal(needsSnapshot(key, decoded, failed), false);
  assert.equal(needsSnapshot(key, decoded, new Set()), true);
});

test('only a nearby shelf in a visible tab renders, including after resume', () => {
  assert.deepEqual([[false,false],[true,false],[true,true],[false,true],[true,false]]
    .map(args => canRenderShelf(...args)), [false,true,false,false,true]);
});

test('desktop shadows resume on close and mobile keeps its single pass', () => {
  assert.deepEqual([false,true,false].map(open => shadowFrames(false, open)), [Infinity,0,Infinity]);
  assert.deepEqual([false,true,false].map(open => shadowFrames(true, open)), [1,1,1]);
});

test('evict the least recently used cache reference without disposing live textures', () => {
  const cache = new RecentCache(2);
  const texture = { dispose: () => assert.fail('shared texture disposed') };
  cache.set('a', texture).set('b', texture);
  assert.equal(cache.get('a'), texture);
  cache.set('c', texture);
  assert.deepEqual([...cache.keys()], ['a', 'c']);
  cache.set('a', texture);
  assert.equal(cache.size, 2);
});

test('book cleanup releases 18 owned materials and leaves shared pages and maps intact', () => {
  const disposed = new Set();
  const shared = { dispose: () => assert.fail('shared resource disposed') };
  const group = () => Array.from({ length: 6 }, () => ({
    map: shared, dispose() { assert(!disposed.has(this)); disposed.add(this); },
  }));
  disposeBookMaterials({
    backCoverMats: group(), frontCoverMats: group(), spineWrapMats: group(), pageBlockMats: [shared],
  });
  assert.equal(disposed.size, 18);
});

test('nearby book preparation starts at the focused volume, including shelf edges', () => {
  for (const center of [0, 5, 11]) {
    const nearby = getCenterOutOrder(12, center).slice(0, 3);
    assert.equal(nearby[0], center);
    assert.equal(new Set(nearby).size, 3);
    assert(nearby.every(index => index >= 0 && index < 12 && Math.abs(index - center) <= 2));
  }
});

test('hover, focus and click share a single import and a failed warmup is retryable', async () => {
  let calls = 0;
  const loader = loadOnIntent(async () => {
    if (++calls === 1) throw Error('offline');
    return 'ready';
  });
  assert.equal(calls, 0);
  loader.warm();
  await assert.rejects(loader.get(), /offline/);
  loader.warm();
  loader.warm();
  assert.equal(await loader.get(), 'ready');
  assert.equal(calls, 2);
});

test('development public lists share work, retry failures and discard invalidated results', async t => {
  const { readDevList, invalidateDevList } = require('../src/lib/dev-public-data.ts');
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  t.after(() => {
    invalidateDevList('events');
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
  let count = 0;
  const load = async () => ++count;
  assert.deepEqual(await Promise.all([readDevList('events', load), readDevList('events', load)]), [1, 1]);
  invalidateDevList('events');
  await assert.rejects(readDevList('events', async () => { throw Error('offline'); }));
  assert.equal(await readDevList('events', load), 2);
  invalidateDevList('events');
  const old = readDevList('events', load);
  invalidateDevList('events');
  await old;
  assert.equal(await readDevList('events', load), 4);
  process.env.NODE_ENV = 'production';
  assert.equal(await readDevList('events', load), 5);
});

test('a slow refresh has a bounded stale window and cannot replace a good page with fallback data', async t => {
  const { readDevList, invalidateDevList } = require('../src/lib/dev-public-data.ts');
  const previous = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  let now = 1000;
  t.mock.method(Date, 'now', () => now);
  t.after(() => {
    invalidateDevList('home');
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
  });
  const read = value => readDevList('home', async () => value, data => data !== 'fallback');
  assert.equal(await read('good'), 'good');
  now += 31000;
  assert.equal(await read('fallback'), 'good');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(await read('new'), 'good');
  now += 121000;
  assert.equal(await read('new'), 'new');
});

const { readDatabase } = require('../src/lib/db-read.ts');
const { createSaveQueue } = require('../src/lib/save-queue.ts');

test('transient database disconnects get one fresh read and no deadline is imposed', async () => {
  let calls = 0;
  const value = await readDatabase('test', async () => {
    if (++calls === 1) throw Object.assign(Error('disconnect'), { code: 'P1017' });
    return 'recovered';
  });
  assert.equal(value, 'recovered');
  assert.equal(calls, 2);
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const result = readDatabase('test', () => slow);
  await new Promise(resolve => setImmediate(resolve));
  release(42);
  assert.equal(await result, 42);
});

test('persistent failures are bounded and validation errors are never retried', async () => {
  for (const [code, expected] of [['P1001', 2], ['P2002', 1], ['P2025', 1], ['P2024', 1]]) {
    let calls = 0;
    const error = Object.assign(Error(code), { code });
    await assert.rejects(readDatabase('test', async () => { ++calls; throw error; }), error);
    assert.equal(calls, expected);
  }
});

test('identical in-flight saves share one write and later edits wait their turn', async () => {
  const save = createSaveQueue();
  const order = [];
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  const a = save('a', async () => { order.push('a'); await wait; });
  const duplicate = save('a', async () => { order.push('duplicate'); });
  const b = save('b', async () => { order.push('b'); });
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(order, ['a']);
  assert.equal(a, duplicate);
  release();
  await Promise.all([a, duplicate, b]);
  assert.deepEqual(order, ['a', 'b']);
});

test('failed saves never replay automatically and cannot block a later valid edit', async () => {
  const save = createSaveQueue();
  let writes = 0;
  const first = save('a', async () => { ++writes; throw Error('offline'); });
  const next = save('b', async () => { ++writes; });
  await assert.rejects(first, /offline/);
  await next;
  assert.equal(writes, 2);
});

test('concurrent submissions transition once and notify once, including a later repeated request', async t => {
  const Module = require('node:module');
  const original = Module._load;
  let transitions = 0;
  let notifications = 0;
  let viewer = 'author';
  const row = { id: 'draft', authorId: 'author', title: 'Test', status: 'DRAFT' };
  const db = {
    publication: {
      findUnique: async () => ({ ...row }),
      updateManyAndReturn: async ({ where, data }) => {
        if (where.status !== row.status || where.authorId !== row.authorId) return [];
        transitions++;
        Object.assign(row, data);
        return [{ ...row }];
      },
    },
    user: { findMany: async () => [{ id: 'moderator' }] },
  };
  const modules = {
    'next-auth': { getServerSession: async () => ({ user: { id: viewer } }) },
    '@/lib/auth': {}, '@/lib/db': { db },
    'next/cache': { revalidatePath() {} },
    '@/lib/public-cache': { revalidatePublicContent() {} },
    '@/lib/rbac': { PERMISSIONS: { MODERATE_PUBLICATIONS: ['COORDINATOR'] } },
    '@/lib/notifications': { notifyPublicationRecipients: async () => { notifications++; } },
  };
  const filename = require.resolve('../src/app/api/workspace/editor/[id]/status/route.ts');
  const patch = (() => {
    try {
      Module._load = function (name, ...args) {
        return Object.hasOwn(modules, name) ? modules[name] : original.call(this, name, ...args);
      };
      return require(filename).PATCH;
    } finally {
      Module._load = original;
      delete require.cache[filename];
    }
  })();
  const submit = () => patch({ json: async () => ({ action: 'SUBMIT' }) },
    { params: Promise.resolve({ id: 'draft' }) });
  const results = await Promise.all([submit(), submit()]);
  results.push(await submit());
  assert.deepEqual(results.map(result => result.status), [200, 200, 200]);
  assert.equal(transitions, 1);
  assert.equal(notifications, 1);
  viewer = 'other';
  assert.equal((await submit()).status, 403);
});

test('workspace lists summaries and only owners or moderators receive the editor document', async () => {
  const Module = require('node:module');
  const original = Module._load;
  const draft = { id: 'draft', authorId: 'owner', content: { type: 'doc' } };
  let query;
  const db = { publication: {
    findMany: async args => { query = args; return []; },
    findUnique: async ({ where }) => where.id === draft.id ? draft : null,
  } };
  const filename = require.resolve('../src/lib/workspace-data.ts');
  let api;
  try {
    Module._load = function (name, ...args) {
      return name === './db' ? { db } : original.call(this, name, ...args);
    };
    api = require(filename);
  } finally {
    Module._load = original;
    delete require.cache[filename];
  }
  await api.readWorkspace('owner');
  assert.deepEqual(query.where, { authorId: 'owner', alumniProfileId: null });
  assert.equal(query.select.content, undefined);
  assert.equal(query.select.rejectionNote, true);
  assert.equal((await api.readEditor('draft', { id: 'owner', role: 'MEMBER' })).publication, draft);
  assert.equal((await api.readEditor('draft', { id: 'mod', role: 'CONTENT_LEAD' })).publication, draft);
  const denied = await api.readEditor('draft', { id: 'other', role: 'MEMBER' });
  assert.equal(denied.status, 403);
  assert.equal(denied.publication, undefined);
  assert.equal((await api.readEditor('absent', { id: 'owner', role: 'MEMBER' })).status, 404);
});

const { resolveDraft } = require('../src/lib/resolve-draft.ts');

test('streamed editor draft works when React then returns nothing', async () => {
  const draft = { success: true, publication: { id: 'a', title: 'Draft' } };
  const stream = { then(resolve) { queueMicrotask(() => resolve(draft)); } };
  const [data, editor] = await Promise.all([
    resolveDraft('a', stream, () => assert.fail('Unexpected duplicate request')),
    Promise.resolve('loaded'),
  ]);
  assert.equal(data, draft);
  assert.equal(editor, 'loaded');
});

test('editor recovers a broken stream and retries temporary failures with fresh data', async () => {
  let calls = 0;
  const request = async (url, options) => {
    assert.equal(url, '/api/workspace/editor/a');
    assert.equal(options.cache, 'no-store');
    if (++calls === 1) return new Response(null, { status: 503 });
    return Response.json({ success: true, publication: { id: 'a' } });
  };
  await assert.rejects(resolveDraft('a', Promise.reject(new Error('offline')), request), /temporarily/);
  assert.equal((await resolveDraft('a', null, request)).publication.id, 'a');
  assert.equal(calls, 2);
});

test('draft loader respects access decisions and rejects mismatched API content', async () => {
  const denied = { success: false, status: 403 };
  assert.equal(await resolveDraft('a', Promise.resolve(denied), () => assert.fail()), denied);
  for (const status of [401, 403, 404]) {
    assert.equal((await resolveDraft('a', null, async () => new Response(null, { status }))).success, false);
  }
  await assert.rejects(resolveDraft('a', null, async () =>
    Response.json({ success: true, publication: { id: 'b' } })), /Invalid draft/);
});

const { shelfWindow, shelfOffset } = require('../src/lib/shelf-window.ts');

test('large shelves retain nearby books and keep the initial image batch bounded', () => {
  for (const count of [1, 3, 12, 100, 10000]) {
    for (const aspect of [390 / 844, 16 / 9, 1908 / 798, 32 / 9]) {
      for (const center of [0, Math.floor(count / 2), count - 1]) {
        const { start, end } = shelfWindow(count, center, aspect);
        assert.ok(start >= 0 && start <= center && center < end && end <= count);
        assert.ok(end - start <= 2 * Math.ceil(6 * aspect) + 7);
        assert.deepEqual(getCenterOutOrder(count, center, 3), getCenterOutOrder(count, center).slice(0, 3));
        if (count <= 3) assert.equal(end - start, count);
      }
    }
  }
});

test('windowed shelf matches original full layout down to fractional slider positions', () => {
  const pitch = 0.82;
  for (const count of [1, 3, 12, 100, 1000]) {
    const widths = Array.from({length: count}, (_, i) => 2 + (i % 7) * 0.13);
    for (const pos of [0, (count - 1) * 0.19, (count - 1) * 0.5, count - 1]) {
      const lo = Math.floor(pos), hi = Math.min(lo + 1, count - 1), f = pos - lo;
      let left = 0;
      const centers = widths.map((w, i) => {
        const size = pitch + (w + 0.85 - pitch) * Math.max(0, 1 - Math.abs(i - pos));
        const x = left + size / 2;
        left += size;
        return x;
      });
      const anchor = centers[lo] + (centers[hi] - centers[lo]) * f;
      centers.forEach((x, i) => {
        const local = shelfOffset(i, lo, f, pitch, (widths[lo]+0.85-pitch)*(1-f), (widths[hi]+0.85-pitch)*f);
        assert.ok(Math.abs(local - (x - anchor)) < 1e-9);
      });
    }
  }
});

test('book geometry keeps all original triangles and material assignments in 16 groups', () => {
  const { BoxGeometry } = require('three');
  const { coverBox, pageBox, spineBox } = require('../src/components/sections/hardback/book-geometry.ts');
  const original = new BoxGeometry();
  for (const [box, slots] of [[coverBox,[0,1,0,0,2,3]], [pageBox,[0,0,0,0,1,0]], [spineBox,[0,1,0,0,0,0]]]) {
    assert.deepEqual(box.index.array, original.index.array);
    for (const attr of ['position','normal','uv']) assert.deepEqual(box.attributes[attr].array, original.attributes[attr].array);
    const actual = box.groups.flatMap(g => Array(g.count).fill(slots[g.materialIndex]));
    assert.deepEqual(actual, slots.flatMap(slot => Array(6).fill(slot)));
  }
  assert.equal(2 * coverBox.groups.length + pageBox.groups.length + spineBox.groups.length, 16);
});

test('card detail centers projected faces at different depths and viewport sizes', () => {
  const { centerCard } = require('../src/lib/card-landing.ts');
  for (const panel of [
    { left: 30, top: 30, width: 894, height: 837 },
    { left: 30, top: 30, width: 452, height: 580 },
    { left: 16, top: 16, width: 358, height: 356 },
  ]) {
    for (const depth of [-320, -100, 0, 220, 500]) {
      const face = { left: 210, top: 48, width: 307, height: 541 };
      const delta = centerCard(panel, face, 8000, depth);
      const zoom = 8000 / (8000 - depth);
      assert.ok(Math.abs(face.left + face.width / 2 + delta.x * zoom - (panel.left + panel.width / 2)) < 0.001);
      assert.ok(Math.abs(face.top + face.height / 2 + delta.y * zoom - (panel.top + panel.height / 2)) < 0.001);
    }
  }
});

test('directory portraits use a single crop, responsive widths and no double DPR', () => {
  const { getDirectoryPortraitSources } = require('../src/lib/image-optimization.ts');
  const input = 'https://res.cloudinary.com/club/image/upload/w_80,h_80,c_fill/v123/portrait.jpg';
  const sources = getDirectoryPortraitSources(input);
  for (const set of [sources.mobileSrcSet, sources.desktopSrcSet]) {
    assert.deepEqual(set.split(', ').map(pair => {
      const [url, descriptor] = pair.split(' ');
      const width = parseInt(descriptor, 10);
      assert.equal(url.match(/w_\d+/g).length, 1);
      assert.ok(url.includes('w_' + width + ',h_' + Math.round(width * 1.075)));
      assert.ok(url.includes('dpr_1') && url.includes('e_sharpen:55'));
      assert.ok(url.endsWith('/v123/portrait.jpg'));
      return width;
    }), [480,640,800,1080]);
  }
  assert.equal(getDirectoryPortraitSources(undefined, 'A B').src.includes('A%20B'), true);
  assert.equal(getDirectoryPortraitSources('/image.svg').src, '/image.svg');
});

async function withRouteMocks(path, mocks, run) {
  const Module = require('node:module');
  const original = Module._load;
  const filename = require.resolve(path);
  try {
    Module._load = function(name, ...args) {
      return Object.hasOwn(mocks, name) ? mocks[name] : original.call(this, name, ...args);
    };
    await run(require(filename));
  } finally {
    Module._load = original;
    delete require.cache[filename];
  }
}

test('member edits save the photo and order together before cleanup and exclude credentials', async () => {
  const calls = [];
  const db = { user: {
    findUnique: async () => ({ directoryPhoto: 'old', role: 'MEMBER' }),
    update: async ({ data, select }) => {
      assert.ok(select?.id && !select.passwordHash);
      calls.push(data);
      return { id: 'member', ...data };
    },
  } };
  await withRouteMocks('../src/app/api/admin/members/[id]/route.ts', {
    '@/lib/db': { db }, 'next/cache': { revalidatePath() {} },
    '@/lib/api-auth': { requirePermission: async () => ({ session: { user: { id: 'actor' } } }) },
    '@/lib/audit': { recordAuditEvent() {} },
    '@/lib/directory-photo-cleanup': { releaseDirectoryPhoto: (...args) => calls.push(args) },
  }, async route => {
    const req = { json: async () => ({ directoryPhoto: 'new', displayOrder: 20, memberTitle: null }) };
    const ctx = { params: Promise.resolve({ id: 'member' }) };
    assert.equal((await route.PATCH(req, ctx)).status, 200);
    assert.equal(calls[0].displayOrder, 20);
    assert.equal(calls[0].memberTitle, null);
    assert.deepEqual(calls[1], ['old', 'new']);
    assert.equal((await route.DELETE(req, ctx)).status, 200);
  });
});

test('a simultaneous alumni claim keeps the second registration pending', async () => {
  let claimed = false;
  const db = {
    user: {
      findFirst: async () => null, findMany: async () => [],
      create: async ({data}) => ({id: 'new', ...data}),
      update: async ({data}) => ({id: 'new', role: 'ALUMNI', ...data}),
    },
    alumniProfile: {
      findUnique: async () => ({id: 'profile', userId: null}),
      updateMany: async ({where}) => {
        assert.equal(where.userId, null);
        if (claimed) return {count: 0};
        claimed = true;
        return {count: 1};
      },
    },
    $transaction: async callback => callback(db),
  };
  await withRouteMocks('../src/app/api/auth/register/route.ts', {
    '@/lib/db': {db}, 'bcryptjs': {hash: async () => 'dummy'},
    '@/lib/registration': {registrationSchema: {safeParse: data => ({success:true, data})}},
    '@/lib/alumni-sync': {cleanNullableString: x => x, pickAlumniProfileBackfill: () => ({})},
    '@/lib/notifications': {createNotification() {}},
  }, async route => {
    const request = { json: async () => ({ name: 'A', username: 'example', email: 'a@example.com',
      affiliation: 'ALUMNI', linkedAlumniProfileId: 'profile' }) };
    const results = await Promise.all([route.POST(request), route.POST(request)]);
    const bodies = await Promise.all(results.map(r => r.json()));
    assert.ok(bodies.every(body => body.success));
    assert.deepEqual(bodies.map(body => body.requiresApproval).sort(), [false,true]);
  });
});
