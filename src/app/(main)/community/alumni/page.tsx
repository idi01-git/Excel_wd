import AlumniDirectory from './AlumniDirectory';
import { readAlumniDirectory } from '@/lib/alumni-directory';

// Contact visibility depends on the current viewer.
export const dynamic = 'force-dynamic';

export default async function AlumniPage() {
  const initial = await readAlumniDirectory().catch(() => undefined);
  return <AlumniDirectory initial={initial} />;
}
