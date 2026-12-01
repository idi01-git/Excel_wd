// src/lib/alumni-sort.ts

export interface AlumniSortable {
  name: string;
  batch?: string | null;
  excelsiorPosition?: string | null;
  currentPosition?: string | null;
  user?: {
    role?: string | null;
  } | null;
}

/**
 * Extracts start and end years from a batch string (e.g. "2022-2026", "2020-2024", "2024", "2018-22").
 */
export function parseBatchYear(batch?: string | null): { endYear: number; startYear: number } {
  if (!batch) return { endYear: 0, startYear: 0 };
  const numbers = batch.match(/\d+/g);
  if (!numbers || numbers.length === 0) return { endYear: 0, startYear: 0 };

  if (numbers.length === 1) {
    const yr = parseInt(numbers[0], 10);
    const fullYr = yr < 100 ? 2000 + yr : yr;
    return { endYear: fullYr, startYear: fullYr };
  }

  let start = parseInt(numbers[0], 10);
  if (start < 100) start += 2000;

  let end = parseInt(numbers[1], 10);
  if (end < 100) end += 2000;

  return { endYear: end, startYear: start };
}

/**
 * Checks if an alumnus held the Coordinator role in Excelsior.
 * Checks excelsiorPosition, user.role, and currentPosition.
 */
export function isCoordinator(alum: AlumniSortable): boolean {
  const coordRegex = /co[- ]?ordinator/i;
  if (alum.excelsiorPosition && coordRegex.test(alum.excelsiorPosition)) {
    return true;
  }
  if (alum.user?.role && coordRegex.test(alum.user.role)) {
    return true;
  }
  if (alum.currentPosition && coordRegex.test(alum.currentPosition)) {
    return true;
  }
  return false;
}

/**
 * Sorts alumni list according to the following rules:
 * 1. Latest Batch first (descending by endYear, then startYear)
 * 2. Among the same batch: Coordinator first
 * 3. Among the same batch and role: Lexicographically by name (A-Z)
 */
export function sortAlumni<T extends AlumniSortable>(alumniList: T[]): T[] {
  return [...alumniList].sort((a, b) => {
    // 1. Latest Batch first
    const { endYear: endA, startYear: startA } = parseBatchYear(a.batch);
    const { endYear: endB, startYear: startB } = parseBatchYear(b.batch);

    if (endA !== endB) {
      return endB - endA; // Newer/later batch passing year first
    }
    if (startA !== startB) {
      return startB - startA; // Newer/later start year first
    }
    const batchCmp = (b.batch || '').localeCompare(a.batch || '');
    if (batchCmp !== 0) {
      return batchCmp;
    }

    // 2. Among same batch, coordinator first
    const isCoordA = isCoordinator(a);
    const isCoordB = isCoordinator(b);

    if (isCoordA && !isCoordB) return -1;
    if (!isCoordA && isCoordB) return 1;

    // 3. Lexicographically by name (A-Z, case-insensitive)
    const nameA = (a.name || '').trim();
    const nameB = (b.name || '').trim();
    const nameCmp = nameA.localeCompare(nameB, undefined, { sensitivity: 'base' });
    if (nameCmp !== 0) return nameCmp;

    return nameA.localeCompare(nameB);
  });
}
