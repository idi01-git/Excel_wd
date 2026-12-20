import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { readPublications } from '@/lib/publications-list';
import PublicationsContent from './PublicationsContent';

export const dynamic = 'force-dynamic';

export default async function PublicationsPage({ searchParams }: {
  searchParams: Promise<{ category?: string | string[]; page?: string | string[] }>;
}) {
  const [query, session] = await Promise.all([searchParams, getServerSession(authOptions)]);
  const first = (value?: string | string[]) => Array.isArray(value) ? value[0] : value;
  const params = new URLSearchParams({
    category: first(query.category) ?? 'All',
    page: String(Math.max(1, parseInt(first(query.page) ?? '1', 10) || 1)),
    limit: '9',
  });
  const initial = await readPublications(params, session?.user?.id).catch(() => undefined);
  return <PublicationsContent key={JSON.stringify([session?.user?.id, params.get('category'), params.get('page')])} initial={initial} />;
}
