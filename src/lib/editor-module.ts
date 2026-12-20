'use client';

import { loadOnIntent } from './load-on-intent';

export const editorModule = loadOnIntent(() => import('@/components/tiptap-templates/simple/simple-editor'));

// Never fetch drafts speculatively. Warm only the shared code on clear intent.
export function warmEditor() {
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string }
  }).connection;
  if (!connection?.saveData && !['slow-2g', '2g'].includes(connection?.effectiveType ?? '')) {
    editorModule.warm();
  }
}
