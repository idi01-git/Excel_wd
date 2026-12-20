// src/app/api/publications/route.ts
import { NextResponse } from 'next/server';
import { readPublications } from '@/lib/publications-list';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    const userId = session?.user?.id;
    const { searchParams } = new URL(req.url);
    const response = NextResponse.json(await readPublications(searchParams, userId));

    // A guest response must never mask a signed-in viewer's likes or bookmarks.
    response.headers.set('Cache-Control', 'private, no-store');

    return response;
  } catch (error) {
    console.error('Fetch publications error:', error);
    return NextResponse.json({ error: 'Failed to fetch publications' }, { status: 500 });
  }
}
