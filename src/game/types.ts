export type ThemeId =
  | 'zen-garden'
  | 'monday-traffic'
  | 'customer-support'
  | 'software-update'
  | 'exam-hall';

export type GamePhase = 'title' | 'playing' | 'paused' | 'timeout' | 'gameover';

export type LaneIndex = 0 | 1 | 2;

export type ObstacleKind = 'low' | 'overhead' | 'full';

export type SabotageType = 'embrace-change' | 'fake-toast' | 'slippery-floor';

export type SwipeDirection = 'left' | 'right' | 'up' | 'down' | 'tap';

export interface ThemePalette {
  id: ThemeId;
  name: string;
  subtitle: string;
  tagline: string;
  unlockCost: number;
  isDarkSurface?: boolean;
  skyTop: string;
  skyBottom: string;
  horizonGlow: string;
  groundOuter: string;
  trackBase: string;
  trackStripe: string;
  laneDivider: string;
  accentPrimary: string;
  accentSecondary: string;
  obstacleLowColor: string;
  obstacleOverheadColor: string;
  obstacleFullColor: string;
  uiSurface: string;
  uiInk: string;
  uiMuted: string;
}

export interface ObstacleEntity {
  id: number;
  lane: LaneIndex;
  targetLane: LaneIndex;
  laneLerp: number;
  z: number; // 0 = player plane, 1 = horizon spawn
  kind: ObstacleKind;
  variant: number;
  swerved: boolean;
  swerveWarningTimer: number; // >0 means blinker warning active (0.6s)
  swerveTargetLane: LaneIndex | null;
  passed: boolean;
}

export interface CoinEntity {
  id: number;
  lane: LaneIndex;
  visualLane: number;
  z: number;
  bobPhase: number;
  collected: boolean;
  dodged: boolean; // For Customer Support Hold coin-dodge sabotage
}

export interface BlossomVeil {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vRot: number;
  alpha: number;
}

export interface PlayerState {
  lane: LaneIndex;
  visualLane: number;
  laneVelocity: number;
  yOffset: number; // >0 when jumping
  vy: number;
  isJumping: boolean;
  slideTimer: number; // >0 when sliding
  squashX: number;
  squashY: number;
  runCycle: number;
}

export interface ActiveSabotage {
  type: SabotageType;
  remaining: number;
  duration: number;
  toastVariant?: 'battery' | 'update';
}

export interface PersistedProgress {
  bestDistance: number;
  highestPeakBpm: number;
  totalCoins: number;
  unlockedThemes: ThemeId[];
  selectedTheme: ThemeId;
  shuffleMode: boolean;
  muted: boolean;
}

export interface RunSummary {
  distance: number;
  peakBpm: number;
  coinsEarned: number;
  zenRating: string;
  ratingNote: string;
  themeAtEnd: ThemeId;
  isNewBest: boolean;
}

export interface HudSnapshot {
  distance: number;
  runCoins: number;
  totalCoins: number;
  bpm: number;
  peakBpm: number;
  themeId: ThemeId;
  zenQuote: string;
  karmaPopup: string | null;
  sabotageLabel: string | null;
  activeToast: { title: string; body: string; kind: 'battery' | 'update' } | null;
  timeoutRemaining: number;
  timeoutProgress: number;
  isHoldingBreath: boolean;
  invertedControls: boolean;
  slipperyFloor: boolean;
  noiseLevel: number; // 0..100 for Silent Exam Hall
  librarianActive: boolean;
}
