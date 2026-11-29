import { getEducationCompletionQuote, matchesEducationCompletionQuote } from '../educationCompletionQuote';

describe('education completion pricing', () => {
  test('cost falls with remaining duration and never exceeds ten Gems', () => {
    expect(getEducationCompletionQuote('course', 27, 0, null, false)?.cost).toBe(9);
    expect(getEducationCompletionQuote('course', 27, 24, null, false)?.cost).toBe(1);
    expect(getEducationCompletionQuote('course', 27, 0, 'high_hours', false)?.cost).toBe(10);
  });

  test('part-time work extends the duration used by the quote', () => {
    expect(getEducationCompletionQuote('course', 8, 0, null, false)?.cost).toBe(3);
    expect(getEducationCompletionQuote('course', 8, 0, 'high_hours', false)?.cost).toBe(5);
  });

  test('legacy supporters retain free completion; finished courses cannot be boosted', () => {
    expect(getEducationCompletionQuote('course', 10, 0, null, true)).toEqual({ courseId: 'course', cost: 0, supporter: true });
    expect(getEducationCompletionQuote('course', 10, 10, null, true)).toBeNull();
    expect(getEducationCompletionQuote('course', 10, 11, null, false)).toBeNull();
  });

  test('stale confirmations cannot authorize a different course, cost, or benefit', () => {
    const quote = { courseId: 'course', cost: 3, supporter: false };
    expect(matchesEducationCompletionQuote(quote, { ...quote })).toBe(true);
    expect(matchesEducationCompletionQuote(quote, { ...quote, courseId: 'other' })).toBe(false);
    expect(matchesEducationCompletionQuote(quote, { ...quote, cost: 4 })).toBe(false);
    expect(matchesEducationCompletionQuote(quote, { ...quote, cost: 0, supporter: true })).toBe(false);
  });

  test('invalid duration or progress cannot generate a purchase quote', () => {
    expect(getEducationCompletionQuote('course', NaN, 0, null, false)).toBeNull();
    expect(getEducationCompletionQuote('course', 10, -1, null, false)).toBeNull();
  });
});
