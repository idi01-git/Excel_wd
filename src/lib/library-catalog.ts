import { readDatabase } from './db-read';
import { db } from '@/lib/db';

// Keep the full search/filter index, but never send individual reviews or private links.
export function readLibraryCatalog() {
  return readDatabase('library', () => queryList());
}

async function queryList() {
  const [books, ratings] = await Promise.all([
    db.book.findMany({
      select: {
        id: true, title: true, author: true, coverImage: true, description: true,
        genre: true, language: true, pageCount: true, publishedYear: true,
        availabilityStatus: true, totalCopies: true, issuedCopies: true,
      },
      orderBy: { title: 'asc' },
      take: 200,
    }),
    db.bookReview.groupBy({
      by: ['bookId'], _avg: { rating: true }, _count: { _all: true },
    }),
  ]);
  const summaries = new Map(ratings.map(row => [row.bookId, row]));
  return books.map(book => {
    const rating = summaries.get(book.id);
    return {
      ...book,
      avgRating: Number((rating?._avg.rating ?? 0).toFixed(1)),
      totalReviews: rating?._count._all ?? 0,
    };
  });
}
