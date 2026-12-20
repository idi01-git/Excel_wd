import { bookPage } from '@/lib/detail-data';
import BookClient from './BookClient';

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const initial = await bookPage(id).catch(() => null);
  return <BookClient key={id} initial={initial} />;
}
