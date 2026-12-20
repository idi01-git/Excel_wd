import { db } from './db';

export async function readNotifications(user: { id: string; username: string; name?: string | null }, searchParams: URLSearchParams) {
  const unreadOnly = searchParams.get('unreadOnly') === 'true';
  const limitParam = searchParams.get('limit');
  const pageParam = searchParams.get('page');

  const limit = limitParam ? Math.min(50, Math.max(1, parseInt(limitParam, 10))) : 30;
  const page = pageParam ? Math.max(1, parseInt(pageParam, 10)) : 1;
  const skip = (page - 1) * limit;

  const whereClause: any = {
    recipientId: user.id
  };

  if (unreadOnly) {
    whereClause.isRead = false;
  }

  const [totalCount, notifications] = await Promise.all([
    db.notification.count({ where: whereClause }),
    db.notification.findMany({
      where: whereClause,
      include: {
        actor: {
          select: {
            id: true,
            name: true,
            username: true,
            profilePhoto: true
          }
        }
      },
      orderBy: {
        createdAt: 'desc'
      },
      skip,
      take: limit
    })
  ]);

  const hasMore = skip + notifications.length < totalCount;

  // Resolve each distinct target once, while preserving the original page order.
  async function loadTargets<T extends { id: string }>(
    type: string, query: (ids: string[]) => Promise<T[]>
  ) {
    const ids = [...new Set(notifications.filter(n => n.entityType === type).map(n => n.entityId))];
    const targets = new Map<string, T>();
    if (!ids.length) return targets;
    try {
      for (const row of await query(ids)) targets.set(row.id, row);
    } catch (error) {
      console.error('Failed to resolve notification targets', type, error);
    }
    return targets;
  }

  const [books, requests, publications, comments, shelfItems, events, registrations] = await Promise.all([
    loadTargets('BOOK', ids => db.book.findMany({
      where: { id: { in: ids } },
      select: { id: true, title: true },
    })),
    loadTargets('ISSUE_REQUEST', ids => db.issueRequest.findMany({
      where: { id: { in: ids } },
      select: { id: true, book: { select: { title: true } } },
    })),
    loadTargets('PUBLICATION', ids => db.publication.findMany({
      where: { id: { in: ids } },
      select: { id: true, slug: true, title: true },
    })),
    loadTargets('COMMENT', ids => db.comment.findMany({
      where: { id: { in: ids } },
      select: { id: true, publication: { select: { slug: true, title: true } }, editorShelf: { select: { slug: true, title: true } } },
    })),
    loadTargets('EDITORS_SHELF', ids => db.editorShelfItem.findMany({
      where: { id: { in: ids } },
      select: { id: true, slug: true, title: true },
    })),
    loadTargets('EVENT', ids => db.event.findMany({
      where: { id: { in: ids } },
      select: { id: true, slug: true, title: true },
    })),
    loadTargets('EVENT_REGISTRATION', ids => db.eventRegistration.findMany({
      where: { id: { in: ids } },
      select: { id: true, event: { select: { slug: true, title: true } } },
    })),
  ]);

  const resolvedNotifications = notifications.map(n => {
    let targetUrl = '/';
    let entityName: string | undefined;
    let bookTitle: string | undefined;

    if (n.entityType === 'BOOK') {
      const book = books.get(n.entityId);
      if (book) {
        targetUrl = `/library`;
        bookTitle = book.title;
        entityName = book.title;
      }
    } else if (n.entityType === 'ISSUE_REQUEST') {
      const req = requests.get(n.entityId);
      if (req?.book) {
        targetUrl = `/library`;
        bookTitle = req.book.title;
        entityName = req.book.title;
      }
    } else if (n.entityType === 'PUBLICATION') {
      const pub = publications.get(n.entityId);
      if (pub) {
        if (n.type === 'SUBMISSION_PENDING') {
          targetUrl = `/moderator/pending/${pub.id}`;
        } else if (n.type === 'SUBMISSION_REJECTED') {
          targetUrl = `/workspace`;
        } else {
          targetUrl = `/publications/${pub.slug}`;
        }
        entityName = pub.title;
      } else if (n.type === 'SUBMISSION_PENDING') {
        targetUrl = `/moderator/pending`;
      }
    } else if (n.entityType === 'COMMENT') {
      const comment = comments.get(n.entityId);
      if (comment) {
        if (comment.publication) {
          targetUrl = `/publications/${comment.publication.slug}`;
          entityName = comment.publication.title;
        } else if (comment.editorShelf) {
          targetUrl = `/editors-shelf/${comment.editorShelf.slug}`;
          entityName = comment.editorShelf.title;
        }
      }
    } else if (n.entityType === 'EDITORS_SHELF') {
      const item = shelfItems.get(n.entityId);
      if (item) {
        targetUrl = `/editors-shelf/${item.slug}`;
        entityName = item.title;
      }
    } else if (n.entityType === 'EVENT') {
      const event = events.get(n.entityId);
      if (event) {
        targetUrl = `/events/${event.slug}`;
        entityName = event.title;
      }
    } else if (n.entityType === 'EVENT_REGISTRATION') {
      const reg = registrations.get(n.entityId);
      if (reg?.event) {
        targetUrl = `/events/${reg.event.slug}/ticket`;
        entityName = reg.event.title;
      }
    } else if (n.entityType === 'USER' || n.entityType === 'ACCOUNT') {
      if (n.type === 'ACCOUNT_VERIFICATION_REQUEST') {
        targetUrl = `/admin/roles`;
      } else {
        targetUrl = `/profile/${user.username}`;
        entityName = user.name ?? undefined;
      }
    }

    return { ...n, targetUrl, bookTitle, entityName };
  });

  return {
    success: true,
    notifications: resolvedNotifications,
    totalCount,
    hasMore
  };
}
