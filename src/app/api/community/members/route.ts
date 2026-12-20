import { NextResponse } from 'next/server';
import { readMembers } from '@/lib/public-members';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const search = searchParams.get('search')?.trim() || '';

    const members = await readMembers(search);
    return NextResponse.json(
      { success: true, members },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        },
      }
    );
  } catch (error: unknown) {
    console.error('Fetch members error:', error);
    return NextResponse.json({ error: 'Failed to retrieve club members' }, { status: 500 });
  }
}