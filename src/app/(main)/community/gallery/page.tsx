import { readDevList } from '@/lib/dev-public-data';
import GalleryShowcase from '@/components/community/GalleryShowcase';
import { db } from '@/lib/db';

export const revalidate = 3600;

export default async function GalleryPage() {
  const items = await readDevList('gallery', () => db.galleryItem.findMany({
    select: { id: true, type: true, url: true, caption: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  })).catch(() => undefined);
  return <GalleryShowcase initialItems={items?.map(item => ({
    ...item, createdAt: item.createdAt.toISOString(),
  }))} />;
}
