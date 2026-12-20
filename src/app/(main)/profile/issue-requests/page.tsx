import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import AccountClient from './AccountClient';
import { db } from '@/lib/db';

export default async function Page() {
  const user = (await getServerSession(authOptions))?.user;
  if (!user?.id) return <AccountClient />;
  const rows = await db.issueRequest.findMany({
    where: { requesterId: user.id }, orderBy: { requestDate: 'desc' },
    select: { id: true, bookId: true, status: true, requestDate: true, issueDate: true, returnDate: true,
      adminNote: true, book: { select: { title: true, author: true, coverImage: true } } },
  }).catch(() => null);
  const initial = rows ? { viewer: user.id, requests: rows.map(row => ({ ...row,
    requestDate: row.requestDate.toISOString(), issueDate: row.issueDate?.toISOString(),
    returnDate: row.returnDate?.toISOString(),
  })) } : undefined;
  return <AccountClient key={user.id} initial={initial} />;
}
