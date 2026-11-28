import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBpmDelta,
  applyExamHallNoiseSwipe,
  buildRunSummary,
  checkCoinCollection,
  checkObstacleCollision,
  clampLane,
  classifySwipe,
  computeDifficulty,
  decayNoiseMeter,
  evaluateTapAggression,
  evaluateZenRating,
  isAggressiveMidAirSwipe,
  pickNextSabotage,
  resolveLaneDelta,
  resolveThemeForDistance,
  unlockThemeWithCoins,
} from './logic';
import type { PersistedProgress } from './types';

test('classifySwipe respects 30px threshold and dominant axis', () => {
  assert.equal(classifySwipe(10, 20), 'tap');
  assert.equal(classifySwipe(-35, 12), 'left');
  assert.equal(classifySwipe(42, -10), 'right');
  assert.equal(classifySwipe(8, -32), 'up');
  assert.equal(classifySwipe(-5, 38), 'down');
});

test('resolveLaneDelta handles Embrace Change control inversion', () => {
  assert.equal(resolveLaneDelta('left', false), -1);
  assert.equal(resolveLaneDelta('right', false), 1);
  assert.equal(resolveLaneDelta('left', true), 1);
  assert.equal(resolveLaneDelta('right', true), -1);
  assert.equal(clampLane(-1), 0);
  assert.equal(clampLane(3), 2);
});

test('evaluateTapAggression detects >4 taps within 1.5s', () => {
  const taps = [1000, 1200, 1400, 1600];
  const fifth = evaluateTapAggression(taps, 1800);
  assert.equal(fifth.triggered, true);
  assert.equal(fifth.prunedTaps.length, 5);

  const spaced = evaluateTapAggression([100, 200], 2000);
  assert.equal(spaced.triggered, false);
  assert.equal(spaced.prunedTaps.length, 1);
});

test('isAggressiveMidAirSwipe detects mid-air swipes while jumping', () => {
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'up'), true);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'left'), true);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'down'), false);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: false }, 'up'), false);
});

test('applyBpmDelta clamps to 60..180 and triggers Forced Time-Out at 180', () => {
  const normal = applyBpmDelta(90, 15);
  assert.equal(normal.nextBpm, 105);
  assert.equal(normal.triggeredTimeout, false);

  const spiked = applyBpmDelta(170, 15);
  assert.equal(spiked.nextBpm, 180);
  assert.equal(spiked.triggeredTimeout, true);

  const floored = applyBpmDelta(65, -20);
  assert.equal(floored.nextBpm, 60);
  assert.equal(floored.triggeredTimeout, false);
});

test('checkObstacleCollision differentiates low, overhead, and full obstacles', () => {
  assert.equal(
    checkObstacleCollision(
      { visualLane: 1, yOffset: 0, slideTimer: 0 },
      { lane: 1, targetLane: 1, laneLerp: 0, z: 0.08, kind: 'low' },
    ),
    true,
  );
  assert.equal(
    checkObstacleCollision(
      { visualLane: 1, yOffset: 0.65, slideTimer: 0 },
      { lane: 1, targetLane: 1, laneLerp: 0, z: 0.08, kind: 'low' },
    ),
    false,
  );

  assert.equal(
    checkObstacleCollision(
      { visualLane: 0, yOffset: 0, slideTimer: 0 },
      { lane: 0, targetLane: 0, laneLerp: 0, z: 0.09, kind: 'overhead' },
    ),
    true,
  );
  assert.equal(
    checkObstacleCollision(
      { visualLane: 0, yOffset: 0, slideTimer: 0.3 },
      { lane: 0, targetLane: 0, laneLerp: 0, z: 0.09, kind: 'overhead' },
    ),
    false,
  );

  assert.equal(
    checkObstacleCollision(
      { visualLane: 2, yOffset: 0, slideTimer: 0 },
      { lane: 1, targetLane: 1, laneLerp: 0, z: 0.09, kind: 'full' },
    ),
    false,
  );
});

test('checkCoinCollection collects coins in player lane & depth window', () => {
  assert.equal(checkCoinCollection({ visualLane: 1, yOffset: 0.1 }, 1, 0.09), true);
  assert.equal(checkCoinCollection({ visualLane: 0, yOffset: 0.1 }, 1, 0.09), false);
});

test('resolveThemeForDistance shifts across all 5 themes every 400m in Shuffle Mode', () => {
  assert.equal(resolveThemeForDistance('zen-garden', 200, true), 'zen-garden');
  assert.equal(resolveThemeForDistance('zen-garden', 400, true), 'monday-traffic');
  assert.equal(resolveThemeForDistance('zen-garden', 800, true), 'customer-support');
  assert.equal(resolveThemeForDistance('zen-garden', 1200, true), 'software-update');
  assert.equal(resolveThemeForDistance('zen-garden', 1600, true), 'exam-hall');
  assert.equal(resolveThemeForDistance('zen-garden', 2000, true), 'zen-garden');
  assert.equal(resolveThemeForDistance('zen-garden', 1200, false), 'zen-garden');
});

test('unlockThemeWithCoins enforces coin cost and persists unlocked theme', () => {
  const base: PersistedProgress = {
    bestDistance: 100,
    highestPeakBpm: 90,
    totalCoins: 15,
    unlockedThemes: ['zen-garden'],
    selectedTheme: 'zen-garden',
    shuffleMode: false,
    muted: false,
  };

  // Enough for Theme 2 (cost 10)
  const res1 = unlockThemeWithCoins(base, 'monday-traffic');
  assert.equal(res1.unlocked, true);
  assert.equal(res1.nextProgress.totalCoins, 5);
  assert.ok(res1.nextProgress.unlockedThemes.includes('monday-traffic'));
  assert.equal(res1.nextProgress.selectedTheme, 'monday-traffic');

  // Not enough left for Theme 4 (cost 35)
  const res2 = unlockThemeWithCoins(res1.nextProgress, 'software-update');
  assert.equal(res2.unlocked, false);
  assert.equal(res2.nextProgress.totalCoins, 5);
});

test('applyExamHallNoiseSwipe spikes on fast swipes and triggers librarian at 100', () => {
  const calm = applyExamHallNoiseSwipe(0, 300);
  assert.equal(calm.nextNoise, 12);
  assert.equal(calm.triggeredLibrarian, false);

  const fast = applyExamHallNoiseSwipe(70, 950);
  assert.equal(fast.nextNoise, 100);
  assert.equal(fast.triggeredLibrarian, true);

  assert.equal(decayNoiseMeter(50, 1), 28);
});

test('pickNextSabotage avoids immediate repeats and evaluateZenRating scores accurately', () => {
  assert.notEqual(pickNextSabotage('embrace-change', 0.1), 'embrace-change');
  assert.equal(evaluateZenRating(120, 180, 2).zenRating, 'Volcanic Namaste');
  assert.equal(evaluateZenRating(750, 92, 0).zenRating, 'Almost Enlightened');

  const summary = buildRunSummary({
    distance: 412.6,
    peakBpm: 155,
    coinsEarned: 14,
    timeoutsTriggered: 1,
    themeAtEnd: 'software-update',
    previousBest: 300,
  });
  assert.equal(summary.distance, 413);
  assert.equal(summary.isNewBest, true);
  assert.equal(summary.zenRating, 'Furious Amateur');
});

test('computeDifficulty ramps smoothly with distance', () => {
  const early = computeDifficulty(0);
  const late = computeDifficulty(1200);
  assert.ok(late.speedZPerSec > early.speedZPerSec);
  assert.ok(late.spawnIntervalSec < early.spawnIntervalSec);
});
