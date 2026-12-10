import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/api-auth';
import { recordAuditEvent } from '@/lib/audit';
import { deleteImageByUrl } from '@/lib/cloudinary';
import { pickAlumniProfileBackfill } from '@/lib/alumni-sync';

function cleanUserId(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

async function validateUserLink(userId: string | null, profileId: string) {
  if (!userId) return null;
  const [user, linkedProfile] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { id: true } }),
    db.alumniProfile.findFirst({ where: { userId, NOT: { id: profileId } }, select: { id: true } }),
  ]);
  if (!user) return 'The selected account no longer exists.';
  if (linkedProfile) return 'That account is already linked to another alumni profile.';
  return null;
}

function cleanString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  return str === '' || str === 'null' || str === 'undefined' ? null : str;
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, error } = await requirePermission('MANAGE_ALUMNI');
    if (error || !session) return error;
    const { id } = await params;
    const body = await req.json();
    const { name, photo, batch, branch, currentPosition, excelsiorPosition, message, instagram, linkedin, email, phone } = body;
    const userId = body.userId === undefined ? undefined : cleanUserId(body.userId);

    if (userId !== undefined) {
      const linkError = await validateUserLink(userId, id);
      if (linkError) return NextResponse.json({ error: linkError }, { status: 409 });
    }

    const existing = await db.alumniProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            profilePhoto: true,
            directoryPhoto: true,
          },
        },
      },
    });

    const newPhoto = photo !== undefined ? cleanString(photo) : undefined;

    if (
      newPhoto !== undefined &&
      newPhoto !== existing?.photo &&
      existing?.photo &&
      existing.photo !== existing.user?.profilePhoto &&
      existing.photo !== existing.user?.directoryPhoto
    ) {
      await deleteImageByUrl(existing.photo);
    }

    const effectiveUserId = userId !== undefined ? userId : existing?.userId || null;
    let backfill: Record<string, string> = {};
    if (effectiveUserId) {
      const targetUser = await db.user.findUnique({
        where: { id: effectiveUserId },
        select: {
          email: true,
          bio: true,
          branch: true,
          batch: true,
          profilePhoto: true,
          directoryPhoto: true,
          socialLinks: true,
          memberTitle: true,
        },
      });
      if (targetUser) {
        backfill = pickAlumniProfileBackfill(targetUser, {
          photo: newPhoto !== undefined ? newPhoto : existing?.photo,
          email: email !== undefined ? cleanString(email) : existing?.email,
          linkedin: linkedin !== undefined ? cleanString(linkedin) : existing?.linkedin,
          instagram: instagram !== undefined ? cleanString(instagram) : existing?.instagram,
          message: message !== undefined ? cleanString(message) : existing?.message,
          excelsiorPosition:
            excelsiorPosition !== undefined
              ? cleanString(excelsiorPosition)
              : existing?.excelsiorPosition,
          branch: branch !== undefined ? cleanString(branch) : existing?.branch,
          batch: batch !== undefined ? cleanString(batch) : existing?.batch,
        });
      }
    }

    const updated = await db.alumniProfile.update({
      where: { id },
      data: {
        name: name !== undefined ? (cleanString(name) || undefined) : undefined,
        photo: newPhoto !== undefined ? newPhoto : backfill.photo,
        batch: batch !== undefined ? (cleanString(batch) || undefined) : undefined,
        branch: branch !== undefined ? (cleanString(branch) || undefined) : undefined,
        currentPosition: currentPosition !== undefined ? cleanString(currentPosition) : undefined,
        excelsiorPosition:
          excelsiorPosition !== undefined
            ? cleanString(excelsiorPosition)
            : backfill.excelsiorPosition,
        message: message !== undefined ? cleanString(message) : backfill.message,
        instagram: instagram !== undefined ? cleanString(instagram) : backfill.instagram,
        linkedin: linkedin !== undefined ? cleanString(linkedin) : backfill.linkedin,
        email: email !== undefined ? cleanString(email) : backfill.email,
        phone: phone !== undefined ? cleanString(phone) : undefined,
        showSocialsToTeam: body.showSocialsToTeam !== undefined ? Boolean(body.showSocialsToTeam) : undefined,
        userId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            username: true,
            email: true,
            role: true,
            profilePhoto: true,
            directoryPhoto: true,
          },
        },
      },
    });

    revalidatePath('/community/alumni');
    await recordAuditEvent({ actorId: session.user.id, action: 'ALUMNI_UPDATE', entityType: 'ALUMNI_PROFILE', entityId: id, metadata: { name, batch, branch, userId }, request: req });
    return NextResponse.json({ success: true, alumnus: updated });
  } catch (error: unknown) {
    console.error('Update alumni error:', error);
    return NextResponse.json({ error: 'Failed to update alumni profile' }, { status: 500 });
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { session, error } = await requirePermission('MANAGE_ALUMNI');
    if (error || !session) return error;
    const { id } = await params;

    const existing = await db.alumniProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            profilePhoto: true,
            directoryPhoto: true,
          },
        },
      },
    });

    await db.alumniProfile.delete({ where: { id } });

    if (
      existing?.photo &&
      existing.photo !== existing.user?.profilePhoto &&
      existing.photo !== existing.user?.directoryPhoto
    ) {
      await deleteImageByUrl(existing.photo);
    }

    revalidatePath('/community/alumni');
    await recordAuditEvent({ actorId: session.user.id, action: 'ALUMNI_DELETE', entityType: 'ALUMNI_PROFILE', entityId: id, request: req });
    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('Delete alumni error:', error);
    return NextResponse.json({ error: 'Failed to delete alumni profile' }, { status: 500 });
  }
}