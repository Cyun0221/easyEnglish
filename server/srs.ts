export type ReviewRating = 'again' | 'hard' | 'good' | 'easy';

export type SrsState = {
  ease: number;
  interval_days: number;
  repetitions: number;
};

export type SrsResult = SrsState & {
  due_at: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Simplified SM-2 spaced repetition. */
export function schedule(state: SrsState, rating: ReviewRating, now = new Date()): SrsResult {
  let { ease, interval_days, repetitions } = state;
  let dueMs: number;

  if (rating === 'again') {
    repetitions = 0;
    interval_days = 0;
    ease = Math.max(1.3, ease - 0.2);
    dueMs = now.getTime() + 10 * 60 * 1000;
  } else if (rating === 'hard') {
    ease = Math.max(1.3, ease - 0.15);
    interval_days = repetitions === 0 ? 1 : Math.max(1, Math.round(interval_days * 1.2));
    repetitions += 1;
    dueMs = now.getTime() + interval_days * DAY_MS;
  } else if (rating === 'good') {
    if (repetitions === 0) interval_days = 1;
    else if (repetitions === 1) interval_days = 3;
    else interval_days = Math.max(1, Math.round(interval_days * ease));
    repetitions += 1;
    dueMs = now.getTime() + interval_days * DAY_MS;
  } else {
    // easy
    ease = Math.min(3.2, ease + 0.15);
    if (repetitions === 0) interval_days = 3;
    else interval_days = Math.max(1, Math.round(interval_days * ease * 1.3) + 1);
    repetitions += 1;
    dueMs = now.getTime() + interval_days * DAY_MS;
  }

  return {
    ease: Number(ease.toFixed(3)),
    interval_days,
    repetitions,
    due_at: new Date(dueMs).toISOString(),
  };
}
