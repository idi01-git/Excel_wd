// Explicitly opt in only side-effect-free operations. Never replay transactions or writes.
export async function readDatabase<T>(label: string, read: () => PromiseLike<T>): Promise<T> {
  const start = performance.now();
  let retried = false;
  try {
    try {
      return await read();
    } catch (error) {
      const err = error as { code?: string; errorCode?: string; meta?: { code?: string } };
      const code = err?.code ?? err?.errorCode;
      if (code !== 'P1001' && code !== 'P1017' &&
          !(code === 'P2010' && ['08003', '08006', '57P01'].includes(err.meta?.code ?? ''))) throw error;
      retried = true;
      await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 150));
      return await read();
    }
  } finally {
    const ms = Math.round(performance.now() - start);
    if (retried || process.env.DB_TIMINGS === 'true') {
      console.info('[db-read]', { label, ms, retried });
    }
  }
}
