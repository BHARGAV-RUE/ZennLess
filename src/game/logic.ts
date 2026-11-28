import {
  AGGRESSIVE_TAP_MAX_COUNT,
  AGGRESSIVE_TAP_WINDOW_MS,
  MAX_BPM,
  MIN_BPM,
  RAGE_SPIKE_BPM,
  SHUFFLE_SHIFT_METERS,
  SWIPE_THRESHOLD_PX,
  THEMES,
  THEME_ORDER,
} from './constants';
import type {
  LaneIndex,
  ObstacleEntity,
  ObstacleKind,
  PersistedProgress,
  PlayerState,
  RunSummary,
  SabotageType,
  SwipeDirection,
  ThemeId,
} from './types';

/**
 * Classifies a pointer/touch drag vector into a swipe direction or tap
 * using the 30px swipe threshold.
 */
export function classifySwipe(
  dx: number,
  dy: number,
  threshold: number = SWIPE_THRESHOLD_PX,
): SwipeDirection {
  const absX = Math.abs(dx);
  const absY = Math.abs(dy);
  if (absX < threshold && absY < threshold) {
    return 'tap';
  }
  if (absX >= absY) {
    return dx > 0 ? 'right' : 'left';
  }
  return dy > 0 ? 'down' : 'up';
}

/**
 * Applies optional control inversion ("Embrace Change") to horizontal actions.
 */
export function resolveLaneDelta(
  direction: 'left' | 'right',
  inverted: boolean,
): -1 | 1 {
  const base: -1 | 1 = direction === 'left' ? -1 : 1;
  return inverted ? ((-base) as -1 | 1) : base;
}

export function clampLane(lane: number): LaneIndex {
  if (lane <= 0) return 0;
  if (lane >= 2) return 2;
  return 1;
}

/**
 * Prunes tap timestamps outside the 1.5s aggression window and determines
 * whether rapid tapping (> 4 taps in 1.5s) occurred.
 */
export function evaluateTapAggression(
  recentTapsMs: number[],
  nowMs: number,
  windowMs: number = AGGRESSIVE_TAP_WINDOW_MS,
  maxTaps: number = AGGRESSIVE_TAP_MAX_COUNT,
): { triggered: boolean; prunedTaps: number[] } {
  const pruned = recentTapsMs.filter((t) => nowMs - t <= windowMs);
  pruned.push(nowMs);
  return {
    triggered: pruned.length > maxTaps,
    prunedTaps: pruned,
  };
}

/**
 * Checks whether a swipe is an aggressive mid-air flail (swiping while already jumping).
 */
export function isAggressiveMidAirSwipe(
  player: Pick<PlayerState, 'isJumping'>,
  direction: SwipeDirection,
): boolean {
  if (!player.isJumping) return false;
  return direction === 'up' || direction === 'left' || direction === 'right';
}

/**
 * Clamps and applies a BPM delta, returning the updated BPM and whether
 * the 180 BPM Forced Time-Out threshold was reached.
 */
export function applyBpmDelta(
  currentBpm: number,
  delta: number,
): { nextBpm: number; triggeredTimeout: boolean } {
  const nextBpm = Math.min(MAX_BPM, Math.max(MIN_BPM, currentBpm + delta));
  return {
    nextBpm,
    triggeredTimeout: nextBpm >= MAX_BPM,
  };
}

/**
 * Computes passive BPM drift based on forward speed and calm riding.
 */
export function computePassiveBpmDrift(
  currentBpm: number,
  speedNorm: number,
  dt: number,
): number {
  const targetCalm = 66 + speedNorm * 24;
  const pull = (targetCalm - currentBpm) * 0.25 * dt;
  return Math.min(MAX_BPM, Math.max(MIN_BPM, currentBpm + pull));
}

/**
 * Silent Exam Hall: fast swipes spike the Noise Meter; reaching 100 summons
 * the glaring librarian silhouette.
 */
export function applyExamHallNoiseSwipe(
  currentNoise: number,
  swipeVelocityPxPerSec: number,
): { nextNoise: number; triggeredLibrarian: boolean } {
  // Normal calm swipes (~250-500 px/s) add little noise; fast swipes spike hard
  const spike =
    swipeVelocityPxPerSec >= 900
      ? 45
      : swipeVelocityPxPerSec >= 600
        ? 30
        : 12;
  const nextNoise = Math.min(100, Math.max(0, currentNoise + spike));
  return {
    nextNoise,
    triggeredLibrarian: nextNoise >= 100,
  };
}

export function decayNoiseMeter(currentNoise: number, dt: number): number {
  return Math.max(0, currentNoise - 22 * dt);
}

/**
 * Pure helper to unlock a theme using Zen Lotus coins.
 */
export function unlockThemeWithCoins(
  progress: PersistedProgress,
  themeId: ThemeId,
): { unlocked: boolean; nextProgress: PersistedProgress } {
  if (progress.unlockedThemes.includes(themeId)) {
    return {
      unlocked: true,
      nextProgress: { ...progress, selectedTheme: themeId },
    };
  }
  const cost = THEMES[themeId].unlockCost;
  if (progress.totalCoins < cost) {
    return { unlocked: false, nextProgress: progress };
  }
  return {
    unlocked: true,
    nextProgress: {
      ...progress,
      totalCoins: progress.totalCoins - cost,
      unlockedThemes: [...progress.unlockedThemes, themeId],
      selectedTheme: themeId,
    },
  };
}

