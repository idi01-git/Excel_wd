import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { readEditor } from '@/lib/workspace-data';
import EditorClient from './EditorClient';

async function loadDraft(id: string) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return null;
  return readEditor(id, session.user);
}

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Stream the authorized draft while the browser downloads the editor code.
  return <EditorClient key={id} initial={loadDraft(id).catch(() => null)} />;
}
