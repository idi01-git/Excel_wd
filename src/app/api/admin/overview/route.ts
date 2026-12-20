import { readDatabase } from '@/lib/db-read';
// src/app/api/admin/overview/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { getAuthSession } from '@/lib/api-auth';
import { isStaff } from '@/lib/rbac';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const session = await getAuthSession();
  if (!session?.user) {
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
  }

  if (!isStaff(session.user.role)) {
    return NextResponse.json({ error: 'Access denied: Staff role required.' }, { status: 403 });
  }

  try {
    const [stats] = await readDatabase('admin-overview', () => db.$queryRaw<Record<string, number>[]>`
      SELECT
        (SELECT count(*)::int FROM "User" WHERE "verificationStatus"='PENDING') AS "pendingRoles",
        (SELECT count(*)::int FROM "User") AS "totalUsers",
        (SELECT count(*)::int FROM "Event") AS "totalEvents",
        (SELECT count(*)::int FROM "Event" WHERE status='UPCOMING') AS "upcomingEvents",
        (SELECT count(*)::int FROM "Activity") AS "totalActivities",
        (SELECT count(*)::int FROM "User" WHERE "memberSection" IS NOT NULL) AS "totalMembers",
        (SELECT count(*)::int FROM "Book") AS "totalLibraryBooks",
        (SELECT count(*)::int FROM "IssueRequest" WHERE status='PENDING') AS "pendingBookIssues",
        (SELECT count(*)::int FROM "EditorShelfItem") AS "totalEditorShelf",
        (SELECT count(*)::int FROM "EventGalleryItem") AS "totalGallery",
        (SELECT count(*)::int FROM "Achievement") AS "totalAchievements",
        (SELECT count(*)::int FROM "AlumniProfile") AS "totalAlumni",
        (SELECT count(*)::int FROM "Publication" WHERE status='PENDING') AS "pendingSubmissions"
    `);
    return NextResponse.json({ success: true, stats }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (err: any) {
    console.error('Failed to fetch admin overview stats:', err);
    return NextResponse.json({ error: 'Failed to compute admin statistics.' }, { status: 500 });
  }
}
