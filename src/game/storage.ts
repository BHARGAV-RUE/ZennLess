import { SAINT_RANKS, THEMES, THEME_ORDER } from './constants';
import type { PersistedProgress, SaintRankId, ThemeId } from './types';

const STORAGE_KEY = 'zenless_wellness_progress_v2';

const DEFAULT_PROGRESS: PersistedProgress = {
  bestDistance: 0,
  highestPeakBpm: 60,
  totalCoins: 0,
  unlockedThemes: ['zen-garden'],
  selectedTheme: 'zen-garden',
  shuffleMode: false,
  muted: false,
  highestRank: null,
  ultimateEnlightenmentBadge: false,
};

function isThemeId(value: unknown): value is ThemeId {
  return (
    typeof value === 'string' &&
    (THEME_ORDER as string[]).includes(value)
  );
}

function isSaintRankId(value: unknown): value is SaintRankId {
  return (
    typeof value === 'string' &&
    SAINT_RANKS.some((r) => r.id === value)
  );
}

export function loadProgress(): PersistedProgress {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { ...DEFAULT_PROGRESS, unlockedThemes: ['zen-garden'] };
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      saveProgress(DEFAULT_PROGRESS);
      return { ...DEFAULT_PROGRESS, unlockedThemes: ['zen-garden'] };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    const unlocked = Array.isArray(parsed.unlockedThemes)
      ? parsed.unlockedThemes.filter(isThemeId)
      : (['zen-garden'] as ThemeId[]);
    if (!unlocked.includes('zen-garden')) {
      unlocked.unshift('zen-garden');
    }
    const selected =
      isThemeId(parsed.selectedTheme) && unlocked.includes(parsed.selectedTheme)
        ? parsed.selectedTheme
        : 'zen-garden';

    return {
      bestDistance:
        typeof parsed.bestDistance === 'number' && Number.isFinite(parsed.bestDistance)
          ? Math.max(0, Math.round(parsed.bestDistance))
          : 0,
      highestPeakBpm:
        typeof parsed.highestPeakBpm === 'number' && Number.isFinite(parsed.highestPeakBpm)
          ? Math.min(180, Math.max(60, Math.round(parsed.highestPeakBpm)))
          : 60,
      totalCoins:
        typeof parsed.totalCoins === 'number' && Number.isFinite(parsed.totalCoins)
          ? Math.max(0, Math.round(parsed.totalCoins))
          : 0,
      unlockedThemes: unlocked,
      selectedTheme: selected,
      shuffleMode: Boolean(parsed.shuffleMode),
      muted: Boolean(parsed.muted),
      highestRank: isSaintRankId(parsed.highestRank) ? parsed.highestRank : null,
      ultimateEnlightenmentBadge: Boolean(parsed.ultimateEnlightenmentBadge),
    };
  } catch {
    return { ...DEFAULT_PROGRESS, unlockedThemes: ['zen-garden'] };
  }
}

export function saveProgress(progress: PersistedProgress): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota or private browsing errors
  }
}

export function isThemeUnlocked(
  progress: Pick<PersistedProgress, 'unlockedThemes'>,
  themeId: ThemeId,
): boolean {
  return themeId === 'zen-garden' || progress.unlockedThemes.includes(themeId);
}

export function getThemeUnlockCost(themeId: ThemeId): number {
  return THEMES[themeId].unlockCost;
}
