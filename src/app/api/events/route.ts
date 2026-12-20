import { unstable_cache } from 'next/cache';
import { NextResponse } from 'next/server';
import { readEvents } from '@/lib/events-list';

// Bound the cache to fixed public tabs. Searches and other pages stay live.
const firstPage = unstable_cache(
  (status: string) => readEvents(new URLSearchParams({ status })),
  ['events-first-v1'], { tags: ['events'], revalidate: 60 }
);

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const status = params.get('status') || 'upcoming';
    const standard = ['upcoming', 'past', 'cancelled'].includes(status)
      && (params.get('page') || '1') === '1' && (params.get('limit') || '5') === '5'
      && !params.get('category') && !params.get('search');
    const result = await (standard ? firstPage(status) : readEvents(params));
    const response = NextResponse.json({ success: true, ...result });
    response.headers.set(
      'Cache-Control',
      'public, max-age=0, must-revalidate'
    );
    return response;
  } catch (error) {
    console.error('Fetch public events error:', error);
    return NextResponse.json({ error: 'Failed to retrieve events' }, { status: 500 });
  }
}
