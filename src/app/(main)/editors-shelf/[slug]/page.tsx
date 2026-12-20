import { shelfPage } from '@/lib/detail-data';
import ShelfClient from './ShelfClient';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const initial = await shelfPage(slug).catch(() => null);
  return <ShelfClient key={slug} initial={initial} />;
}
