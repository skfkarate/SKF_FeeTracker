import { describe, expect, it } from 'vitest'

import {
  canReviewNomination,
  divergenceLabel,
  formatPoints,
  formatRankMovement,
  groupNominationsByEvent,
} from '@/lib/ranking-admin-helpers'
import { contributionBreakdown, describeComparator, reviewFlags } from '@/lib/ranking-admin-api'
import type { RecognitionNomination, V3AthletePreview } from '@/lib/ranking-admin-api'

function nomination(overrides: Partial<RecognitionNomination> = {}): RecognitionNomination {
  return {
    id: 'nom_1',
    eventId: 'evt_a',
    eventType: 'tournament',
    participantId: 'p_1',
    skfId: 'SKF24001',
    athleteName: 'A Athlete',
    branchName: 'Herohalli',
    context: 'tournament',
    category: 'kumite',
    observedTechnicalExcellence: 'Exceptional technique.',
    challengeOrExpectation: 'Unexpected rise.',
    reason: 'Exceeded expectations.',
    evidence: ['clip-1'],
    status: 'pending',
    nominatedByStaffId: 'staff_instructor_a',
    nominatedByName: 'Instructor A',
    approvedByStaffId: null,
    approvedByName: null,
    approvedAt: null,
    rejectionReason: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function preview(overrides: Partial<V3AthletePreview['summary']> = {}): V3AthletePreview {
  return {
    policyVersion: 'v3-shadow-candidate',
    activation: 'not_activated',
    athleteId: 'ath_1',
    skfId: 'SKF24001',
    athleteName: 'A Athlete',
    branchName: 'Herohalli',
    currentBelt: 'blue',
    currentBeltOrder: 5,
    legacyAchievementPoints: 900,
    summary: {
      totalPoints: 900,
      qualificationPoints: 310,
      competitionPoints: 500,
      examinationPoints: 60,
      outstandingMeritPoints: 30,
      developmentPoints: 0,
      goldCount: 2,
      silverCount: 1,
      bronzeCount: 0,
      scoredWinCount: 4,
      bestSingleCompetition: 300,
      currentBelt: 'blue',
      unresolvedCodes: [],
      unresolvedDan: [],
      unresolvedExamLevels: [],
      developmentPointsByYear: {},
      ...overrides,
    },
    reviewRequired: false,
  }
}

describe('contribution breakdown', () => {
  it('orders the five families from largest to smallest and shares sum to the total', () => {
    const rows = contributionBreakdown(preview())
    expect(rows.map((row) => row.category)).toEqual([
      'competition',
      'qualification',
      'examination',
      'outstandingMerit',
      'development',
    ])
    expect(rows[0].points).toBe(500)
    const shareSum = rows.reduce((sum, row) => sum + row.share, 0)
    expect(shareSum).toBeGreaterThan(95)
    expect(shareSum).toBeLessThanOrEqual(100)
  })

  it('explains every category in plain language', () => {
    const rows = contributionBreakdown(preview())
    expect(rows.every((row) => row.label.length > 0)).toBe(true)
  })
})

describe('review flags', () => {
  it('translates unresolved codes into plain language', () => {
    const flags = reviewFlags(
      preview({ unresolvedCodes: ['legacy_missing_wins', 'mystery_code'], unresolvedDan: ['dan-3'] })
    )
    expect(flags.map((flag) => flag.code)).toEqual(['legacy_missing_wins', 'mystery_code', 'dan_dan-3'])
    expect(flags[0].label).toContain('placement retained')
    expect(flags[2].label).toContain('unresolved policy')
  })

  it('returns no flags when there is nothing to review', () => {
    expect(reviewFlags(preview())).toEqual([])
    expect(reviewFlags(null)).toEqual([])
  })
})

describe('comparator description', () => {
  it('prioritises lifetime credibility and puts belt order last', () => {
    const lines = describeComparator()
    expect(lines[0]).toContain('Total lifetime credibility')
    expect(lines.at(-1)).toContain('late tie-break only')
  })
})

describe('recognition review permissions', () => {
  it('requires an administrator or instructor', () => {
    const result = canReviewNomination({ role: 'fee_manager', staffId: 'x', nomination: nomination() })
    expect(result.allowed).toBe(false)
    expect(result.reason).toContain('administrator or instructor')
  })

  it('only reviews pending nominations', () => {
    const result = canReviewNomination({
      role: 'admin',
      staffId: 'x',
      nomination: nomination({ status: 'approved' }),
    })
    expect(result.allowed).toBe(false)
    expect(result.reason).toContain('already approved')
  })

  it('blocks self-approval unless explicitly authorized', () => {
    const selfResult = canReviewNomination({
      role: 'instructor',
      staffId: 'staff_instructor_a',
      nomination: nomination(),
    })
    expect(selfResult.allowed).toBe(false)
    expect(selfResult.reason).toContain('Self-approval')

    const adminSelf = canReviewNomination({
      role: 'admin',
      staffId: 'staff_instructor_a',
      nomination: nomination(),
      allowSelfApproval: true,
    })
    expect(adminSelf.allowed).toBe(true)
  })

  it('enforces branch scope', () => {
    const outside = canReviewNomination({
      role: 'admin',
      staffId: 'x',
      nomination: nomination(),
      branchScope: 'M P Sports Club',
    })
    expect(outside.allowed).toBe(false)
    const inside = canReviewNomination({
      role: 'admin',
      staffId: 'x',
      nomination: nomination(),
      branchScope: 'Herohalli',
    })
    expect(inside.allowed).toBe(true)
  })
})

describe('nomination grouping', () => {
  it('groups by event and counts by status', () => {
    const groups = groupNominationsByEvent([
      nomination({ id: 'a', eventId: 'evt_a' }),
      nomination({ id: 'b', eventId: 'evt_a', status: 'approved' }),
      nomination({ id: 'c', eventId: 'evt_b' }),
    ])
    expect(groups).toHaveLength(2)
    expect(groups[0].eventId).toBe('evt_a')
    expect(groups[0].pendingCount).toBe(1)
    expect(groups[0].approvedCount).toBe(1)
  })
})

describe('formatting', () => {
  it('formats points, movement and divergence', () => {
    expect(formatPoints(511.5)).toBe('511.5')
    expect(formatRankMovement(2)).toBe('+2')
    expect(formatRankMovement(-2)).toBe('-2')
    expect(formatRankMovement(0)).toBe('0')
    expect(divergenceLabel('major')).toBe('Major difference')
  })
})