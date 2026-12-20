import type { AlumniProfile, User } from '@prisma/client';
import { readDatabase } from './db-read';
import { db } from '@/lib/db';
import { getServerSession } from 'next-auth';
import { authOptions, readSessionUser } from '@/lib/auth';
import { isStaff } from '@/lib/rbac';
import { sortAlumni } from '@/lib/alumni-sort';
import { cleanNullableString, resolveDirectoryPhoto } from '@/lib/alumni-sync';

async function readViewerAccess() {
  let isCoreCommittee = false; // Coordinator, Tech Lead, PR Head, Operations Head, Treasurer
  let isClubTeam = false;      // Core Committee + Club Members

  try {
    const session = await getServerSession(authOptions);
    if (session?.user?.id) {
      const dbUser = await readSessionUser(session.user.id);
      if (dbUser) {
        isCoreCommittee = isStaff(dbUser.role) || dbUser.memberSection === 'CORE' || dbUser.memberSection === 'COORDINATORS';
        isClubTeam = isCoreCommittee || dbUser.role === 'MEMBER' || dbUser.role === 'ALUMNI' || dbUser.memberSection !== null || dbUser.isVerified || dbUser.verificationStatus === 'VERIFIED';
      }
    }
  } catch (authError) {
    console.warn('Auth check failed, defaulting to restricted view:', authError);
  }

  return { isCoreCommittee, isClubTeam };
}

export function readAlumniDirectory() {
  return readDatabase('alumni', () => queryList());
}

async function queryList() {
  const [{ isCoreCommittee, isClubTeam }, alumni] = await Promise.all([
    readViewerAccess(),
    db.$queryRaw<(AlumniProfile & {
      user: Pick<User, 'id' | 'username' | 'role' | 'profilePhoto' | 'directoryPhoto'> | null;
    })[]>`
      SELECT a.id, a."userId", a.name, a.photo, a.batch, a.branch, a."currentPosition",
        a."excelsiorPosition", a.message, a.instagram, a.linkedin, a.email, a.phone,
        a."showSocialsToTeam", a."createdAt", a."updatedAt",
        CASE WHEN u.id IS NOT NULL THEN json_build_object(
          'id',u.id,'username',u.username,'role',u.role,'profilePhoto',u."profilePhoto",
          'directoryPhoto',u."directoryPhoto") END AS "user"
      FROM "AlumniProfile" a LEFT JOIN "User" u ON a."userId"=u.id
      ORDER BY a.batch DESC, a.name ASC
    `,
  ]);

  const sanitizedAlumni = alumni.map((alum) => {
    const { email, phone, instagram, linkedin, showSocialsToTeam, user, ...publicData } = alum;

    // 1. Email & Phone: strictly Coordinator and Core Committee only
    const safeEmail = isCoreCommittee ? cleanNullableString(email) : null;
    const safePhone = isCoreCommittee ? cleanNullableString(phone) : null;

    // 2. Instagram & LinkedIn: visible to Core Committee, or Club Team IF showSocialsToTeam is true
    const canSeeSocials = isCoreCommittee || (isClubTeam && showSocialsToTeam);
    const safeInstagram = canSeeSocials ? cleanNullableString(instagram) : null;
    const safeLinkedin = canSeeSocials ? cleanNullableString(linkedin) : null;

    const resolvedPhoto = resolveDirectoryPhoto(
      publicData.photo,
      user?.directoryPhoto,
      user?.profilePhoto
    );

    return {
      ...publicData,
      user: user ? { id: user.id, username: user.username, role: user.role } : null,
      photo: resolvedPhoto,
      currentPosition: cleanNullableString(publicData.currentPosition),
      excelsiorPosition: cleanNullableString(publicData.excelsiorPosition),
      message: cleanNullableString(publicData.message),
      email: safeEmail,
      phone: safePhone,
      instagram: safeInstagram,
      linkedin: safeLinkedin,
      showSocialsToTeam,
      isContactRestricted: !isCoreCommittee && (Boolean(email) || Boolean(phone)),
      isSocialRestricted: !canSeeSocials && (Boolean(instagram) || Boolean(linkedin)),
    };
  });
  return sortAlumni(sanitizedAlumni);
}
