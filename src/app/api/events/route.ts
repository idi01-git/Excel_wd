// src/app/api/events/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { EventStatus } from '@prisma/client';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const statusQuery = searchParams.get('status') || 'upcoming';

    let status: EventStatus = EventStatus.UPCOMING;
    let orderBy: any = { date: 'asc' }; // Closest first for upcoming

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
    const total = await db.event.count({ where });

    const page = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : 1;
    const limit = limitParam ? Math.max(1, parseInt(limitParam, 10) || 5) : 5;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const skip = (page - 1) * limit;

    const events = await db.event.findMany({
      where,
      include: {
        _count: {
          select: {
            registrations: {
              where: {
                NOT: {
                  paymentStatus: { in: ['CANCELLED_REFUND_PENDING', 'CANCELLED', 'REFUNDED'] }
                }
              }
            }
          }
        },
      },
      orderBy,
      skip,
      take: limit,
    });

    const response = NextResponse.json({ 
      success: true, 
      events,
      pagination: {
        page,
        limit,
        total,
        totalPages,
      }
    });
    response.headers.set(
      'Cache-Control',
      'public, max-age=60, s-maxage=86400, stale-while-revalidate=3600'
    );
    return response;
  } catch (error: any) {
    console.error('Fetch public events error:', error);
    return NextResponse.json({ error: 'Failed to retrieve events' }, { status: 500 });
  }
}
