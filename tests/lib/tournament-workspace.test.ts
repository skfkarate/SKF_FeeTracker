import { describe, expect, it } from 'vitest'

import {
  attemptHistorySummary,
  canWithdraw,
  groupAttemptsByBelt,
  isRegistrationComplete,
  registrationBlockers,
  registrationStatus,
  registrationStatusLabel,
  resultFieldState,
  workspaceHealth,
  type GradingAttempt,
  type RegistrationInput,
} from '@/components/tournament/workspace-model'
import {
  feeAdjustment,
  resultCredibility,
  totalFee,
  tournamentFeeLines,
} from '@/lib/tournament-workspace-api'

function registration(overrides: Partial<RegistrationInput> = {}): RegistrationInput {
  return {
    categories: ['kumite-individual'],
    belt: 'blue',
    ageGroup: 'senior',
    weightCategory: '-60kg',
    weightVerified: true,
    parentConfirmed: true,
    approved: true,
    attendance: null,
    withdrawn: false,
    ...overrides,
  }
}

describe('tournament registration state', () => {
  it('moves from draft through confirmation to approval', () => {
    expect(registrationStatus(registration({ approved: null, parentConfirmed: null, weightVerified: null }))).toBe('draft')
    expect(registrationStatus(registration({ approved: null }))).toBe('confirmed')
    expect(registrationStatus(registration({ approved: true }))).toBe('approved')
  })

  it('marks a withdrawn registration without touching anything else', () => {
    expect(registrationStatus(registration({ withdrawn: true }))).toBe('withdrawn')
    expect(registrationStatusLabel('withdrawn')).toBe('Withdrawn')
  })

  it('lists what is still outstanding', () => {
    expect(
      registrationBlockers(registration({ categories: [], parentConfirmed: null, weightVerified: null })),
    ).toEqual(['Choose Kata, Kumite or both', 'Parent confirmation outstanding', 'Weight not verified'])
    expect(registrationBlockers(registration())).toEqual([])
  })

  it('never refuses a withdrawal that has results, and never deletes them', () => {
    expect(canWithdraw({ resultsRecorded: 3 }).allowed).toBe(true)
    expect(canWithdraw({ resultsRecorded: 3 }).reason).toContain('kept as history')
    expect(canWithdraw({ resultsRecorded: 0 }).allowed).toBe(true)
    expect(isRegistrationComplete(registration())).toBe(true)
  })
})

describe('tournament result credibility', () => {
  it('withholds competitive credibility from a confirmed uncontested category', () => {
    const result = resultCredibility({
      placement: 'gold',
      wins: 0,
      bouts: 0,
      contested: false,
      judgedPerformance: false,
    })
    expect(result.counts).toBe(false)
    expect(result.warning).toContain('no competitive credibility')
  })

  it('distinguishes unknown from confirmed zero', () => {
    expect(resultFieldState(null)).toBe('unknown')
    expect(resultFieldState(undefined)).toBe('unknown')
    expect(resultFieldState(0)).toBe('confirmed-zero')
    expect(resultFieldState(3)).toBe('value')
  })

  it('re-exports the same rule through the api client', () => {
    expect(
      resultCredibility({ placement: 'gold', wins: null, bouts: null, contested: true, judgedPerformance: true }).counts,
    ).toBe(true)
  })
})

describe('tournament result credibility (contested)', () => {
  it('records a contested result with unknown wins as unknown, not zero', () => {
    const result = resultCredibility({
      placement: 'gold',
      wins: null,
      bouts: null,
      contested: true,
      judgedPerformance: true,
    })
    expect(result.counts).toBe(true)
    expect(result.warning).toContain('unknown')
  })
})

describe('tournament fee obligation', () => {
  it('itemises Kata and Kumite with a combined discount', () => {
    const lines = tournamentFeeLines({
      mode: 'combined',
      fixed: 0,
      kata: 300,
      kumite: 300,
      combinedDiscount: 50,
    })
    expect(lines.map((line) => line.label)).toEqual([
      'Kata entry',
      'Kumite entry',
      'Combined entry discount',
    ])
    expect(totalFee(lines)).toBe(550)
  })

  it('keeps a fixed fee as one line', () => {
    expect(totalFee(tournamentFeeLines({ mode: 'fixed', fixed: 500, kata: 0, kumite: 0, combinedDiscount: 0 }))).toBe(500)
  })

  it('requires an explicit adjustment once a paid record exists', () => {
    const result = feeAdjustment({ lines: [], previouslyPaid: true })
    expect(result.requiresAdjustment).toBe(true)
    expect(result.message).toContain('never edit or overwrite')
    expect(feeAdjustment({ lines: [], previouslyPaid: false }).requiresAdjustment).toBe(false)
  })
})

describe('grading attempt history', () => {
  const attempts: GradingAttempt[] = [
    {
      id: 'a1',
      skfId: 'SKF1',
      examDate: '2021-01-01',
      attemptedBelt: 'green-ii',
      outcome: 'fail',
      score: 55,
      examiner: 'E',
      promotedTo: null,
      isDoublePromotion: false,
    },
    {
      id: 'a2',
      skfId: 'SKF1',
      examDate: '2021-06-01',
      attemptedBelt: 'green-ii',
      outcome: 'pass-merit',
      score: 85,
      examiner: 'E',
      promotedTo: 'green-ii',
      isDoublePromotion: false,
    },
    {
      id: 'a3',
      skfId: 'SKF1',
      examDate: '2022-01-01',
      attemptedBelt: 'green-i',
      outcome: 'withheld',
      score: null,
      examiner: 'E',
      promotedTo: null,
      isDoublePromotion: false,
    },
  ]

  it('keeps one row per attempt and groups by belt', () => {
    const groups = groupAttemptsByBelt(attempts)
    expect(groups).toHaveLength(2)
    // Green I sorts before Green II, so the two-attempt belt is second.
    expect(groups[0].attempts).toHaveLength(1)
    expect(groups[0].latestOutcome).toBe('withheld')
    expect(groups[1].attempts).toHaveLength(2)
    expect(groups[1].latestOutcome).toBe('pass-merit')
  })

  it('summarises pass, fail and outstanding attempts', () => {
    expect(attemptHistorySummary(attempts)).toEqual({ total: 3, passed: 1, failed: 1, outstanding: 1 })
  })
})

describe('workspace health', () => {
  it('reports the real workspace state without inventing counters', () => {
    const health = workspaceHealth({
      participantCount: 12,
      resultCount: 0,
      recognitionCount: 0,
      feeState: 'pending',
      publicationState: 'results-hidden',
      difficultyLocked: true,
    })
    expect(health).toEqual([
      { label: 'Participants registered', ok: true },
      { label: 'Results recorded', ok: false },
      { label: 'Difficulty locked before results', ok: true },
      { label: 'Fees resolved', ok: false },
      { label: 'Results published', ok: false },
    ])
  })
})