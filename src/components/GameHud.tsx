import { Award, BatteryLow, Pause, Shield, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { MAX_BPM, MIN_BPM, THEMES } from '../game/constants';
import type { GamePhase, HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  phase: GamePhase;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onBreathHoldStart: () => void;
  onBreathHoldEnd: () => void;
}

export function GameHud({
  hud,
  phase,
  muted,
  onToggleMute,
  onPause,
  onBreathHoldStart,
  onBreathHoldEnd,
}: GameHudProps) {
  const theme = THEMES[hud.themeId];
  const bpmRatio = Math.max(
    0,
    Math.min(1, (hud.bpm - MIN_BPM) / (MAX_BPM - MIN_BPM)),
  );

  const bpmBarColor =
    hud.bpm < 105 ? '#5E9975' : hud.bpm < 145 ? '#D8964A' : '#CC5F5F';

  const bpmStateLabel =
    hud.bpm < 105 ? 'Calm' : hud.bpm < 145 ? 'Tense' : 'Boiling';

  return (
    <div className="pointer-events-none absolute inset-0 z-50 flex flex-col justify-between">
      {/* Top HUD Bar */}
      <div className="flex flex-col gap-2 px-3 pt-3">
        <div className="flex items-center justify-between gap-1.5">
          {/* Top-Left: Distance & Zen Coins */}
          <div
            className="flex shrink-0 items-baseline gap-1.5 rounded-xl border border-[#26322B]/10 px-2.5 py-1.5 shadow-sm whitespace-nowrap"
            style={{ backgroundColor: theme.uiSurface, color: theme.uiInk }}
          >
            <span className="font-mono-num text-sm font-semibold">
              {hud.distance}m
            </span>
            <span className="text-[11px] opacity-40" aria-hidden="true">
              ·
            </span>
            <span className="font-mono-num text-[11px] font-medium opacity-80">
              {hud.runCoins} Lotus
            </span>
          </div>

          {/* Top-Center: Rage / Heart-Rate Meter */}
          <div
            className="flex min-w-0 flex-1 max-w-[146px] flex-col rounded-xl border border-[#26322B]/10 px-2.5 py-1.5 shadow-sm"
            style={{ backgroundColor: theme.uiSurface, color: theme.uiInk }}
            aria-label={`Heart rate ${Math.round(hud.bpm)} BPM, ${bpmStateLabel}`}
          >
            <div className="flex items-center justify-between gap-1 text-[11px] font-medium whitespace-nowrap">
              <span className="opacity-75">{bpmStateLabel}</span>
              <span className="font-mono-num font-semibold">
                {Math.round(hud.bpm)} BPM
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#26322B]/10">
              <div
                className="h-full rounded-full transition-colors duration-200"
                style={{
                  width: `${Math.max(8, bpmRatio * 100)}%`,
                  backgroundColor: bpmBarColor,
                }}
              />
            </div>
          </div>

          {/* Top-Right: Mute & Pause buttons */}
          <div className="pointer-events-auto relative z-50 flex items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto relative z-50 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#26322B]/10 bg-[#FBF9F4]/92 text-[#26322B] shadow-sm transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#5D866C]"
            >
              {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label={phase === 'paused' ? 'Resume game' : 'Pause game'}
              className="pointer-events-auto relative z-50 flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#26322B]/10 bg-[#FBF9F4]/92 text-[#26322B] shadow-sm transition-transform active:scale-95 focus-visible:outline-2 focus-visible:outline-[#5D866C]"
            >
              <Pause size={18} />
            </button>
          </div>
        </div>

        {/* Patronizing Zen Banner / Karma Popup / Sabotage Notice */}
        <div className="flex flex-col items-center gap-1.5">
          <div
            className="max-w-[92%] rounded-xl border border-[#26322B]/10 px-3.5 py-1.5 text-center text-xs font-medium shadow-sm"
            style={{
              backgroundColor: hud.karmaPopup
                ? 'rgba(248, 224, 222, 0.94)'
                : theme.uiSurface,
              color: hud.karmaPopup ? '#6B2424' : theme.uiInk,
            }}
          >
            {hud.karmaPopup ?? hud.sabotageLabel ?? hud.zenQuote}
          </div>

          {/* Golden Rank Unlock Toast (1.5s non-intrusive banner) */}
          {hud.rankToast && (
            <div
              data-testid="rank-unlock-toast"
              role="status"
              className="flex items-center gap-2 rounded-xl border border-[#D4972C]/50 bg-[#FFF7DF]/96 px-3.5 py-1.5 text-xs font-semibold text-[#7A4E0D] shadow-md"
            >
              <Award size={14} className="shrink-0 text-[#C48622]" aria-hidden="true" />
              <span>
                Rank Attained: {hud.rankToast.title} · {hud.rankToast.meters.toLocaleString()}m
              </span>
            </div>
          )}

          {/* 3-Second Golden Invulnerability Shield Indicator after 25,000m Showdown */}
          {hud.invulnerableRemaining > 0 && (
            <div
              data-testid="golden-shield-hud"
              className="flex items-center gap-1.5 rounded-xl border border-[#D4972C]/45 bg-[#FFF6DA]/95 px-3 py-1 text-[11px] font-semibold text-[#85540E] shadow-sm"
            >
              <Shield size={13} className="shrink-0 text-[#C48622]" aria-hidden="true" />
              <span className="font-mono-num">
                Golden Shield · {hud.invulnerableRemaining.toFixed(1)}s
              </span>
            </div>
          )}

          {/* 15,000m+ Mid-Run Teasing Wellness Pop-Up (non-blocking) */}
          {hud.lateRunToast && (
            <div
              data-testid="late-run-tease"
              role="status"
              className="max-w-[88%] rounded-xl border border-[#C99B3B]/45 bg-[#FFFDF6]/94 px-3.5 py-1.5 text-center text-xs font-medium text-[#5C4422] shadow-md"
            >
              {hud.lateRunToast}
            </div>
          )}

          {/* Silent Exam Hall Noise Meter */}
          {hud.themeId === 'exam-hall' && (
            <div
              className="flex w-44 items-center gap-2 rounded-xl border border-[#26322B]/10 px-2.5 py-1 text-[11px] font-medium shadow-sm"
              style={{ backgroundColor: theme.uiSurface, color: theme.uiInk }}
              aria-label={`Exam Hall Noise ${Math.round(hud.noiseLevel)} percent`}
            >
              <span className="shrink-0 opacity-80">Noise</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#26322B]/12">
                <div
                  className="h-full rounded-full transition-colors duration-150"
                  style={{
                    width: `${Math.max(6, hud.noiseLevel)}%`,
                    backgroundColor:
                      hud.noiseLevel >= 75 ? '#C45B5B' : '#7C9377',
                  }}
                />
              </div>
              <span className="font-mono-num shrink-0 font-semibold">
                {Math.round(hud.noiseLevel)}%
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Stylized Pastel In-Game Wellness Card Prank (non-blocking) */}
      {hud.activeToast && (
        <div
          className="pointer-events-none absolute left-3 right-3 top-3 z-30 flex items-center gap-3 rounded-2xl border border-[#D8A7B1]/50 bg-[#FBF4F0] px-4 py-3 text-[#3D2E32] shadow-lg transition-transform duration-200"
          role="status"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F3DCE0] text-[#B85C6E]">
            {hud.activeToast.kind === 'battery' ? (
              <BatteryLow size={18} />
            ) : (
              <Sparkles size={18} />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-[#7D666B]">
              {hud.activeToast.title}
            </div>
            <div className="truncate text-xs font-semibold text-[#3D2E32]">
              {hud.activeToast.body}
            </div>
          </div>
        </div>
      )}

      {/* Forced Time-Out Breathing Circle Overlay at 180 BPM */}
      {phase === 'timeout' && (
        <div
          className="pointer-events-auto absolute inset-0 z-30 flex flex-col items-center justify-center bg-[#F4F0E8]/92 px-6 text-center"
          onPointerDown={(e) => {
            e.preventDefault();
            onBreathHoldStart();
          }}
          onPointerUp={onBreathHoldEnd}
          onPointerCancel={onBreathHoldEnd}
          onPointerLeave={onBreathHoldEnd}
        >
          <p className="text-xs font-semibold tracking-wide text-[#B34B4B]">
            180 BPM · Forced Time-Out
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#233128]">
            You Seem Tense
          </h2>
          <p className="mt-1.5 max-w-[260px] text-sm text-[#55665B]">
            Hold your finger gently on the circle to lower your heart rate before we let you continue.
          </p>

          <div className="relative my-8 flex h-44 w-44 items-center justify-center">
            <div
              className={`animate-breathe absolute inset-0 rounded-full transition-colors ${
                hud.isHoldingBreath ? 'bg-[#8CB89C]/40' : 'bg-[#D7B7BC]/35'
              }`}
            />
            <div className="relative flex h-32 w-32 flex-col items-center justify-center rounded-full border-2 border-[#5D866C] bg-[#FCFBF7] shadow-md">
              <span className="font-mono-num text-2xl font-semibold text-[#233128]">
                {hud.timeoutRemaining.toFixed(1)}s
              </span>
              <span className="mt-0.5 text-xs font-medium text-[#5D866C]">
                {hud.isHoldingBreath ? 'Cooling Down...' : 'Hold Gently'}
              </span>
            </div>
          </div>

          <div className="h-2 w-48 overflow-hidden rounded-full bg-[#26322B]/12">
            <div
              className="h-full rounded-full bg-[#5D866C] transition-all duration-100"
              style={{ width: `${Math.min(100, hud.timeoutProgress * 100)}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
