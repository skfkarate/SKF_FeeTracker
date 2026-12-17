/**
 * Belt examination policy constants.
 *
 * The authoritative enforcement lives in SKF-Karate
 * `src/server/services/event-fees.service.ts`. FeeTrack must display the same
 * value so the UI never promises a different rule from the one enforced.
 *
 * Current approved behaviour: 5 months minimum training by the examination
 * date. This is intentionally NOT a six-month rule.
 */
export const BELT_EXAM_MIN_TRAINING_MONTHS = 5;

export function beltExamMinimumTrainingLabel() {
  return `${BELT_EXAM_MIN_TRAINING_MONTHS} months`;
}

export function beltExamSyncConfirmation() {
  return `Sync eligible students for this belt examination using the event date, branch, active billing status, ${beltExamMinimumTrainingLabel()} minimum training, break history, and black-belt exclusion?`;
}

export function beltExamFeeDescription(dan = false) {
  if (dan) return "Only assigned Dan candidates appear here. Review each fee before including it. Fee collection does not verify eligibility or award a grade. Grading expenses are deducted from the expected collection at settlement. Examination fees do not generate receipts.";
  return `Grading fees are collected per student and settled as a batch. The total expected collection minus total event expenses becomes the grading savings. Savings are tracked per event and settle to the branch ledger. Eligible students must be active, have completed ${BELT_EXAM_MIN_TRAINING_MONTHS}+ months by the exam date, and have no billing break. Belt examination payments do not generate receipts.`;
}
