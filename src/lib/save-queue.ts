// One editor instance, one ordered stream of writes. A failed save rejects
// its own caller, but cannot block a later explicit save or replay a write.
export function createSaveQueue() {
  let tail = Promise.resolve();
  let last: { body: string; result: Promise<void> } | undefined;
  return (body: string, save: () => Promise<void>) => {
    if (last?.body === body) return last.result;
    const result = tail.then(save);
    last = { body, result };
    const finish = () => { if (last?.result === result) last = undefined; };
    tail = result.then(finish, finish);
    return result;
  };
}
