import { useState } from 'react';
import { Award, Sparkles } from 'lucide-react';
import { SHOWDOWN_DIALOGUE } from '../game/constants';
import { RishiIllustration } from './RishiIllustration';

interface ShowdownOverlayProps {
  onContinueEndless: () => void;
  onReturnToTitle: () => void;
}

export function ShowdownOverlay({
  onContinueEndless,
  onReturnToTitle,
}: ShowdownOverlayProps) {
  const [step, setStep] = useState<0 | 1 | 2>(0);

  const handleAdvance = () => {
    if (step === 0) {
      setStep(1);
    } else if (step === 1) {
      setStep(2);
    }
  };

  return (
    <div
      className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-between px-5 py-7 text-center"
      role="dialog"
      aria-modal="true"
      aria-label="Ultimate Enlightenment Showdown"
      onClick={step < 2 ? handleAdvance : undefined}
    >
      {/* Top Celestial Banner */}
      <div className="mt-2 flex items-center gap-1.5 rounded-full border border-[#D4972C]/40 bg-[#FFF9E9]/90 px-4 py-1.5 text-xs font-semibold tracking-wide text-[#8A5B14] shadow-sm">
        <Sparkles size={14} aria-hidden="true" />
        <span>25,000m · Ultimate Enlightenment Showdown</span>
      </div>

      {step < 2 ? (
        <div className="my-auto flex w-full max-w-[340px] flex-col items-center">
          <div className="animate-breathe flex items-center justify-center">
            <RishiIllustration rankId="ultimate" size={118} />
          </div>

          <div className="mt-4 w-full rounded-3xl border border-[#D4972C]/35 bg-[#FFFDF7]/95 p-5 shadow-[0_18px_46px_rgba(148,101,24,0.22)]">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#A16D1D]">
              The Ultimate Rishi Speaks
            </p>
            <p
              data-testid="showdown-dialogue-text"
              className="mt-2 font-display text-[17px] leading-relaxed font-medium text-[#342412]"
            >
              “{SHOWDOWN_DIALOGUE[step]}”
            </p>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleAdvance();
              }}
              className="mt-4 min-h-[44px] w-full rounded-xl bg-[#D2922B]/14 px-4 py-2 text-xs font-semibold text-[#7A4F10] transition-colors hover:bg-[#D2922B]/24"
            >
              {step === 0
                ? 'Tap to Continue Listening'
                : 'Tap to Face Reality'}
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="enlightenment-card"
          className="my-auto w-full max-w-[348px] rounded-3xl border-2 border-[#D99B30]/55 bg-[#FFFDF7]/96 p-6 shadow-[0_24px_54px_rgba(132,88,16,0.28)]"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FBE7B2] text-[#8F5C10]">
            <Award size={26} aria-hidden="true" />
          </div>

          <p className="mt-3 text-[11px] font-bold tracking-wider text-[#A16D1D]">
            ULTIMATE ENLIGHTENMENT ACHIEVED (25,000 M)
          </p>

          <h2 className="mt-1.5 font-display text-xl font-semibold leading-snug text-[#2E2010]">
            YOU HAVE WON THE GAME. NOW GO WIN AT LIFE.
          </h2>

          <p className="mt-2 text-sm leading-relaxed text-[#6E563B]">
            The universe is proud. Your pending responsibilities aren’t.
          </p>

          <div className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-[#D4972C]/35 bg-[#FDF3D7] px-3.5 py-1 text-xs font-semibold text-[#84550E]">
            <Sparkles size={13} aria-hidden="true" />
            <span>Ultimate Enlightenment Badge Unlocked</span>
          </div>

          <div className="mt-5 flex flex-col gap-2.5">
            <button
              type="button"
              data-testid="continue-endless-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onContinueEndless();
              }}
              className="min-h-[52px] w-full rounded-2xl bg-[#B87A24] px-5 py-3 text-sm font-semibold text-[#FFFDF7] shadow-[0_8px_24px_rgba(184,122,36,0.34)] transition-transform hover:bg-[#A36A1C] active:scale-[0.98]"
            >
              Continue Endless Journey
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onReturnToTitle();
              }}
              className="min-h-[44px] w-full rounded-xl border border-[#2E2010]/12 bg-transparent px-4 py-2 text-xs font-medium text-[#6B5439] transition-colors hover:bg-[#2E2010]/5"
            >
              Return to Main Menu
            </button>
          </div>
        </div>
      )}

      <p className="text-xs font-medium text-[#7A5923]/80">
        {step < 2
          ? 'Obstacles paused · Tap anywhere to proceed'
          : 'Grants 3s Golden Shield upon resuming'}
      </p>
    </div>
  );
}
