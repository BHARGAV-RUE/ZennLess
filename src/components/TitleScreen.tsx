import { Award, ChevronLeft, ChevronRight, Lock, Shuffle, Volume2, VolumeX } from 'lucide-react';
import { THEME_ORDER, THEMES } from '../game/constants';
import { getRankById } from '../game/logic';
import { isThemeUnlocked } from '../game/storage';
import type { PersistedProgress, ThemeId } from '../game/types';

interface TitleScreenProps {
  progress: PersistedProgress;
  previewTheme: ThemeId;
  enteringFromSplash?: boolean;
  onBrowseTheme: (themeId: ThemeId) => void;
  onUnlockTheme: (themeId: ThemeId) => void;
  onToggleShuffle: () => void;
  onToggleMute: () => void;
  onMenuInteract: () => void;
  onStart: () => void;
}

export function TitleScreen({
  progress,
  previewTheme,
  enteringFromSplash = false,
  onBrowseTheme,
  onUnlockTheme,
  onToggleShuffle,
  onToggleMute,
  onMenuInteract,
  onStart,
}: TitleScreenProps) {
  const currentIdx = Math.max(0, THEME_ORDER.indexOf(previewTheme));
  const activeTheme = THEMES[previewTheme];
  const unlocked = isThemeUnlocked(progress, previewTheme);
  const canAfford = progress.totalCoins >= activeTheme.unlockCost;
  const canStart = unlocked || progress.shuffleMode;
  const highestRank = getRankById(progress.highestRank);

  const handleCycleTheme = (delta: -1 | 1) => {
    onMenuInteract();
    const nextIdx =
      (currentIdx + delta + THEME_ORDER.length) % THEME_ORDER.length;
    onBrowseTheme(THEME_ORDER[nextIdx]);
  };

  return (
    <div
      onPointerDown={onMenuInteract}
      className={`pointer-events-auto absolute inset-0 z-20 flex flex-col justify-between px-5 py-6 ${
        enteringFromSplash ? 'animate-menu-float-up' : ''
      }`}
      style={{
        background:
          'linear-gradient(180deg, rgba(247,244,237,0.90) 0%, rgba(247,244,237,0.74) 48%, rgba(247,244,237,0.95) 100%)',
      }}
    >
      {/* Top utility row */}
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium tracking-wide text-[#5A6B5F]">
          Mindfulness Assessment
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.blur();
            onMenuInteract();
            onToggleMute();
          }}
          aria-label={progress.muted ? 'Unmute audio' : 'Mute audio'}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-[#26322B]/10 bg-[#FBF9F4]/92 text-[#26322B] shadow-sm transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#5D866C]"
        >
          {progress.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
      </div>

      {/* Center Emblem & Title Lockup */}
      <div className="my-auto flex flex-col items-center text-center">
        <svg
          viewBox="0 0 88 64"
          className="mb-2.5 h-12 w-18"
          aria-hidden="true"
        >
          <path
            d="M44 10 C51 22, 54 34, 44 46 C34 34, 37 22, 44 10 Z"
            fill={activeTheme.accentPrimary}
            fillOpacity="0.88"
          />
          <path
            d="M44 46 C30 42, 22 30, 22 18 C32 22, 40 31, 44 46 Z"
            fill={activeTheme.accentSecondary}
            fillOpacity="0.82"
          />
          <path
            d="M44 46 C58 42, 66 30, 66 18 C56 22, 48 31, 44 46 Z"
            fill={activeTheme.accentSecondary}
            fillOpacity="0.82"
          />
          <path
            d="M12 52 L31 52 L36 44 L41 57 L47 41 L52 52 L76 52"
            fill="none"
            stroke="#26322B"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.72"
          />
        </svg>

        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#233128]">
          ZENLESS
        </h1>

        {(progress.ultimateEnlightenmentBadge || highestRank) && (
          <div className="mt-1.5 flex flex-wrap items-center justify-center gap-1.5">
            {progress.ultimateEnlightenmentBadge && (
              <span
                data-testid="ultimate-enlightenment-badge"
                className="inline-flex items-center gap-1 rounded-full border border-[#D4972C]/45 bg-[#FDF2D4] px-2.5 py-0.5 text-[11px] font-semibold text-[#87560E] shadow-xs"
              >
                <Award size={12} aria-hidden="true" />
                <span>Ultimate Enlightenment</span>
              </span>
            )}
            {highestRank && (
              <span className="inline-flex items-center rounded-full border border-[#26322B]/12 bg-[#FAF7EE] px-2.5 py-0.5 text-[11px] font-medium text-[#56675C]">
                Rank: {highestRank.title}
              </span>
            )}
          </div>
        )}

        {/* Clean Unboxed Stats Strip */}
        <div className="mt-4 flex w-full items-center justify-center gap-5 border-y border-[#26322B]/10 py-2.5">
          <div className="flex flex-col items-center">
            <span className="text-[11px] font-medium text-[#5D6E62]">
              Best Distance
            </span>
            <span className="font-mono-num text-base font-semibold text-[#233128]">
              {progress.bestDistance}m
            </span>
          </div>
          <span className="h-6 w-px bg-[#26322B]/12" aria-hidden="true" />
          <div className="flex flex-col items-center">
            <span className="text-[11px] font-medium text-[#5D6E62]">
              Peak Heart Rate
            </span>
            <span className="font-mono-num text-base font-semibold text-[#233128]">
              {progress.highestPeakBpm} BPM
            </span>
          </div>
          <span className="h-6 w-px bg-[#26322B]/12" aria-hidden="true" />
          <div className="flex flex-col items-center">
            <span className="text-[11px] font-medium text-[#5D6E62]">
              Zen Lotus
            </span>
            <span className="font-mono-num text-base font-semibold text-[#233128]">
              {progress.totalCoins}
            </span>
          </div>
        </div>

        {/* 5-Theme Selector Carousel */}
        <div className="mt-4 w-full rounded-2xl border border-[#26322B]/10 bg-[#FCFBF7]/94 p-3.5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleCycleTheme(-1)}
              aria-label="Previous theme"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#26322B] transition-colors hover:bg-[#26322B]/5 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#5D866C]"
            >
              <ChevronLeft size={20} />
            </button>

            <div className="min-w-0 flex-1 text-center">
              <div className="flex items-center justify-center gap-1.5 text-xs font-medium text-[#5D6E62]">
                {!unlocked && <Lock size={12} aria-hidden="true" />}
                <span>{activeTheme.subtitle}</span>
              </div>
              <div className="font-display text-base font-semibold leading-tight text-[#233128]">
                {activeTheme.name}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleCycleTheme(1)}
              aria-label="Next theme"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#26322B] transition-colors hover:bg-[#26322B]/5 active:scale-95 focus-visible:outline-2 focus-visible:outline-[#5D866C]"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <p className="mt-1 text-xs leading-relaxed text-[#55665B]">
            {activeTheme.tagline}
          </p>

          {!unlocked && (
            <div className="mt-2.5 flex flex-col items-center justify-center gap-1">
              <button
                type="button"
                data-testid={`unlock-theme-${previewTheme}`}
                disabled={!canAfford}
                onClick={() => {
                  onMenuInteract();
                  onUnlockTheme(previewTheme);
                }}
                className={`min-h-[38px] rounded-xl px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  canAfford
                    ? 'bg-[#C99B3B] text-white hover:bg-[#B4882F]'
                    : 'bg-[#26322B]/10 text-[#5D6E62] cursor-not-allowed'
                }`}
              >
                Unlock for {activeTheme.unlockCost} Zen Lotus
              </button>
              {!canAfford && (
                <span className="text-[11px] text-[#7A6A55]">
                  Need {activeTheme.unlockCost - progress.totalCoins} more Zen Lotus
                </span>
              )}
            </div>
          )}

          {/* Theme dots + Shuffle Mode toggle */}
          <div className="mt-3 flex items-center justify-between border-t border-[#26322B]/8 pt-2.5">
            <div className="flex items-center gap-1.5" role="group" aria-label="Theme selection">
              {THEME_ORDER.map((id) => {
                const selected = id === previewTheme;
                const themeUnlocked = isThemeUnlocked(progress, id);
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      onMenuInteract();
                      onBrowseTheme(id);
                    }}
                    aria-label={`Select ${THEMES[id].name}${themeUnlocked ? '' : ' (Locked)'}`}
                    aria-pressed={selected}
                    className={`h-2.5 rounded-full transition-all ${
                      selected
                        ? 'w-5 bg-[#5D866C]'
                        : themeUnlocked
                          ? 'w-2.5 bg-[#26322B]/25 hover:bg-[#26322B]/40'
                          : 'w-2.5 bg-[#26322B]/12 hover:bg-[#26322B]/25'
                    }`}
                  />
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                onMenuInteract();
                onToggleShuffle();
              }}
              aria-pressed={progress.shuffleMode}
              className={`flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                progress.shuffleMode
                  ? 'bg-[#5D866C] text-white'
                  : 'bg-[#26322B]/7 text-[#4B5B50] hover:bg-[#26322B]/12'
              }`}
            >
              <Shuffle size={12} aria-hidden="true" />
              <span>Shuffle 400m: {progress.shuffleMode ? 'On' : 'Off'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Primary CTA & Flat Control Hint */}
      <div className="flex flex-col items-center gap-2.5">
        <button
          type="button"
          data-start="true"
          disabled={!canStart}
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className={`w-full min-h-[52px] rounded-2xl px-6 py-3.5 text-base font-semibold transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#26322B] ${
            canStart
              ? 'bg-[#5D866C] text-[#FCFBF7] shadow-[0_8px_24px_rgba(93,134,108,0.34)] hover:bg-[#527960] active:scale-[0.98]'
              : 'bg-[#26322B]/15 text-[#5D6E62] cursor-not-allowed'
          }`}
        >
          {canStart
            ? 'Begin Inner Peace'
            : 'Unlock Theme or Enable Shuffle'}
        </button>

        <p className="text-center text-xs text-[#5D6E62] whitespace-nowrap">
          Swipe to steer · Arrows or WASD · P to Pause
        </p>
      </div>
    </div>
  );
}
