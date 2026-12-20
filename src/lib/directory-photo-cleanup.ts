import { db } from './db';
import { deleteImageByUrl, getPublicIdFromUrl } from './cloudinary';

// Run only after a successful write. A missing cleanup opportunity is safer
// than removing a portrait still used by a member or a linked alumni record.
export async function releaseDirectoryPhoto(previous?: string | null, next?: string | null) {
  if (!previous || previous === next) return;
  const id = getPublicIdFromUrl(previous);
  if (!id || !/^excelsior\/(members-directory|alumni-photos)\//.test(id)) return;
  if (next && getPublicIdFromUrl(next) === id) return;
  try {
    const [member, alumni] = await Promise.all([
      db.user.findFirst({
        where: { OR: [{ directoryPhoto: { contains: id } }, { profilePhoto: { contains: id } }] },
        select: { id: true },
      }),
      db.alumniProfile.findFirst({ where: { photo: { contains: id } }, select: { id: true } }),
    ]);
    if (!member && !alumni) await deleteImageByUrl(previous);
  } catch (error) {
    console.warn('Directory photo cleanup skipped', error);
  }
}
