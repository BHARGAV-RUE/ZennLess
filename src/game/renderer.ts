import { JUMP_PEAK_HEIGHT, THEMES } from './constants';
import type {
  ActiveSabotage,
  BlossomVeil,
  CoinEntity,
  ObstacleEntity,
  PlayerState,
  ThemeId,
  ThemePalette,
} from './types';

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
}

const MAX_PARTICLES = 64;

export interface RenderFrameInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  themeId: ThemeId;
  scrollDistance: number;
  timeSec: number;
  player: PlayerState;
  obstacles: ObstacleEntity[];
  coins: CoinEntity[];
  blossoms: BlossomVeil[];
  activeSabotage: ActiveSabotage | null;
  updateBarTimer: number;
  librarianTimer: number;
  rishiAdviceTimer: number;
  rishiAdviceText: string;
  showdownActive: boolean;
  showdownTimeSec: number;
  invulnerableRemaining: number;
  peakWhooshTimer: number;
  shakeX: number;
  shakeY: number;
  hitFlashAlpha: number;
}

export class ZenCanvasRenderer {
  private particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 4,
    life: 0,
    maxLife: 1,
    color: '#FFFFFF',
  }));
  private particleCursor = 0;

  public spawnBurst(
    x: number,
    y: number,
    count: number,
    color: string,
    speed = 110,
  ): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const mag = speed * (0.45 + Math.random() * 0.75);
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * mag;
      p.vy = Math.sin(angle) * mag - 45;
      p.size = 3 + Math.random() * 4;
      p.life = 0;
      p.maxLife = 0.36 + Math.random() * 0.28;
      p.color = color;
    }
  }

  public updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 220 * dt;
    }
  }

  private project(z: number, laneVal: number, width: number, height: number) {
    const horizonY = height * 0.3;
    const clampedZ = Math.max(0, Math.min(1, z));
    const t = Math.pow(1 - clampedZ, 1.85);
    const y = horizonY + (height - horizonY) * t;
    const halfRoadWidth = width * (0.11 + 0.36 * t);
    const laneOffset = (laneVal - 1) * (halfRoadWidth * 0.64);
    const x = width * 0.5 + laneOffset;
    const scale = 0.22 + 0.96 * t;
    return { x, y, scale, halfRoadWidth, t };
  }

  public projectPlayerCenter(
    visualLane: number,
    yOffset: number,
    width: number,
    height: number,
  ): { x: number; y: number } {
    const p = this.project(0.09, visualLane, width, height);
    return {
      x: p.x,
      y: p.y - yOffset * 92 * p.scale - 30 * p.scale,
    };
  }

  public render(input: RenderFrameInput): void {
    const {
      ctx,
      width,
      height,
      themeId,
      scrollDistance,
      timeSec,
      player,
      obstacles,
      coins,
      blossoms,
      activeSabotage,
      updateBarTimer,
      librarianTimer,
      rishiAdviceTimer,
      rishiAdviceText,
      showdownActive,
      showdownTimeSec,
      invulnerableRemaining,
      peakWhooshTimer,
      shakeX,
      shakeY,
      hitFlashAlpha,
    } = input;

    const theme = THEMES[themeId];
    const horizonY = height * 0.3;

    ctx.save();
    ctx.translate(shakeX, shakeY);

    // 1. Sky backdrop (turns into radiant golden celestial aura during 25,000m Showdown)
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 32);
    if (showdownActive) {
      skyGrad.addColorStop(0, '#D99B38');
      skyGrad.addColorStop(0.55, '#F6CE7B');
      skyGrad.addColorStop(1, '#FFF5D8');
    } else {
      skyGrad.addColorStop(0, theme.skyTop);
      skyGrad.addColorStop(1, theme.skyBottom);
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(-16, -16, width + 32, horizonY + 48);

    // Soft sun / aura orb behind horizon
    ctx.fillStyle = showdownActive ? 'rgba(255, 245, 200, 0.82)' : theme.horizonGlow;
    ctx.beginPath();
    ctx.arc(
      width * 0.5,
      horizonY - 12,
      width * (showdownActive ? 0.34 : 0.19),
      0,
      Math.PI * 2,
    );
    ctx.fill();

    // 2. Theme-specific distant skyline / backdrop elements
    this.drawThemeBackdrop(ctx, width, horizonY, theme, timeSec);

    if (showdownActive) {
      this.drawShowdownCelestialAura(ctx, width, height, horizonY, showdownTimeSec);
    } else if (rishiAdviceTimer > 0 && theme.id === 'saints-trial') {
      this.drawFloatingRishiAdvice(ctx, width, horizonY, rishiAdviceTimer, rishiAdviceText, timeSec);
    }

    // 3. Ground outer sides
    ctx.fillStyle = showdownActive ? '#ECDDC1' : theme.groundOuter;
    ctx.fillRect(-16, horizonY, width + 32, height - horizonY + 24);

    // Theme-specific outer border details
    this.drawThemeBorders(ctx, width, height, horizonY, theme, scrollDistance, timeSec);

    // 4. Perspective 3-lane track
    const topHalf = width * 0.11;
    const botHalf = width * 0.47;
    ctx.fillStyle = theme.trackBase;
    ctx.beginPath();
    ctx.moveTo(width * 0.5 - topHalf, horizonY);
    ctx.lineTo(width * 0.5 + topHalf, horizonY);
    ctx.lineTo(width * 0.5 + botHalf, height + 8);
    ctx.lineTo(width * 0.5 - botHalf, height + 8);
    ctx.closePath();
    ctx.fill();

    // Alternating stone / asphalt / grid / wood-plank depth bands
    const bandCount = 10;
    const bandShift = (scrollDistance * 0.085) % 1;
    for (let i = 0; i < bandCount; i++) {
      const z1 = Math.min(1, (i + bandShift) / bandCount);
      const z0 = Math.max(0, (i + bandShift - 0.5) / bandCount);
      if (z1 <= 0 || z0 >= 1) continue;
      const p0 = this.project(z0, 1, width, height);
      const p1 = this.project(z1, 1, width, height);
      ctx.fillStyle = theme.trackStripe;
      ctx.beginPath();
      ctx.moveTo(width * 0.5 - p1.halfRoadWidth, p1.y);
      ctx.lineTo(width * 0.5 + p1.halfRoadWidth, p1.y);
      ctx.lineTo(width * 0.5 + p0.halfRoadWidth, p0.y);
      ctx.lineTo(width * 0.5 - p0.halfRoadWidth, p0.y);
      ctx.closePath();
      ctx.fill();

      // Theme 4 dark-mode UI horizontal gridline
      if (theme.id === 'software-update') {
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.18)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(width * 0.5 - p0.halfRoadWidth, p0.y);
        ctx.lineTo(width * 0.5 + p0.halfRoadWidth, p0.y);
        ctx.stroke();
      } else if (theme.id === 'saints-trial') {
        // Glowing lotus stone tiles etched along the center lane tiles
        const midY = (p0.y + p1.y) * 0.5;
        const tileRadius = 9 * p0.scale;
        ctx.fillStyle = 'rgba(227, 169, 64, 0.24)';
        ctx.beginPath();
        ctx.ellipse(width * 0.5, midY, tileRadius * 1.4, tileRadius * 0.48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(218, 152, 42, 0.32)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }

    // Track edges & lane dividers
    ctx.strokeStyle = theme.laneDivider;
    ctx.lineWidth = 2;
    for (const edge of [-1, -0.333, 0.333, 1]) {
      ctx.beginPath();
      ctx.moveTo(width * 0.5 + topHalf * edge, horizonY);
      ctx.lineTo(width * 0.5 + botHalf * edge, height + 8);
      ctx.stroke();
    }

    // Slippery floor visual sheen
    if (activeSabotage?.type === 'slippery-floor') {
      ctx.fillStyle = 'rgba(182, 226, 240, 0.24)';
      ctx.beginPath();
      ctx.moveTo(width * 0.5 - topHalf, horizonY);
      ctx.lineTo(width * 0.5 + topHalf, horizonY);
      ctx.lineTo(width * 0.5 + botHalf, height + 8);
      ctx.lineTo(width * 0.5 - botHalf, height + 8);
      ctx.closePath();
      ctx.fill();
    }

    // 5. Sort entities far-to-near (z descending)
    const sortedCoins = [...coins].sort((a, b) => b.z - a.z);
    for (const coin of sortedCoins) {
      if (coin.collected || coin.z > 1 || coin.z < -0.05) continue;
      this.drawCoin(ctx, coin, width, height, theme, timeSec);
    }

    const sortedObs = [...obstacles].sort((a, b) => b.z - a.z);
    let drewPlayer = false;

    for (const obs of sortedObs) {
      if (!drewPlayer && obs.z < 0.09) {
        this.drawPlayer(ctx, player, width, height, theme, activeSabotage, invulnerableRemaining, timeSec);
        drewPlayer = true;
      }
      if (obs.z > 1 || obs.z < -0.08) continue;
      this.drawObstacle(ctx, obs, width, height, theme, timeSec);
    }

    if (!drewPlayer) {
      this.drawPlayer(ctx, player, width, height, theme, activeSabotage, invulnerableRemaining, timeSec);
    }

    // 6. Particles
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      const alpha = 1 - p.life / p.maxLife;
      ctx.globalAlpha = Math.max(0, alpha);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 7. Drifting blossoms / Theme 6 golden petals & "Inner Peace" scrolls
    if (blossoms.length > 0) {
      for (const b of blossoms) {
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rotation);
        ctx.globalAlpha = b.alpha;
        if (b.kind === 'scroll') {
          const sw = 92;
          const sh = 26;
          ctx.fillStyle = '#FFF7E2';
          ctx.strokeStyle = '#C78E32';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(-sw * 0.5, -sh * 0.5, sw, sh, 6);
          ctx.fill();
          ctx.stroke();
          // Wooden scroll rollers on both ends
          ctx.fillStyle = '#9E682B';
          ctx.fillRect(-sw * 0.5 - 4, -sh * 0.5 - 2, 6, sh + 4);
          ctx.fillRect(sw * 0.5 - 2, -sh * 0.5 - 2, 6, sh + 4);
          ctx.fillStyle = '#6A4212';
          ctx.font = '600 11px "Fraunces", Georgia, serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(b.label ?? 'Inner Peace', 0, 1);
        } else if (b.kind === 'golden-petal') {
          ctx.fillStyle = '#F2C14E';
          ctx.beginPath();
          ctx.ellipse(0, 0, b.size, b.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FFF3C4';
          ctx.beginPath();
          ctx.ellipse(-b.size * 0.18, -b.size * 0.1, b.size * 0.42, b.size * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#F3B4C4';
          ctx.beginPath();
          ctx.ellipse(0, 0, b.size, b.size * 0.55, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#FCE2E9';
          ctx.beginPath();
          ctx.ellipse(-b.size * 0.18, -b.size * 0.12, b.size * 0.45, b.size * 0.22, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }

    // 8. Theme 4 Sabotage: Fake "Updating: 99%" bar sliding over bottom of screen
    if (updateBarTimer > 0) {
      this.drawSoftwareUpdateOverlay(ctx, width, height, updateBarTimer, timeSec);
    }

    // 9. Theme 5 Sabotage: Giant glaring librarian silhouette blocking part of screen
    if (librarianTimer > 0) {
      this.drawLibrarianOverlay(ctx, width, height, librarianTimer);
    }

    // 10. 2.5D Jump Peak: Foreground shadow & comic "WHOOSH" puff obscuring center lane for ~0.2s
    if (peakWhooshTimer > 0) {
      this.drawJumpPeakWhoosh(ctx, width, height, peakWhooshTimer);
    }

    // Subtle impact flash
    if (hitFlashAlpha > 0.01) {
      ctx.fillStyle = `rgba(255, 240, 236, ${Math.min(0.55, hitFlashAlpha)})`;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.restore();
  }

  private drawThemeBackdrop(
    ctx: CanvasRenderingContext2D,
    width: number,
    horizonY: number,
    theme: ThemePalette,
    timeSec: number,
  ): void {
    if (theme.id === 'zen-garden') {
      ctx.fillStyle = '#C7D8CA';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.quadraticCurveTo(width * 0.24, horizonY - 46, width * 0.55, horizonY - 14);
      ctx.quadraticCurveTo(width * 0.82, horizonY - 52, width, horizonY - 10);
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      for (const side of [0.12, 0.88]) {
        const cx = width * side;
        ctx.fillStyle = '#7E6C66';
        ctx.fillRect(cx - 4, horizonY - 38, 8, 38);
        ctx.fillStyle = '#F2C0CC';
        for (const [ox, oy, r] of [
          [0, -48, 24],
          [-16, -38, 16],
          [16, -40, 17],
        ]) {
          ctx.beginPath();
          ctx.arc(cx + ox, horizonY + oy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (theme.id === 'monday-traffic') {
      const buildings = [
        { x: 0.03, w: 0.14, h: 52, c: '#B4C4D0' },
        { x: 0.15, w: 0.12, h: 74, c: '#A6B8C6' },
        { x: 0.28, w: 0.10, h: 42, c: '#C1CED8' },
        { x: 0.62, w: 0.11, h: 48, c: '#C1CED8' },
        { x: 0.72, w: 0.13, h: 78, c: '#A6B8C6' },
        { x: 0.86, w: 0.14, h: 56, c: '#B4C4D0' },
      ];
      for (const b of buildings) {
        ctx.fillStyle = b.c;
        ctx.fillRect(width * b.x, horizonY - b.h, width * b.w, b.h);
      }
    } else if (theme.id === 'customer-support') {
      ctx.strokeStyle = 'rgba(130, 152, 206, 0.35)';
      ctx.lineWidth = 2;
      for (let w = 0; w < 2; w++) {
        ctx.beginPath();
        for (let x = 0; x <= width; x += 12) {
          const y =
            horizonY -
            28 -
            w * 18 +
            Math.sin(x * 0.03 + timeSec * (2.2 + w * 0.7)) * 8;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      for (const sx of [width * 0.18, width * 0.82]) {
        const sy = horizonY - 46;
        ctx.strokeStyle = 'rgba(91, 116, 168, 0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(sx, sy, 13, timeSec * 3, timeSec * 3 + Math.PI * 1.4);
        ctx.stroke();
      }
    } else if (theme.id === 'software-update') {
      // Dark-mode UI wireframe windows in background
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.22)';
      ctx.fillStyle = 'rgba(30, 41, 66, 0.68)';
      ctx.lineWidth = 1.5;
      for (const win of [
        { x: 0.06, w: 0.24, h: 56 },
        { x: 0.7, w: 0.24, h: 64 },
      ]) {
        const wx = width * win.x;
        const ww = width * win.w;
        const wy = horizonY - win.h;
        ctx.beginPath();
        ctx.roundRect(wx, wy, ww, win.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = 'rgba(125, 211, 252, 0.25)';
        ctx.fillRect(wx + 8, wy + 12, ww * 0.55, 4);
        ctx.fillRect(wx + 8, wy + 22, ww * 0.72, 4);
        ctx.fillStyle = 'rgba(30, 41, 66, 0.68)';
      }
    } else if (theme.id === 'exam-hall') {
      // Silent Exam Hall: arched library windows & bookcases
      for (const side of [0.06, 0.76]) {
        const bx = width * side;
        const bw = width * 0.18;
        ctx.fillStyle = '#9D7F5D';
        ctx.fillRect(bx, horizonY - 68, bw, 68);
        ctx.fillStyle = '#7E6448';
        for (let s = 1; s <= 3; s++) {
          ctx.fillRect(bx + 3, horizonY - 68 + s * 16, bw - 6, 3);
        }
      }
      // Center sunlit arched window
      ctx.fillStyle = 'rgba(255, 248, 232, 0.65)';
      ctx.beginPath();
      ctx.roundRect(width * 0.42, horizonY - 62, width * 0.16, 62, [28, 28, 0, 0]);
      ctx.fill();
    } else if (theme.id === 'saints-trial') {
      // Golden-hour mountaintop peaks
      ctx.fillStyle = '#DFBA87';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width * 0.18, horizonY - 64);
      ctx.lineTo(width * 0.38, horizonY - 18);
      ctx.lineTo(width * 0.62, horizonY - 56);
      ctx.lineTo(width * 0.84, horizonY - 22);
      ctx.lineTo(width, horizonY - 48);
      ctx.lineTo(width, horizonY);
      ctx.closePath();
      ctx.fill();

      // Distant temple silhouettes on peaks
      ctx.fillStyle = '#B8843F';
      for (const [tx, ty] of [
        [width * 0.18, horizonY - 64],
        [width * 0.62, horizonY - 56],
      ]) {
        ctx.fillRect(tx - 10, ty - 14, 20, 14);
        ctx.beginPath();
        ctx.moveTo(tx - 15, ty - 13);
        ctx.lineTo(tx, ty - 25);
        ctx.lineTo(tx + 15, ty - 13);
        ctx.closePath();
        ctx.fill();
      }

      // Soft ivory mountaintop clouds drifting gently
      ctx.fillStyle = 'rgba(255, 250, 238, 0.78)';
      const drift = Math.sin(timeSec * 0.5) * 14;
      for (const [cx, cy, r] of [
        [width * 0.22 + drift, horizonY - 22, 22],
        [width * 0.30 + drift, horizonY - 16, 17],
        [width * 0.72 - drift, horizonY - 24, 24],
        [width * 0.80 - drift, horizonY - 17, 18],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Floating pastel prayer flags strung across skyline
      ctx.strokeStyle = 'rgba(138, 92, 34, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, horizonY - 76);
      ctx.quadraticCurveTo(width * 0.5, horizonY - 42, width, horizonY - 74);
      ctx.stroke();

      const flagColors = ['#E89E68', '#F7E7B4', '#8FB89D', '#89B0CE', '#E6A4B4'];
      const flagCount = 9;
      for (let i = 1; i <= flagCount; i++) {
        const u = i / (flagCount + 1);
        const fx = u * width;
        const fy =
          (1 - u) * (1 - u) * (horizonY - 76) +
          2 * (1 - u) * u * (horizonY - 42) +
          u * u * (horizonY - 74);
        const sway = Math.sin(timeSec * 3.2 + i * 0.7) * 3.5;
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.beginPath();
        ctx.moveTo(fx - 7, fy);
        ctx.lineTo(fx + 7, fy);
        ctx.lineTo(fx + sway, fy + 14);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawThemeBorders(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    horizonY: number,
    theme: ThemePalette,
    scrollDistance: number,
    timeSec: number,
  ): void {
    if (theme.id === 'zen-garden') {
      ctx.fillStyle = '#B8D4DA';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(width * 0.34, horizonY);
      ctx.lineTo(width * 0.02, height);
      ctx.lineTo(0, height);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(width, horizonY);
      ctx.lineTo(width * 0.66, horizonY);
      ctx.lineTo(width * 0.98, height);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      const koiPhase = (scrollDistance * 0.04 + timeSec * 0.2) % 1;
      const ky = horizonY + (height - horizonY) * (0.25 + koiPhase * 0.6);
      ctx.fillStyle = '#E88F7A';
      ctx.beginPath();
      ctx.ellipse(width * 0.07, ky, 5, 11, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (theme.id === 'monday-traffic') {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      const dashPhase = (scrollDistance * 0.14) % 1;
      for (let i = 0; i < 6; i++) {
        const z = (i + dashPhase) / 6;
        const p = this.project(z, 1, width, height);
        ctx.fillRect(width * 0.5 - p.halfRoadWidth - 10 * p.scale, p.y, 6 * p.scale, 16 * p.scale);
        ctx.fillRect(width * 0.5 + p.halfRoadWidth + 4 * p.scale, p.y, 6 * p.scale, 16 * p.scale);
      }
    } else if (theme.id === 'software-update') {
      // Subtle perspective gridlines on dark outer ground
      ctx.strokeStyle = 'rgba(99, 136, 200, 0.22)';
      ctx.lineWidth = 1;
      const phase = (scrollDistance * 0.12) % 1;
      for (let i = 0; i < 7; i++) {
        const z = (i + phase) / 7;
        const p = this.project(z, 1, width, height);
        ctx.beginPath();
        ctx.moveTo(0, p.y);
        ctx.lineTo(width * 0.5 - p.halfRoadWidth, p.y);
        ctx.moveTo(width * 0.5 + p.halfRoadWidth, p.y);
        ctx.lineTo(width, p.y);
        ctx.stroke();
      }
    } else if (theme.id === 'exam-hall') {
      // Quiet wooden study desks lining outer edges
      const deskPhase = (scrollDistance * 0.1) % 1;
      for (let i = 0; i < 5; i++) {
        const z = (i + deskPhase) / 5;
        const p = this.project(z, 1, width, height);
        ctx.fillStyle = '#9D7B57';
        ctx.fillRect(
          width * 0.5 - p.halfRoadWidth - 26 * p.scale,
          p.y - 10 * p.scale,
          20 * p.scale,
          14 * p.scale,
        );
        ctx.fillRect(
          width * 0.5 + p.halfRoadWidth + 6 * p.scale,
          p.y - 10 * p.scale,
          20 * p.scale,
          14 * p.scale,
        );
      }
    } else if (theme.id === 'saints-trial') {
      // Soft mountain cloud wisps and temple lanterns lining track borders
      const phase = (scrollDistance * 0.09) % 1;
      for (let i = 0; i < 5; i++) {
        const z = (i + phase) / 5;
        const p = this.project(z, 1, width, height);
        ctx.fillStyle = 'rgba(255, 250, 238, 0.65)';
        ctx.beginPath();
        ctx.ellipse(
          width * 0.5 - p.halfRoadWidth - 22 * p.scale,
          p.y - 4 * p.scale,
          18 * p.scale,
          8 * p.scale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.ellipse(
          width * 0.5 + p.halfRoadWidth + 22 * p.scale,
          p.y - 4 * p.scale,
          18 * p.scale,
          8 * p.scale,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();

        // Warm golden temple stone pillars
        ctx.fillStyle = '#CFA055';
        ctx.fillRect(
          width * 0.5 - p.halfRoadWidth - 11 * p.scale,
          p.y - 18 * p.scale,
          6 * p.scale,
          18 * p.scale,
        );
        ctx.fillRect(
          width * 0.5 + p.halfRoadWidth + 5 * p.scale,
          p.y - 18 * p.scale,
          6 * p.scale,
          18 * p.scale,
        );
      }
    }
  }

  private drawCoin(
    ctx: CanvasRenderingContext2D,
    coin: CoinEntity,
    width: number,
    height: number,
    theme: ThemePalette,
    timeSec: number,
  ): void {
    const p = this.project(coin.z, coin.visualLane, width, height);
    const bob = Math.sin(timeSec * 5 + coin.bobPhase) * 6 * p.scale;
    const r = 13 * p.scale;
    const cy = p.y - 24 * p.scale + bob;

    ctx.fillStyle = 'rgba(40, 50, 45, 0.16)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, r * 0.85, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F7E39C';
    ctx.strokeStyle = '#C99B3B';
    ctx.lineWidth = Math.max(1.5, 2 * p.scale);
    ctx.beginPath();
    ctx.arc(p.x, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = theme.accentSecondary;
    ctx.beginPath();
    ctx.moveTo(p.x, cy - r * 0.55);
    ctx.quadraticCurveTo(p.x + r * 0.45, cy, p.x, cy + r * 0.5);
    ctx.quadraticCurveTo(p.x - r * 0.45, cy, p.x, cy - r * 0.55);
    ctx.fill();
  }

  private drawObstacle(
    ctx: CanvasRenderingContext2D,
    obs: ObstacleEntity,
    width: number,
    height: number,
    theme: ThemePalette,
    timeSec: number,
  ): void {
    const visualLane = obs.lane + (obs.targetLane - obs.lane) * obs.laneLerp;
    const p = this.project(obs.z, visualLane, width, height);
    const w = 52 * p.scale;

    ctx.fillStyle = 'rgba(20, 26, 24, 0.22)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, w * 0.65, 9 * p.scale, 0, 0, Math.PI * 2);
    ctx.fill();

    if (obs.kind === 'low') {
      const h = 28 * p.scale;
      if (theme.id === 'zen-garden') {
        if (obs.variant % 2 === 1) {
          // Stepping-stone curb
          ctx.fillStyle = '#8FA093';
          ctx.beginPath();
          ctx.roundRect(p.x - w * 0.56, p.y - h * 0.88, w * 1.12, h * 0.88, 9 * p.scale);
          ctx.fill();
          ctx.fillStyle = '#B7C4B9';
          ctx.beginPath();
          ctx.roundRect(p.x - w * 0.5, p.y - h * 0.82, w * 0.45, h * 0.34, 5 * p.scale);
          ctx.roundRect(p.x + w * 0.04, p.y - h * 0.78, w * 0.42, h * 0.3, 5 * p.scale);
          ctx.fill();
          ctx.fillStyle = '#7B9B71';
          ctx.fillRect(p.x - w * 0.48, p.y - h * 0.24, w * 0.96, 5 * p.scale);
        } else {
          // Low bamboo fence
          ctx.fillStyle = theme.obstacleLowColor;
          for (const ox of [-0.36, -0.12, 0.12, 0.36]) {
            ctx.fillRect(p.x + ox * w - 4 * p.scale, p.y - h, 8 * p.scale, h);
          }
          ctx.fillStyle = '#99B88E';
          ctx.fillRect(p.x - w * 0.52, p.y - h * 0.72, w * 1.04, 6 * p.scale);
          ctx.fillRect(p.x - w * 0.52, p.y - h * 0.32, w * 1.04, 6 * p.scale);
        }
      } else if (theme.id === 'monday-traffic') {
        if (obs.variant % 2 === 1) {
          // Speed-bump barrier
          ctx.fillStyle = '#E5B85C';
          ctx.beginPath();
          ctx.roundRect(p.x - w * 0.58, p.y - h * 0.76, w * 1.16, h * 0.76, 10 * p.scale);
          ctx.fill();
          ctx.fillStyle = '#4B5563';
          for (const sx of [-0.36, -0.06, 0.24]) {
            ctx.fillRect(p.x + sx * w, p.y - h * 0.72, w * 0.14, h * 0.68);
          }
        } else {
          // Roadwork cone
          ctx.fillStyle = '#E58A54';
          ctx.beginPath();
          ctx.moveTo(p.x - w * 0.34, p.y);
          ctx.lineTo(p.x - w * 0.1, p.y - h * 1.15);
          ctx.lineTo(p.x + w * 0.1, p.y - h * 1.15);
          ctx.lineTo(p.x + w * 0.34, p.y);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = '#FFF6EE';
          ctx.fillRect(p.x - w * 0.21, p.y - h * 0.62, w * 0.42, 6 * p.scale);
        }
      } else if (theme.id === 'customer-support') {
        ctx.fillStyle = theme.obstacleLowColor;
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.54, p.y - h * 1.04, w * 1.08, h * 1.04, 6 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.max(7, Math.round(9.5 * p.scale))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Error 404', p.x, p.y - h * 0.52);
      } else if (theme.id === 'software-update') {
        // "Restart Now" popup
        ctx.fillStyle = '#25334F';
        ctx.strokeStyle = '#60A5FA';
        ctx.lineWidth = Math.max(1.5, 2 * p.scale);
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.54, p.y - h * 1.08, w * 1.08, h * 1.08, 6 * p.scale);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E2E8F0';
        ctx.font = `700 ${Math.max(6, Math.round(8.5 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('RESTART NOW', p.x, p.y - h * 0.54);
      } else if (theme.id === 'exam-hall') {
        // Silent Exam Hall: Falling book stack
        const bookColors = ['#8B9D77', '#D69F7E', '#6D85B8'];
        const bh = (h * 1.05) / 3;
        for (let b = 0; b < 3; b++) {
          const shift = (b % 2 === 0 ? -2 : 2.5) * p.scale;
          ctx.fillStyle = bookColors[b];
          ctx.beginPath();
          ctx.roundRect(
            p.x - w * 0.46 + shift,
            p.y - (b + 1) * bh,
            w * 0.92,
            bh - 1.5 * p.scale,
            2 * p.scale,
          );
          ctx.fill();
          ctx.fillStyle = '#F7F1E3';
          ctx.fillRect(
            p.x - w * 0.36 + shift,
            p.y - (b + 1) * bh + 2 * p.scale,
            w * 0.72,
            2 * p.scale,
          );
        }
      } else {
        // Theme 6 (The Saint's Trial): Low incense altar with glowing embers & smoke wisps
        ctx.fillStyle = '#8F5B32';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.54, p.y - h * 0.78, w * 1.08, h * 0.78, 5 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#C98A36';
        ctx.fillRect(p.x - w * 0.58, p.y - h * 0.88, w * 1.16, h * 0.16);
        // Brass incense bowl & 3 glowing sticks
        ctx.fillStyle = '#E5B454';
        ctx.beginPath();
        ctx.arc(p.x, p.y - h * 0.88, w * 0.18, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = '#6E4625';
        ctx.lineWidth = Math.max(1.2, 2 * p.scale);
        for (const ox of [-0.09, 0, 0.09]) {
          ctx.beginPath();
          ctx.moveTo(p.x + w * ox, p.y - h * 0.9);
          ctx.lineTo(p.x + w * ox * 1.4, p.y - h * 1.16);
          ctx.stroke();
          ctx.fillStyle = '#FF9C59';
          ctx.beginPath();
          ctx.arc(p.x + w * ox * 1.4, p.y - h * 1.16, 2.2 * p.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (obs.kind === 'overhead') {
      const topY = p.y - 82 * p.scale;
      const barH = 34 * p.scale;

      if (theme.id === 'zen-garden') {
        ctx.fillStyle = 'rgba(90, 95, 100, 0.55)';
        ctx.fillRect(p.x - w * 0.52, topY, 6 * p.scale, 82 * p.scale);
        ctx.fillRect(p.x + w * 0.52 - 6 * p.scale, topY, 6 * p.scale, 82 * p.scale);

        ctx.fillStyle = theme.obstacleOverheadColor;
        ctx.fillRect(p.x - w * 0.62, topY, w * 1.24, barH * 0.55);
        ctx.fillStyle = '#A96666';
        ctx.fillRect(p.x - w * 0.56, topY + barH * 0.68, w * 1.12, barH * 0.28);
      } else if (theme.id === 'monday-traffic') {
        ctx.fillStyle = 'rgba(90, 95, 100, 0.55)';
        ctx.fillRect(p.x - w * 0.52, topY, 6 * p.scale, 82 * p.scale);
        ctx.fillRect(p.x + w * 0.52 - 6 * p.scale, topY, 6 * p.scale, 82 * p.scale);

        ctx.fillStyle = '#4B776B';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.58, topY, w * 1.16, barH, 4 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#EBF5F0';
        ctx.font = `600 ${Math.max(7, Math.round(9 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('EXIT ONLY', p.x, topY + barH * 0.5);
      } else if (theme.id === 'customer-support') {
        ctx.fillStyle = 'rgba(90, 95, 100, 0.55)';
        ctx.fillRect(p.x - w * 0.52, topY, 6 * p.scale, 82 * p.scale);
        ctx.fillRect(p.x + w * 0.52 - 6 * p.scale, topY, 6 * p.scale, 82 * p.scale);

        ctx.fillStyle = theme.obstacleOverheadColor;
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.58, topY, w * 1.16, barH * 1.1, 6 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.max(7, Math.round(9 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('TERMS &', p.x, topY + barH * 0.36);
        ctx.fillText('CONDITIONS', p.x, topY + barH * 0.72);
      } else if (theme.id === 'software-update') {
        // "Accept Cookies" overhead wall
        ctx.fillStyle = 'rgba(129, 140, 248, 0.45)';
        ctx.fillRect(p.x - w * 0.52, topY, 5 * p.scale, 82 * p.scale);
        ctx.fillRect(p.x + w * 0.52 - 5 * p.scale, topY, 5 * p.scale, 82 * p.scale);

        ctx.fillStyle = '#312E81';
        ctx.strokeStyle = '#818CF8';
        ctx.lineWidth = Math.max(1.5, 2 * p.scale);
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.6, topY, w * 1.2, barH * 1.05, 6 * p.scale);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#EEF2FF';
        ctx.font = `700 ${Math.max(6, Math.round(8.5 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ACCEPT', p.x, topY + barH * 0.36);
        ctx.fillText('COOKIES', p.x, topY + barH * 0.7);
      } else if (theme.id === 'exam-hall') {
        // Silent Exam Hall: Low desk-lamp cord + green banker shade
        ctx.strokeStyle = '#3B342C';
        ctx.lineWidth = Math.max(2, 3 * p.scale);
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.56, topY + barH * 0.4);
        ctx.quadraticCurveTo(p.x, topY + barH * 0.85, p.x + w * 0.56, topY + barH * 0.4);
        ctx.stroke();

        // Banker lamp shade hanging in middle
        ctx.fillStyle = '#4B7763';
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.24, topY + barH * 0.95);
        ctx.lineTo(p.x - w * 0.14, topY + barH * 0.45);
        ctx.lineTo(p.x + w * 0.14, topY + barH * 0.45);
        ctx.lineTo(p.x + w * 0.24, topY + barH * 0.95);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#FCE8A6';
        ctx.fillRect(p.x - w * 0.16, topY + barH * 0.95, w * 0.32, 3 * p.scale);
      } else {
        // Theme 6 (The Saint's Trial): Floating Meditation Bell (slide under)
        const swing = Math.sin(timeSec * 3.5 + obs.id) * 0.08;
        ctx.save();
        ctx.translate(p.x, topY + barH * 0.42);
        ctx.rotate(swing);
        // Silk hanging beam
        ctx.fillStyle = '#9D4432';
        ctx.fillRect(-w * 0.56, -barH * 0.42, w * 1.12, 5 * p.scale);
        // Ornate bronze/gold bell body
        ctx.fillStyle = '#D99B38';
        ctx.beginPath();
        ctx.moveTo(-w * 0.22, -barH * 0.28);
        ctx.quadraticCurveTo(-w * 0.24, barH * 0.35, -w * 0.34, barH * 0.65);
        ctx.lineTo(w * 0.34, barH * 0.65);
        ctx.quadraticCurveTo(w * 0.24, barH * 0.35, w * 0.22, -barH * 0.28);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#996214';
        ctx.lineWidth = Math.max(1.2, 1.8 * p.scale);
        ctx.stroke();
        // Bell clapper orb
        ctx.fillStyle = '#75480D';
        ctx.beginPath();
        ctx.arc(0, barH * 0.72, 4.5 * p.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    } else {
      // 'full' tall lane-dodge obstacle (clearly taller than runner -> dodge left/right)
      const h = 74 * p.scale;
      if (theme.id === 'zen-garden') {
        // Tall moss-topped Zen Stone Lantern / Monolith Tower
        ctx.fillStyle = theme.obstacleFullColor;
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.42, p.y - h * 0.78, w * 0.84, h * 0.78, 8 * p.scale);
        ctx.fill();
        // Pagoda cap & warm lantern glow
        ctx.fillStyle = '#5B6A5E';
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.56, p.y - h * 0.74);
        ctx.lineTo(p.x, p.y - h * 1.04);
        ctx.lineTo(p.x + w * 0.56, p.y - h * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#F7DF9C';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.18, p.y - h * 0.62, w * 0.36, h * 0.24, 4 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#89A67E';
        ctx.fillRect(p.x - w * 0.38, p.y - h * 0.22, w * 0.76, h * 0.14);
      } else if (theme.id === 'monday-traffic') {
        // Tall pastel commuter van / SUV
        ctx.fillStyle = obs.variant % 2 === 0 ? '#8CA4BF' : '#C89B8B';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.52, p.y - h * 0.68, w * 1.04, h * 0.64, 8 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#E6EEF5';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.4, p.y - h, w * 0.8, h * 0.44, 6 * p.scale);
        ctx.fill();
        ctx.fillStyle = '#E06D6D';
        ctx.fillRect(p.x - w * 0.44, p.y - h * 0.42, 9 * p.scale, 6 * p.scale);
        ctx.fillRect(p.x + w * 0.44 - 9 * p.scale, p.y - h * 0.42, 9 * p.scale, 6 * p.scale);

        if (obs.swerveWarningTimer > 0 && obs.swerveTargetLane !== null) {
          const blinkOn = Math.floor(timeSec * 14) % 2 === 0;
          if (blinkOn) {
            const goingRight = obs.swerveTargetLane > obs.lane;
            const bx = goingRight ? p.x + w * 0.46 : p.x - w * 0.46;
            ctx.fillStyle = '#FFB347';
            ctx.beginPath();
            ctx.arc(bx, p.y - h * 0.35, 8 * p.scale, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      } else if (theme.id === 'customer-support') {
        // Tall "HOLD" queue tower with spinning loader
        ctx.fillStyle = '#E4E8F5';
        ctx.strokeStyle = theme.obstacleFullColor;
        ctx.lineWidth = Math.max(1.5, 2 * p.scale);
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.48, p.y - h, w * 0.96, h, 8 * p.scale);
        ctx.fill();
        ctx.stroke();

        const radius = w * 0.28;
        const cy = p.y - h * 0.56;
        ctx.strokeStyle = 'rgba(141, 130, 184, 0.25)';
        ctx.lineWidth = Math.max(2.5, 5 * p.scale);
        ctx.beginPath();
        ctx.arc(p.x, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = theme.obstacleFullColor;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(p.x, cy, radius, timeSec * 5, timeSec * 5 + Math.PI * 1.45);
        ctx.stroke();

        ctx.fillStyle = '#4B5578';
        ctx.font = `700 ${Math.max(6, Math.round(8.5 * p.scale))}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('ON HOLD', p.x, p.y - h * 0.16);
      } else if (theme.id === 'software-update') {
        // Tall "404" glitch tower
        ctx.fillStyle = '#7F1D1D';
        ctx.strokeStyle = '#F87171';
        ctx.lineWidth = Math.max(1.5, 2 * p.scale);
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.48, p.y - h, w * 0.96, h, 6 * p.scale);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FEE2E2';
        ctx.font = `700 ${Math.max(10, Math.round(16 * p.scale))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('404', p.x, p.y - h * 0.5);
      } else if (theme.id === 'exam-hall') {
        // Silent Exam Hall: Tall rolling book cart
        ctx.fillStyle = '#8B6849';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.48, p.y - h * 0.85, w * 0.96, h * 0.72, 4 * p.scale);
        ctx.fill();
        // Books on top shelf
        ctx.fillStyle = '#6D85B8';
        ctx.fillRect(p.x - w * 0.38, p.y - h, w * 0.22, h * 0.22);
        ctx.fillStyle = '#C97B7B';
        ctx.fillRect(p.x - w * 0.12, p.y - h * 0.96, w * 0.24, h * 0.18);
        ctx.fillStyle = '#7B9B71';
        ctx.fillRect(p.x + w * 0.16, p.y - h, w * 0.2, h * 0.22);
        // Wheels
        ctx.fillStyle = '#3B342C';
        ctx.beginPath();
        ctx.arc(p.x - w * 0.3, p.y - 4 * p.scale, 5 * p.scale, 0, Math.PI * 2);
        ctx.arc(p.x + w * 0.3, p.y - 4 * p.scale, 5 * p.scale, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Theme 6 (The Saint's Trial): Tall Ancient Stone Stupa (dodge left/right)
        // Stepped sandstone base
        ctx.fillStyle = '#9D8362';
        ctx.beginPath();
        ctx.roundRect(p.x - w * 0.5, p.y - h * 0.28, w * 1.0, h * 0.28, 4 * p.scale);
        ctx.fill();
        // Bell dome (Anda)
        ctx.fillStyle = '#C5AC88';
        ctx.beginPath();
        ctx.arc(p.x, p.y - h * 0.28, w * 0.42, Math.PI, 0);
        ctx.fill();
        // Harmika cube & tiered golden spire
        ctx.fillStyle = '#D99B38';
        ctx.fillRect(p.x - w * 0.16, p.y - h * 0.76, w * 0.32, h * 0.14);
        ctx.beginPath();
        ctx.moveTo(p.x - w * 0.13, p.y - h * 0.76);
        ctx.lineTo(p.x, p.y - h * 1.06);
        ctx.lineTo(p.x + w * 0.13, p.y - h * 0.76);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  private drawFloatingRishiAdvice(
    ctx: CanvasRenderingContext2D,
    width: number,
    horizonY: number,
    timer: number,
    adviceText: string,
    timeSec: number,
  ): void {
    const fade = Math.min(1, timer < 0.4 ? timer / 0.4 : 1);
    const rx = width * 0.79;
    const ry = horizonY - 46 + Math.sin(timeSec * 2.4) * 5;

    ctx.save();
    ctx.globalAlpha = fade * 0.92;

    // Soft Rishi glow
    ctx.fillStyle = 'rgba(255, 224, 148, 0.55)';
    ctx.beginPath();
    ctx.arc(rx, ry, 34, 0, Math.PI * 2);
    ctx.fill();

    // Calm Rishi silhouette
    ctx.fillStyle = '#C27E2E';
    ctx.beginPath();
    ctx.arc(rx, ry - 12, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rx - 18, ry + 14);
    ctx.quadraticCurveTo(rx, ry - 6, rx + 18, ry + 14);
    ctx.closePath();
    ctx.fill();

    // Speech bubble with distracting advice
    const bw = Math.min(width * 0.58, 210);
    const bx = Math.max(12, rx - bw - 18);
    const by = ry - 32;
    ctx.fillStyle = 'rgba(255, 250, 236, 0.95)';
    ctx.strokeStyle = 'rgba(184, 122, 36, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 32, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5C3F14';
    ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(adviceText, bx + bw * 0.5, by + 16);
    ctx.restore();
  }

  private drawShowdownCelestialAura(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    horizonY: number,
    showdownTimeSec: number,
  ): void {
    const cx = width * 0.5;
    const cy = horizonY + 18;
    const bloom = Math.min(1, showdownTimeSec / 1.4);

    ctx.save();
    // Slowly rotating celestial sunbeams
    ctx.translate(cx, cy);
    ctx.rotate(showdownTimeSec * 0.16);
    const rayCount = 12;
    for (let i = 0; i < rayCount; i++) {
      ctx.rotate((Math.PI * 2) / rayCount);
      ctx.fillStyle = 'rgba(255, 240, 178, 0.24)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-22, -height * 0.55);
      ctx.lineTo(22, -height * 0.55);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Massive blooming golden Zen Lotus in center
    ctx.save();
    ctx.translate(cx, cy + 8);
    const lotusScale = (0.7 + bloom * 0.38) * (1 + Math.sin(showdownTimeSec * 2) * 0.03);
    ctx.scale(lotusScale, lotusScale);

    const outerAngles = [-0.95, -0.55, 0, 0.55, 0.95];
    for (const ang of outerAngles) {
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(244, 198, 92, 0.88)';
      ctx.strokeStyle = 'rgba(184, 122, 36, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(26, -30, 0, -86);
      ctx.quadraticCurveTo(-26, -30, 0, 16);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    const innerAngles = [-0.35, 0, 0.35];
    for (const ang of innerAngles) {
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(255, 241, 194, 0.95)';
      ctx.beginPath();
      ctx.moveTo(0, 16);
      ctx.quadraticCurveTo(18, -22, 0, -68);
      ctx.quadraticCurveTo(-18, -22, 0, 16);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  private drawSoftwareUpdateOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timer: number,
    timeSec: number,
  ): void {
    // Slides smoothly over bottom 26% of the track to obscure incoming obstacles!
    const slideProgress = Math.min(1, timer < 0.35 ? timer / 0.35 : 1);
    const panelH = height * 0.27;
    const panelY = height - panelH * slideProgress;

    ctx.save();
    ctx.fillStyle = 'rgba(17, 24, 39, 0.96)';
    ctx.beginPath();
    ctx.roundRect(12, panelY + 6, width - 24, panelH - 16, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(96, 165, 250, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Updating: 99%', width * 0.5, panelY + panelH * 0.34);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 11px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(
      'Please keep calm. Do not look at the road.',
      width * 0.5,
      panelY + panelH * 0.52,
    );

    // Progress bar stuck at 99% with gentle pulse
    const barW = width - 72;
    const barX = 36;
    const barY = panelY + panelH * 0.66;
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, 10, 5);
    ctx.fill();

    const pulse = 0.96 + Math.sin(timeSec * 6) * 0.025;
    ctx.fillStyle = '#60A5FA';
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * pulse, 10, 5);
    ctx.fill();
    ctx.restore();
  }

  private drawLibrarianOverlay(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timer: number,
  ): void {
    const alpha = Math.min(0.92, timer < 0.35 ? timer / 0.35 : 0.92);
    ctx.save();
    ctx.globalAlpha = alpha;

    // Giant looming librarian silhouette from right side blocking part of viewport
    const cx = width * 0.64;
    const cy = height * 0.54;
    ctx.fillStyle = '#2B241E';

    // Shoulders
    ctx.beginPath();
    ctx.ellipse(cx, cy + 120, 128, 110, 0, Math.PI, 0);
    ctx.fill();

    // Head + stern bun
    ctx.beginPath();
    ctx.arc(cx, cy - 18, 54, 0, Math.PI * 2);
    ctx.arc(cx + 28, cy - 66, 22, 0, Math.PI * 2);
    ctx.fill();

    // Glaring rectangular glasses
    ctx.fillStyle = '#F7F1E3';
    ctx.fillRect(cx - 34, cy - 30, 26, 12);
    ctx.fillRect(cx + 2, cy - 30, 26, 12);
    ctx.fillStyle = '#2B241E';
    ctx.fillRect(cx - 8, cy - 26, 10, 4);

    // Speech bubble "SHHH!"
    ctx.fillStyle = '#FAF6EB';
    ctx.strokeStyle = '#2B241E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(width * 0.14, cy - 95, 118, 46, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8C2F2F';
    ctx.font = '700 18px "Fraunces", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SHHH!', width * 0.14 + 59, cy - 72);
    ctx.restore();
  }

  private drawJumpPeakWhoosh(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timer: number,
  ): void {
    const lifeNorm = Math.max(0, Math.min(1, timer / 0.2));
    const alpha = lifeNorm < 0.3 ? lifeNorm / 0.3 : 1;
    const cx = width * 0.5;
    const cy = height * 0.46;
    const expand = 1 + (1 - lifeNorm) * 0.2;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Subtle foreground shadow briefly obscuring the center lane ahead
    const shadowGrad = ctx.createRadialGradient(cx, cy + 12, 14, cx, cy + 12, width * 0.28 * expand);
    shadowGrad.addColorStop(0, 'rgba(32, 42, 36, 0.36)');
    shadowGrad.addColorStop(1, 'rgba(32, 42, 36, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 12, width * 0.28 * expand, height * 0.14 * expand, 0, 0, Math.PI * 2);
    ctx.fill();

    // Comic "WHOOSH!" cloud puff over center lane (border pass then cream fill pass = zero internal lines)
    ctx.translate(cx, cy);
    ctx.scale(expand, expand);

    const puffs: Array<[number, number, number]> = [
      [-36, 3, 24],
      [0, -10, 32],
      [36, 3, 24],
      [0, 12, 28],
    ];

    ctx.fillStyle = 'rgba(72, 92, 79, 0.38)';
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr + 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(250, 248, 242, 0.95)';
    for (const [px, py, pr] of puffs) {
      ctx.beginPath();
      ctx.arc(px, py, pr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#365040';
    ctx.font = 'italic 700 18px "Fraunces", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('WHOOSH!', 0, 1);

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    width: number,
    height: number,
    theme: ThemePalette,
    activeSabotage: ActiveSabotage | null,
    invulnerableRemaining: number,
    timeSec: number,
  ): void {
    const p = this.project(0.09, player.visualLane, width, height);
    const jumpNorm = Math.min(1, Math.max(0, player.yOffset / JUMP_PEAK_HEIGHT));
    const jumpScale = 1 + Math.sin(jumpNorm * Math.PI * 0.5) * 1.05; // Scales up to 2.05x at peak
    const jumpPx = jumpNorm * 145 * p.scale;
    const isSliding = player.slideTimer > 0.02;

    // Ground drop-shadow stays on track below and shrinks/fades as player pops toward camera
    const shadowScale = Math.max(0.32, 1 - jumpNorm * 0.62);
    const shadowAlpha = Math.max(0.08, 0.26 - jumpNorm * 0.16);
    ctx.fillStyle = `rgba(30, 38, 34, ${shadowAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(
      p.x,
      p.y + 4,
      24 * p.scale * shadowScale,
      8.5 * p.scale * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    if (invulnerableRemaining > 0) {
      const pulse = 1 + Math.sin(timeSec * 10) * 0.08;
      const radius = 38 * p.scale * jumpScale * pulse;
      const py = p.y - 26 * p.scale * jumpScale - jumpPx;
      ctx.fillStyle = 'rgba(249, 212, 98, 0.26)';
      ctx.beginPath();
      ctx.arc(p.x, py, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#E09D2D';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, py, radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (activeSabotage?.type === 'embrace-change') {
      const ratio = Math.max(0, activeSabotage.remaining / activeSabotage.duration);
      ctx.strokeStyle = '#D97B8D';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y - 26 * p.scale * jumpScale - jumpPx,
        34 * p.scale * jumpScale,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * ratio,
      );
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(p.x, p.y - jumpPx);
    const leanNorm = Math.max(-1, Math.min(1, player.laneVelocity / 11));
    const leanAngle = leanNorm * 0.245 - 0.06 * jumpNorm; // ~14 deg tilt into horizontal velocity
    if (Math.abs(leanAngle) > 0.005) {
      ctx.rotate(leanAngle);
    }
    const speedStretch = Math.min(0.14, Math.abs(leanNorm) * 0.14);
    const sx = player.squashX * (isSliding ? 1.24 : 1) * (1 + speedStretch) * jumpScale;
    const sy = player.squashY * (isSliding ? 0.55 : 1) * (1 - speedStretch * 0.55) * jumpScale;
    ctx.scale(sx * p.scale, sy * p.scale);

    const bob = player.isJumping || isSliding ? 0 : Math.abs(Math.sin(player.runCycle)) * 4;
    ctx.translate(0, -bob);

    ctx.fillStyle = theme.accentPrimary;
    ctx.beginPath();
    ctx.roundRect(-16, -46, 32, 34, 12);
    ctx.fill();

    ctx.fillStyle = theme.accentSecondary;
    ctx.fillRect(-16, -24, 32, 6);

    const stride = player.isJumping || isSliding ? 0 : Math.sin(player.runCycle) * 6;
    ctx.fillStyle = theme.isDarkSurface ? '#CBD5E1' : '#3B4A41';
    ctx.beginPath();
    ctx.roundRect(-11, -14 + stride * 0.5, 8, 14, 4);
    ctx.roundRect(3, -14 - stride * 0.5, 8, 14, 4);
    ctx.fill();

    ctx.fillStyle = '#F7E7DA';
    ctx.beginPath();
    ctx.arc(0, -58, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.accentSecondary;
    ctx.fillRect(-13, -64, 26, 5);

    ctx.strokeStyle = '#2F3D34';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-4.5, -56, 2.5, Math.PI, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4.5, -56, 2.5, Math.PI, 0);
    ctx.stroke();

    ctx.restore();
  }
}
