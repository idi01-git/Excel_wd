// Shared helpers for resolving directory portraits and backfilling AlumniProfile <-> User fields.

export function cleanNullableString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  return str === '' || str === 'null' || str === 'undefined' ? null : str;
}

export function isUploadedImageUrl(url: string | null | undefined): boolean {
  const clean = cleanNullableString(url);
  if (!clean) return false;
  return !clean.includes('api.dicebear.com');
}

export function resolveDirectoryPhoto(
  primaryPhoto?: string | null,
  directoryPhoto?: string | null,
  profilePhoto?: string | null
): string | null {
  return (
    cleanNullableString(primaryPhoto) ||
    cleanNullableString(directoryPhoto) ||
    (isUploadedImageUrl(profilePhoto) ? cleanNullableString(profilePhoto) : null)
  );
}

interface SocialLinkEntry {
  platform?: string;
  url?: string;
  handle?: string;
}

export function extractSocialUrl(
  socialLinks: unknown,
  platform: 'linkedin' | 'instagram'
): string | null {
  if (!socialLinks) return null;

  if (Array.isArray(socialLinks)) {
    const match = socialLinks.find((entry): entry is SocialLinkEntry => {
      if (!entry || typeof entry !== 'object') return false;
      const p = String((entry as SocialLinkEntry).platform || '').toLowerCase().trim();
      return p === platform || (platform === 'instagram' && p === 'insta');
    });
    if (!match) return null;
    const url = cleanNullableString(match.url);
    if (url) return url;
    const handle = cleanNullableString(match.handle);
    if (!handle) return null;
    const cleanedHandle = handle.replace(/^@/, '');
    return platform === 'instagram'
      ? `https://instagram.com/${cleanedHandle}`
      : `https://linkedin.com/in/${cleanedHandle}`;
  }

  if (typeof socialLinks === 'object') {
    const record = socialLinks as Record<string, unknown>;
    return cleanNullableString(record[platform]);
  }

  return null;
}

export interface UserSyncSource {
  email?: string | null;
  bio?: string | null;
  branch?: string | null;
  batch?: string | null;
  profilePhoto?: string | null;
  directoryPhoto?: string | null;
  socialLinks?: unknown;
  memberTitle?: string | null;
}

export interface ExistingAlumniSyncTarget {
  photo?: string | null;
  email?: string | null;
  linkedin?: string | null;
  instagram?: string | null;
  message?: string | null;
  excelsiorPosition?: string | null;
  branch?: string | null;
  batch?: string | null;
}

/**
 * Returns only the AlumniProfile fields that are currently empty and can be auto-filled from User.
 */
export function pickAlumniProfileBackfill(
  user: UserSyncSource,
  existing?: ExistingAlumniSyncTarget | null,
  fallbackExcelsiorPosition?: string | null
) {
  const data: Record<string, string> = {};

  const email = cleanNullableString(user.email);
  if (email && !cleanNullableString(existing?.email)) {
    data.email = email;
  }

  const photo = resolveDirectoryPhoto(null, user.directoryPhoto, user.profilePhoto);
  if (photo && !cleanNullableString(existing?.photo)) {
    data.photo = photo;
  }

  const linkedin = extractSocialUrl(user.socialLinks, 'linkedin');
  if (linkedin && !cleanNullableString(existing?.linkedin)) {
    data.linkedin = linkedin;
  }

  const instagram = extractSocialUrl(user.socialLinks, 'instagram');
  if (instagram && !cleanNullableString(existing?.instagram)) {
    data.instagram = instagram;
  }

  const message = cleanNullableString(user.bio);
  if (message && !cleanNullableString(existing?.message)) {
    data.message = message;
  }

  const branch = cleanNullableString(user.branch);
  if (branch && !cleanNullableString(existing?.branch)) {
    data.branch = branch;
  }

  const batch = cleanNullableString(user.batch);
  if (batch && !cleanNullableString(existing?.batch)) {
    data.batch = batch;
  }

  const excelsiorPos =
    cleanNullableString(user.memberTitle) || cleanNullableString(fallbackExcelsiorPosition);
  if (excelsiorPos && !cleanNullableString(existing?.excelsiorPosition)) {
    data.excelsiorPosition = excelsiorPos;
  }

  return data;
}

