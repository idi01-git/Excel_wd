// src/app/api/admin/roles/[id]/route.ts
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { Prisma, Role, VerificationStatus, MemberSection } from '@prisma/client';
import { requirePermission } from '@/lib/api-auth';
import { recordAuditEvent } from '@/lib/audit';
import { formatRole } from '@/lib/rbac';
import { sendRoleUpdatedEmail } from '@/lib/mail';
import { deleteImageByUrl } from '@/lib/cloudinary';
import {
  cleanNullableString,
  pickAlumniProfileBackfill,
  resolveDirectoryPhoto,
} from '@/lib/alumni-sync';

const LEADERSHIP_ROLES: Role[] = [
  Role.TECH_LEAD,
  Role.CONTENT_LEAD,
  Role.PR_HEAD,
  Role.OPERATIONS_HEAD,
  Role.TREASURER,
];

function formatAlumniTitle(branch?: string | null, batch?: string | null): string {
  const cleanBranch = (branch || '').trim();
  const cleanBatch = (batch || '').trim();
  let yearSuffix = '';
  if (cleanBatch) {
    const match = cleanBatch.match(/(\d{2,4})$/);
    yearSuffix = match ? ` ${match[1].slice(-2)}'` : ` ${cleanBatch}`;
  }
  return cleanBranch ? `${cleanBranch}${yearSuffix} Alumnus` : 'Alumnus';
}

