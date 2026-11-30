import test from 'node:test';
import assert from 'node:assert/strict';
import {
  JUMP_PEAK_HEIGHT,
  MID_AIR_JUMP_SPIKE_BPM,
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
  generateObstaclePattern,
  getHigherRank,
  getLateRunTeaseMilestone,
  getNextUnlockedRank,
  getRankForDistance,
  isAggressiveMidAirSwipe,
  pickNextSabotage,
  resolveLaneDelta,
  resolveThemeForDistance,
  shouldTriggerShowdown,
  stepHorizontalLane,
  unlockThemeWithCoins,
} from './logic';
import type { PersistedProgress } from './types';

test('classifySwipe respects 22px threshold and dominant axis', () => {
  assert.equal(classifySwipe(10, 21), 'tap');
  assert.equal(classifySwipe(-23, 8), 'left');
  assert.equal(classifySwipe(42, -10), 'right');
  assert.equal(classifySwipe(8, -24), 'up');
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

test('stepHorizontalLane completes >90% shift in ~117ms and reverses immediately mid-transition', () => {
  let visual = 1;
  let velocity = 0;
  const dt = 1 / 60;
  // 7 frames at 60 FPS (~117ms) from lane 1 -> 0
  for (let i = 0; i < 7; i++) {
    const res = stepHorizontalLane(visual, 0, dt);
    visual = res.nextVisualLane;
    velocity = res.laneVelocity;
  }
  assert.ok(visual < 0.08, `Expected >92% shift after 117ms, got visual=${visual}`);
  assert.ok(velocity < 0);

  // Mid-transition reversal: halfway to lane 0 (visual = 0.5), switch target to lane 2
  const rev = stepHorizontalLane(0.5, 2, dt);
  assert.ok(rev.nextVisualLane > 0.5);
  assert.ok(rev.laneVelocity > 0);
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

test('isAggressiveMidAirSwipe detects frantic mid-air up swipes while allowing lane shifts and fast-fall slam', () => {
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'up'), true);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'left'), false);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'right'), false);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: true }, 'down'), false);
  assert.equal(isAggressiveMidAirSwipe({ isJumping: false }, 'up'), false);
});

test('applyBpmDelta clamps to 60..180, supports +8 BPM mid-air spike, and triggers Forced Time-Out at 180', () => {
  const normal = applyBpmDelta(90, 15);
  assert.equal(normal.nextBpm, 105);
  assert.equal(normal.triggeredTimeout, false);

  const midAir = applyBpmDelta(60, MID_AIR_JUMP_SPIKE_BPM);
  assert.equal(midAir.nextBpm, 68);
  assert.equal(midAir.triggeredTimeout, false);

  const spiked = applyBpmDelta(170, 15);
  assert.equal(spiked.nextBpm, 180);
  assert.equal(spiked.triggeredTimeout, true);

  const floored = applyBpmDelta(65, -20);
  assert.equal(floored.nextBpm, 60);
  assert.equal(floored.triggeredTimeout, false);
});

