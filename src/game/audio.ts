/**
 * Audio engine for ZENLESS:
 * - Loops /audio/zenn-music.ogg softly on the opening Main Menu only (starting on first user gesture).
 * - Smoothly fades out & stops menu music when gameplay starts so runs are BGM-free.
 * - Synthesizes crisp Web Audio API gameplay SFX (kalimba plucks, singing bowl, rage-spike buzzers, crash deflate).
 */
const MENU_MUSIC_VOLUME = 0.34;
const MENU_MUSIC_URL = './audio/zenn-music.ogg';

export class ZenAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private menuAudio: HTMLAudioElement | null = null;
  private menuDesired = false;
  private fadeFrameId: number | null = null;

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.menuAudio) {
      this.menuAudio.muted = muted;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private ensureMenuAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined' || typeof Audio === 'undefined') {
      return null;
    }
    if (!this.menuAudio) {
      const audio = new Audio(MENU_MUSIC_URL);
      audio.loop = true;
      audio.preload = 'auto';
      audio.volume = MENU_MUSIC_VOLUME;
      audio.muted = this.muted;
      this.menuAudio = audio;
    }
    return this.menuAudio;
  }

  private cancelFade(): void {
    if (this.fadeFrameId !== null) {
      cancelAnimationFrame(this.fadeFrameId);
      this.fadeFrameId = null;
    }
  }

  /**
   * Starts or resumes the soft looping Main Menu music.
   * Safe to call on user interaction to satisfy mobile autoplay rules.
   */
  public startMenuMusic(): void {
    this.menuDesired = true;
    const audio = this.ensureMenuAudio();
    if (!audio) return;
    this.cancelFade();
    audio.muted = this.muted;
    audio.volume = MENU_MUSIC_VOLUME;
    if (audio.paused) {
      void audio.play().catch(() => {
        // Autoplay may still be blocked until a user gesture; next tap will call startMenuMusic()
      });
    }
  }

  /**
   * Smoothly fades out and stops Main Menu music when gameplay starts.
   */
  public fadeOutAndStopMenuMusic(durationMs = 360): void {
    this.menuDesired = false;
    const audio = this.menuAudio;
    if (!audio || audio.paused) return;
    this.cancelFade();

    const startVolume = audio.volume;
    const startTime = performance.now();

    const step = (now: number) => {
      if (this.menuDesired) {
        this.fadeFrameId = null;
        return;
      }
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      audio.volume = Math.max(0, startVolume * (1 - t));
      if (t < 1) {
        this.fadeFrameId = requestAnimationFrame(step);
      } else {
        audio.pause();
        audio.currentTime = 0;
        audio.volume = MENU_MUSIC_VOLUME;
        this.fadeFrameId = null;
      }
    };

    this.fadeFrameId = requestAnimationFrame(step);
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  /**
   * Soft marimba/kalimba pluck for lane switches, jumps, and slides.
   */
  public playKalimbaPluck(kind: 'lane' | 'jump' | 'slide'): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const pentatonic = [392.0, 440.0, 493.88, 587.33, 659.25];
    const baseFreq =
      kind === 'jump'
        ? 587.33
        : kind === 'slide'
          ? 293.66
          : pentatonic[Math.floor(Math.random() * pentatonic.length)];
    const jitter = 0.96 + Math.random() * 0.08;

    const osc = ctx.createOscillator();
    const overtone = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(baseFreq * jitter, now);

    overtone.type = 'triangle';
    overtone.frequency.setValueAtTime(baseFreq * jitter * 2.0, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.24);

    overtoneGain.gain.setValueAtTime(0.001, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.035, now + 0.008);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.09);

    osc.connect(gain);
    overtone.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    overtone.start(now);
    osc.stop(now + 0.26);
    overtone.stop(now + 0.11);
  }

  /**
   * Gentle Tibetan singing-bowl chime when collecting Zen Lotus tokens.
   */
  public playSingingBowl(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const fundamentals = [528, 660, 792];
    const freq = fundamentals[Math.floor(Math.random() * fundamentals.length)];

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 1.503, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.72);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.75);
    osc2.stop(now + 0.75);
  }

  /**
   * Peaceful harp glissando + optional spa bell when a sabotage event starts.
   */
  public playSabotageGlissando(withSpaBell = false): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const notes = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

    notes.forEach((freq, i) => {
      const start = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.065, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.36);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });

    if (withSpaBell) {
      const bellOsc = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bellOsc.type = 'sine';
      bellOsc.frequency.setValueAtTime(1046.5, now);
      bellGain.gain.setValueAtTime(0.001, now);
      bellGain.gain.exponentialRampToValueAtTime(0.09, now + 0.01);
      bellGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.9);
      bellOsc.connect(bellGain);
      bellGain.connect(ctx.destination);
      bellOsc.start(now);
      bellOsc.stop(now + 0.92);
    }
  }

  /**
   * Crisp rage-spike buzzer + alert chime when aggression or Exam Hall noise triggers.
   */
  public playKarmaAlert(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const buzzer = ctx.createOscillator();
    const sub = ctx.createOscillator();
    const gain = ctx.createGain();

    buzzer.type = 'sawtooth';
    buzzer.frequency.setValueAtTime(220, now);
    buzzer.frequency.setValueAtTime(185, now + 0.11);

    sub.type = 'triangle';
    sub.frequency.setValueAtTime(440, now);
    sub.frequency.exponentialRampToValueAtTime(310, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.085, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.26);

    buzzer.connect(gain);
    sub.connect(gain);
    gain.connect(ctx.destination);
    buzzer.start(now);
    sub.start(now);
    buzzer.stop(now + 0.27);
    sub.stop(now + 0.27);
  }

  /**
   * Comedic deflating slide-whistle + calm sigh chime on collision.
   */
  public playCollisionDeflate(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    const whistle = ctx.createOscillator();
    const whistleGain = ctx.createGain();
    whistle.type = 'sine';
    whistle.frequency.setValueAtTime(680, now);
    whistle.frequency.exponentialRampToValueAtTime(145, now + 0.48);

    whistleGain.gain.setValueAtTime(0.001, now);
    whistleGain.gain.exponentialRampToValueAtTime(0.13, now + 0.025);
    whistleGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.52);

    whistle.connect(whistleGain);
    whistleGain.connect(ctx.destination);
    whistle.start(now);
    whistle.stop(now + 0.55);

    const chime = ctx.createOscillator();
    const chimeGain = ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(432, now + 0.28);
    chimeGain.gain.setValueAtTime(0.001, now + 0.28);
    chimeGain.gain.exponentialRampToValueAtTime(0.075, now + 0.32);
    chimeGain.gain.exponentialRampToValueAtTime(0.0008, now + 1.05);

    chime.connect(chimeGain);
    chimeGain.connect(ctx.destination);
    chime.start(now + 0.28);
    chime.stop(now + 1.08);
  }
}
