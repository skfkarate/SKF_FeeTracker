// Match SKF-Karate's signed staff token lifetime. A longer local cookie must
// never make an expired backend identity appear signed in.
export const FEETRACK_SESSION_HOURS = 8;
export const FEETRACK_SESSION_MAX_AGE_SECONDS = FEETRACK_SESSION_HOURS * 60 * 60;
export const FEETRACK_SESSION_TTL_MS = FEETRACK_SESSION_MAX_AGE_SECONDS * 1000;
