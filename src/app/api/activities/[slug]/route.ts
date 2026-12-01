// src/app/api/activities/[slug]/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await params;

    const activity = await db.activity.findUnique({
      where: { slug },
    });

    if (!activity) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }

    const response = NextResponse.json({
      success: true,
      activity,
    });

    response.headers.set('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120');
    return response;
  } catch (error: any) {
    console.error('Fetch activity detail error:', error);
    return NextResponse.json({ error: 'Failed to retrieve activity details' }, { status: 500 });
  }
}
