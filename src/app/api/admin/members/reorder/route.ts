import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requirePermission } from '@/lib/api-auth';

export async function POST(req: Request) {
  try {
    const { session, error } = await requirePermission('MANAGE_MEMBERS');
    if (error || !session) return error;

    const body = await req.json();
    const { memberIds } = body as { memberIds: string[] };

    if (!Array.isArray(memberIds) || memberIds.length === 0 || memberIds.some(id => typeof id !== 'string' || !id.trim())) {
      return NextResponse.json({ error: 'Expected non-empty memberIds array' }, { status: 400 });
    }

    // One parameterized statement for the whole section, including large lists.
    await db.$executeRaw`
      UPDATE "User" AS u SET "displayOrder" = ordering.position
      FROM (
        SELECT value AS id, (MAX(ordinality - 1) * 10)::int AS position
        FROM jsonb_array_elements_text(${JSON.stringify(memberIds)}::jsonb) WITH ORDINALITY
        GROUP BY value
      ) AS ordering WHERE u.id = ordering.id
    `;
    revalidatePath('/community/members');
    return NextResponse.json({ success: true, message: 'Members display order updated' });
  } catch (error: unknown) {
    console.error('Reorder members error:', error);
    return NextResponse.json({ error: 'Failed to update members display order' }, { status: 500 });
  }
}
