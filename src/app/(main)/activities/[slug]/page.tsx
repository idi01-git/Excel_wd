import { activityPage } from '@/lib/detail-data';
import ActivityClient from './ActivityClient';

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const initial = await activityPage(slug).catch(() => null);
  return <ActivityClient key={slug} initial={initial} />;
}
