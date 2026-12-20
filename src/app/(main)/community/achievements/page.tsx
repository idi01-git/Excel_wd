import { readDevList } from '@/lib/dev-public-data';
import AchievementsShowcase from '@/components/community/AchievementsShowcase';
import { db } from '@/lib/db';

export const revalidate = 3600;

export default async function AchievementsPage() {
  const rows = await readDevList('achievements', () => db.achievement.findMany({ orderBy: { date: 'desc' } })).catch(() => undefined);
  return <AchievementsShowcase initial={rows?.map(row => ({ ...row, date: row.date.toISOString() }))} />;
}
