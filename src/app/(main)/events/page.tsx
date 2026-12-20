import { readDevList } from '@/lib/dev-public-data';
import EventsHub from './EventsHub';
import { readEvents } from '@/lib/events-list';

export const revalidate = 300;

export default async function EventsPage() {
  const initial = await readDevList('events', () => readEvents(new URLSearchParams({ status: 'upcoming' }))).catch(() => undefined);
  return <EventsHub initial={initial} />;
}
