const EIGHT_DAYS_MS = 8 * 24 * 60 * 60 * 1000;

/** True when this AI NSFW listing was added within the last 8 days. */
export function ainsfwListingAddedRecently(createdAt?: string | null, now = Date.now()): boolean {
  if (!createdAt) return false;
  const added = Date.parse(createdAt);
  if (!Number.isFinite(added)) return false;
  const age = now - added;
  return age >= 0 && age <= EIGHT_DAYS_MS;
}

/** Links that open a listing. Dofollow only for listings added in the last 8 days. */
export function ainsfwListingLinkRel(createdAt?: string | null): string {
  return ainsfwListingAddedRecently(createdAt) ? 'noopener' : 'nofollow noopener noreferrer';
}

/**
 * Existing clients keep dofollow: every DB listing added on/after this date (30 days before the
 * Dec 7 2026 dofollow cleanup) stays dofollow on its tool page. Newer listings need the admin switch.
 */
export const DOFOLLOW_GRANDFATHER_SINCE = '2026-11-07';
/** Listings added after this get dofollow only through the paid list or the admin switch. */
export const DOFOLLOW_GRANDFATHER_UNTIL = '2026-12-08';

export function addedSinceDofollowCutoff(createdAt?: string | null): boolean {
  if (!createdAt) return false;
  const t = Date.parse(createdAt);
  return Number.isFinite(t) && t >= Date.parse(DOFOLLOW_GRANDFATHER_SINCE) && t < Date.parse(DOFOLLOW_GRANDFATHER_UNTIL);
}
