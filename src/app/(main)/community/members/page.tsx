import MembersDirectory from './MembersDirectory';
import { readMembers } from '@/lib/public-members';

// Directory visibility is editable by each member.
export const dynamic = 'force-dynamic';

export default async function MembersPage() {
  return <MembersDirectory initialMembers={await readMembers().catch(() => undefined)} />;
}
