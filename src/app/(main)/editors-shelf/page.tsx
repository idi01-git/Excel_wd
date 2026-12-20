import { readDevList } from '@/lib/dev-public-data';
// src/app/(main)/editors-shelf/page.tsx
import { db } from '@/lib/db';
import { itemToBookData } from '@/lib/editors-shelf-helper';
import { BOOKS } from '@/components/sections/hardback/hardback-data';
import EditorsShelfClient from './EditorsShelfClient';

// Regenerate the public shelf every five days; Vercel serves the cached HTML between updates.
export const revalidate = 432000;

export default async function EditorsShelfPage() {
  let initialBooks = BOOKS;

  try {
    const items = await readDevList('shelf', () => db.editorShelfItem.findMany({
      orderBy: {
        displayOrder: 'asc',
      },
    }));

    if (items && items.length > 0) {
      initialBooks = items.map(itemToBookData);
    }
  } catch (error) {
    console.error('Failed to load server-rendered shelf books:', error);
  }

  return <EditorsShelfClient initialBooks={initialBooks} />;
}
