import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/api-auth';
import { recordAuditEvent } from '@/lib/audit';
import { sortAlumni } from '@/lib/alumni-sort';
import { pickAlumniProfileBackfill, resolveDirectoryPhoto } from '@/lib/alumni-sync';

function cleanUserId(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

async function validateUserLink(userId: string | null) {
  if (!userId) return null;
  const [user, linkedProfile] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { id: true } }),
    db.alumniProfile.findUnique({ where: { userId }, select: { id: true } }),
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

export async function GET() {
  try {
    const { error } = await requirePermission('MANAGE_ALUMNI');
    if (error) return error;

    const alumni = await db.alumniProfile.findMany({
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
            branch: true,
            batch: true,
            bio: true,
            socialLinks: true,
            memberTitle: true,
          },
        },
      },
      orderBy: [{ batch: 'desc' }, { name: 'asc' }],
    });

    const enrichedAlumni = sortAlumni(alumni).map((alum) => ({
      ...alum,
      effectivePhoto: resolveDirectoryPhoto(
        alum.photo,
        alum.user?.directoryPhoto,
        alum.user?.profilePhoto
      ),
    }));

    return NextResponse.json({ success: true, alumni: enrichedAlumni });
  } catch (error: unknown) {
    console.error('Admin fetch alumni error:', error);
    return NextResponse.json({ error: 'Failed to retrieve alumni directory' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { session, error } = await requirePermission('MANAGE_ALUMNI');
    if (error || !session) return error;
    const body = await req.json();
    const { name, photo, batch, branch, currentPosition, excelsiorPosition, message, instagram, linkedin, email, phone } = body;
    const userId = cleanUserId(body.userId);

    const cleanName = cleanString(name);
    const cleanBatch = cleanString(batch);
    const cleanBranch = cleanString(branch);

    if (!cleanName || !cleanBatch || !cleanBranch) {
      return NextResponse.json({ error: 'Name, Batch, and Branch are required fields.' }, { status: 400 });
    }
    const linkError = await validateUserLink(userId);
    if (linkError) return NextResponse.json({ error: linkError }, { status: 409 });

    let linkedUserRecord: {
      email: string;
      bio: string | null;
      branch: string | null;
      batch: string | null;
      profilePhoto: string | null;
      directoryPhoto: string | null;
      socialLinks: unknown;
      memberTitle: string | null;
    } | null = null;

    if (userId) {
      linkedUserRecord = await db.user.findUnique({
        where: { id: userId },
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
    }

    const backfill = linkedUserRecord
      ? pickAlumniProfileBackfill(linkedUserRecord, {
          photo: cleanString(photo),
          email: cleanString(email),
          linkedin: cleanString(linkedin),
          instagram: cleanString(instagram),
          message: cleanString(message),
          excelsiorPosition: cleanString(excelsiorPosition),
          branch: cleanBranch,
          batch: cleanBatch,
        })
      : {};

    const created = await db.alumniProfile.create({
      data: {
        name: cleanName,
        photo: cleanString(photo) ?? backfill.photo ?? null,
        batch: cleanBatch,
        branch: cleanBranch,
        currentPosition: cleanString(currentPosition),
        excelsiorPosition: cleanString(excelsiorPosition) ?? backfill.excelsiorPosition ?? null,
        message: cleanString(message) ?? backfill.message ?? null,
        instagram: cleanString(instagram) ?? backfill.instagram ?? null,
        linkedin: cleanString(linkedin) ?? backfill.linkedin ?? null,
        email: cleanString(email) ?? backfill.email ?? null,
        phone: cleanString(phone),
        userId,
        showSocialsToTeam: typeof body.showSocialsToTeam === 'boolean' ? body.showSocialsToTeam : true,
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
    await recordAuditEvent({ actorId: session.user.id, action: 'ALUMNI_CREATE', entityType: 'ALUMNI_PROFILE', entityId: created.id, metadata: { name, batch, branch, userId }, request: req });
    return NextResponse.json({ success: true, alumnus: created });
  } catch (error: unknown) {
    console.error('Create alumni error:', error);
    return NextResponse.json({ error: 'Failed to create alumni profile' }, { status: 500 });
  }
}