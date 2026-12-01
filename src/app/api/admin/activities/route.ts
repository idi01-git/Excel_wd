// src/app/api/admin/activities/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { revalidatePublicContent } from '@/lib/public-cache';
import { requirePermission } from '@/lib/api-auth';
import { recordAuditEvent } from '@/lib/audit';

export async function GET() {
  try {
    const { error } = await requirePermission('VIEW_ADMIN_EVENTS');
    if (error) return error;

    const activities = await db.activity.findMany({
      orderBy: { date: 'desc' },
    });

    return NextResponse.json({ success: true, activities });
  } catch (error: unknown) {
    console.error('List activities error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve activities' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const { session, error } = await requirePermission('MANAGE_EVENTS');
    if (error || !session) return error;

    const {
      title,
      description,
      posterImage,
      coverImage,
      date,
      time,
      venue,
      category,
      participantCount,
      photosDriveUrl,
      attendanceUrl,
      momUrl,
      galleryImages,
      slug: customSlug,
    } = await req.json();

    if (!title || !description || !date || !venue) {
      return NextResponse.json(
        { error: 'Missing required parameters (title, description, date, venue)' },
        { status: 400 }
      );
    }

    // Slug generation
    let slug: string;
    if (typeof customSlug === 'string' && customSlug.trim()) {
      slug = customSlug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/(^-|-$)/g, '');
    } else {
      const base = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
        .slice(0, 50);
      slug = `${base || 'activity'}-${Date.now().toString().slice(-4)}`;
    }

    // Check collision
    if (await db.activity.findUnique({ where: { slug } })) {
      slug = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
    }

    const parsedCount = parseInt(participantCount, 10);

    const activity = await db.activity.create({
      data: {
        title: title.trim(),
        slug,
        description: description.trim(),
        category: category?.trim() || 'Session',
        posterImage: posterImage || null,
        coverImage: coverImage || null,
        date: new Date(date),
        time: time?.trim() || null,
        venue: venue.trim(),
        participantCount: !isNaN(parsedCount) && parsedCount >= 0 ? parsedCount : 0,
        photosDriveUrl: photosDriveUrl?.trim() || null,
        attendanceUrl: attendanceUrl?.trim() || null,
        momUrl: momUrl?.trim() || null,
        galleryImages: Array.isArray(galleryImages) ? galleryImages : [],
      },
    });

    await recordAuditEvent({
      actorId: session.user.id,
      action: 'ACTIVITY_CREATE',
      entityType: 'ACTIVITY',
      entityId: activity.id,
      metadata: { title: activity.title, slug: activity.slug },
      request: req,
    });

    revalidatePublicContent('activities', activity.slug);
    return NextResponse.json({ success: true, activity });
  } catch (error: unknown) {
    console.error('Create activity error:', error);
    return NextResponse.json(
      { error: 'Failed to create activity' },
      { status: 500 }
    );
  }
}
