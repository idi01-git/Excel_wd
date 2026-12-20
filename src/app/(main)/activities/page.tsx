import { readDevList } from '@/lib/dev-public-data';
import ActivitiesHub from './ActivitiesHub';
import { readActivities } from '@/lib/activities-list';

export const revalidate = 300;

export default async function ActivitiesPage() {
  const initial = await readDevList('activities', () => readActivities(new URLSearchParams({ status: 'past' }))).catch(() => undefined);
  return <ActivitiesHub initial={initial} />;
}
