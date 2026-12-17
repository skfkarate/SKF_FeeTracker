/** Explicit Dan identities, separate from the qualified eleven-entry colour registry. */
export const DAN_QUALIFICATIONS = Object.freeze([
  { key: 'Shodan', label: 'Shodan', kyuOrDan: '1st Dan', order: 10 },
  { key: 'Nidan', label: 'Nidan', kyuOrDan: '2nd Dan', order: 11 },
  { key: 'Sandan', label: 'Sandan', kyuOrDan: '3rd Dan', order: 12 },
  { key: 'Yondan', label: 'Yondan', kyuOrDan: '4th Dan', order: 13 },
  { key: 'Godan', label: 'Godan', kyuOrDan: '5th Dan', order: 14 },
] as const)
export type DanQualification = (typeof DAN_QUALIFICATIONS)[number]['key']

export function canonicalDanQualification(value: unknown): DanQualification | null {
  const normalized = String(value || '').trim().toLowerCase().replace(/[ _-]+/g, ' ')
  const romans = ['i', 'ii', 'iii', 'iv', 'v']
  return DAN_QUALIFICATIONS.find((grade, i) => [grade.key.toLowerCase(), `black dan ${romans[i]}`, `dan ${i + 1}`, grade.kyuOrDan.toLowerCase(), `${i + 1} dan`].includes(normalized))?.key || null
}
