import { describe, expect, it } from 'vitest';
import { BELT_REGISTRY, examinationQualificationChoices } from '../../src/lib/belt-registry';
import { canonicalDanQualification } from '../../src/lib/dan-qualifications';
describe('event qualification options', () => {
  it('selects explicit Dan options without extending the colour registry', () => {
    expect(BELT_REGISTRY).toHaveLength(11);
    expect(examinationQualificationChoices('D').map(g=>g.key)).toEqual(['Shodan','Nidan','Sandan','Yondan','Godan']);
    expect(examinationQualificationChoices('C')).toHaveLength(10);
    expect(canonicalDanQualification('black')).toBeNull();
    expect(canonicalDanQualification('black-dan-i')).toBe('Shodan');
  });
});
