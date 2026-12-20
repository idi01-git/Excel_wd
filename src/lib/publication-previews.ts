import { Prisma } from '@prisma/client';
import { db } from './db';
import type { PublicationItem } from '@/components/animated-collection';

// A single snapshot for the page, total, counters and viewer flags. Keep full
// articles in PostgreSQL and derive previews directly, including for old posts.
export async function latestPreviews(
  where: Prisma.PublicationWhereInput, userId: string | undefined, limit: number, skip: number
) {
  const filter = Prisma.sql`p.status = 'PUBLISHED'
    ${where.category ? Prisma.sql`AND p.category = ${where.category}::"PublicationCategory"` : Prisma.empty}
    ${where.language ? Prisma.sql`AND p.language = ${where.language}::"Language"` : Prisma.empty}`;
  const [result] = await db.$queryRaw<{total: number; publications: PublicationItem[]}[]>`
    WITH page AS (
      SELECT p.* FROM "Publication" p WHERE ${filter}
      ORDER BY p."createdAt" DESC LIMIT ${limit} OFFSET ${skip}
    )
    SELECT (SELECT count(*)::int FROM "Publication" p WHERE ${filter}) AS total,
      COALESCE(jsonb_agg(to_jsonb(preview) - 'createdAt' ORDER BY preview."createdAt" DESC), '[]'::jsonb) AS publications
    FROM (
      SELECT p.id, p.slug, p.title, p.category, p.language, p.tags, p."coverImage", p."createdAt",
        p."readingTime", p."authorName", p."authorNote",
        CASE WHEN jsonb_typeof(p.content->'content') = 'array' THEN
          jsonb_build_object('type','doc','content',jsonb_path_query_array(p.content,'$.content[0 to 3]'))
          ELSE p.content END AS content,
        jsonb_build_object('id',u.id,'name',u.name,'username',u.username,'profilePhoto',u."profilePhoto") AS author,
        CASE WHEN a.id IS NOT NULL THEN jsonb_build_object(
          'id',a.id,'name',a.name,'batch',a.batch,'branch',a.branch,'photo',a.photo) END AS "alumniProfile",
        jsonb_build_object('comments', (SELECT count(*) FROM "Comment" c WHERE c."publicationId"=p.id),
          'interactions', stats.likes) AS "_count",
        stats.liked AS "hasLiked", stats.bookmarked AS "hasBookmarked"
      FROM page p JOIN "User" u ON u.id=p."authorId"
      LEFT JOIN "AlumniProfile" a ON a.id=p."alumniProfileId"
      CROSS JOIN LATERAL (
        SELECT count(*) FILTER (WHERE i.type='LIKE') AS likes,
          count(*) FILTER (WHERE i.type='LIKE' AND i."userId"=${userId ?? null}::text)>0 AS liked,
          count(*) FILTER (WHERE i.type='BOOKMARK' AND i."userId"=${userId ?? null}::text)>0 AS bookmarked
        FROM "Interaction" i WHERE i."publicationId"=p.id
      ) stats
    ) preview`;
  return result;
}
