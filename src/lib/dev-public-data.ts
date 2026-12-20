// next dev renders each route on demand. Share only fixed, public list queries.
// Never pass a session, private records, or arbitrary search keys to this cache.
type List = 'home' | 'events' | 'activities' | 'gallery' | 'achievements' | 'library' | 'shelf' | 'publications';
type Entry = { value?: Promise<unknown>; pending?: Promise<unknown>; freshUntil: number; staleUntil: number };
const state = globalThis as typeof globalThis & { __publicDevData?: Map<List, Entry> };

export function invalidateDevList(key: List) {
  if (process.env.NODE_ENV !== 'development') return;
  state.__publicDevData?.delete(key);
  if (['shelf', 'library', 'gallery', 'events'].includes(key)) state.__publicDevData?.delete('home');
}

export function readDevList<T>(key: List, load: () => Promise<T>, cacheable = (_: T) => true): Promise<T> {
  if (process.env.NODE_ENV !== 'development') return load();
  const lists = state.__publicDevData ??= new Map<List, Entry>();
  const entry: Entry = lists.get(key) ?? { freshUntil: 0, staleUntil: 0 };
  const now = Date.now();
  if (entry.value && now < entry.freshUntil) return entry.value as Promise<T>;

  // Keep the last successful result while one refresh runs. An invalidated
  // entry is detached from the map, so late results cannot undo an edit.
  if (!entry.pending) {
    lists.set(key, entry);
    const pending = Promise.resolve().then(load);
    entry.pending = pending;
    const retry = () => {
      entry.pending = undefined;
      if (entry.value) entry.freshUntil = Math.min(entry.staleUntil, Date.now() + 5000);
      else if (lists.get(key) === entry) lists.delete(key);
    };
    pending.then(data => {
      if (!cacheable(data)) return retry();
      entry.value = pending;
      entry.pending = undefined;
      entry.freshUntil = Date.now() + 30_000;
      entry.staleUntil = Date.now() + 120_000;
    }, retry);
  }
  return (entry.value && now < entry.staleUntil ? entry.value : entry.pending) as Promise<T>;
}
