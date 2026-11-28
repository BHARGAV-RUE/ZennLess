import type { ThemeId, ThemePalette } from './types';

export const SWIPE_THRESHOLD_PX = 30;
export const AGGRESSIVE_TAP_WINDOW_MS = 1500;
export const AGGRESSIVE_TAP_MAX_COUNT = 4;
export const RAGE_SPIKE_BPM = 15;
export const MIN_BPM = 60;
export const MAX_BPM = 180;
export const FORCED_TIMEOUT_SECONDS = 4.0;
export const SHUFFLE_SHIFT_METERS = 400;

export const THEMES: Record<ThemeId, ThemePalette> = {
  'zen-garden': {
    id: 'zen-garden',
    name: 'The Zen Garden',
    subtitle: 'Fake Serenity',
    tagline: 'Blossom petals drift gently over unavoidable bamboo.',
    unlockCost: 0,
    skyTop: '#DDE8E1',
    skyBottom: '#F5EFE6',
    horizonGlow: '#F8D8DF',
    groundOuter: '#C9D9C8',
    trackBase: '#E9E4D8',
    trackStripe: '#DFD8C8',
    laneDivider: 'rgba(116, 138, 121, 0.35)',
    accentPrimary: '#5D866C',
    accentSecondary: '#E7A1B0',
    obstacleLowColor: '#7B9B71',
    obstacleOverheadColor: '#C47E7E',
    obstacleFullColor: '#738276',
    uiSurface: 'rgba(247, 244, 237, 0.90)',
    uiInk: '#25332A',
    uiMuted: '#5D6E62',
  },
  'monday-traffic': {
    id: 'monday-traffic',
    name: 'Monday Morning Traffic',
    subtitle: 'Mindful Gridlock',
    tagline: 'Pastel commuters who never learned how blinkers work.',
    unlockCost: 10,
    skyTop: '#D4E4EE',
    skyBottom: '#F2ECE4',
    horizonGlow: '#F5D6B8',
    groundOuter: '#C4CED3',
    trackBase: '#D6DBE0',
    trackStripe: '#C8CFD6',
    laneDivider: 'rgba(255, 255, 255, 0.72)',
    accentPrimary: '#547A8F',
    accentSecondary: '#E2956B',
    obstacleLowColor: '#E59560',
    obstacleOverheadColor: '#5B8078',
    obstacleFullColor: '#8B9BB4',
    uiSurface: 'rgba(242, 245, 248, 0.90)',
    uiInk: '#22313B',
    uiMuted: '#5B6C77',
  },
  'customer-support': {
    id: 'customer-support',
    name: 'Customer Support Hold',
    subtitle: 'Your Call Is Important',
    tagline: 'Soothing hold music while Zen Coins dodge your fingers.',
    unlockCost: 20,
    skyTop: '#DCE7F7',
    skyBottom: '#F4F7FC',
    horizonGlow: '#D5D0EE',
    groundOuter: '#E3EAF6',
    trackBase: '#F7F9FD',
    trackStripe: '#EBF0FA',
    laneDivider: 'rgba(128, 152, 204, 0.38)',
    accentPrimary: '#5B74A8',
    accentSecondary: '#9D8AC7',
    obstacleLowColor: '#D67B7B',
    obstacleOverheadColor: '#6D85B8',
    obstacleFullColor: '#8D82B8',
    uiSurface: 'rgba(246, 248, 253, 0.92)',
    uiInk: '#242D42',
    uiMuted: '#636E87',
  },
  'software-update': {
    id: 'software-update',
    name: 'Software Update Nightmare',
    subtitle: 'Restart Required',
    tagline: 'Dark-mode UI grid where 99% updates hide incoming popups.',
    unlockCost: 35,
    isDarkSurface: true,
    skyTop: '#141B2D',
    skyBottom: '#1E2942',
    horizonGlow: '#314570',
    groundOuter: '#111827',
    trackBase: '#1B2438',
    trackStripe: '#222E47',
    laneDivider: 'rgba(125, 211, 252, 0.32)',
    accentPrimary: '#6388C8',
    accentSecondary: '#86BBD8',
    obstacleLowColor: '#60A5FA',
    obstacleOverheadColor: '#818CF8',
    obstacleFullColor: '#F87171',
    uiSurface: 'rgba(244, 246, 252, 0.92)',
    uiInk: '#20293D',
    uiMuted: '#586580',
  },
  'exam-hall': {
    id: 'exam-hall',
    name: 'Silent Exam Hall',
    subtitle: 'Whisper Quiet',
    tagline: 'Fast swipes spike the Noise Meter and summon the librarian.',
    unlockCost: 50,
    skyTop: '#E7DEC8',
    skyBottom: '#F5EFE2',
    horizonGlow: '#F7E7C4',
    groundOuter: '#B89E7C',
    trackBase: '#CFAE84',
    trackStripe: '#C29E72',
    laneDivider: 'rgba(104, 76, 46, 0.28)',
    accentPrimary: '#6A836B',
    accentSecondary: '#D69F7E',
    obstacleLowColor: '#8B9D77',
    obstacleOverheadColor: '#5E7C6D',
    obstacleFullColor: '#9D795D',
    uiSurface: 'rgba(249, 245, 236, 0.92)',
    uiInk: '#2D2720',
    uiMuted: '#6B6052',
  },
};

export const THEME_ORDER: ThemeId[] = [
  'zen-garden',
  'monday-traffic',
  'customer-support',
  'software-update',
  'exam-hall',
];

export const PATRONIZING_ZEN_QUOTES: string[] = [
  "Breathe in... it's only a game.",
  'Your reflexes are... wonderfully unique.',
  'Frustration is an optional subscription.',
  'Notice the obstacle. Become the obstacle.',
  'Tension is who you think you should be.',
  'Perhaps try blinking less aggressively.',
  'That lane looked nicer anyway, right?',
  'Inner peace does not require a high score.',
  'Every near-miss is a gift of character.',
  'Observe your thumb. Forgive your thumb.',
  'You are safe. The obstacles cannot hurt your soul.',
  'Please hold. Your enlightenment is next in queue.',
];

export const KARMA_POPUPS = {
  rapidTap: 'Whoa there! Aggressive tapping hurts your karma.',
  midAirSwipe: 'Mid-air flailing? Let gravity hold you gently.',
};

export const WELLNESS_TOASTS = {
  battery: {
    title: 'Mindfulness Check-In',
    body: 'Inner Peace Battery: 1% — Please inhale',
  },
  update: {
    title: 'Serenity Companion',
    body: 'Patience Sync: 99% — Please remain calm',
  },
};

export const RAGE_QUIT_DODGE_QUIPS: string[] = [
  'Running from your feelings?',
  'Once more, with mindfulness.',
];
