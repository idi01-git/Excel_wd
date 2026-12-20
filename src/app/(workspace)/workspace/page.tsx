import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { readWorkspace } from '@/lib/workspace-data';
import WorkspaceClient from './WorkspaceClient';

export default async function WorkspacePage() {
  const session = await getServerSession(authOptions);
  const rows = session?.user?.id ? await readWorkspace(session.user.id).catch(() => undefined) : undefined;
  return <WorkspaceClient key={session?.user?.id} initial={rows?.map(row => ({
    ...row, updatedAt: row.updatedAt.toISOString(),
  }))} />;
}