/**
 * Evaluates collision between the player and an obstacle in normalized depth space.
 * Player sits near z = 0.08..0.15.
 */
export function checkObstacleCollision(
  player: Pick<PlayerState, 'visualLane' | 'yOffset' | 'slideTimer'>,
  obstacle: Pick<ObstacleEntity, 'lane' | 'targetLane' | 'laneLerp' | 'z' | 'kind'>,
): boolean {
  if (obstacle.z < 0.04 || obstacle.z > 0.135) {
    return false;
  }

  const obsVisualLane =
    obstacle.lane + (obstacle.targetLane - obstacle.lane) * obstacle.laneLerp;
  const laneDiff = Math.abs(player.visualLane - obsVisualLane);

  if (laneDiff > 0.42) {
    return false;
  }

  if (obstacle.kind === 'low') {
    return player.yOffset < 0.46;
  }
  if (obstacle.kind === 'overhead') {
    return player.slideTimer <= 0.02;
  }
  return true;
}

/**
 * Checks whether a Zen Coin is collected by the player.
 */
export function checkCoinCollection(
  player: Pick<PlayerState, 'visualLane' | 'yOffset'>,
  visualCoinLane: number,
  coinZ: number,
): boolean {
  if (coinZ < 0.03 || coinZ > 0.15) {
    return false;
  }
  if (Math.abs(player.visualLane - visualCoinLane) > 0.48) {
    return false;
  }
  return player.yOffset < 0.85;
}

/**
 * Computes forward speed multiplier & spawn interval from distance traveled.
 */
export function computeDifficulty(distanceMeters: number): {
  speedZPerSec: number;
  spawnIntervalSec: number;
  multiLaneChance: number;
} {
  const progress = Math.min(1, distanceMeters / 1200);
  return {
    speedZPerSec: 0.42 + progress * 0.34,
    spawnIntervalSec: 1.48 - progress * 0.62,
    multiLaneChance: 0.12 + progress * 0.38,
  };
}

/**
 * Determines the active theme when Shuffle Mode (shifts every 400m) is enabled.
 */
export function resolveThemeForDistance(
  baseTheme: ThemeId,
  distanceMeters: number,
  shuffleMode: boolean,
): ThemeId {
  if (!shuffleMode) return baseTheme;
  const startIndex = THEME_ORDER.indexOf(baseTheme);
  const safeStart = startIndex === -1 ? 0 : startIndex;
  const shifts = Math.floor(Math.max(0, distanceMeters) / SHUFFLE_SHIFT_METERS);
  return THEME_ORDER[(safeStart + shifts) % THEME_ORDER.length];
}

/**
 * Chooses a non-repeating sabotage event when the 12-18s timer triggers.
 */
export function pickNextSabotage(
  lastSabotage: SabotageType | null,
  rand: number,
): SabotageType {
  const pool: SabotageType[] = ['embrace-change', 'fake-toast', 'slippery-floor'];
  const filtered = lastSabotage ? pool.filter((s) => s !== lastSabotage) : pool;
  const idx = Math.min(filtered.length - 1, Math.floor(rand * filtered.length));
  return filtered[idx];
}

/**
 * Evaluates a sarcastic "Zen Rating" and therapy evaluation note from run telemetry.
 */
export function evaluateZenRating(
  distance: number,
  peakBpm: number,
  timeoutsTriggered: number,
): { zenRating: string; ratingNote: string } {
  if (peakBpm >= 175 || timeoutsTriggered >= 2) {
    return {
      zenRating: 'Volcanic Namaste',
      ratingNote: 'Your aura just filed a formal noise complaint.',
    };
  }
  if (peakBpm >= 150 || timeoutsTriggered === 1) {
    return {
      zenRating: 'Furious Amateur',
      ratingNote: 'Deep breaths work best before throwing your phone.',
    };
  }
  if (peakBpm >= 120) {
    return {
      zenRating: 'Passive-Aggressive',
      ratingNote: 'Smiling politely while your thumb chooses violence.',
    };
  }
  if (distance >= 600 && peakBpm < 105) {
    return {
      zenRating: 'Almost Enlightened',
      ratingNote: 'Annoyingly composed. The obstacles feel neglected.',
    };
  }
  if (distance >= 250) {
    return {
      zenRating: 'Mildly Irritated',
      ratingNote: 'A respectable tolerance for petty inconvenience.',
    };
  }
  return {
    zenRating: 'Cautiously Zen',
    ratingNote: 'Brief, peaceful, and suspiciously quick to conclude.',
  };
}

export function buildRunSummary(params: {
  distance: number;
  peakBpm: number;
  coinsEarned: number;
  timeoutsTriggered: number;
  themeAtEnd: ThemeId;
  previousBest: number;
}): RunSummary {
  const roundedDistance = Math.max(0, Math.round(params.distance));
  const roundedPeak = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(params.peakBpm)));
  const { zenRating, ratingNote } = evaluateZenRating(
    roundedDistance,
    roundedPeak,
    params.timeoutsTriggered,
  );
  return {
    distance: roundedDistance,
    peakBpm: roundedPeak,
    coinsEarned: Math.max(0, Math.round(params.coinsEarned)),
    zenRating,
    ratingNote,
    themeAtEnd: params.themeAtEnd,
    isNewBest: roundedDistance > params.previousBest,
  };
}

export function pickObstacleKind(rand: number): ObstacleKind {
  if (rand < 0.36) return 'low';
  if (rand < 0.70) return 'overhead';
  return 'full';
}

export { RAGE_SPIKE_BPM };
