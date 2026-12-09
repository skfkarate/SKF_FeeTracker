import { describe, expect, it } from 'vitest'

import {
  AMBIGUOUS_LEGACY_BELTS,
  BELT_REGISTRY,
  beltKey,
  beltLabel,
  isKyuExamBelt,
  nextBeltKey,
  requiresBlackBeltProgramme,
  resolveBelt,
} from '@/lib/belt-registry'
import {
  BELT_EXAM_MIN_TRAINING_MONTHS,
  beltExamMinimumTrainingLabel,
} from '@/lib/exam-policy'

describe('canonical belt registry', () => {
  it('has the 11 canonical belts in order', () => {
    expect(BELT_REGISTRY.map((belt) => belt.key)).toEqual([
      'white',
      'yellow',
      'orange',
      'green-ii',
      'green-i',
      'blue',
      'purple',
      'brown-iii',
      'brown-ii',
      'brown-i',
      'black',
    ])
    expect(BELT_REGISTRY.map((belt) => belt.order)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
    ])
  })

  it('does not silently map ambiguous legacy green/brown values', () => {
    expect(AMBIGUOUS_LEGACY_BELTS.has('green')).toBe(true)
    expect(AMBIGUOUS_LEGACY_BELTS.has('brown')).toBe(true)

    expect(resolveBelt('green')).toEqual({
      state: 'ambiguous',
      raw: 'green',
      candidates: ['green-ii', 'green-i'],
    })
    expect(resolveBelt('brown')).toEqual({
      state: 'ambiguous',
      raw: 'brown',
      candidates: ['brown-iii', 'brown-ii', 'brown-i'],
    })
    expect(beltKey('green')).toBe('')
    expect(beltKey('brown')).toBe('')
  })

  it('resolves explicit keys, labels and kyu labels', () => {
    expect(beltKey('green-i')).toBe('green-i')
    expect(beltKey('Green I Belt')).toBe('green-i')
    expect(beltKey('6th Kyu')).toBe('green-i')
    expect(beltLabel('brown-ii')).toBe('Brown II Belt')
  })

  it('advances through every graded belt', () => {
    expect(nextBeltKey('green-ii')).toBe('green-i')
    expect(nextBeltKey('green-i')).toBe('blue')
    expect(nextBeltKey('brown-iii')).toBe('brown-ii')
    expect(nextBeltKey('brown-ii')).toBe('brown-i')
    expect(nextBeltKey('brown-i')).toBe('black')
    expect(nextBeltKey('black')).toBe('')
  })

  it('routes Brown I through the black-belt programme, not a kyu exam', () => {
    expect(requiresBlackBeltProgramme('brown-i')).toBe(true)
    expect(requiresBlackBeltProgramme('brown-ii')).toBe(false)
    expect(isKyuExamBelt('brown-i')).toBe(true)
    expect(isKyuExamBelt('black')).toBe(false)
  })

  it('keeps the approved five-month eligibility policy', () => {
    expect(BELT_EXAM_MIN_TRAINING_MONTHS).toBe(5)
    expect(beltExamMinimumTrainingLabel()).toBe('5 months')
  })
})
