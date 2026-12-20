import { readDatabase } from './db-read';
import { Role } from '@prisma/client';
import { db } from '@/lib/db';

const OFFICIAL_MEMBER_ROLES = [
  Role.COORDINATOR, Role.TECH_LEAD, Role.CONTENT_LEAD, Role.PR_HEAD,
  Role.OPERATIONS_HEAD, Role.TREASURER, Role.MEMBER,
];

export function readMembers(search = '') {
  return readDatabase('members', () => queryList(search));
}

async function queryList(search: string) {
  const rows = await db.user.findMany({
    where: {
      OR: [{ role: { in: OFFICIAL_MEMBER_ROLES } }, { memberSection: { not: null } }],
      ...(search ? {
        AND: [{ OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { username: { contains: search, mode: 'insensitive' } },
        ] }],
      } : {}),
    },
    select: {
      id: true, displayOrder: true, name: true, username: true, profilePhoto: true,
      bio: true, role: true, memberSection: true, memberTitle: true, branch: true,
      batch: true, directoryPhoto: true, showSocialLinks: true, socialLinks: true,
      alumniProfile: { select: { id: true, batch: true } },
    },
    orderBy: [{ displayOrder: 'asc' }, { memberSection: 'asc' }, { name: 'asc' }],
  });

  return rows.map(({ showSocialLinks, socialLinks, ...member }) => ({
    ...member, socialLinks: showSocialLinks ? socialLinks : null,
  }));
}
