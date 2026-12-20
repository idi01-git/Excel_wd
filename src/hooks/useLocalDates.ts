'use client';

import { useSyncExternalStore } from 'react';

const subscribe = () => () => {};
// Stable initial HTML, then restore the visitor's preferred locale and time zone.
export function useLocalDates() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
