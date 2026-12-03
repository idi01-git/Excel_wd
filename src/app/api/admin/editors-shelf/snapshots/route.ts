import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/api-auth';
import { revalidatePublicContent } from '@/lib/public-cache';

const SETTING_KEY = 'home.shelfSnapshots';

export async function GET() {
  const { error } = await requirePermission('MANAGE_SHELF_LIBRARY');
  if (error) return error;

  const setting = await db.siteSetting.findUnique({ where: { key: SETTING_KEY } });
  const snapshots =
    setting?.value && typeof setting.value === 'object'
      ? (setting.value as { snapshots?: Record<string, string> }).snapshots || {}
      : {};

  return NextResponse.json({ success: true, snapshots });
}

export async function PUT(req: Request) {
  const { session, error } = await requirePermission('MANAGE_SHELF_LIBRARY');
  if (error || !session) return error;

  const body = await req.json();
  const snapshots = body?.snapshots;
  if (!snapshots || typeof snapshots !== 'object' || Array.isArray(snapshots)) {
    return NextResponse.json({ error: 'Invalid snapshots payload' }, { status: 400 });
  }

  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(snapshots)) {
    if (typeof k === 'string' && typeof v === 'string' && v.startsWith('http')) {
      clean[k] = v;
    }
  }

  await db.siteSetting.upsert({
    where: { key: SETTING_KEY },
    create: { key: SETTING_KEY, value: { snapshots: clean }, updatedBy: session.user.id },
    update: { value: { snapshots: clean }, updatedBy: session.user.id },
  });

  revalidatePublicContent('shelf');
  return NextResponse.json({ success: true, snapshots: clean });
}
