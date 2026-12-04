import type { Round } from "../fretboard-trainer/model";
export function statistics(history: Round[]) {
  const rounds = history
    .filter((r) => r.status === "completed" || r.status === "surrendered")
    .sort((a, b) => a.ended! - b.ended!);
  const successes = rounds.filter((r) => r.status === "completed");
  let streak = 0,
    best = 0;
  for (const round of rounds) {
    streak = round.status === "completed" ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const ratio = (n: number, d: number) => (d ? n / d : 0);
  return {
    total: rounds.length,
    successful: successes.length,
    surrendered: rounds.length - successes.length,
    successRate: ratio(successes.length, rounds.length),
    firstRate: ratio(
      successes.filter((r) => r.attempts.length === 1).length,
      rounds.length,
    ),
    averageTime: ratio(
      successes.reduce((n, r) => n + r.duration, 0),
      successes.length,
    ),
    averageChecks: ratio(
      rounds.reduce((n, r) => n + r.attempts.length, 0),
      rounds.length,
    ),
    totalTime: history.reduce((n, r) => n + r.duration, 0),
    streak,
    best,
  };
}
