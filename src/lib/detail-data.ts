import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import { getServerSession } from 'next-auth';
import { db } from './db';
import { authOptions } from './auth';
import { readDatabase } from './db-read';

const published = unstable_cache((slug: string) => readDatabase('article-body', () =>
  db.publication.findUnique({
    where: { slug, status: 'PUBLISHED' },
    select: {
      id: true, title: true, slug: true, coverImage: true, category: true, tags: true,
      readingTime: true, createdAt: true, updatedAt: true, publishedAt: true, content: true,
      authorId: true, authorName: true, authorNote: true, alumniProfileId: true,
      author: { select: { id: true, name: true, username: true, profilePhoto: true, bio: true } },
      alumniProfile: { select: { id: true, name: true, batch: true, branch: true, photo: true } },
    },
  })), ['published-article-v1'], { tags: ['publications'], revalidate: 60 });

export const readArticle = cache(async (slug: string) => {
  const row = await published(slug);
  return row && { ...row, createdAt: new Date(row.createdAt), updatedAt: new Date(row.updatedAt),
    publishedAt: row.publishedAt ? new Date(row.publishedAt) : null };
});

const readCounts = unstable_cache((slug: string) =>
  readDatabase('article-stats', async () => {
    const rows = await db.interaction.groupBy({
      by: ['type'], where: { publication: { slug, status: 'PUBLISHED' } }, _count: { _all: true },
    });
    return rows.map(row => ({ type: row.type, count: row._count._all }));
  }), ['article-counts-v2'], { tags: ['publications'], revalidate: 30 });

export async function articlePage(slug: string) {
  const [publication, session, counts] = await Promise.all([
    readArticle(slug), getServerSession(authOptions),
    readCounts(slug),
  ]);
  if (!publication) return null;
  const viewer = session?.user?.id;
  const flags = viewer ? await readDatabase('article-flags', () => db.interaction.findMany({
    where: { publicationId: publication.id, userId: viewer }, select: { type: true },
  })) : [];
  const count = (type: string) => counts.find(row => row.type === type)?.count ?? 0;
  return {
    publication: { ...publication, createdAt: publication.createdAt.toISOString() },
    stats: { likes: count('LIKE'), dislikes: count('DISLIKE'), bookmarks: count('BOOKMARK') },
    userState: { liked: flags.some(i => i.type === 'LIKE'), disliked: flags.some(i => i.type === 'DISLIKE'),
      bookmarked: flags.some(i => i.type === 'BOOKMARK') },
  };
}

// Share the live event across metadata, structured data and page rendering for this request.
export const readEvent = cache((slug: string) =>
  readDatabase('event-body', () => db.event.findUnique({
    where: { slug },
    omit: { googleSheetUrl: true, googleSheetId: true },
    include: {
      winners: true, report: { select: { id: true, title: true } },
      _count: { select: { gallery: true, registrations: {
        where: { NOT: { paymentStatus: { in: ['CANCELLED_REFUND_PENDING', 'CANCELLED', 'REFUNDED'] } } },
      } } },
    },
  }))
);

export async function eventPage(slug: string) {
  const [event, registration] = await Promise.all([
    readEvent(slug),
    getServerSession(authOptions).then(async session => {
      const viewer = session?.user?.id;
      const details = viewer ? await readDatabase('registration', () => db.eventRegistration.findFirst({
        where: { userId: viewer, event: { slug }, NOT: { paymentStatus: { in: ['CANCELLED', 'REFUNDED'] } } },
        orderBy: { registeredAt: 'desc' }, select: { id: true, paymentStatus: true },
      })) : null;
      return { viewer, details };
    }),
  ]);
  return event && { event: { ...event, date: event.date.toISOString() }, ...registration, now: Date.now() };
}

// Public book and review fields only. Resolve loan and viewer state outside the cache.
const readBook = unstable_cache(async (id: string) => {
  const book = await readDatabase('book-body', () => db.book.findUnique({
      where: { id },
      select: {
        id: true, title: true, author: true, language: true, coverImage: true, description: true,
        genre: true, isbn: true, pageCount: true, publishedYear: true, availabilityStatus: true,
        totalCopies: true, issuedCopies: true, amazonLink: true,
        reviews: { orderBy: { createdAt: 'desc' }, select: {
          id: true, rating: true, reviewText: true, createdAt: true, reviewerId: true,
          reviewer: { select: { id: true, name: true, username: true, profilePhoto: true } },
        } },
      },
  }));
  return book && { ...book, reviews: book.reviews.map(r => ({ ...r, createdAt: r.createdAt.toISOString() })) };
}, ['book-detail-v1'], { tags: ['library'], revalidate: 30 });

export async function bookPage(id: string) {
  const [book, loan] = await Promise.all([
    readBook(id),
    getServerSession(authOptions).then(async session => {
      const viewer = session?.user?.id;
      const request = viewer ? await readDatabase('active-loan', () => db.issueRequest.findFirst({
        where: { bookId: id, requesterId: viewer, status: { in: ['PENDING', 'APPROVED'] } },
        select: { id: true, status: true },
      })) : null;
      return { viewer, request };
    }),
  ]);
  if (!book) return null;
  const { reviews } = book;
  const userReview = reviews.find(r => r.reviewerId === loan.viewer) ?? null;
  return {
    viewer: loan.viewer, book,
    stats: { totalReviews: reviews.length, avgRating: reviews.length ?
      Number((reviews.reduce((sum,r) => sum + r.rating, 0) / reviews.length).toFixed(1)) : 0 },
    userState: { hasRequested: !!loan.request, activeRequest: loan.request, hasReviewed: !!userReview, userReview },
  };
}

const readActivity = unstable_cache(async (slug: string) => {
  const row = await readDatabase('activity', () => db.activity.findUnique({ where: { slug } }));
  return row && { ...row, date: row.date.toISOString() };
}, ['activity-detail-v1'], { tags: ['activities'], revalidate: 60 });

export async function activityPage(slug: string) {
  const row = await readActivity(slug);
  return row && { ...row, now: Date.now() };
}

export const shelfPage = unstable_cache(async (slug: string) => {
  const row = await readDatabase('shelf-item', () => db.editorShelfItem.findUnique({
    where: { slug }, select: { id: true, title: true, author: true, slug: true, coverImage: true,
      editorialNote: true, genre: true, createdAt: true },
  }));
  return row && { ...row, createdAt: row.createdAt.toISOString() };
}, ['shelf-detail-v1'], { tags: ['shelf'], revalidate: 60 });
