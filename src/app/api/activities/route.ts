import { unstable_cache } from 'next/cache';
import { NextResponse } from 'next/server';
import { readActivities } from '@/lib/activities-list';

// Bound the cache to fixed public tabs. Searches and other pages stay live.
const firstPage = unstable_cache(
  (status: string) => readActivities(new URLSearchParams({ status })),
  ['activities-first-v1'], { tags: ['activities'], revalidate: 60 }
);

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const status = params.get('status') || 'all';
    const standard = ['upcoming', 'past', 'all'].includes(status)
      && (params.get('page') || '1') === '1' && (params.get('limit') || '5') === '5'
      && !params.get('category') && !params.get('search');
    const result = await (standard ? firstPage(status) : readActivities(params));
    const response = NextResponse.json({ success: true, ...result });
    response.headers.set(
      'Cache-Control',
      'public, max-age=0, must-revalidate'
    );
    return response;
  } catch (error) {
    console.error('Fetch public activities error:', error);
    return NextResponse.json({ error: 'Failed to retrieve activities' }, { status: 500 });
  }
}
