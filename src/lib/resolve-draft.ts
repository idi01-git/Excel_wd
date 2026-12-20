import type { readEditor } from './workspace-data';

type DraftResult = Awaited<ReturnType<typeof readEditor>>;

export async function resolveDraft(
  id: string,
  initial: PromiseLike<DraftResult | null> | null,
  request = fetch,
): Promise<DraftResult | { success: false }> {
  // React Flight thenables notify listeners but need not return a chained promise.
  // Await the value directly so Promise.all receives the actual draft.
  if (initial) {
    try {
      const result = await initial;
      if (result && (!result.success || result.publication?.id === id)) return result;
    } catch {
      // A broken stream can still recover through the authenticated GET below.
    }
  }

  const response = await request('/api/workspace/editor/' + encodeURIComponent(id), {
    cache: 'no-store',
  });
  if ([401, 403, 404].includes(response.status)) return { success: false };
  if (!response.ok) throw new Error('Draft temporarily unavailable');
  const result = await response.json();
  if (!result?.success || result.publication?.id !== id) {
    throw new Error('Invalid draft response');
  }
  return result;
}
