// Share a warm-up with the first interaction. A failed preload must be retryable.
export function loadOnIntent<T>(load: () => Promise<T>) {
  let pending: Promise<T> | undefined;
  const get = () => {
    pending ??= load().catch(error => {
      pending = undefined;
      throw error;
    });
    return pending;
  };
  return { get, warm: () => { void get().catch(() => {}); } };
}
