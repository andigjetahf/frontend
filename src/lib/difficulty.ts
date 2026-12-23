// Canonical 5-tier difficulty ladder mirrored from core-backend/src/lib/difficulty.ts ('insane' -> Expert).
export const DIFFICULTY_LEVELS = ['Easy', 'Medium', 'Hard', 'Expert', 'Legendary'] as const;

export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];

const DIFFICULTY_RANK: Record<DifficultyLevel, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
  Expert: 4,
  Legendary: 5,
};

export function normalizeDifficultyOption(val?: string | null, fallback: DifficultyLevel = 'Easy'): DifficultyLevel {
  const lower = (val || '').trim().toLowerCase();
  const match = DIFFICULTY_LEVELS.find((opt) => opt.toLowerCase() === lower);
  if (match) return match;
  if (lower === 'insane') return 'Expert';
  return fallback;
}

export function getDifficultyRank(val?: string | null): number {
  const lower = (val || '').trim().toLowerCase();
  const match = DIFFICULTY_LEVELS.find((opt) => opt.toLowerCase() === lower);
  if (match) return DIFFICULTY_RANK[match];
  if (lower === 'insane') return DIFFICULTY_RANK.Expert;
  return DIFFICULTY_RANK.Easy;
}

export function getDifficultyBadgeStyles(difficulty?: string | null): string {
  const key = (difficulty || 'Easy').trim().toUpperCase();
  const styles: Record<string, string> = {
    EASY: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    MEDIUM: 'bg-amber-50 text-amber-700 border-amber-200',
    HARD: 'bg-rose-50 text-rose-700 border-rose-200',
    EXPERT: 'bg-purple-50 text-purple-700 border-purple-200',
    LEGENDARY: 'bg-gradient-to-r from-amber-100 to-orange-100 text-amber-900 border-amber-300',
    INSANE: 'bg-purple-50 text-purple-700 border-purple-200',
  };
  return styles[key] ?? 'bg-slate-100 text-slate-700 border-slate-200';
}

/** Returns all challenge levels unlocked for a student at `userLevel`. */
export function getAllowedLevelsForUser(userLevel?: string | null): DifficultyLevel[] {
  const rank = getDifficultyRank(userLevel);
  return DIFFICULTY_LEVELS.filter((lvl) => DIFFICULTY_RANK[lvl] <= rank);
}
