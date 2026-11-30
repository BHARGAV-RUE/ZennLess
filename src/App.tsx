import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseModal } from './components/PauseModal';
import { SessionSummaryModal } from './components/SessionSummaryModal';
import { ShowdownOverlay } from './components/ShowdownOverlay';
import { SplashIntro } from './components/SplashIntro';
import { TitleScreen } from './components/TitleScreen';
import { ZenAudioEngine } from './game/audio';
import {
  CONTINUE_SHIELD_SECONDS,
  FORCED_TIMEOUT_SECONDS,
  JUMP_GRAVITY,
  JUMP_VELOCITY,
  KARMA_POPUPS,
  MID_AIR_JUMP_SPIKE_BPM,
  MIN_BPM,
  PATRONIZING_ZEN_QUOTES,
  RAGE_SPIKE_BPM,
  RISHI_DISTRACTING_ADVICE,
  SWIPE_THRESHOLD_PX,
  THEME_ORDER,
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
  SaintRankId,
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
  peakWhooshTimer: number;
  peakWhooshTriggeredForJump: boolean;
  jumpBufferTimer: number;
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
  runHighestRank: SaintRankId | null;
  rankToast: { title: string; meters: number } | null;
  rankToastTimer: number;
  lastLateTeaseMilestone: number;
  lateRunToast: string | null;
  lateRunToastTimer: number;
  rishiAdviceTimer: number;
  rishiAdviceText: string;
  rishiAdviceCooldown: number;
  showdownTriggered: boolean;
  showdownTimeSec: number;
  invulnerableTimer: number;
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
    peakWhooshTimer: 0,
    peakWhooshTriggeredForJump: false,
    jumpBufferTimer: 0,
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
    runHighestRank: null,
    rankToast: null,
    rankToastTimer: 0,
    lastLateTeaseMilestone: 0,
    lateRunToast: null,
    lateRunToastTimer: 0,
    rishiAdviceTimer: 0,
    rishiAdviceText: RISHI_DISTRACTING_ADVICE[0],
    rishiAdviceCooldown: 5,
    showdownTriggered: false,
    showdownTimeSec: 0,
    invulnerableTimer: 0,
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
  const [splashPhase, setSplashPhase] = useState<'active' | 'exiting' | 'done'>(() => {
    if (
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('autostart') === '1'
    ) {
      return 'done';
    }
    return 'active';
  });
  const [enteredFromSplash, setEnteredFromSplash] = useState(false);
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
    rankToast: null,
    lateRunToast: null,
    invulnerableRemaining: 0,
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
  const splashPhaseRef = useRef<'active' | 'exiting' | 'done'>(splashPhase);
  const splashTimerRef = useRef<number | null>(null);
  const simRef = useRef<SimState>(createInitialSim(progress, previewTheme));

  progressRef.current = progress;
  previewThemeRef.current = previewTheme;
  splashPhaseRef.current = splashPhase;

  useEffect(() => {
    audioRef.current.setMuted(progress.muted);
  }, [progress.muted]);

  useEffect(() => {
    return () => {
      if (splashTimerRef.current !== null) {
        window.clearTimeout(splashTimerRef.current);
      }
    };
  }, []);

  const syncDocumentState = useCallback((nextPhase: GamePhase) => {
    if (splashPhaseRef.current === 'active' && nextPhase === 'title') {
      document.body.dataset.state = 'splash';
      delete document.body.dataset.substate;
      return;
    }
    document.body.dataset.state = nextPhase === 'timeout' ? 'playing' : nextPhase;
    if (nextPhase === 'timeout') {
      document.body.dataset.substate = 'timeout';
    } else {
      delete document.body.dataset.substate;
    }
  }, []);

  const handleDismissSplash = useCallback(() => {
    if (splashPhaseRef.current !== 'active') return;
    splashPhaseRef.current = 'exiting';
    audioRef.current.unlock();
    audioRef.current.playSingingBowl();
    audioRef.current.startMenuMusic();
    setEnteredFromSplash(true);
    setSplashPhase('exiting');
    syncDocumentState('title');

    if (splashTimerRef.current !== null) {
      window.clearTimeout(splashTimerRef.current);
    }
    splashTimerRef.current = window.setTimeout(() => {
      splashPhaseRef.current = 'done';
      setSplashPhase('done');
      splashTimerRef.current = null;
    }, 520);
  }, [syncDocumentState]);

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
      rankToast: sim.rankToast,
      lateRunToast: sim.lateRunToast,
      invulnerableRemaining: Math.max(0, sim.invulnerableTimer),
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
    (sim: SimState, message: string, bpmDelta: number = RAGE_SPIKE_BPM) => {
      const { nextBpm, triggeredTimeout } = applyBpmDelta(
        sim.bpm,
        bpmDelta,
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
    (
      fromUserGesture = true,
      options?: { startDistance?: number; forceTheme?: ThemeId },
    ) => {
      if (fromUserGesture) {
        audioRef.current.unlock();
      }
      audioRef.current.fadeOutAndStopMenuMusic(360);

      const p = progressRef.current;
      const chosenTheme = options?.forceTheme
        ? options.forceTheme
        : isThemeUnlocked(p, previewThemeRef.current)
          ? previewThemeRef.current
          : p.shuffleMode
            ? previewThemeRef.current
            : p.selectedTheme;

      const fresh = createInitialSim(p, chosenTheme);
      fresh.baseTheme = chosenTheme;
      fresh.activeTheme = chosenTheme;
      if (
        typeof options?.startDistance === 'number' &&
        Number.isFinite(options.startDistance) &&
        options.startDistance > 0
      ) {
        const d = options.startDistance;
        fresh.distance = d;
        fresh.runHighestRank = getRankForDistance(d)?.id ?? null;
        fresh.showdownTriggered = d >= 25000;
        if (d >= 15000) {
          fresh.lastLateTeaseMilestone =
            15000 + Math.floor((d - 15000) / 2000) * 2000;
        }
        fresh.activeTheme = resolveThemeForDistance(
          chosenTheme,
          d,
          fresh.shuffleMode,
        );
      }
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

  const handleContinueEndless = useCallback(() => {
    const sim = simRef.current;
    if (sim.phase !== 'showdown') return;
    sim.obstacles = [];
    sim.coins = [];
    sim.invulnerableTimer = CONTINUE_SHIELD_SECONDS;
    sim.spawnTimer = 1.1;
    sim.phase = 'playing';
    setPhase('playing');
    syncDocumentState('playing');
    pushHudSnapshot(sim);
  }, [pushHudSnapshot, syncDocumentState]);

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

      const nearLandingBuffer =
        direction === 'up' &&
        sim.player.isJumping &&
        sim.player.vy < 0 &&
        sim.player.yOffset <= 0.16;

      if (nearLandingBuffer) {
        sim.jumpBufferTimer = 0.14;
      } else if (isAggressiveMidAirSwipe(sim.player, direction)) {
        triggerAggressionSpike(sim, KARMA_POPUPS.midAirSwipe, MID_AIR_JUMP_SPIKE_BPM);
      }

      const inverted = sim.activeSabotage?.type === 'embrace-change';

      if (direction === 'left' || direction === 'right') {
        const delta = resolveLaneDelta(direction, inverted);
        const nextLane = clampLane(sim.player.lane + delta);
        if (nextLane !== sim.player.lane) {
          sim.player.lane = nextLane;
          sim.player.squashX = 1.18;
          sim.player.squashY = 0.88;
          audioRef.current.playKalimbaPluck('lane');
        }
      } else if (direction === 'up') {
        if (!sim.player.isJumping && sim.player.yOffset <= 0.02) {
          sim.player.isJumping = true;
          sim.player.vy = JUMP_VELOCITY;
          sim.player.slideTimer = 0;
          sim.jumpBufferTimer = 0;
          sim.peakWhooshTriggeredForJump = false;
          sim.player.squashX = 0.84;
          sim.player.squashY = 1.2;
          audioRef.current.playBambooJumpWhoosh();
        }
      } else if (direction === 'down') {
        sim.jumpBufferTimer = 0;
        if (sim.player.isJumping) {
          // Immediate fast-fall slam straight into a crouch/slide
          sim.player.vy = Math.min(sim.player.vy, -8.5);
          sim.player.yOffset = Math.min(sim.player.yOffset, 0.22);
          sim.peakWhooshTimer = 0;
          sim.peakWhooshTriggeredForJump = true;
        }
        sim.player.slideTimer = 0.65;
        sim.player.squashX = 1.24;
        sim.player.squashY = 0.68;
        audioRef.current.playKalimbaPluck('slide');
      }
    },
    [triggerAggressionSpike],
  );

  // Support ?autostart=1 (plus optional ?startDistance= & ?theme= for verification) on load
  useEffect(() => {
    syncDocumentState('title');
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const startParam = Number(params.get('startDistance'));
      const themeParam = params.get('theme') as ThemeId | null;
      const forceTheme =
        themeParam && THEME_ORDER.includes(themeParam) ? themeParam : undefined;
      startRun(false, {
        startDistance:
          Number.isFinite(startParam) && startParam > 0 ? startParam : undefined,
        forceTheme,
      });
    }
  }, [startRun, syncDocumentState]);

  // Keyboard shortcuts & controls
  useEffect(() => {
    let lastKeyTime = 0;
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      const sim = simRef.current;

      if (sim.phase === 'title') {
        if (splashPhaseRef.current === 'active') {
          if (key === 'Enter' || key === ' ') {
            e.preventDefault();
            handleDismissSplash();
          }
          return;
        }
        audioRef.current.startMenuMusic();
      }

      if (key === 'm' || key === 'M') {
        toggleMute();
        return;
      }

      if (sim.phase === 'title') {
        if (splashPhaseRef.current !== 'done') return;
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
  }, [applyPlayerAction, handleDismissSplash, startRun, toggleMute, togglePause]);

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
      if ((e.target as HTMLElement | null)?.closest('button')) return;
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
      if ((e.target as HTMLElement | null)?.closest('button')) return;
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
      if ((e.target as HTMLElement | null)?.closest('button')) return;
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
      if ((e.target as HTMLElement | null)?.closest('button')) return;
      if (e.pointerType === 'touch') return;
      if (simRef.current.phase !== 'playing') return;
      audioRef.current.unlock();
      pointerDown = true;
      pStartX = e.clientX;
      pStartY = e.clientY;
      pStartMs = performance.now();
    };

    const onPointerUp = (e: PointerEvent) => {
      if ((e.target as HTMLElement | null)?.closest('button')) return;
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
      const pattern = generateObstaclePattern({
        multiLaneChance,
        randLaneA: Math.random(),
        randKindA: Math.random(),
        randMulti: Math.random(),
        randLaneB: Math.random(),
        randKindB: Math.random(),
        randCoin: Math.random(),
      });

      for (const item of pattern.obstacles) {
        sim.obstacles.push({
          id: sim.nextEntityId++,
          lane: item.lane,
          targetLane: item.lane,
          laneLerp: 0,
          z: 1.0,
          kind: item.kind,
          variant: Math.floor(Math.random() * 4),
          swerved: false,
          swerveWarningTimer: 0,
          swerveTargetLane: null,
          passed: false,
        });
      }

      sim.coins.push({
        id: sim.nextEntityId++,
        lane: pattern.coinLane,
        visualLane: pattern.coinLane,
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
            kind: 'petal',
          });
        }
      }

      // Theme 6 (The Saint's Trial) sabotage: "Spiritual Distraction" golden petals & "Inner Peace" scrolls
      if (sim.activeTheme === 'saints-trial' && Math.random() < 0.34) {
        for (let i = 0; i < 8; i++) {
          sim.blossoms.push({
            x: viewW * (0.12 + Math.random() * 0.76),
            y: viewH * (0.2 + Math.random() * 0.25),
            vx: (Math.random() - 0.5) * 28,
            vy: 32 + Math.random() * 28,
            size: 11 + Math.random() * 11,
            rotation: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 3,
            alpha: 0.78 + Math.random() * 0.2,
            kind: 'golden-petal',
          });
        }
        if (Math.random() < 0.65) {
          sim.blossoms.push({
            x: viewW * (0.26 + Math.random() * 0.48),
            y: viewH * 0.28,
            vx: (Math.random() - 0.5) * 18,
            vy: 42 + Math.random() * 16,
            size: 18,
            rotation: (Math.random() - 0.5) * 0.16,
            vRot: (Math.random() - 0.5) * 0.22,
            alpha: 0.94,
            kind: 'scroll',
            label: 'Inner Peace',
          });
        }
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      const sim = simRef.current;

      if (sim.phase !== 'paused') {
        rendererRef.current.updateParticles(dt);
        sim.shakeTrauma = Math.max(0, sim.shakeTrauma - dt * 1.9);
        sim.hitFlashAlpha = Math.max(0, sim.hitFlashAlpha - dt * 2.4);
      }

      if (sim.phase === 'title') {
        sim.timeSec += dt;
        sim.scrollDistance += dt * 4.5;
        sim.player.runCycle += dt * 5.2;
      } else if (sim.phase === 'showdown') {
        sim.timeSec += dt;
        sim.showdownTimeSec += dt;
        sim.scrollDistance += dt * 2.2;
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
                highestRankAchieved: sim.runHighestRank,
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
                highestRank: getHigherRank(
                  progressRef.current.highestRank,
                  runSummary.highestRankAchieved,
                ),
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

          if (sim.invulnerableTimer > 0) {
            sim.invulnerableTimer = Math.max(0, sim.invulnerableTimer - dt);
          }
          if (sim.rankToastTimer > 0) {
            sim.rankToastTimer = Math.max(0, sim.rankToastTimer - dt);
            if (sim.rankToastTimer <= 0) {
              sim.rankToast = null;
            }
          }
          if (sim.lateRunToastTimer > 0) {
            sim.lateRunToastTimer = Math.max(0, sim.lateRunToastTimer - dt);
            if (sim.lateRunToastTimer <= 0) {
              sim.lateRunToast = null;
            }
          }

          // Saint / Rishi Rank milestone check (1,000m .. 10,000m)
          const unlockedRank = getNextUnlockedRank(sim.runHighestRank, sim.distance);
          if (unlockedRank) {
            sim.runHighestRank = unlockedRank.id;
            sim.rankToast = {
              title: unlockedRank.title,
              meters: unlockedRank.thresholdMeters,
            };
            sim.rankToastTimer = 1.5;
            audioRef.current.playSingingBowl();

            const nextBestRank = getHigherRank(
              progressRef.current.highestRank,
              unlockedRank.id,
            );
            if (nextBestRank !== progressRef.current.highestRank) {
              const updated = {
                ...progressRef.current,
                highestRank: nextBestRank,
              };
              saveProgress(updated);
              setProgress(updated);
            }
            pushHudSnapshot(sim);
          }

          // 15,000m+ Mid-Run Teasing Pop-Ups every 2,000m
          const lateTease = getLateRunTeaseMilestone(
            sim.distance,
            sim.lastLateTeaseMilestone,
          );
          if (lateTease) {
            sim.lastLateTeaseMilestone = lateTease.milestone;
            sim.lateRunToast = lateTease.message;
            sim.lateRunToastTimer = 3.5;
            pushHudSnapshot(sim);
          }

          // 25,000m Ultimate Enlightenment Showdown (triggers once per run, then continues infinitely)
          if (shouldTriggerShowdown(sim.distance, sim.showdownTriggered)) {
            sim.showdownTriggered = true;
            sim.obstacles = [];
            sim.coins = [];
            sim.activeSabotage = null;
            sim.showdownTimeSec = 0;
            sim.phase = 'showdown';
            audioRef.current.playSabotageGlissando(true);
            audioRef.current.playSingingBowl();

            const prev = progressRef.current;
            const updated: PersistedProgress = {
              ...prev,
              bestDistance: Math.max(prev.bestDistance, Math.round(sim.distance)),
              highestRank: getHigherRank(
                prev.highestRank,
                sim.runHighestRank ?? 'ultimate-zen-master',
              ),
              ultimateEnlightenmentBadge: true,
            };
            saveProgress(updated);
            setProgress(updated);
            setPhase('showdown');
            syncDocumentState('showdown');
            pushHudSnapshot(sim);
          }

          // Theme 6 (The Saint's Trial): Periodic calm Rishi background cameo
          if (sim.rishiAdviceTimer > 0) {
            sim.rishiAdviceTimer = Math.max(0, sim.rishiAdviceTimer - dt);
          } else if (sim.activeTheme === 'saints-trial') {
            sim.rishiAdviceCooldown -= dt;
            if (sim.rishiAdviceCooldown <= 0) {
              sim.rishiAdviceTimer = 2.8;
              sim.rishiAdviceCooldown = 6.5 + Math.random() * 4.5;
              sim.rishiAdviceText =
                RISHI_DISTRACTING_ADVICE[
                  Math.floor(Math.random() * RISHI_DISTRACTING_ADVICE.length)
                ];
            }
          }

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
            const laneStep = stepHorizontalLane(sim.player.visualLane, sim.player.lane, dt);
            sim.player.visualLane = laneStep.nextVisualLane;
            sim.player.laneVelocity = laneStep.laneVelocity;
          }

          if (sim.peakWhooshTimer > 0) {
            sim.peakWhooshTimer = Math.max(0, sim.peakWhooshTimer - dt);
          }
          if (sim.jumpBufferTimer > 0) {
            sim.jumpBufferTimer = Math.max(0, sim.jumpBufferTimer - dt);
          }

          if (sim.player.isJumping) {
            sim.player.yOffset += sim.player.vy * dt;
            sim.player.vy -= JUMP_GRAVITY * dt;
            if (
              !sim.peakWhooshTriggeredForJump &&
              sim.player.yOffset >= 0.56 &&
              sim.player.vy <= 0.6
            ) {
              sim.peakWhooshTriggeredForJump = true;
              sim.peakWhooshTimer = 0.2;
            }
            if (sim.player.yOffset <= 0) {
              sim.player.yOffset = 0;
              sim.player.vy = 0;
              sim.player.isJumping = false;
              sim.peakWhooshTriggeredForJump = false;
              if (sim.jumpBufferTimer > 0) {
                sim.jumpBufferTimer = 0;
                sim.player.isJumping = true;
                sim.player.vy = JUMP_VELOCITY;
                sim.player.slideTimer = 0;
                sim.player.squashX = 0.84;
                sim.player.squashY = 1.2;
                audioRef.current.playBambooJumpWhoosh();
              } else {
                sim.player.squashX = 1.22;
                sim.player.squashY = 0.78;
              }
            }
          }

          if (sim.player.slideTimer > 0) {
            sim.player.slideTimer = Math.max(0, sim.player.slideTimer - dt);
          }
          sim.player.squashX += (1 - sim.player.squashX) * Math.min(1, dt * 16);
          sim.player.squashY += (1 - sim.player.squashY) * Math.min(1, dt * 16);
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

            if (sim.invulnerableTimer <= 0 && checkObstacleCollision(sim.player, obs)) {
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
        rishiAdviceTimer: sim.rishiAdviceTimer,
        rishiAdviceText: sim.rishiAdviceText,
        showdownActive: sim.phase === 'showdown',
        showdownTimeSec: sim.showdownTimeSec,
        invulnerableRemaining: sim.invulnerableTimer,
        peakWhooshTimer: sim.peakWhooshTimer,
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

        {phase === 'title' && splashPhase !== 'active' && (
          <TitleScreen
            progress={progress}
            previewTheme={previewTheme}
            enteringFromSplash={enteredFromSplash}
            onBrowseTheme={browseTheme}
            onUnlockTheme={handleUnlockTheme}
            onToggleShuffle={toggleShuffleMode}
            onToggleMute={toggleMute}
            onMenuInteract={handleMenuInteract}
            onStart={() => {
              setEnteredFromSplash(false);
              startRun(true);
            }}
          />
        )}

        {phase === 'title' && splashPhase !== 'done' && (
          <SplashIntro
            exiting={splashPhase === 'exiting'}
            onDismiss={handleDismissSplash}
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

        {phase === 'showdown' && (
          <ShowdownOverlay
            onContinueEndless={handleContinueEndless}
            onReturnToTitle={quitToTitle}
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
