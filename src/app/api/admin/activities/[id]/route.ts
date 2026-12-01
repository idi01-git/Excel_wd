// src/app/api/admin/activities/[id]/route.ts
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { revalidatePublicContent } from '@/lib/public-cache';
import { requirePermission } from '@/lib/api-auth';
import { recordAuditEvent } from '@/lib/audit';
import { deleteImageByUrl } from '@/lib/cloudinary';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { error } = await requirePermission('VIEW_ADMIN_EVENTS');
    if (error) return error;

    const { id } = await params;
    const activity = await db.activity.findUnique({
      where: { id },
    });

    if (!activity) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, activity });
  } catch (error: any) {
    console.error('Fetch activity error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch activity' },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, error } = await requirePermission('MANAGE_EVENTS');
    if (error || !session) return error;

    const { id } = await params;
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

    const activity = await db.activity.findUnique({
      where: { id },
    });

    if (!activity) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }

    let finalSlug = activity.slug;
    if (typeof customSlug === 'string' && customSlug.trim()) {
      const cleaned = customSlug
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]+/g, '-')
        .replace(/(^-|-$)/g, '');
      if (cleaned !== activity.slug) {
        const clash = await db.activity.findUnique({ where: { slug: cleaned } });
        if (clash) {
          return NextResponse.json({ error: 'Slug is already in use.' }, { status: 409 });
        }
        finalSlug = cleaned;
      }
    }

    // Clean up replaced images from Cloudinary
    if (posterImage !== activity.posterImage && activity.posterImage) {
      await deleteImageByUrl(activity.posterImage);
    }
    if (coverImage !== activity.coverImage && activity.coverImage && activity.coverImage !== activity.posterImage) {
      await deleteImageByUrl(activity.coverImage);
    }

    const parsedCount = parseInt(participantCount, 10);

    const updated = await db.activity.update({
      where: { id },
      data: {
        title: title.trim(),
        slug: finalSlug,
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
        galleryImages: Array.isArray(galleryImages) ? galleryImages : activity.galleryImages,
      },
    });

    await recordAuditEvent({
      actorId: session.user.id,
      action: 'ACTIVITY_UPDATE',
      entityType: 'ACTIVITY',
      entityId: id,
      metadata: { title: updated.title, slug: updated.slug },
      request: req,
    });

    revalidatePublicContent('activities', updated.slug);
    return NextResponse.json({ success: true, activity: updated });
  } catch (error: any) {
    console.error('Update activity error:', error);
    return NextResponse.json(
      { error: 'Failed to update activity' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, error } = await requirePermission('MANAGE_EVENTS');
    if (error || !session) return error;

    const { id } = await params;

    const activity = await db.activity.findUnique({
      where: { id },
    });

    if (!activity) {
      return NextResponse.json({ error: 'Activity not found' }, { status: 404 });
    }

    await db.activity.delete({ where: { id } });

    // Clean up images in Cloudinary
    if (activity.posterImage) {
      deleteImageByUrl(activity.posterImage).catch(() => {});
    }
    if (activity.coverImage && activity.coverImage !== activity.posterImage) {
      deleteImageByUrl(activity.coverImage).catch(() => {});
    }

    await recordAuditEvent({
      actorId: session.user.id,
      action: 'ACTIVITY_DELETE',
      entityType: 'ACTIVITY',
      entityId: id,
      metadata: { title: activity.title, slug: activity.slug },
      request: req,
    });

    revalidatePublicContent('activities', activity.slug);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Delete activity error:', error);
    return NextResponse.json(
      { error: 'Failed to delete activity' },
      { status: 500 }
    );
  }
}
