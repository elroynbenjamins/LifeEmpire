import type { StudentWorkTier } from '../types/game';
import { getStudentStudyDuration } from '../engine/studentWork';
import { INSTANT_EDUCATION_GEM_COST } from '../constants/rewards';

export interface EducationCompletionQuote {
  courseId: string;
  cost: number;
  supporter: boolean;
}

// One Gem per three remaining weeks, never more than the previous flat price.
export function getEducationCompletionQuote(courseId: string, duration: number, completedWeeks: number, studentWork: StudentWorkTier | null, supporter: boolean): EducationCompletionQuote | null {
  if (!Number.isFinite(duration) || !Number.isFinite(completedWeeks) || duration <= 0 || completedWeeks < 0) return null;
  const remaining = Math.max(0, getStudentStudyDuration(duration, studentWork) - completedWeeks);
  if (remaining === 0) return null;
  return { courseId, cost: supporter ? 0 : Math.min(INSTANT_EDUCATION_GEM_COST, Math.ceil(remaining / 3)), supporter };
}

export function matchesEducationCompletionQuote(expected: EducationCompletionQuote, current: EducationCompletionQuote): boolean {
  return expected.courseId === current.courseId && expected.cost === current.cost && expected.supporter === current.supporter;
}
