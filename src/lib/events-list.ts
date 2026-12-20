import { readDatabase } from './db-read';
import { db } from '@/lib/db';
import { EventStatus, type Prisma } from '@prisma/client';

export function readEvents(searchParams: URLSearchParams) {
  return readDatabase('events', () => queryList(searchParams));
}

async function queryList(searchParams: URLSearchParams) {
  const statusQuery = searchParams.get('status') || 'upcoming';

  let status: EventStatus = EventStatus.UPCOMING;
  let orderBy: Prisma.EventOrderByWithRelationInput = { date: 'asc' }; // Closest first for upcoming

  if (statusQuery.toLowerCase() === 'past') {
    status = EventStatus.PAST;
    orderBy = { date: 'desc' }; // Most recent first for past
  } else if (statusQuery.toLowerCase() === 'cancelled') {
    status = EventStatus.CANCELLED;
    orderBy = { date: 'desc' };
  }

  const pageParam = searchParams.get('page');
  const limitParam = searchParams.get('limit');

  const where = { status };

  const page = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : 1;
  const limit = limitParam ? Math.max(1, parseInt(limitParam, 10) || 5) : 5;
  const skip = (page - 1) * limit;

  const [total, rows] = await Promise.all([
    db.event.count({ where }),
    db.event.findMany({
      where, orderBy, skip, take: limit,
      select: {
        id: true, slug: true, title: true, description: true, posterImage: true,
        date: true, time: true, venue: true, isCompetition: true, status: true,
      },
    }),
  ]);
  const events = rows.map(row => ({ ...row, date: row.date.toISOString() }));
  return {
    events,
    pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
  };
}
