import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseModal } from './components/PauseModal';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { TitleScreen } from './components/TitleScreen';
import { ZenAudioEngine } from './game/audio';
import {
  FORCED_TIMEOUT_SECONDS,
  KARMA_POPUPS,
  MIN_BPM,
  PATRONIZING_ZEN_QUOTES,
  RAGE_SPIKE_BPM,
  SWIPE_THRESHOLD_PX,
  WELLNESS_TOASTS,
} from './game/constants';
import {
  applyBpmDelta,
  applyExamHallNoiseSwipe,
  buildRunSummary,
  checkCoinCollection,
  checkObstacleCollision,
  clampLane,
  classifySwipe,
  computeDifficulty,
  computePassiveBpmDrift,
  decayNoiseMeter,
  evaluateTapAggression,
  isAggressiveMidAirSwipe,
  pickNextSabotage,
  pickObstacleKind,
  resolveLaneDelta,
  resolveThemeForDistance,
  unlockThemeWithCoins,
} from './game/logic';
import { ZenCanvasRenderer } from './game/renderer';
import { isThemeUnlocked, loadProgress, saveProgress } from './game/storage';
import type {
  ActiveSabotage,
  BlossomVeil,
  CoinEntity,
  GamePhase,
  HudSnapshot,
  LaneIndex,
  ObstacleEntity,
  PersistedProgress,
  PlayerState,
  RunSummary,
  SabotageType,
  SwipeDirection,
  ThemeId,
} from './game/types';

interface SimState {
  phase: GamePhase;
  baseTheme: ThemeId;
  activeTheme: ThemeId;
  shuffleMode: boolean;
  distance: number;
  scrollDistance: number;
  runCoins: number;
  bpm: number;
  peakBpm: number;
  timeoutsTriggered: number;
  timeSec: number;
  spawnTimer: number;
  sabotageCooldown: number;
  lastSabotage: SabotageType | null;
  activeSabotage: ActiveSabotage | null;
  updateBarTimer: number;
  updateBarCooldown: number;
  noiseLevel: number;
  librarianTimer: number;
  quoteTimer: number;
  zenQuoteIndex: number;
  karmaPopup: string | null;
  karmaPopupTimer: number;
  recentTapsMs: number[];
  timeoutRemaining: number;
  isHoldingBreath: boolean;
  hitstopTimer: number;
  defeatBeatTimer: number;
  shakeTrauma: number;
  hitFlashAlpha: number;
  nextEntityId: number;
  player: PlayerState;
  obstacles: ObstacleEntity[];
  coins: CoinEntity[];
  blossoms: BlossomVeil[];
}

function createInitialPlayer(): PlayerState {
  return {
    lane: 1,
    visualLane: 1,
    laneVelocity: 0,
    yOffset: 0,
    vy: 0,
    isJumping: false,
    slideTimer: 0,
    squashX: 1,
    squashY: 1,
    runCycle: 0,
  };
}

function createInitialSim(progress: PersistedProgress, previewTheme: ThemeId): SimState {
  const effectiveTheme = isThemeUnlocked(progress, previewTheme)
    ? previewTheme
    : progress.shuffleMode
      ? previewTheme
      : progress.selectedTheme;
  return {
    phase: 'title',
    baseTheme: effectiveTheme,
    activeTheme: effectiveTheme,
    shuffleMode: progress.shuffleMode,
    distance: 0,
    scrollDistance: 0,
    runCoins: 0,
    bpm: MIN_BPM,
    peakBpm: MIN_BPM,
    timeoutsTriggered: 0,
    timeSec: 0,
    spawnTimer: 0.9,
    sabotageCooldown: 12 + Math.random() * 6,
    lastSabotage: null,
    activeSabotage: null,
    updateBarTimer: 0,
    updateBarCooldown: 6,
    noiseLevel: 0,
    librarianTimer: 0,
    quoteTimer: 5.5,
    zenQuoteIndex: 0,
    karmaPopup: null,
    karmaPopupTimer: 0,
    recentTapsMs: [],
    timeoutRemaining: FORCED_TIMEOUT_SECONDS,
    isHoldingBreath: false,
    hitstopTimer: 0,
    defeatBeatTimer: 0,
    shakeTrauma: 0,
    hitFlashAlpha: 0,
    nextEntityId: 1,
    player: createInitialPlayer(),
    obstacles: [],
    coins: [],
    blossoms: [],
  };
}

