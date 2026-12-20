// src/app/api/search/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { readDatabase } from '@/lib/db-read';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('q') || '';

    if (!query.trim()) {
      return NextResponse.json({ success: true, publications: [], users: [], alumni: [] });
    }

    const cleanQuery = query.trim();

    // One parameterized statement keeps all three result sets on one connection.
    const pattern = '%' + cleanQuery + '%';
    const [{ publications, users, alumni }] = await readDatabase('search', () =>
      db.$queryRaw<{ publications: unknown[]; users: unknown[]; alumni: unknown[] }[]>`
        SELECT
          COALESCE((SELECT json_agg(p) FROM (
            SELECT b.id, b.title, b.slug, b.category, b."readingTime", b."coverImage",
              json_build_object('id', a.id, 'name', a.name, 'username', a.username,
                                'profilePhoto', a."profilePhoto") AS author
            FROM "Publication" b JOIN "User" a ON a.id = b."authorId"
            WHERE b.status = 'PUBLISHED' AND (b.title ILIKE ${pattern} OR ${cleanQuery} = ANY(b.tags))
            LIMIT 8
          ) p), '[]') AS publications,
          COALESCE((SELECT json_agg(u) FROM (
            SELECT id, name, username, "profilePhoto", role, bio FROM "User"
            WHERE name ILIKE ${pattern} OR username ILIKE ${pattern} LIMIT 8
          ) u), '[]') AS users,
          COALESCE((SELECT json_agg(a) FROM (
            SELECT id, name, photo, branch, batch, "currentPosition" FROM "AlumniProfile"
            WHERE name ILIKE ${pattern} OR branch ILIKE ${pattern} OR "currentPosition" ILIKE ${pattern}
            LIMIT 8
          ) a), '[]') AS alumni
      `
    );

    return NextResponse.json({
      success: true,
      publications,
      users,
      alumni
    });
  } catch (error: unknown) {
    console.error('Global search error:', error);
    return NextResponse.json({ error: 'Failed to perform search query' }, { status: 500 });
  }
}
