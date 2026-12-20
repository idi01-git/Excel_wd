import { unstable_cache } from 'next/cache';
import { latestPreviews } from './publication-previews';
import { readDatabase } from './db-read';
import { db } from '@/lib/db';
import { PublicationStatus, PublicationCategory, InteractionType, Prisma } from '@prisma/client';

// Never put a viewer ID, personal flag, search term or arbitrary page in this cache.
const guestPage = unstable_cache(
  (category: string) => readDatabase('publications', () =>
    queryPublications(new URLSearchParams({ category }))),
  ['guest-publications-v1'], { tags: ['publications'], revalidate: 30 }
);

export function readPublications(searchParams: URLSearchParams, userId?: string) {
  const category = searchParams.get('category') || 'All';
  if (!userId && ['All', 'Articles', 'Stories', 'Poems', 'Reviews'].includes(category)
    && (searchParams.get('page') || '1') === '1' && (searchParams.get('limit') || '9') === '9'
    && (searchParams.get('sort') || 'latest') === 'latest' && !searchParams.get('search')
    && (!searchParams.get('language') || searchParams.get('language') === 'all')) {
    return guestPage(category);
  }
  return readDatabase('publications', () => queryPublications(searchParams, userId));
}

async function queryPublications(searchParams: URLSearchParams, userId?: string) {
  const categoryQuery = searchParams.get('category');
  const sortQuery = searchParams.get('sort') || 'latest';
  const searchQuery = searchParams.get('search');
  const languageQuery = searchParams.get('language');

  const whereClause: Prisma.PublicationWhereInput = {
    status: PublicationStatus.PUBLISHED
  };

  // Language mapping
  if (languageQuery && languageQuery.toLowerCase() !== 'all') {
    const l = languageQuery.toUpperCase();
    if (l === 'ENGLISH' || l === 'HINDI') {
      whereClause.language = l;
    }
  }

  // Category mapping
  if (categoryQuery && categoryQuery.toLowerCase() !== 'all') {
    const q = categoryQuery.toUpperCase().replace(/\s+/g, '');
    let category: PublicationCategory | undefined;

    if (q === 'ARTICLE' || q === 'ARTICLES') category = PublicationCategory.ARTICLE;
    else if (q === 'STORY' || q === 'STORIES') category = PublicationCategory.STORY;
    else if (q === 'POEM' || q === 'POEMS') category = PublicationCategory.POEM;
    else if (q === 'REVIEW' || q === 'BOOKREVIEWS' || q === 'REVIEWS') category = PublicationCategory.REVIEW;

    if (category) {
      whereClause.category = category;
    }
  }

  // Search clause
  if (searchQuery) {
    const cleanSearch = searchQuery.trim();
    whereClause.OR = [
      { title: { contains: cleanSearch, mode: 'insensitive' } },
      { tags: { hasSome: [cleanSearch, cleanSearch.toLowerCase(), cleanSearch.toUpperCase(), cleanSearch.replace(/^#/, '')] } },
      { author: { name: { contains: cleanSearch, mode: 'insensitive' } } },
      { author: { username: { contains: cleanSearch, mode: 'insensitive' } } },
      { authorName: { contains: cleanSearch, mode: 'insensitive' } },
      { alumniProfile: { name: { contains: cleanSearch, mode: 'insensitive' } } },
    ];
  }

  // Sorting block
  let orderBy: Prisma.PublicationOrderByWithRelationInput = { createdAt: 'desc' };

  if (sortQuery === 'popular') {
    orderBy = {
      interactions: {
        _count: 'desc'
      }
    };
  } else if (sortQuery === 'discussed') {
    orderBy = {
      comments: {
        _count: 'desc'
      }
    };
  } else if (sortQuery === 'trending') {
    orderBy = {
      interactions: {
        _count: 'desc'
      }
    };
  }

  const limit = Math.max(1, parseInt(searchParams.get('limit') || '9', 10));
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
  const skip = (page - 1) * limit;

  if (!searchQuery && sortQuery === 'latest' && Number.isSafeInteger(skip) && Number.isSafeInteger(limit) && limit <= 50) {
    const { total, publications } = await latestPreviews(whereClause, userId, limit, skip);
    const totalPages = Math.ceil(total / limit);
    return { success: true, publications, total, page, totalPages, hasMore: page < totalPages, limit };
  }

  const [total, publicationsRaw] = await Promise.all([
    db.publication.count({ where: whereClause }),
    db.publication.findMany({
      where: whereClause,
      select: {
        id: true, slug: true, title: true, category: true, language: true, tags: true,
        coverImage: true, readingTime: true, authorName: true, authorNote: true, content: true,
        author: {
          select: {
            id: true,
            name: true,
            username: true,
            profilePhoto: true
          }
        },
        alumniProfile: {
          select: {
            id: true,
            name: true,
            batch: true,
            branch: true,
            photo: true,
          }
        },
        _count: {
          select: {
            comments: true,
            interactions: {
              where: { type: InteractionType.LIKE }
            }
          }
        },
        ...(userId ? {
          interactions: {
            where: {
              userId: userId,
              type: { in: [InteractionType.LIKE, InteractionType.BOOKMARK] }
            },
            select: {
              id: true,
              type: true
            }
          }
        } : {})
      },
      orderBy,
      take: limit,
      skip: skip,
    })
  ]);

  const publications = publicationsRaw.map(pub => {
    const { interactions, content, ...rest } = pub as any;

    // Keep only first few blocks for the preview excerpt to drastically reduce JSON size and latency
    let trimmedContent = content;
    if (content && typeof content === 'object' && Array.isArray(content.content)) {
      trimmedContent = {
        type: 'doc',
        content: content.content.slice(0, 4)
      };
    }

    return {
      ...rest,
      content: trimmedContent,
      hasLiked: interactions ? interactions.some((i: any) => i.type === 'LIKE') : false,
      hasBookmarked: interactions ? interactions.some((i: any) => i.type === 'BOOKMARK') : false
    };
  });

  const totalPages = Math.ceil(total / limit);
  const hasMore = page < totalPages;
  return { success: true, publications, total, page, totalPages, hasMore, limit };
}