export default function App() {
  const [progress, setProgress] = useState<PersistedProgress>(() => loadProgress());
  const [previewTheme, setPreviewTheme] = useState<ThemeId>(() => loadProgress().selectedTheme);
  const [phase, setPhase] = useState<GamePhase>('title');
  const [summary, setSummary] = useState<RunSummary | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    distance: 0,
    runCoins: 0,
    totalCoins: progress.totalCoins,
    bpm: MIN_BPM,
    peakBpm: MIN_BPM,
    themeId: progress.selectedTheme,
    zenQuote: PATRONIZING_ZEN_QUOTES[0],
    karmaPopup: null,
    sabotageLabel: null,
    activeToast: null,
    timeoutRemaining: FORCED_TIMEOUT_SECONDS,
    timeoutProgress: 0,
    isHoldingBreath: false,
    invertedControls: false,
    slipperyFloor: false,
    noiseLevel: 0,
    librarianActive: false,
  }));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<ZenCanvasRenderer>(new ZenCanvasRenderer());
  const audioRef = useRef<ZenAudioEngine>(new ZenAudioEngine());
  const progressRef = useRef<PersistedProgress>(progress);
  const previewThemeRef = useRef<ThemeId>(previewTheme);
  const simRef = useRef<SimState>(createInitialSim(progress, previewTheme));

  progressRef.current = progress;
  previewThemeRef.current = previewTheme;

  useEffect(() => {
    audioRef.current.setMuted(progress.muted);
  }, [progress.muted]);

  const syncDocumentState = useCallback((nextPhase: GamePhase) => {
    document.body.dataset.state = nextPhase === 'timeout' ? 'playing' : nextPhase;
    if (nextPhase === 'timeout') {
      document.body.dataset.substate = 'timeout';
    } else {
      delete document.body.dataset.substate;
    }
  }, []);

  const pushHudSnapshot = useCallback((sim: SimState) => {
    let sabotageLabel: string | null = null;
    let activeToast: HudSnapshot['activeToast'] = null;
    if (sim.activeSabotage) {
      if (sim.activeSabotage.type === 'embrace-change') {
        sabotageLabel = `Embrace Change — Left is now Right (${sim.activeSabotage.remaining.toFixed(1)}s)`;
      } else if (sim.activeSabotage.type === 'slippery-floor') {
        sabotageLabel = `Let Go of Control — Slippery Floor (${sim.activeSabotage.remaining.toFixed(1)}s)`;
      } else if (sim.activeSabotage.type === 'fake-toast') {
        const variant = sim.activeSabotage.toastVariant ?? 'battery';
        activeToast = {
          ...WELLNESS_TOASTS[variant],
          kind: variant,
        };
      }
    }

    setHud({
      distance: Math.round(sim.distance),
      runCoins: sim.runCoins,
      totalCoins: progressRef.current.totalCoins + sim.runCoins,
      bpm: sim.bpm,
      peakBpm: Math.round(sim.peakBpm),
      themeId: sim.activeTheme,
      zenQuote: PATRONIZING_ZEN_QUOTES[sim.zenQuoteIndex],
      karmaPopup: sim.karmaPopup,
      sabotageLabel,
      activeToast,
      timeoutRemaining: Math.max(0, sim.timeoutRemaining),
      timeoutProgress:
        1 - Math.max(0, sim.timeoutRemaining) / FORCED_TIMEOUT_SECONDS,
      isHoldingBreath: sim.isHoldingBreath,
      invertedControls: sim.activeSabotage?.type === 'embrace-change',
      slipperyFloor: sim.activeSabotage?.type === 'slippery-floor',
      noiseLevel: Math.round(sim.noiseLevel),
      librarianActive: sim.librarianTimer > 0,
    });
  }, []);

  const triggerAggressionSpike = useCallback(
    (sim: SimState, message: string) => {
      const { nextBpm, triggeredTimeout } = applyBpmDelta(
        sim.bpm,
        RAGE_SPIKE_BPM,
      );
      sim.bpm = nextBpm;
      sim.peakBpm = Math.max(sim.peakBpm, nextBpm);
      sim.shakeTrauma = Math.min(1, sim.shakeTrauma + 0.55);
      sim.karmaPopup = message;
      sim.karmaPopupTimer = 2.6;
      audioRef.current.playKarmaAlert();

      if (triggeredTimeout) {
        sim.phase = 'timeout';
        sim.timeoutsTriggered += 1;
        sim.timeoutRemaining = FORCED_TIMEOUT_SECONDS;
        sim.isHoldingBreath = false;
        setPhase('timeout');
        syncDocumentState('timeout');
      }
      pushHudSnapshot(sim);
    },
    [pushHudSnapshot, syncDocumentState],
  );

  const handleMenuInteract = useCallback(() => {
    if (simRef.current.phase === 'title') {
      audioRef.current.startMenuMusic();
    }
  }, []);

  const startRun = useCallback(
    (fromUserGesture = true) => {
      if (fromUserGesture) {
        audioRef.current.unlock();
      }
      audioRef.current.fadeOutAndStopMenuMusic(360);

      const p = progressRef.current;
      const chosenTheme = isThemeUnlocked(p, previewThemeRef.current)
        ? previewThemeRef.current
        : p.shuffleMode
          ? previewThemeRef.current
          : p.selectedTheme;

      const fresh = createInitialSim(p, chosenTheme);
      fresh.phase = 'playing';
      fresh.zenQuoteIndex = Math.floor(Math.random() * PATRONIZING_ZEN_QUOTES.length);
      simRef.current = fresh;
      setSummary(null);
      setPhase('playing');
      syncDocumentState('playing');
      pushHudSnapshot(fresh);
    },
    [pushHudSnapshot, syncDocumentState],
  );

  const togglePause = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase === 'playing') {
      sim.phase = 'paused';
      setPhase('paused');
      syncDocumentState('paused');
    } else if (sim.phase === 'paused') {
      sim.phase = 'playing';
      setPhase('playing');
      syncDocumentState('playing');
    }
  }, [syncDocumentState]);

  const quitToTitle = useCallback(() => {
    const fresh = createInitialSim(progressRef.current, previewThemeRef.current);
    fresh.phase = 'title';
    fresh.activeTheme = previewThemeRef.current;
    simRef.current = fresh;
    setSummary(null);
    setPhase('title');
    syncDocumentState('title');
    pushHudSnapshot(fresh);
    audioRef.current.startMenuMusic();
  }, [pushHudSnapshot, syncDocumentState]);

  const toggleMute = useCallback(() => {
    setProgress((prev) => {
      const next = { ...prev, muted: !prev.muted };
      saveProgress(next);
      return next;
    });
  }, []);

  const browseTheme = useCallback((themeId: ThemeId) => {
    setPreviewTheme(themeId);
    simRef.current.activeTheme = themeId;
    if (isThemeUnlocked(progressRef.current, themeId)) {
      setProgress((prev) => {
        const next = { ...prev, selectedTheme: themeId };
        saveProgress(next);
        return next;
      });
      simRef.current.baseTheme = themeId;
    }
  }, []);

  const handleUnlockTheme = useCallback((themeId: ThemeId) => {
    setProgress((prev) => {
      const { unlocked, nextProgress } = unlockThemeWithCoins(prev, themeId);
      if (!unlocked) return prev;
      saveProgress(nextProgress);
      simRef.current.baseTheme = themeId;
      simRef.current.activeTheme = themeId;
      return nextProgress;
    });
  }, []);

  const toggleShuffleMode = useCallback(() => {
    setProgress((prev) => {
      const next = { ...prev, shuffleMode: !prev.shuffleMode };
      saveProgress(next);
      simRef.current.shuffleMode = next.shuffleMode;
      return next;
    });
  }, []);

  const applyPlayerAction = useCallback(
    (direction: SwipeDirection, swipeVelocityPxPerSec = 420) => {
      const sim = simRef.current;
      if (sim.phase !== 'playing' || sim.defeatBeatTimer > 0) return;

      const nowMs = performance.now();

      if (direction === 'tap') {
        const tapCheck = evaluateTapAggression(sim.recentTapsMs, nowMs);
        sim.recentTapsMs = tapCheck.prunedTaps;
        if (tapCheck.triggered) {
          sim.recentTapsMs = [];
          triggerAggressionSpike(sim, KARMA_POPUPS.rapidTap);
        }
        return;
      }

      // Theme 5 (Silent Exam Hall): fast swiping spikes the Noise Meter
      if (sim.activeTheme === 'exam-hall') {
        const { nextNoise, triggeredLibrarian } = applyExamHallNoiseSwipe(
          sim.noiseLevel,
          swipeVelocityPxPerSec,
        );
        sim.noiseLevel = nextNoise;
        if (triggeredLibrarian) {
          sim.librarianTimer = 2.6;
          sim.noiseLevel = 65;
          sim.karmaPopup = 'SHHH! The librarian is glaring at your loud thumbs.';
          sim.karmaPopupTimer = 2.4;
          audioRef.current.playKarmaAlert();
        }
      }

      if (isAggressiveMidAirSwipe(sim.player, direction)) {
        triggerAggressionSpike(sim, KARMA_POPUPS.midAirSwipe);
      }

      const inverted = sim.activeSabotage?.type === 'embrace-change';

      if (direction === 'left' || direction === 'right') {
        const delta = resolveLaneDelta(direction, inverted);
        const nextLane = clampLane(sim.player.lane + delta);
        if (nextLane !== sim.player.lane) {
          sim.player.lane = nextLane;
          sim.player.squashX = 0.88;
          sim.player.squashY = 1.12;
          audioRef.current.playKalimbaPluck('lane');
        }
      } else if (direction === 'up') {
        if (!sim.player.isJumping && sim.player.yOffset <= 0.02) {
          sim.player.isJumping = true;
          sim.player.vy = 2.95;
          sim.player.slideTimer = 0;
          sim.player.squashX = 0.84;
          sim.player.squashY = 1.2;
          audioRef.current.playKalimbaPluck('jump');
        }
      } else if (direction === 'down') {
        if (sim.player.isJumping) {
          sim.player.vy = Math.min(sim.player.vy, -3.8);
        }
        sim.player.slideTimer = 0.62;
        sim.player.squashX = 1.22;
        sim.player.squashY = 0.72;
        audioRef.current.playKalimbaPluck('slide');
      }
    },
    [triggerAggressionSpike],
  );

  // Support ?autostart=1 on load
  useEffect(() => {
    syncDocumentState('title');
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      startRun(false);
    }
  }, [startRun, syncDocumentState]);

  // Keyboard shortcuts & controls
  useEffect(() => {
    let lastKeyTime = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      const sim = simRef.current;

      if (sim.phase === 'title') {
        audioRef.current.startMenuMusic();
      }

      if (key === 'm' || key === 'M') {
        toggleMute();
        return;
      }

      if (sim.phase === 'title') {
        if (key === 'Enter' || key === ' ') {
          e.preventDefault();
          const p = progressRef.current;
          if (isThemeUnlocked(p, previewThemeRef.current) || p.shuffleMode) {
            startRun(true);
          }
        }
        return;
      }

      if (key === 'Escape' || key === 'p' || key === 'P') {
        if (sim.phase === 'playing' || sim.phase === 'paused') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (sim.phase !== 'playing') return;

      const now = performance.now();
      const gap = now - lastKeyTime;
      lastKeyTime = now;
      const estimatedVel = gap < 220 ? 960 : 420;

      if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        e.preventDefault();
        applyPlayerAction('left', estimatedVel);
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        e.preventDefault();
        applyPlayerAction('right', estimatedVel);
      } else if (key === 'ArrowUp' || key === 'w' || key === 'W' || key === ' ') {
        e.preventDefault();
        applyPlayerAction('up', estimatedVel);
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
        e.preventDefault();
        applyPlayerAction('down', estimatedVel);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyPlayerAction, startRun, toggleMute, togglePause]);

  // Non-passive touch gestures + pointer swipe fallback on game stage
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let startX = 0;
    let startY = 0;
    let startMs = 0;
    let activeTouchId: number | null = null;
    let swipeConsumed = false;

    const onTouchStart = (e: TouchEvent) => {
      if (simRef.current.phase !== 'playing') return;
      e.preventDefault();
      audioRef.current.unlock();
      const touch = e.changedTouches[0];
      if (!touch) return;
      activeTouchId = touch.identifier;
      startX = touch.clientX;
      startY = touch.clientY;
      startMs = performance.now();
      swipeConsumed = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (simRef.current.phase !== 'playing') return;
      e.preventDefault();
      if (activeTouchId === null || swipeConsumed) return;
      const touch = Array.from(e.changedTouches).find(
        (t) => t.identifier === activeTouchId,
      );
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const dir = classifySwipe(dx, dy, SWIPE_THRESHOLD_PX);
      if (dir !== 'tap') {
        swipeConsumed = true;
        const dtSec = Math.max(0.02, (performance.now() - startMs) / 1000);
        const vel = Math.hypot(dx, dy) / dtSec;
        applyPlayerAction(dir, vel);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (simRef.current.phase !== 'playing') return;
      e.preventDefault();
      if (activeTouchId === null) return;
      const touch = Array.from(e.changedTouches).find(
        (t) => t.identifier === activeTouchId,
      );
      if (!touch) return;
      if (!swipeConsumed) {
        const dx = touch.clientX - startX;
        const dy = touch.clientY - startY;
        const dir = classifySwipe(dx, dy, SWIPE_THRESHOLD_PX);
        const dtSec = Math.max(0.02, (performance.now() - startMs) / 1000);
        const vel = Math.hypot(dx, dy) / dtSec;
        applyPlayerAction(dir, vel);
      }
      activeTouchId = null;
    };

    let pointerDown = false;
    let pStartX = 0;
    let pStartY = 0;
    let pStartMs = 0;

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      if (simRef.current.phase !== 'playing') return;
      if ((e.target as HTMLElement)?.closest('button')) return;
      audioRef.current.unlock();
      pointerDown = true;
      pStartX = e.clientX;
      pStartY = e.clientY;
      pStartMs = performance.now();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !pointerDown) return;
      pointerDown = false;
      if (simRef.current.phase !== 'playing') return;
      const dx = e.clientX - pStartX;
      const dy = e.clientY - pStartY;
      const dir = classifySwipe(dx, dy, SWIPE_THRESHOLD_PX);
      const dtSec = Math.max(0.02, (performance.now() - pStartMs) / 1000);
      const vel = Math.hypot(dx, dy) / dtSec;
      applyPlayerAction(dir, vel);
    };

    stage.addEventListener('touchstart', onTouchStart, { passive: false });
    stage.addEventListener('touchmove', onTouchMove, { passive: false });
    stage.addEventListener('touchend', onTouchEnd, { passive: false });
    stage.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      stage.removeEventListener('touchstart', onTouchStart);
      stage.removeEventListener('touchmove', onTouchMove);
      stage.removeEventListener('touchend', onTouchEnd);
      stage.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [applyPlayerAction]);

  // Main 60 FPS Canvas Simulation & Render Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let viewW = stage.clientWidth || 390;
    let viewH = stage.clientHeight || 693;

    const resizeCanvas = () => {
      const rect = stage.getBoundingClientRect();
      viewW = Math.max(280, rect.width);
      viewH = Math.max(480, rect.height);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(viewW * dpr);
      canvas.height = Math.round(viewH * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    const ro = new ResizeObserver(resizeCanvas);
    ro.observe(stage);

    let rafId = 0;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const spawnPattern = (sim: SimState, multiLaneChance: number) => {
      const laneA = Math.floor(Math.random() * 3) as LaneIndex;
      const kindA = pickObstacleKind(Math.random());
      const obsA: ObstacleEntity = {
        id: sim.nextEntityId++,
        lane: laneA,
        targetLane: laneA,
        laneLerp: 0,
        z: 1.0,
        kind: kindA,
        variant: Math.floor(Math.random() * 4),
        swerved: false,
        swerveWarningTimer: 0,
        swerveTargetLane: null,
        passed: false,
      };
      sim.obstacles.push(obsA);

      const otherLanes = ([0, 1, 2] as LaneIndex[]).filter((l) => l !== laneA);
      if (Math.random() < multiLaneChance) {
        const laneB = otherLanes[Math.floor(Math.random() * otherLanes.length)];
        sim.obstacles.push({
          id: sim.nextEntityId++,
          lane: laneB,
          targetLane: laneB,
          laneLerp: 0,
          z: 1.0,
          kind: pickObstacleKind(Math.random()),
          variant: Math.floor(Math.random() * 4),
          swerved: false,
          swerveWarningTimer: 0,
          swerveTargetLane: null,
          passed: false,
        });
      }

      const coinLane = otherLanes[Math.floor(Math.random() * otherLanes.length)];
      sim.coins.push({
        id: sim.nextEntityId++,
        lane: coinLane,
        visualLane: coinLane,
        z: 1.04,
        bobPhase: Math.random() * Math.PI * 2,
        collected: false,
        dodged: false,
      });

      // Theme 1 (Zen Garden) sabotage: drifting cherry blossom veil
      if (sim.activeTheme === 'zen-garden' && Math.random() < 0.28) {
        for (let i = 0; i < 14; i++) {
          sim.blossoms.push({
            x: viewW * (0.2 + Math.random() * 0.6),
            y: viewH * (0.25 + Math.random() * 0.35),
            vx: (Math.random() - 0.5) * 35,
            vy: 38 + Math.random() * 34,
            size: 13 + Math.random() * 14,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 3.5,
            alpha: 0.72 + Math.random() * 0.22,
          });
        }
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const sim = simRef.current;

      rendererRef.current.updateParticles(dt);
      sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.9);
      sim.hitFlashAlpha = Math.max(0, sim.hitFlashAlpha - dt * 2.4);

      if (sim.phase === 'title') {
        sim.timeSec += dt;
        sim.scrollDistance += dt * 4.5;
        sim.player.runCycle += dt * 5.2;
      } else if (sim.phase === 'timeout') {
        sim.timeSec += dt;
        const coolRate = sim.isHoldingBreath ? 1.35 : 0.75;
        sim.timeoutRemaining = Math.max(0, sim.timeoutRemaining - dt * coolRate);
        sim.bpm = Math.max(88, sim.bpm - dt * (sim.isHoldingBreath ? 30 : 14));
        if (sim.timeoutRemaining <= 0) {
          sim.phase = 'playing';
          sim.bpm = 88;
          sim.isHoldingBreath = false;
          setPhase('playing');
          syncDocumentState('playing');
          pushHudSnapshot(sim);
        }
      } else if (sim.phase === 'playing') {
        sim.timeSec += dt;

        if (sim.defeatBeatTimer > 0) {
          if (sim.hitstopTimer > 0) {
            sim.hitstopTimer = Math.max(0, sim.hitstopTimer - dt);
          } else {
            sim.defeatBeatTimer = Math.max(0, sim.defeatBeatTimer - dt);
            if (sim.defeatBeatTimer <= 0) {
              sim.phase = 'gameover';
              const prevBest = progressRef.current.bestDistance;
              const runSummary = buildRunSummary({
                distance: sim.distance,
                peakBpm: sim.peakBpm,
                coinsEarned: sim.runCoins,
                timeoutsTriggered: sim.timeoutsTriggered,
                themeAtEnd: sim.activeTheme,
                previousBest: prevBest,
              });

              const updatedProgress: PersistedProgress = {
                ...progressRef.current,
                bestDistance: Math.max(prevBest, runSummary.distance),
                highestPeakBpm: Math.max(
                  progressRef.current.highestPeakBpm,
                  runSummary.peakBpm,
                ),
                totalCoins:
                  progressRef.current.totalCoins + runSummary.coinsEarned,
              };
              saveProgress(updatedProgress);
              setProgress(updatedProgress);
              setSummary(runSummary);
              setPhase('gameover');
              syncDocumentState('gameover');
            }
          }
        } else {
          const diff = computeDifficulty(sim.distance);
          const speedZ = diff.speedZPerSec;
          const speedNorm = Math.min(1, (speedZ - 0.42) / 0.34);

          sim.distance += speedZ * 42 * dt;
          sim.scrollDistance += speedZ * 26 * dt;
          sim.activeTheme = resolveThemeForDistance(
            sim.baseTheme,
            sim.distance,
            sim.shuffleMode,
          );

          sim.bpm = computePassiveBpmDrift(sim.bpm, speedNorm, dt);
          sim.peakBpm = Math.max(sim.peakBpm, sim.bpm);

          // Theme 5 (Silent Exam Hall): decay noise meter & librarian glare timer
          if (sim.activeTheme === 'exam-hall') {
            sim.noiseLevel = decayNoiseMeter(sim.noiseLevel, dt);
          } else {
            sim.noiseLevel = 0;
          }
          if (sim.librarianTimer > 0) {
            sim.librarianTimer = Math.max(0, sim.librarianTimer - dt);
          }

          // Theme 4 (Software Update Nightmare): periodic "Updating: 99%" bar covering bottom track
          if (sim.updateBarTimer > 0) {
            sim.updateBarTimer = Math.max(0, sim.updateBarTimer - dt);
          } else if (sim.activeTheme === 'software-update') {
            sim.updateBarCooldown -= dt;
            if (sim.updateBarCooldown <= 0) {
              sim.updateBarTimer = 2.6;
              sim.updateBarCooldown = 8 + Math.random() * 5;
            }
          }

          const isSlippery = sim.activeSabotage?.type === 'slippery-floor';
          if (isSlippery) {
            const accel = (sim.player.lane - sim.player.visualLane) * 32;
            sim.player.laneVelocity =
              (sim.player.laneVelocity + accel * dt) * Math.exp(-5.4 * dt);
            sim.player.visualLane += sim.player.laneVelocity * dt;
          } else {
            sim.player.visualLane +=
              (sim.player.lane - sim.player.visualLane) * Math.min(1, dt * 16);
            sim.player.laneVelocity = 0;
          }

          if (sim.player.isJumping) {
            sim.player.yOffset += sim.player.vy * dt;
            sim.player.vy -= 9.8 * dt;
            if (sim.player.yOffset <= 0) {
              sim.player.yOffset = 0;
              sim.player.vy = 0;
              sim.player.isJumping = false;
              sim.player.squashX = 1.2;
              sim.player.squashY = 0.8;
            }
          }

          if (sim.player.slideTimer > 0) {
            sim.player.slideTimer = Math.max(0, sim.player.slideTimer - dt);
          }
          sim.player.squashX += (1 - sim.player.squashX) * Math.min(1, dt * 12);
          sim.player.squashY += (1 - sim.player.squashY) * Math.min(1, dt * 12);
          sim.player.runCycle += speedZ * 26 * dt;

          sim.quoteTimer -= dt;
          if (sim.quoteTimer <= 0) {
            sim.quoteTimer = 5.5 + Math.random() * 2.5;
            sim.zenQuoteIndex =
              (sim.zenQuoteIndex + 1) % PATRONIZING_ZEN_QUOTES.length;
          }

          if (sim.karmaPopupTimer > 0) {
            sim.karmaPopupTimer -= dt;
            if (sim.karmaPopupTimer <= 0) {
              sim.karmaPopup = null;
            }
          }

          if (sim.activeSabotage) {
            sim.activeSabotage.remaining -= dt;
            if (sim.activeSabotage.remaining <= 0) {
              sim.activeSabotage = null;
            }
          } else {
            sim.sabotageCooldown -= dt;
            if (sim.sabotageCooldown <= 0) {
              const nextSab = pickNextSabotage(sim.lastSabotage, Math.random());
              sim.lastSabotage = nextSab;
              sim.sabotageCooldown = 12 + Math.random() * 6;

              if (nextSab === 'embrace-change') {
                sim.activeSabotage = {
                  type: 'embrace-change',
                  duration: 4.0,
                  remaining: 4.0,
                };
                audioRef.current.playSabotageGlissando(true);
              } else if (nextSab === 'fake-toast') {
                sim.activeSabotage = {
                  type: 'fake-toast',
                  duration: 2.5,
                  remaining: 2.5,
                  toastVariant: Math.random() < 0.7 ? 'battery' : 'update',
                };
                audioRef.current.playSabotageGlissando(false);
              } else {
                sim.activeSabotage = {
                  type: 'slippery-floor',
                  duration: 3.0,
                  remaining: 3.0,
                };
                audioRef.current.playSabotageGlissando(false);
              }
            }
          }

          sim.spawnTimer -= dt;
          if (sim.spawnTimer <= 0) {
            sim.spawnTimer = diff.spawnIntervalSec * (0.88 + Math.random() * 0.25);
            spawnPattern(sim, diff.multiLaneChance);
          }

          for (const obs of sim.obstacles) {
            obs.z -= speedZ * dt;

            if (
              sim.activeTheme === 'monday-traffic' &&
              obs.kind === 'full' &&
              !obs.swerved &&
              obs.swerveTargetLane === null &&
              obs.z < 0.62 &&
              obs.z > 0.42 &&
              obs.lane !== sim.player.lane &&
              Math.abs(obs.lane - sim.player.lane) === 1 &&
              Math.random() < 0.35 * dt * 8
            ) {
              obs.swerveTargetLane = sim.player.lane;
              obs.swerveWarningTimer = 0.6;
            }

            if (obs.swerveWarningTimer > 0) {
              obs.swerveWarningTimer -= dt;
              if (obs.swerveWarningTimer <= 0 && obs.swerveTargetLane !== null) {
                obs.targetLane = obs.swerveTargetLane;
                obs.swerved = true;
              }
            }

            if (obs.swerved && obs.laneLerp < 1) {
              obs.laneLerp = Math.min(1, obs.laneLerp + dt * 5.5);
            }

            if (checkObstacleCollision(sim.player, obs)) {
              sim.hitstopTimer = 0.06;
              sim.defeatBeatTimer = 0.48;
              sim.shakeTrauma = 1.0;
              sim.hitFlashAlpha = 0.55;
              const pCenter = rendererRef.current.projectPlayerCenter(
                sim.player.visualLane,
                sim.player.yOffset,
                viewW,
                viewH,
              );
              rendererRef.current.spawnBurst(
                pCenter.x,
                pCenter.y,
                18,
                '#E89890',
                150,
              );
              audioRef.current.playCollisionDeflate();
              break;
            }
          }
          sim.obstacles = sim.obstacles.filter((o) => o.z > -0.15);

          for (const coin of sim.coins) {
            if (coin.collected) continue;
            coin.z -= speedZ * dt;

            if (
              sim.activeTheme === 'customer-support' &&
              !coin.dodged &&
              coin.z < 0.34 &&
              coin.z > 0.22 &&
              coin.lane === sim.player.lane &&
              Math.random() < 0.4
            ) {
              coin.dodged = true;
              const alt =
                coin.lane === 0
                  ? 1
                  : coin.lane === 2
                    ? 1
                    : Math.random() < 0.5
                      ? 0
                      : 2;
              coin.lane = alt as LaneIndex;
            }

            coin.visualLane +=
              (coin.lane - coin.visualLane) * Math.min(1, dt * 12);

            if (checkCoinCollection(sim.player, coin.visualLane, coin.z)) {
              coin.collected = true;
              sim.runCoins += 1;
              sim.bpm = Math.max(MIN_BPM, sim.bpm - 2);
              const pCenter = rendererRef.current.projectPlayerCenter(
                coin.visualLane,
                0.25,
                viewW,
                viewH,
              );
              rendererRef.current.spawnBurst(
                pCenter.x,
                pCenter.y,
                6,
                '#F7E39C',
                85,
              );
              audioRef.current.playSingingBowl();
            }
          }
          sim.coins = sim.coins.filter((c) => !c.collected && c.z > -0.1);

          if (sim.blossoms.length > 0) {
            for (const b of sim.blossoms) {
              b.x += b.vx * dt;
              b.y += b.vy * dt;
              b.rotation += b.vRot * dt;
              b.alpha -= dt * 0.28;
            }
            sim.blossoms = sim.blossoms.filter(
              (b) => b.alpha > 0.02 && b.y < viewH + 40,
            );
          }
        }
      }

      const shakeMag = sim.shakeTrauma * sim.shakeTrauma * 9;
      const shakeX = (Math.random() * 2 - 1) * shakeMag;
      const shakeY = (Math.random() * 2 - 1) * shakeMag;

      rendererRef.current.render({
        ctx,
        width: viewW,
        height: viewH,
        themeId: sim.activeTheme,
        scrollDistance: sim.scrollDistance,
        timeSec: sim.timeSec,
        player: sim.player,
        obstacles: sim.obstacles,
        coins: sim.coins,
        blossoms: sim.blossoms,
        activeSabotage: sim.activeSabotage,
        updateBarTimer: sim.updateBarTimer,
        librarianTimer: sim.librarianTimer,
        shakeX,
        shakeY,
        hitFlashAlpha: sim.hitFlashAlpha,
      });

      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.14 && (sim.phase === 'playing' || sim.phase === 'timeout')) {
        hudSyncAccum = 0;
        pushHudSnapshot(sim);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [pushHudSnapshot, syncDocumentState]);

  return (
    <main className="flex h-[100dvh] w-full items-center justify-center overflow-hidden bg-[#EAE5DA]">
      <div
        ref={stageRef}
        className="relative h-full w-full overflow-hidden bg-[#F4F1EA] sm:h-[min(94dvh,860px)] sm:max-w-[calc(100vw-24px)] sm:w-auto sm:aspect-[9/16] sm:rounded-[32px] sm:border sm:border-[#26322B]/12 sm:shadow-[0_24px_64px_rgba(35,49,40,0.16)]"
      >
        <canvas
          ref={canvasRef}
          data-testid="zenless-canvas"
          className="block h-full w-full touch-none"
        />

        {phase === 'title' && (
          <TitleScreen
            progress={progress}
            previewTheme={previewTheme}
            onBrowseTheme={browseTheme}
            onUnlockTheme={handleUnlockTheme}
            onToggleShuffle={toggleShuffleMode}
            onToggleMute={toggleMute}
            onMenuInteract={handleMenuInteract}
            onStart={() => startRun(true)}
          />
        )}

        {(phase === 'playing' || phase === 'timeout' || phase === 'paused') && (
          <GameHud
            hud={hud}
            phase={phase}
            muted={progress.muted}
            onToggleMute={toggleMute}
            onPause={togglePause}
            onBreathHoldStart={() => {
              simRef.current.isHoldingBreath = true;
              pushHudSnapshot(simRef.current);
            }}
            onBreathHoldEnd={() => {
              simRef.current.isHoldingBreath = false;
              pushHudSnapshot(simRef.current);
            }}
          />
        )}

        {phase === 'paused' && (
          <PauseModal
            distance={hud.distance}
            bpm={hud.bpm}
            onResume={togglePause}
            onRestart={() => startRun(true)}
            onQuitToTitle={quitToTitle}
          />
        )}

        {phase === 'gameover' && summary && (
          <SessionSummaryModal
            summary={summary}
            onPlayAgain={() => startRun(true)}
            onRageQuit={quitToTitle}
          />
        )}
      </div>
    </main>
  );
}
