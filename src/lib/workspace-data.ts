import { db } from './db';
import { readDatabase } from './db-read';
import { hasPermission } from './rbac';
import type { Role } from '@prisma/client';

export function readWorkspace(userId: string) {
  return readDatabase('workspace', () => db.publication.findMany({
    where: { authorId: userId, alumniProfileId: null },
    select: {
      id: true, title: true, slug: true, category: true, status: true,
      updatedAt: true, rejectionNote: true,
    },
    orderBy: { updatedAt: 'desc' },
  }));
}

export async function readEditor(id: string, user: { id: string; role: Role }) {
  const publication = await readDatabase('editor', () => db.publication.findUnique({
    where: { id },
    include: { alumniProfile: { select: {
      id: true, name: true, batch: true, branch: true, photo: true,
    } } },
  }));
  if (!publication) return { success: false, status: 404, error: 'Publication not found' } as const;
  if (publication.authorId !== user.id && !hasPermission(user.role, 'MODERATE_PUBLICATIONS')) {
    return { success: false, status: 403, error: 'Unauthorized' } as const;
  }
  return { success: true, publication } as const;
}
