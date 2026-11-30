import { useEffect, useRef } from 'react';

interface SplashIntroProps {
  exiting: boolean;
  onDismiss: () => void;
}

interface LightParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  color: string;
}

interface BlossomPetal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  swayPhase: number;
  alpha: number;
}

export function SplashIntro({ exiting, onDismiss }: SplashIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dismissedRef = useRef(false);

  const triggerDismiss = () => {
    if (dismissedRef.current || exiting) return;
    dismissedRef.current = true;
    onDismiss();
  };

  // Auto-transition after 2.8 seconds only if the user already interacted inside the app
  useEffect(() => {
    let interacted = false;
    const markInteracted = () => {
      interacted = true;
    };
    window.addEventListener('pointerdown', markInteracted, { once: true });
    window.addEventListener('keydown', markInteracted, { once: true });

    const timer = window.setTimeout(() => {
      if (interacted) {
        triggerDismiss();
      }
    }, 2800);

    return () => {
      window.removeEventListener('pointerdown', markInteracted);
      window.removeEventListener('keydown', markInteracted);
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 60 FPS floating pastel light particles & drifting cherry blossom petals
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = canvas.clientWidth || 390;
    let height = canvas.clientHeight || 693;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, rect.width);
      height = Math.max(400, rect.height);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const lightColors = [
      'rgba(255, 252, 244, 0.85)',
      'rgba(218, 236, 222, 0.8)',
      'rgba(248, 222, 228, 0.78)',
      'rgba(218, 233, 245, 0.72)',
    ];

    const lights: LightParticle[] = Array.from({ length: 16 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 5 + Math.random() * 14,
      vx: (Math.random() - 0.5) * 10,
      vy: -8 - Math.random() * 12,
      alpha: 0.28 + Math.random() * 0.35,
      phase: Math.random() * Math.PI * 2,
      color: lightColors[i % lightColors.length],
    }));

    const petals: BlossomPetal[] = Array.from({ length: 12 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: -6 + Math.random() * 12,
      vy: 16 + Math.random() * 20,
      size: 6 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 1.8,
      swayPhase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.35,
    }));

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      elapsed += dt;

      ctx.clearRect(0, 0, width, height);

      // Floating soft pastel light bokeh particles
      for (const p of lights) {
        p.x += (p.vx + Math.sin(elapsed * 0.8 + p.phase) * 6) * dt;
        p.y += p.vy * dt;
        if (p.y < -p.r * 2) {
          p.y = height + p.r * 2;
          p.x = Math.random() * width;
        }
        if (p.x < -p.r * 2) p.x = width + p.r * 2;
        if (p.x > width + p.r * 2) p.x = -p.r * 2;

        const twinkle = 0.72 + 0.28 * Math.sin(elapsed * 1.8 + p.phase);
        ctx.save();
        ctx.globalAlpha = p.alpha * twinkle;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Drifting cherry blossom petals
      for (const b of petals) {
        b.x += (b.vx + Math.sin(elapsed * 1.4 + b.swayPhase) * 14) * dt;
        b.y += b.vy * dt;
        b.rot += b.vRot * dt;
        if (b.y > height + 24) {
          b.y = -20;
          b.x = Math.random() * width;
        }
        if (b.x < -20) b.x = width + 20;
        if (b.x > width + 20) b.x = -20;

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.globalAlpha = b.alpha;
        ctx.fillStyle = '#F3B4C4';
        ctx.beginPath();
        ctx.ellipse(0, 0, b.size, b.size * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FCE2E9';
        ctx.beginPath();
        ctx.ellipse(-b.size * 0.16, -b.size * 0.1, b.size * 0.44, b.size * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, []);

  return (
    <button
      type="button"
      data-testid="splash-intro"
      aria-label="Tap anywhere to breathe and enter ZENLESS"
      onClick={triggerDismiss}
      className={`absolute inset-0 z-40 flex flex-col items-center justify-between px-6 py-12 text-center transition-opacity duration-500 ease-out focus-visible:outline-none ${
        exiting ? 'pointer-events-none opacity-0' : 'pointer-events-auto opacity-100'
      }`}
      style={{
        background:
          'linear-gradient(165deg, #F6F1E6 0%, #E7EEE6 50%, #F4EFE4 100%)',
      }}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top spacer for clean vertical balance */}
      <span className="h-4" aria-hidden="true" />

      {/* Center blooming Zen Lotus, breathing ripple rings & ZENLESS title */}
      <div className="relative z-10 flex flex-col items-center">
        <div className="relative flex h-44 w-44 items-center justify-center">
          {/* Gentle outward ripple wave rings */}
          <span
            aria-hidden="true"
            className="animate-splash-ripple-1 absolute h-32 w-32 rounded-full border border-[#7BA388]/45 bg-[#DDEBE1]/25"
          />
          <span
            aria-hidden="true"
            className="animate-splash-ripple-2 absolute h-32 w-32 rounded-full border border-[#E7A1B0]/40"
          />
          <span
            aria-hidden="true"
            className="animate-breathe absolute h-28 w-28 rounded-full bg-[#DCE9DF]/55"
          />

          {/* Blooming Zen Lotus SVG */}
          <svg
            viewBox="0 0 88 64"
            className="animate-splash-lotus relative z-10 h-20 w-28 drop-shadow-[0_6px_18px_rgba(93,134,108,0.22)]"
            aria-hidden="true"
          >
            {/* Outer petals blooming outward */}
            <path
              className="animate-splash-petal-left"
              d="M44 48 C27 45, 16 32, 16 17 C29 22, 39 32, 44 48 Z"
              fill="#E7A1B0"
            />
            <path
              className="animate-splash-petal-right"
              d="M44 48 C61 45, 72 32, 72 17 C59 22, 49 32, 44 48 Z"
              fill="#E7A1B0"
            />
            {/* Inner sage lotus petals */}
            <path
              d="M44 48 C34 39, 30 27, 33 14 C40 21, 44 33, 44 48 Z"
              fill="#7CA389"
              fillOpacity="0.86"
            />
            <path
              d="M44 48 C54 39, 58 27, 55 14 C48 21, 44 33, 44 48 Z"
              fill="#7CA389"
              fillOpacity="0.86"
            />
            {/* Center lotus crown */}
            <path
              d="M44 7 C52 21, 55 34, 44 49 C33 34, 36 21, 44 7 Z"
              fill="#5D866C"
            />
          </svg>
        </div>

        <h1
          className="animate-splash-title mt-3 font-display text-[44px] font-semibold leading-none text-[#233128]"
          style={{
            textShadow: '0 0 28px rgba(124, 165, 137, 0.32)',
          }}
        >
          ZENLESS
        </h1>
      </div>

      {/* Bottom inviting prompt */}
      <div className="relative z-10 pb-4">
        <span className="animate-splash-prompt inline-block text-sm font-medium tracking-wide text-[#4D6354]">
          Tap Anywhere to Breathe
        </span>
      </div>
    </button>
  );
}
