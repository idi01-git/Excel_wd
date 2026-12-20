import { eventPage } from '@/lib/detail-data';
import EventClient from './EventClient';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const initial = await eventPage(slug).catch(() => null);
  return <EventClient key={slug} initial={initial} />;
}
