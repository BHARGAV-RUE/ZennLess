interface PauseModalProps {
  distance: number;
  bpm: number;
  onResume: () => void;
  onRestart: () => void;
  onQuitToTitle: () => void;
}

export function PauseModal({
  distance,
  bpm,
  onResume,
  onRestart,
  onQuitToTitle,
}: PauseModalProps) {
  return (
    <div
      className="pointer-events-auto absolute inset-0 z-30 flex items-center justify-center bg-[#233128]/35 px-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-[320px] rounded-3xl border border-[#26322B]/12 bg-[#FAF8F2] p-6 text-center shadow-xl">
        <p className="text-xs font-medium text-[#5D6E62]">Mindful Intermission</p>
        <h2
          id="pause-title"
          className="mt-1 font-display text-2xl font-semibold text-[#233128]"
        >
          Catch Your Breath
        </h2>

        <div className="mt-4 flex items-center justify-center gap-6 border-y border-[#26322B]/10 py-3">
          <div>
            <div className="text-[11px] text-[#5D6E62]">Distance</div>
            <div className="font-mono-num text-lg font-semibold text-[#233128]">
              {distance}m
            </div>
          </div>
          <span className="h-6 w-px bg-[#26322B]/12" aria-hidden="true" />
          <div>
            <div className="text-[11px] text-[#5D6E62]">Heart Rate</div>
            <div className="font-mono-num text-lg font-semibold text-[#233128]">
              {Math.round(bpm)} BPM
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="min-h-[46px] w-full rounded-xl bg-[#5D866C] px-4 py-2.5 text-sm font-semibold text-white transition-transform hover:bg-[#51775F] active:scale-[0.98]"
          >
            Resume Session
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="min-h-[44px] w-full rounded-xl border border-[#26322B]/15 bg-white px-4 py-2 text-sm font-medium text-[#233128] transition-colors hover:bg-[#F0ECE2]"
          >
            Restart Run
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onQuitToTitle();
            }}
            className="min-h-[44px] w-full rounded-xl px-4 py-2 text-sm font-medium text-[#5D6E62] transition-colors hover:bg-[#26322B]/5"
          >
            Return to Menu
          </button>
        </div>
      </div>
    </div>
  );
}
