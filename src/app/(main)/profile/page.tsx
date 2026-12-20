// src/app/(main)/profile/page.tsx
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { redirect } from 'next/navigation';

export default async function OwnProfileRedirectPage() {
  const session = await getServerSession(authOptions);
  // The session callback already refreshed the username from the database.
  if (session?.user?.username) redirect(`/profile/${encodeURIComponent(session.user.username)}`);
  redirect('/login');
}
