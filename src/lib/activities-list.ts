import { readDatabase } from './db-read';
import { db } from '@/lib/db';
import { type Prisma } from '@prisma/client';

export function readActivities(searchParams: URLSearchParams) {
  return readDatabase('activities', () => queryList(searchParams));
}

async function queryList(searchParams: URLSearchParams) {
  const statusQuery = searchParams.get('status') || 'all';
  const category = searchParams.get('category');
  const search = searchParams.get('search')?.trim();

  const where: Prisma.ActivityWhereInput = {};
  const now = new Date();

  if (statusQuery.toLowerCase() === 'upcoming') {
    where.date = { gte: now };
  } else if (statusQuery.toLowerCase() === 'past') {
    where.date = { lt: now };
  }

  if (category && category.toLowerCase() !== 'all') {
    where.category = {
      equals: category,
      mode: 'insensitive',
    };
  }

  if (search) {
    where.OR = [
      { title: { contains: search, mode: 'insensitive' } },
      { description: { contains: search, mode: 'insensitive' } },
      { venue: { contains: search, mode: 'insensitive' } },
    ];
  }

  const orderBy: Prisma.ActivityOrderByWithRelationInput = statusQuery.toLowerCase() === 'upcoming'
    ? { date: 'asc' }
    : { date: 'desc' };

  const pageParam = searchParams.get('page');
  const limitParam = searchParams.get('limit');

  const page = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : 1;
  const limit = limitParam ? Math.max(1, parseInt(limitParam, 10) || 5) : 5;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    db.activity.count({ where }),
    db.activity.findMany({
      where, orderBy, skip, take: limit,
      select: {
        id: true, slug: true, title: true, description: true, posterImage: true,
        date: true, time: true, venue: true, coverImage: true, category: true,
      },
    }),
  ]);
  const activities = rows.map(row => ({ ...row, date: row.date.toISOString() }));
  return {
    activities,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}
