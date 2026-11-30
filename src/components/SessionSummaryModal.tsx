import { useState } from 'react';
import { RAGE_QUIT_DODGE_QUIPS } from '../game/constants';
import { getRankById } from '../game/logic';
import type { RunSummary } from '../game/types';
import { RishiIllustration } from './RishiIllustration';

interface SessionSummaryModalProps {
  summary: RunSummary;
  onPlayAgain: () => void;
  onRageQuit: () => void;
}

export function SessionSummaryModal({
  summary,
  onPlayAgain,
  onRageQuit,
}: SessionSummaryModalProps) {
  const [dodgeCount, setDodgeCount] = useState(0);
  const achievedRank = getRankById(summary.highestRankAchieved);

  const dodgeOffsetPx =
    dodgeCount === 1 ? -40 : dodgeCount === 2 ? 40 : 0;

  const handleRageQuitAttempt = () => {
    if (dodgeCount < 2) {
      setDodgeCount((c) => c + 1);
      return;
    }
    onRageQuit();
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#233128]/38 px-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-summary-title"
    >
      <div className="max-h-[92dvh] w-full max-w-[344px] overflow-y-auto rounded-3xl border border-[#26322B]/12 bg-[#FAF8F2] p-5 text-center shadow-xl">
        <p className="text-xs font-medium text-[#5D6E62]">
          Session Summary · Therapy Evaluation
        </p>
        <h2
          id="session-summary-title"
          className="mt-1 font-display text-2xl font-semibold text-[#233128]"
        >
          {summary.zenRating}
        </h2>
        <p className="mt-1 text-sm leading-snug text-[#536459]">
          {summary.ratingNote}
        </p>

        {achievedRank && summary.rishiRoast && (
          <div
            data-testid="rishi-gameover-roast"
            className="mt-3.5 flex items-center gap-3 rounded-2xl border border-[#D4972C]/35 bg-[#FDF6E4] px-3 py-2.5 text-left"
          >
            <RishiIllustration
              rankId={achievedRank.id}
              size={64}
              className="shrink-0"
            />
            <div className="min-w-0 flex-1">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#9D691B]">
                {achievedRank.title}
              </div>
              <p className="mt-0.5 text-xs leading-snug text-[#46331B]">
                “{summary.rishiRoast}”
              </p>
            </div>
          </div>
        )}

        {/* Stat Strip */}
        <div className="mt-4 grid grid-cols-3 gap-2 border-y border-[#26322B]/10 py-3">
          <div>
            <div className="text-[11px] font-medium text-[#5D6E62]">
              Distance
            </div>
            <div className="font-mono-num text-lg font-semibold text-[#233128]">
              {summary.distance}m
            </div>
            {summary.isNewBest && (
              <div className="text-[10px] font-semibold text-[#5D866C]">
                New Best
              </div>
            )}
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#5D6E62]">
              Peak BPM
            </div>
            <div className="font-mono-num text-lg font-semibold text-[#233128]">
              {summary.peakBpm}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-medium text-[#5D6E62]">
              Zen Coins
            </div>
            <div className="font-mono-num text-lg font-semibold text-[#233128]">
              +{summary.coinsEarned}
            </div>
          </div>
        </div>

        {/* Dodging Rage Quit Quip */}
        <div className="mt-4 min-h-[18px] text-xs font-medium text-[#8C5252]">
          {dodgeCount > 0 ? RAGE_QUIT_DODGE_QUIPS[dodgeCount - 1] : ''}
        </div>

        {/* Actions */}
        <div className="mt-2 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onPlayAgain();
            }}
            className="min-h-[48px] w-full rounded-xl bg-[#5D866C] px-5 py-3 text-sm font-semibold text-white shadow-sm transition-transform hover:bg-[#51775F] active:scale-[0.98]"
          >
            Play Again
          </button>

          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleRageQuitAttempt}
              style={{ transform: `translateX(${dodgeOffsetPx}px)` }}
              className="min-h-[44px] w-44 rounded-xl border border-[#C97B7B]/40 bg-[#F9EDED] px-4 py-2 text-sm font-medium text-[#8B3B3B] transition-transform duration-150 hover:bg-[#F5E1E1]"
            >
              Rage Quit
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