test('jump takeoff and peak clear low ground hurdles without trailing phantom hits', () => {
  assert.ok(JUMP_PEAK_HEIGHT > 0.7);
  // Early takeoff clearance (yOffset = 0.20 clears low hurdles)
  assert.equal(
    checkObstacleCollision(
      { visualLane: 1, yOffset: 0.2, slideTimer: 0 },
      { lane: 1, targetLane: 1, laneLerp: 0, z: 0.09, kind: 'low' },
    ),
    false,
  );
  // Peak clearance
  assert.equal(
    checkObstacleCollision(
      { visualLane: 1, yOffset: JUMP_PEAK_HEIGHT, slideTimer: 0 },
      { lane: 1, targetLane: 1, laneLerp: 0, z: 0.09, kind: 'low' },
    ),
    false,
  );
  // Obstacle already past player feet (z = 0.05) should not trigger trailing phantom collision
  assert.equal(
    checkObstacleCollision(
      { visualLane: 1, yOffset: 0, slideTimer: 0 },
      { lane: 1, targetLane: 1, laneLerp: 0, z: 0.05, kind: 'low' },
    ),
    false,
  );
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

test('resolveThemeForDistance shifts across 5 themes below 10,000m then locks to The Saints Trial', () => {
  assert.equal(resolveThemeForDistance('zen-garden', 200, true), 'zen-garden');
  assert.equal(resolveThemeForDistance('zen-garden', 400, true), 'monday-traffic');
  assert.equal(resolveThemeForDistance('zen-garden', 800, true), 'customer-support');
  assert.equal(resolveThemeForDistance('zen-garden', 1200, true), 'software-update');
  assert.equal(resolveThemeForDistance('zen-garden', 1600, true), 'exam-hall');
  assert.equal(resolveThemeForDistance('zen-garden', 2000, true), 'zen-garden');
  assert.equal(resolveThemeForDistance('zen-garden', 10000, true), 'saints-trial');
  assert.equal(resolveThemeForDistance('zen-garden', 15400, true), 'saints-trial');
  assert.equal(resolveThemeForDistance('zen-garden', 25800, true), 'saints-trial');
  assert.equal(resolveThemeForDistance('zen-garden', 1200, false), 'zen-garden');
});

test('unlockThemeWithCoins enforces coin cost including Theme 6 at 150 Zen Lotus', () => {
  const base: PersistedProgress = {
    bestDistance: 100,
    highestPeakBpm: 90,
    totalCoins: 15,
    unlockedThemes: ['zen-garden'],
    selectedTheme: 'zen-garden',
    shuffleMode: false,
    muted: false,
    highestRank: null,
    ultimateEnlightenmentBadge: false,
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

  // Theme 6 requires 150 Zen Lotus
  const rich: PersistedProgress = { ...base, totalCoins: 160 };
  const res3 = unlockThemeWithCoins(rich, 'saints-trial');
  assert.equal(res3.unlocked, true);
  assert.equal(res3.nextProgress.totalCoins, 10);
  assert.ok(res3.nextProgress.unlockedThemes.includes('saints-trial'));
  assert.equal(res3.nextProgress.selectedTheme, 'saints-trial');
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

test('generateObstaclePattern never blocks all 3 lanes and places coins in a safe lane', () => {
  for (let i = 0; i < 1000; i++) {
    const pattern = generateObstaclePattern({
      multiLaneChance: 0.95,
      randLaneA: ((i * 37) % 100) / 100,
      randKindA: ((i * 53) % 100) / 100,
      randMulti: ((i * 19) % 100) / 100,
      randLaneB: ((i * 71) % 100) / 100,
      randKindB: ((i * 83) % 100) / 100,
      randCoin: ((i * 29) % 100) / 100,
    });
    assert.ok(pattern.obstacles.length >= 1 && pattern.obstacles.length <= 2);
    const blockedLanes = new Set(pattern.obstacles.map((o) => o.lane));
    assert.ok(blockedLanes.size < 3);
    assert.equal(blockedLanes.has(pattern.coinLane), false);
  }
});

test('Saint / Rishi rank progression tracks all 6 milestones and populates Rishi roast', () => {
  assert.equal(getRankForDistance(999), null);
  assert.equal(getRankForDistance(1000)?.title, 'Beginner Saint');
  assert.equal(getRankForDistance(1500)?.title, 'Enlightened One');
  assert.equal(getRankForDistance(2000)?.title, 'Master of Karma');
  assert.equal(getRankForDistance(2500)?.title, 'Supreme Yogi');
  assert.equal(getRankForDistance(5000)?.title, 'Cosmic Ascetic');
  assert.equal(getRankForDistance(10000)?.title, 'Ultimate Zen Master');

  assert.equal(getHigherRank('beginner-saint', 'supreme-yogi'), 'supreme-yogi');
  assert.equal(getHigherRank('cosmic-ascetic', 'enlightened-one'), 'cosmic-ascetic');

  assert.equal(getNextUnlockedRank(null, 1005)?.id, 'beginner-saint');
  assert.equal(getNextUnlockedRank('beginner-saint', 1200), null);
  assert.equal(getNextUnlockedRank('beginner-saint', 1510)?.id, 'enlightened-one');

  const rankedSummary = buildRunSummary({
    distance: 2150,
    peakBpm: 112,
    coinsEarned: 18,
    timeoutsTriggered: 0,
    themeAtEnd: 'saints-trial',
    previousBest: 1500,
    roastSeed: 0,
  });
  assert.equal(rankedSummary.highestRankAchieved, 'master-of-karma');
  assert.ok(rankedSummary.rishiRoast && rankedSummary.rishiRoast.length > 10);
});

test('15,000m+ late-run teases fire every 2,000m without repeats and 25,000m showdown triggers once', () => {
  assert.equal(getLateRunTeaseMilestone(14999, 0), null);
  const first = getLateRunTeaseMilestone(15010, 0);
  assert.equal(first?.milestone, 15000);
  assert.ok(first?.message.length);

  assert.equal(getLateRunTeaseMilestone(16200, 15000), null);
  const second = getLateRunTeaseMilestone(17050, 15000);
  assert.equal(second?.milestone, 17000);

  const third = getLateRunTeaseMilestone(19020, 17000);
  assert.equal(third?.milestone, 19000);

  assert.equal(shouldTriggerShowdown(24999, false), false);
  assert.equal(shouldTriggerShowdown(25000, false), true);
  assert.equal(shouldTriggerShowdown(26500, true), false);
});
