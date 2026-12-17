import { DAN_QUALIFICATIONS } from './dan-qualifications';
/**
 * Canonical SKF belt registry for FeeTrack.
 *
 * Contract: this list must match SKF-Karate `data/constants/belts.ts`.
 * A parity test in the shared workspace fails if the two drift.
 *
 * The old seven-item vocabulary ("green", "brown") was ambiguous and caused
 * promotions to skip Green I / Brown II / Brown I. Ambiguous legacy values are
 * deliberately NOT auto-mapped; callers must surface `ambiguous` and require a
 * human decision before promotion or pricing.
 */

export type CanonicalBelt = {
  key: string;
  label: string;
  kyuOrDan: string;
  order: number;
};

export const BELT_REGISTRY: readonly CanonicalBelt[] = Object.freeze([
  { key: 'white', label: 'White Belt', kyuOrDan: '10th Kyu', order: 0 },
  { key: 'yellow', label: 'Yellow Belt', kyuOrDan: '9th Kyu', order: 1 },
  { key: 'orange', label: 'Orange Belt', kyuOrDan: '8th Kyu', order: 2 },
  { key: 'green-ii', label: 'Green II Belt', kyuOrDan: '7th Kyu', order: 3 },
  { key: 'green-i', label: 'Green I Belt', kyuOrDan: '6th Kyu', order: 4 },
  { key: 'blue', label: 'Blue Belt', kyuOrDan: '5th Kyu', order: 5 },
  { key: 'purple', label: 'Purple Belt', kyuOrDan: '4th Kyu', order: 6 },
  { key: 'brown-iii', label: 'Brown III Belt', kyuOrDan: '3rd Kyu', order: 7 },
  { key: 'brown-ii', label: 'Brown II Belt', kyuOrDan: '2nd Kyu', order: 8 },
  { key: 'brown-i', label: 'Brown I Belt', kyuOrDan: '1st Kyu', order: 9 },
  { key: 'black', label: 'Black Belt', kyuOrDan: 'Dan 1', order: 10 },
]);

/** Belt keys that are billed through the ordinary Kyu examination workflow. */
export const KYU_EXAM_BELTS = BELT_REGISTRY.filter((belt) => belt.key !== 'black');

export const AMBIGUOUS_LEGACY_BELTS = new Set(['green', 'brown']);

function compact(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/\bbelt\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type BeltResolution =
  | { state: 'verified'; belt: CanonicalBelt }
  | { state: 'ambiguous'; raw: string; candidates: string[] }
  | { state: 'unknown'; raw: string };

export function resolveBelt(value?: string | null): BeltResolution {
  const raw = String(value || '').trim();
  const normalized = compact(raw);

  if (!normalized) return { state: 'unknown', raw };

  if (AMBIGUOUS_LEGACY_BELTS.has(normalized)) {
    const candidates =
      normalized === 'green' ? ['green-ii', 'green-i'] : ['brown-iii', 'brown-ii', 'brown-i'];
    return { state: 'ambiguous', raw, candidates };
  }

  const found = BELT_REGISTRY.find((belt) => {
    const key = compact(belt.key);
    const label = compact(belt.label);
    return (
      normalized === key ||
      normalized === label ||
      normalized === compact(belt.kyuOrDan)
    );
  });

  return found ? { state: 'verified', belt: found } : { state: 'unknown', raw };
}

export function beltKey(value?: string | null): string {
  const resolved = resolveBelt(value);
  return resolved.state === 'verified' ? resolved.belt.key : '';
}

/** The shared color is known even when a legacy rank within that color is unresolved. */
export function beltColorKey(value?: string | null): string {
  const resolved = resolveBelt(value);
  if (resolved.state === 'verified') return resolved.belt.key;
  return resolved.state === 'ambiguous' ? compact(resolved.raw) : '';
}

export function beltLabel(value?: string | null): string {
  const resolved = resolveBelt(value);
  return resolved.state === 'verified' ? resolved.belt.label : String(value || '').trim();
}

export function nextBeltKey(value?: string | null): string {
  const current = resolveBelt(value);
  if (current.state !== 'verified') return '';
  return BELT_REGISTRY.find((belt) => belt.order === current.belt.order + 1)?.key ?? '';
}

export function isKyuExamBelt(value?: string | null): boolean {
  const key = beltKey(value);
  return Boolean(key) && key !== 'black';
}

/** Explicit event classification selects options; names never grant eligibility. */
export function examinationQualificationChoices(category?: 'C' | 'D' | null) {
  return category === 'D' ? DAN_QUALIFICATIONS : KYU_EXAM_BELTS;
}
