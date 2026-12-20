// src/lib/notifications.ts
import { db } from './db';
import { NotificationType } from '@prisma/client';

export async function createNotification(
  recipientId: string,
  type: NotificationType,
  actorId: string | null,
  entityType: string,
  entityId: string,
  message?: string | null
) {
  try {
    // Self-notification prevention: don't notify a user about their own actions
    if (actorId && recipientId === actorId) {
      return null;
    }

    // Deduplication check: if a notification with these exact details exists, skip creation
    const existing = await db.notification.findFirst({
      where: {
        recipientId,
        type,
        actorId,
        entityType,
        entityId
      }
    });

    if (existing) {
      if (type === 'SUBMISSION_PENDING') {
        return await db.notification.update({
          where: { id: existing.id },
          data: {
            isRead: false,
            createdAt: new Date(),
            message: message || existing.message,
          },
        });
      }
      return existing;
    }

    // Create the new notification
    const notification = await db.notification.create({
      data: {
        recipientId,
        type,
        actorId,
        entityType,
        entityId,
        message
      }
    });

    return notification;
  } catch (error) {
    console.error('Error creating notification:', error);
    return null;
  }
}

// One lookup and at most two writes, independent of the number of recipients.
export async function notifyPublicationRecipients(
  recipients: string[], type: 'NEW_FOLLOWED_POST' | 'SUBMISSION_PENDING',
  actorId: string, entityId: string, message?: string
) {
  const ids = [...new Set(recipients)].filter(id => id !== actorId);
  if (!ids.length) return;
  const base = { type, actorId, entityId, entityType: 'PUBLICATION' };
  const existing = await db.notification.findMany({
    where: { ...base, recipientId: { in: ids } },
    select: { recipientId: true },
  });
  const seen = new Set(existing.map(row => row.recipientId));
  const missing = ids.filter(id => !seen.has(id));
  if (type === 'SUBMISSION_PENDING' && seen.size) {
    await db.notification.updateMany({
      where: { ...base, recipientId: { in: [...seen] } },
      data: { isRead: false, createdAt: new Date(), message },
    });
  }
  if (missing.length) {
    await db.notification.createMany({
      data: missing.map(recipientId => ({ ...base, recipientId, message })),
    });
  }
}
