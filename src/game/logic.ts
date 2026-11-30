import {
  AGGRESSIVE_TAP_MAX_COUNT,
  AGGRESSIVE_TAP_WINDOW_MS,
  ENLIGHTENMENT_SHOWDOWN_METERS,
  JUMP_GRAVITY,
  JUMP_PEAK_HEIGHT,
  JUMP_VELOCITY,
  LANE_LERP_60FPS,
  LATE_RUN_TEASES,
  MAX_BPM,
  MID_AIR_JUMP_SPIKE_BPM,
  MIN_BPM,
  RAGE_SPIKE_BPM,
  SAINT_RANKS,
  SAINTS_TRIAL_SHUFFLE_LOCK_METERS,
  SHUFFLE_BASE_THEMES,
  SHUFFLE_SHIFT_METERS,
  SWIPE_THRESHOLD_PX,
  THEMES,
} from './constants';
import type {
  LaneIndex,
  ObstacleEntity,
  ObstacleKind,
  PersistedProgress,
  PlayerState,
  RunSummary,
  SabotageType,
  SaintRank,
  SaintRankId,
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
 * Advances visualLane toward targetLane using frame-rate independent interpolation
 * calibrated to ~0.32 lerp per frame at 60 FPS (~100-130ms per full lane shift),
 * allowing instant mid-transition direction reversals.
 */
export function stepHorizontalLane(
  visualLane: number,
  targetLane: number,
  dt: number,
  lerpPer60FpsFrame: number = LANE_LERP_60FPS,
): { nextVisualLane: number; laneVelocity: number } {
  const safeDt = Math.max(0.001, dt);
  const diff = targetLane - visualLane;
  if (Math.abs(diff) < 0.004) {
    return { nextVisualLane: targetLane, laneVelocity: 0 };
  }
  const alpha = 1 - Math.pow(1 - lerpPer60FpsFrame, safeDt * 60);
  const nextVisualLane = visualLane + diff * alpha;
  const laneVelocity = (nextVisualLane - visualLane) / safeDt;
  return { nextVisualLane, laneVelocity };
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
 * Checks whether a swipe is an aggressive mid-air flail (swiping up while already airborne).
 */
export function isAggressiveMidAirSwipe(
  player: Pick<PlayerState, 'isJumping'>,
  direction: SwipeDirection,
): boolean {
  if (!player.isJumping) return false;
  return direction === 'up';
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
 * Player sits near z = 0.09. Tight Z-window avoids trailing phantom hits behind the player,
 * and low hurdle threshold 0.18 gives responsive early-takeoff jump clearance.
 */
export function checkObstacleCollision(
  player: Pick<PlayerState, 'visualLane' | 'yOffset' | 'slideTimer'>,
  obstacle: Pick<ObstacleEntity, 'lane' | 'targetLane' | 'laneLerp' | 'z' | 'kind'>,
): boolean {
  if (obstacle.z < 0.065 || obstacle.z > 0.118) {
    return false;
  }

  const obsVisualLane =
    obstacle.lane + (obstacle.targetLane - obstacle.lane) * obstacle.laneLerp;
  const laneDiff = Math.abs(player.visualLane - obsVisualLane);

  if (laneDiff > 0.42) {
    return false;
  }

  if (obstacle.kind === 'low') {
    return player.yOffset < 0.18;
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
  return player.yOffset < 0.95;
}

/**
 * Generates a guaranteed-passable row of 1-2 obstacles and 1 coin lane.
 * At least one lane is always unobstructed so no unjumpable 3-lane wall can spawn.
 */
export function generateObstaclePattern(params: {
  multiLaneChance: number;
  randLaneA: number;
  randKindA: number;
  randMulti: number;
  randLaneB: number;
  randKindB: number;
  randCoin: number;
}): {
  obstacles: Array<{ lane: LaneIndex; kind: ObstacleKind }>;
  coinLane: LaneIndex;
} {
  const laneA = Math.min(2, Math.floor(params.randLaneA * 3)) as LaneIndex;
  const kindA = pickObstacleKind(params.randKindA);
  const obstacles: Array<{ lane: LaneIndex; kind: ObstacleKind }> = [
    { lane: laneA, kind: kindA },
  ];

  const remaining = ([0, 1, 2] as LaneIndex[]).filter((l) => l !== laneA);
  let safeLane: LaneIndex = remaining[0];

  if (params.randMulti < params.multiLaneChance) {
    const laneBIdx = Math.min(remaining.length - 1, Math.floor(params.randLaneB * remaining.length));
    const laneB = remaining[laneBIdx];
    obstacles.push({ lane: laneB, kind: pickObstacleKind(params.randKindB) });
    safeLane = remaining.find((l) => l !== laneB) ?? remaining[0];
  } else {
    safeLane = remaining[Math.min(remaining.length - 1, Math.floor(params.randCoin * remaining.length))];
  }

  return { obstacles, coinLane: safeLane };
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
    multiLaneChance: 0.14 + progress * 0.38,
  };
}

/**
 * Determines the active theme when Shuffle Mode (shifts every 400m) is enabled.
 * Cycles Themes 1-5 up to 10,000m, then locks permanently to Theme 6: The Saint's Trial.
 */
export function resolveThemeForDistance(
  baseTheme: ThemeId,
  distanceMeters: number,
  shuffleMode: boolean,
): ThemeId {
  if (!shuffleMode) return baseTheme;
  if (distanceMeters >= SAINTS_TRIAL_SHUFFLE_LOCK_METERS) {
    return 'saints-trial';
  }
  const startIndex = SHUFFLE_BASE_THEMES.indexOf(baseTheme);
  const safeStart = startIndex === -1 ? 0 : startIndex;
  const shifts = Math.floor(Math.max(0, distanceMeters) / SHUFFLE_SHIFT_METERS);
  return SHUFFLE_BASE_THEMES[(safeStart + shifts) % SHUFFLE_BASE_THEMES.length];
}

export function getRankById(rankId: SaintRankId | null): SaintRank | null {
  if (!rankId) return null;
  return SAINT_RANKS.find((r) => r.id === rankId) ?? null;
}

export function getRankForDistance(distanceMeters: number): SaintRank | null {
  let achieved: SaintRank | null = null;
  for (const rank of SAINT_RANKS) {
    if (distanceMeters >= rank.thresholdMeters) {
      achieved = rank;
    }
  }
  return achieved;
}

export function getHigherRank(
  a: SaintRankId | null,
  b: SaintRankId | null,
): SaintRankId | null {
  const idxA = a ? SAINT_RANKS.findIndex((r) => r.id === a) : -1;
  const idxB = b ? SAINT_RANKS.findIndex((r) => r.id === b) : -1;
  if (idxA < 0 && idxB < 0) return null;
  return idxA >= idxB ? a : b;
}

export function getNextUnlockedRank(
  currentRunHighest: SaintRankId | null,
  distanceMeters: number,
): SaintRank | null {
  const target = getRankForDistance(distanceMeters);
  if (!target) return null;
  const currentIdx = currentRunHighest
    ? SAINT_RANKS.findIndex((r) => r.id === currentRunHighest)
    : -1;
  const targetIdx = SAINT_RANKS.findIndex((r) => r.id === target.id);
  return targetIdx > currentIdx ? target : null;
}

export function getLateRunTeaseMilestone(
  distanceMeters: number,
  lastShownMilestone: number,
): { milestone: number; message: string } | null {
  if (distanceMeters < 15000) return null;
  const index = Math.floor((distanceMeters - 15000) / 2000);
  const milestone = 15000 + index * 2000;
  if (milestone <= lastShownMilestone) return null;
  const message = LATE_RUN_TEASES[index % LATE_RUN_TEASES.length];
  return { milestone, message };
}

export function shouldTriggerShowdown(
  distanceMeters: number,
  alreadyTriggered: boolean,
): boolean {
  return !alreadyTriggered && distanceMeters >= ENLIGHTENMENT_SHOWDOWN_METERS;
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
  highestRankAchieved?: SaintRankId | null;
  roastSeed?: number;
}): RunSummary {
  const roundedDistance = Math.max(0, Math.round(params.distance));
  const roundedPeak = Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(params.peakBpm)));
  const { zenRating, ratingNote } = evaluateZenRating(
    roundedDistance,
    roundedPeak,
    params.timeoutsTriggered,
  );
  const resolvedRankId =
    params.highestRankAchieved ??
    getRankForDistance(roundedDistance)?.id ??
    null;
  const rank = getRankById(resolvedRankId);
  const rishiRoast =
    rank && rank.roasts.length > 0
      ? rank.roasts[Math.abs(params.roastSeed ?? roundedDistance) % rank.roasts.length]
      : null;

  return {
    distance: roundedDistance,
    peakBpm: roundedPeak,
    coinsEarned: Math.max(0, Math.round(params.coinsEarned)),
    zenRating,
    ratingNote,
    themeAtEnd: params.themeAtEnd,
    isNewBest: roundedDistance > params.previousBest,
    highestRankAchieved: resolvedRankId,
    rishiRoast,
  };
}

/**
 * Balanced mix of ground hurdles (low -> jump), overhead gates/banners (overhead -> slide),
 * and full-height lane blockers (full -> switch lanes).
 */
export function pickObstacleKind(rand: number): ObstacleKind {
  if (rand < 0.42) return 'low';
  if (rand < 0.7) return 'overhead';
  return 'full';
}

export { JUMP_GRAVITY, JUMP_PEAK_HEIGHT, JUMP_VELOCITY, MID_AIR_JUMP_SPIKE_BPM, RAGE_SPIKE_BPM };
