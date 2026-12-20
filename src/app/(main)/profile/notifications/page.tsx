import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import AccountClient from './AccountClient';
import { readNotifications } from '@/lib/notification-list';

export default async function Page() {
  const user = (await getServerSession(authOptions))?.user;
  if (!user?.id) return <AccountClient />;
  const result = await readNotifications(user, new URLSearchParams({ limit: '10' })).catch(() => null);
  const initial = result ? { viewer: user.id, hasMore: result.hasMore,
    notifications: result.notifications.map(n => ({ ...n, createdAt: n.createdAt.toISOString() })),
  } : undefined;
  return <AccountClient key={user.id} initial={initial} />;
}
