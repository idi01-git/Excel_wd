import { cache } from 'react';
import { getServerSession } from 'next-auth';
import type { User, PublicationStatus } from '@prisma/client';
import type { ComponentProps } from 'react';
import type AuthorCatalogue from '@/components/profile/AuthorCatalogue';
import { authOptions } from './auth';
import { db } from './db';
import { readDatabase } from './db-read';

type Catalogue = Required<ComponentProps<typeof AuthorCatalogue>>;
type Work = Catalogue['initialPublications'][number] & { status: PublicationStatus; updatedAt: string };
type Profile = Pick<User, 'id' | 'username' | 'name' | 'role' | 'bio' | 'profilePhoto' | 'branch' |
  'batch' | 'email' | 'socialLinks' | 'showSocialLinks' | 'rollNumber'> & {
  alumniProfile: { branch: string; batch: string; instagram: string | null; linkedin: string | null } | null;
  followersCount: number;
  followingCount: number;
  isFollowing: boolean;
  publications: Work[];
  liked: Work[];
  bookmarks: Work[];
  bookReviews: Catalogue['bookReviews'];
  comments: Catalogue['comments'];
};

// Request-scoped only. Metadata and the page share the same snapshot.
// The owner predicates run before any unpublished work or bookmarks leave PostgreSQL.
export const readProfile = cache(async (username: string) => {
  const viewer = (await getServerSession(authOptions))?.user?.id ?? null;
  const [user] = await readDatabase('profile', () => db.$queryRaw<Profile[]>`
    WITH target AS (
      SELECT id, name, username, role, bio, "profilePhoto", branch, batch, "rollNumber",
        "socialLinks", "showSocialLinks", email FROM "User" WHERE username = ${username}
    ), works AS (
      SELECT p.id, p.title, p.slug, p.category, p."coverImage", p.status, p."readingTime",
        p."createdAt" AT TIME ZONE 'UTC' AS "createdAt", p."updatedAt" AT TIME ZONE 'UTC' AS "updatedAt",
        json_build_object('interactions', (SELECT count(*) FROM "Interaction" i WHERE i."publicationId"=p.id),
                          'comments', (SELECT count(*) FROM "Comment" c WHERE c."publicationId"=p.id)) AS "_count"
      FROM "Publication" p JOIN target t ON
        (p."authorId"=t.id AND p."alumniProfileId" IS NULL AND (p.status='PUBLISHED' OR t.id=${viewer}::text))
        OR (p.status='PUBLISHED' AND EXISTS (
          SELECT 1 FROM "Interaction" i WHERE i."userId"=t.id AND i."publicationId"=p.id
            AND (i.type='LIKE' OR (i.type='BOOKMARK' AND t.id=${viewer}::text))))
    )
    SELECT t.*,
      CASE WHEN a.id IS NOT NULL THEN json_build_object('branch',a.branch,'batch',a.batch,
        'instagram',a.instagram,'linkedin',a.linkedin) END AS "alumniProfile",
      (SELECT count(*)::int FROM "Follow" WHERE "followingId"=t.id) AS "followersCount",
      (SELECT count(*)::int FROM "Follow" WHERE "followerId"=t.id) AS "followingCount",
      EXISTS(SELECT 1 FROM "Follow" WHERE "followingId"=t.id AND "followerId"=${viewer}::text) AS "isFollowing",
      COALESCE((SELECT json_agg(w ORDER BY w."updatedAt" DESC) FROM works w
        JOIN "Publication" p ON p.id=w.id WHERE p."authorId"=t.id AND p."alumniProfileId" IS NULL),'[]') AS publications,
      COALESCE((SELECT json_agg(w ORDER BY i."createdAt" DESC) FROM works w
        JOIN "Interaction" i ON i."publicationId"=w.id WHERE i."userId"=t.id AND i.type='LIKE' AND w.status='PUBLISHED'),'[]') AS liked,
      COALESCE((SELECT json_agg(w ORDER BY i."createdAt" DESC) FROM works w
        JOIN "Interaction" i ON i."publicationId"=w.id WHERE t.id=${viewer}::text AND i."userId"=t.id AND i.type='BOOKMARK'),'[]') AS bookmarks,
      COALESCE((SELECT json_agg(json_build_object('id',r.id,'rating',r.rating,'reviewText',r."reviewText",
        'createdAt',r."createdAt" AT TIME ZONE 'UTC','book',json_build_object('id',b.id,'title',b.title,
        'author',b.author,'coverImage',b."coverImage")) ORDER BY r."createdAt" DESC)
        FROM "BookReview" r JOIN "Book" b ON b.id=r."bookId" WHERE r."reviewerId"=t.id),'[]') AS "bookReviews",
      COALESCE((SELECT json_agg(json_build_object('id',c.id,'content',c.content,
        'createdAt',c."createdAt" AT TIME ZONE 'UTC',
        'publication',CASE WHEN p.id IS NOT NULL THEN json_build_object('title',p.title,'slug',p.slug) END,
        'editorShelf',CASE WHEN s.id IS NOT NULL THEN json_build_object('title',s.title,'slug',s.slug) END)
        ORDER BY c."createdAt" DESC) FROM "Comment" c
        LEFT JOIN "Publication" p ON p.id=c."publicationId"
        LEFT JOIN "EditorShelfItem" s ON s.id=c."editorShelfId"
        WHERE c."authorId"=t.id AND NOT c."isDeleted" AND (p.id IS NULL OR p.status='PUBLISHED' OR t.id=${viewer}::text)),'[]') AS comments
    FROM target t LEFT JOIN "AlumniProfile" a ON a."userId"=t.id
  `);
  return { user, isOwnProfile: !!user && viewer === user.id };
});
