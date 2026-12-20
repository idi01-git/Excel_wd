import { NextResponse } from 'next/server';
import { readAlumniDirectory } from '@/lib/alumni-directory';

export async function GET() {
  try {
    const alumni = await readAlumniDirectory();
    return NextResponse.json({ success: true, alumni }, {
      headers: { 'Cache-Control': 'private, no-store' },
    });
  } catch (error) {
    console.error('Fetch alumni profiles error:', error);
    return NextResponse.json({ success: false, error: 'Failed to retrieve alumni profiles' }, { status: 500 });
  }
}
