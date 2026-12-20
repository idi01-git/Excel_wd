import { readDevList } from '@/lib/dev-public-data';
import LibraryCatalog from './LibraryCatalog';
import { readLibraryCatalog } from '@/lib/library-catalog';

export const revalidate = 60;

export default async function LibraryPage() {
  const books = await readDevList('library', () => readLibraryCatalog()).catch(() => undefined);
  return <LibraryCatalog initialBooks={books} />;
}
