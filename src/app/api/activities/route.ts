// src/app/api/activities/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const statusQuery = searchParams.get('status') || 'all';
    const category = searchParams.get('category');
    const search = searchParams.get('search')?.trim();

    const where: any = {};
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

    const orderBy: any = statusQuery.toLowerCase() === 'upcoming' 
      ? { date: 'asc' } 
      : { date: 'desc' };

    const pageParam = searchParams.get('page');
    const limitParam = searchParams.get('limit');

    const total = await db.activity.count({ where });
    const page = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : 1;
    const limit = limitParam ? Math.max(1, parseInt(limitParam, 10) || 5) : 5;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const skip = (page - 1) * limit;

    const activities = await db.activity.findMany({
      where,
      orderBy,
      skip,
      take: limit,
    });

    const response = NextResponse.json({ 
      success: true, 
      activities,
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
    console.error('Fetch public activities error:', error);
    return NextResponse.json({ error: 'Failed to retrieve activities' }, { status: 500 });
  }
}