function cleanOptionalString(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const str = String(value).trim();
  return str === '' ? null : str;
}

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { session, error } = await requirePermission('MANAGE_ROLES');
    if (error || !session) return error;

    const { id } = await params;
    const {
      role,
      verificationStatus,
      memberSection,
      memberTitle,
      branch,
      batch,
      rollNumber,
      directoryPhoto,
      rejectionReason,
      sendEmail = true,
    } = await req.json();

    const targetUser = await db.user.findUnique({
      where: { id },
      include: { alumniProfile: true },
    });

    if (!targetUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const isRejected = verificationStatus === VerificationStatus.REJECTED;
    const requestedRole = isRejected
      ? Role.VISITOR
      : role && Object.values(Role).includes(role as Role)
        ? (role as Role)
        : targetUser.role;

    // Only an existing Coordinator can modify another Coordinator or assign the Coordinator role
    if (
      session.user.role !== Role.COORDINATOR &&
      (targetUser.role === Role.COORDINATOR || requestedRole === Role.COORDINATOR)
    ) {
      return NextResponse.json(
        { error: 'Only a Coordinator can assign or modify the Coordinator role.' },
        { status: 403 }
      );
    }

    // Last Coordinator Demotion Guard. Rejection also demotes to VISITOR.
    if (targetUser.role === Role.COORDINATOR && requestedRole !== Role.COORDINATOR) {
      const coordinatorCount = await db.user.count({
        where: { role: Role.COORDINATOR },
      });

      if (coordinatorCount <= 1) {
        return NextResponse.json(
          {
            error:
              'Cannot demote the last remaining Coordinator. Promote another user to Coordinator first.',
          },
          { status: 400 }
        );
      }
    }

    const roleChanged = requestedRole !== targetUser.role;
    const nextBranch = cleanOptionalString(branch);
    const nextBatch = cleanOptionalString(batch);
    const rawRoll = cleanOptionalString(rollNumber);
    const nextRollNumber = rawRoll === undefined ? undefined : rawRoll ? rawRoll.toUpperCase() : null;
    const nextDirectoryPhoto = cleanOptionalString(directoryPhoto);

    // Auto-fill missing User fields from existing AlumniProfile when not explicitly edited
    const linkedAlum = targetUser.alumniProfile;
    const effectiveBranch =
      nextBranch !== undefined
        ? nextBranch
        : targetUser.branch || cleanNullableString(linkedAlum?.branch);
    const effectiveBatch =
      nextBatch !== undefined
        ? nextBatch
        : targetUser.batch || cleanNullableString(linkedAlum?.batch);
    const effectiveRoll = nextRollNumber !== undefined ? nextRollNumber : targetUser.rollNumber;

    const updateData: Prisma.UserUpdateInput = {};

    if (role && Object.values(Role).includes(role as Role)) {
      updateData.role = requestedRole;
    }

    if (nextBranch !== undefined) {
      updateData.branch = nextBranch;
    } else if (!targetUser.branch && cleanNullableString(linkedAlum?.branch)) {
      updateData.branch = cleanNullableString(linkedAlum?.branch);
    }

    if (nextBatch !== undefined) {
      updateData.batch = nextBatch;
    } else if (!targetUser.batch && cleanNullableString(linkedAlum?.batch)) {
      updateData.batch = cleanNullableString(linkedAlum?.batch);
    }

    if (nextRollNumber !== undefined) updateData.rollNumber = nextRollNumber;

    if (!targetUser.bio && cleanNullableString(linkedAlum?.message)) {
      updateData.bio = cleanNullableString(linkedAlum?.message);
    }

    if (nextDirectoryPhoto !== undefined) {
      if (
        targetUser.directoryPhoto &&
        nextDirectoryPhoto !== targetUser.directoryPhoto &&
        targetUser.directoryPhoto !== targetUser.profilePhoto &&
        targetUser.directoryPhoto !== linkedAlum?.photo
      ) {
        await deleteImageByUrl(targetUser.directoryPhoto);
      }
      updateData.directoryPhoto = nextDirectoryPhoto;
    } else if (!targetUser.directoryPhoto && cleanNullableString(linkedAlum?.photo)) {
      updateData.directoryPhoto = cleanNullableString(linkedAlum?.photo);
    }

    // Resolve verificationStatus identically to registration / approval semantics
    let nextVerificationStatus: VerificationStatus = targetUser.verificationStatus;
    if (
      verificationStatus &&
      Object.values(VerificationStatus).includes(verificationStatus as VerificationStatus)
    ) {
      nextVerificationStatus = verificationStatus as VerificationStatus;
    } else if (roleChanged) {
      // Admin-initiated role transitions verify the account just like self-registration does
      nextVerificationStatus = VerificationStatus.VERIFIED;
    }

    if (nextVerificationStatus !== targetUser.verificationStatus || roleChanged) {
      updateData.verificationStatus = nextVerificationStatus;
      updateData.isVerified = nextVerificationStatus === VerificationStatus.VERIFIED;
    }

    if (isRejected) {
      updateData.role = Role.VISITOR;
      updateData.memberSection = null;
      updateData.memberTitle = null;
    } else {
      // Resolve memberSection & memberTitle cleanly so converted users match fresh registration behavior
      if (memberSection !== undefined) {
        updateData.memberSection =
          memberSection && Object.values(MemberSection).includes(memberSection as MemberSection)
            ? (memberSection as MemberSection)
            : null;
      } else if (roleChanged) {
        if (requestedRole === Role.ALUMNI || requestedRole === Role.VISITOR) {
          updateData.memberSection = null;
        } else if (requestedRole === Role.COORDINATOR) {
          updateData.memberSection = targetUser.memberSection || MemberSection.COORDINATORS;
        } else if (LEADERSHIP_ROLES.includes(requestedRole)) {
          updateData.memberSection = targetUser.memberSection || MemberSection.CORE;
        }
      }

      if (memberTitle !== undefined) {
        updateData.memberTitle = memberTitle ? String(memberTitle).trim() : null;
      } else if (roleChanged) {
        if (requestedRole === Role.ALUMNI) {
          updateData.memberTitle = formatAlumniTitle(effectiveBranch, effectiveBatch);
        } else if (requestedRole === Role.VISITOR) {
          updateData.memberTitle = null;
        } else if (targetUser.memberTitle?.endsWith('Alumnus')) {
          updateData.memberTitle = null;
        }
      }
    }

    const updatedUser = await db.user.update({
      where: { id },
      data: updateData,
      omit: { passwordHash: true },
    });

    // If Alumni (by graduation or admin role fix), link matching profile or provision one automatically
    if (updatedUser.role === Role.ALUMNI && !isRejected) {
      const existingByUser = await db.alumniProfile.findUnique({
        where: { userId: id },
      });

      const resolvedBranch = updatedUser.branch || 'CSE';
      const resolvedBatch = updatedUser.batch || String(new Date().getFullYear());
      const resolvedPosition =
        updatedUser.memberTitle ||
        (targetUser.role !== Role.VISITOR && targetUser.role !== Role.ALUMNI
          ? formatRole(targetUser.role)
          : 'Alumnus');
      const resolvedPhoto = resolveDirectoryPhoto(
        nextDirectoryPhoto !== undefined ? nextDirectoryPhoto : null,
        updatedUser.directoryPhoto,
        updatedUser.profilePhoto
      );

      if (existingByUser) {
        const backfill = pickAlumniProfileBackfill(updatedUser, existingByUser, resolvedPosition);
        const explicitSync: Record<string, unknown> = {
          ...(nextBranch !== undefined ? { branch: resolvedBranch } : {}),
          ...(nextBatch !== undefined ? { batch: resolvedBatch } : {}),
          ...(memberTitle !== undefined && updatedUser.memberTitle
            ? { excelsiorPosition: updatedUser.memberTitle }
            : {}),
          ...(nextDirectoryPhoto !== undefined ? { photo: resolvedPhoto } : {}),
        };
        const mergedUpdate = { ...backfill, ...explicitSync };
        if (Object.keys(mergedUpdate).length > 0) {
          await db.alumniProfile.update({
            where: { id: existingByUser.id },
            data: mergedUpdate,
          });
        }
      } else {
        const unlinkedMatch = await db.alumniProfile.findFirst({
          where: {
            userId: null,
            OR: [
              { email: { equals: updatedUser.email, mode: 'insensitive' } },
              { name: { equals: updatedUser.name, mode: 'insensitive' } },
            ],
          },
        });

        if (unlinkedMatch) {
          const backfill = pickAlumniProfileBackfill(updatedUser, unlinkedMatch, resolvedPosition);
          await db.alumniProfile.update({
            where: { id: unlinkedMatch.id },
            data: {
              userId: id,
              ...backfill,
              ...(nextDirectoryPhoto !== undefined ? { photo: resolvedPhoto } : {}),
            },
          });

          // Also backfill empty User fields from the newly linked AlumniProfile
          const userBackfill: Prisma.UserUpdateInput = {};
          if (!updatedUser.branch && cleanNullableString(unlinkedMatch.branch)) {
            userBackfill.branch = cleanNullableString(unlinkedMatch.branch);
          }
          if (!updatedUser.batch && cleanNullableString(unlinkedMatch.batch)) {
            userBackfill.batch = cleanNullableString(unlinkedMatch.batch);
          }
          if (!updatedUser.bio && cleanNullableString(unlinkedMatch.message)) {
            userBackfill.bio = cleanNullableString(unlinkedMatch.message);
          }
          if (!updatedUser.directoryPhoto && cleanNullableString(unlinkedMatch.photo)) {
            userBackfill.directoryPhoto = cleanNullableString(unlinkedMatch.photo);
          }
          if (Object.keys(userBackfill).length > 0) {
            await db.user.update({ where: { id }, data: userBackfill });
          }
        } else {
          const initialFields = pickAlumniProfileBackfill(updatedUser, null, resolvedPosition);
          await db.alumniProfile.create({
            data: {
              userId: id,
              name: updatedUser.name,
              branch: resolvedBranch,
              batch: resolvedBatch,
              photo: resolvedPhoto,
              excelsiorPosition: resolvedPosition,
              currentPosition: null,
              message: initialFields.message || null,
              email: initialFields.email || updatedUser.email,
              linkedin: initialFields.linkedin || null,
              instagram: initialFields.instagram || null,
            },
          });
        }
      }
    }

    // Track missing fields so admin UI and notification email can surface optional pending details cleanly
    const missingFields: string[] = [];
    if (updatedUser.role === Role.VISITOR && !effectiveRoll && (effectiveBranch || effectiveBatch)) {
      missingFields.push('University Roll Number');
    } else if (updatedUser.role === Role.ALUMNI) {
      if (!effectiveBranch) missingFields.push('Branch / Degree');
      if (!effectiveBatch) missingFields.push('Batch / Graduation Year');
    } else if (updatedUser.role !== Role.VISITOR) {
      if (!effectiveBranch) missingFields.push('Branch');
      if (!effectiveBatch) missingFields.push('Batch');
    }

    // In-App Notifications
    const { createNotification } = await import('@/lib/notifications');
    const newRoleLabel = formatRole(updatedUser.role, updatedUser);
    const oldRoleLabel = formatRole(targetUser.role, targetUser);

    if (verificationStatus === VerificationStatus.VERIFIED) {
      await createNotification(
        id,
        'ACCOUNT_VERIFIED',
        session.user.id,
        'USER',
        id,
        `Congratulations! Your Excelsior profile has been verified as ${newRoleLabel}.`
      );
    } else if (isRejected) {
      await createNotification(
        id,
        'ACCOUNT_REJECTED',
        session.user.id,
        'USER',
        id,
        rejectionReason ||
          'Your membership verification request could not be matched with society records.'
      );
    } else if (roleChanged) {
      await createNotification(
        id,
        'ROLE_CHANGED',
        session.user.id,
        'USER',
        id,
        `Your Excelsior role has been updated to ${newRoleLabel}.`
      );
    }

    // Transactional Email (sent when role or verification status changes)
    const shouldSendEmail =
      sendEmail !== false &&
      (roleChanged ||
        verificationStatus === VerificationStatus.VERIFIED ||
        isRejected);

    if (shouldSendEmail && updatedUser.email) {
      await sendRoleUpdatedEmail({
        to: updatedUser.email,
        recipientName: updatedUser.name,
        username: updatedUser.username,
        roleLabel: newRoleLabel,
        previousRoleLabel: oldRoleLabel,
        verificationAction: isRejected
          ? 'REJECTED'
          : verificationStatus === VerificationStatus.VERIFIED
            ? 'VERIFIED'
            : 'UPDATED',
        memberTitle: updatedUser.memberTitle,
        missingFields,
        rejectionReason: rejectionReason || null,
      });
    }

    revalidatePath('/community/members');
    revalidatePath('/community/alumni');

    await recordAuditEvent({
      actorId: session.user.id,
      action: 'ROLE_UPDATE',
      entityType: 'USER',
      entityId: id,
      metadata: {
        previousRole: targetUser.role,
        newRole: updatedUser.role,
        previousStatus: targetUser.verificationStatus,
        newStatus: updatedUser.verificationStatus,
        missingFields,
      },
      request: req,
    });

    return NextResponse.json({ success: true, user: { id, role: updatedUser.role, verificationStatus: updatedUser.verificationStatus }, missingFields });
  } catch (error: unknown) {
    console.error('Update user role/status error:', error);
    return NextResponse.json(
      { error: 'Failed to update user role or status' },
      { status: 500 }
    );
  }
}
