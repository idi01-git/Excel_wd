import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/api-auth';
import { recordAuditEvent } from '@/lib/audit';
import { sortAlumni } from '@/lib/alumni-sort';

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
      include: { user: { select: { id: true, name: true, username: true, role: true } } },
      orderBy: [{ batch: 'desc' }, { name: 'asc' }],
    });
    return NextResponse.json({ success: true, alumni: sortAlumni(alumni) });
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

    const created = await db.alumniProfile.create({
      data: {
        name: cleanName,
        photo: cleanString(photo),
        batch: cleanBatch,
        branch: cleanBranch,
        currentPosition: cleanString(currentPosition),
        excelsiorPosition: cleanString(excelsiorPosition),
        message: cleanString(message),
        instagram: cleanString(instagram),
        linkedin: cleanString(linkedin),
        email: cleanString(email),
        phone: cleanString(phone),
        userId,
        showSocialsToTeam: typeof body.showSocialsToTeam === 'boolean' ? body.showSocialsToTeam : true,
      },
      include: { user: { select: { id: true, name: true, username: true, role: true } } },
    });

    await recordAuditEvent({ actorId: session.user.id, action: 'ALUMNI_CREATE', entityType: 'ALUMNI_PROFILE', entityId: created.id, metadata: { name, batch, branch, userId }, request: req });
    return NextResponse.json({ success: true, alumnus: created });
  } catch (error: unknown) {
    console.error('Create alumni error:', error);
    return NextResponse.json({ error: 'Failed to create alumni profile' }, { status: 500 });
  }
}