import { useEffect, useRef } from "react";

interface CosmicStarfieldProps {
  paused?: boolean;
}

interface StarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  twinkleSpeed: number;
  paletteIdx: number;
  alpha: number;
  layer: 0 | 1 | 2 | 3; // 0: micro-dust, 1: galactic river, 2: bright stars, 3: Hubble diffraction beacons
  inBand: boolean;
  bandOffset: number;
}

interface NebulaCloud {
  t: number; // 0..1 along galactic spine
  perpOffset: number;
  radius: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
  driftPhase: number;
}

interface ShootingStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  length: number;
  life: number;
  maxLife: number;
  hue: string;
}

// Authentic stellar spectral colors (O/B blue-white, A pure white, F ivory, G/K gold, nebula cyan/violet)
const SPECTRAL_RGB: [number, number, number][] = [
  [186, 230, 253], // O-type ice blue
  [224, 242, 254], // B-type luminous blue-white
  [255, 255, 255], // A-type diamond white
  [254, 249, 195], // F-type warm ivory
  [253, 224, 71],  // G-type solar gold
  [216, 180, 254], // Nebula amethyst
  [103, 232, 249], // Ionized cyan
];

function createGlowSprite(r: number, g: number, b: number): HTMLCanvasElement {
  const size = 64;
  const off = document.createElement("canvas");
  off.width = size;
  off.height = size;
  const octx = off.getContext("2d")!;
  const half = size / 2;
  const grad = octx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0, `rgba(255, 255, 255, 1)`);
  grad.addColorStop(0.16, `rgba(${r}, ${g}, ${b}, 0.92)`);
  grad.addColorStop(0.42, `rgba(${r}, ${g}, ${b}, 0.28)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

/**
 * Cinema-grade Deep Cosmos & Flowing Milky Way Engine:
 * - Volumetric Galactic Core & luminous nebula river
 * - ~1,000 sprite-accelerated spectral stars with flowing galactic current
 * - Hubble-style 4-point diffraction spikes on bright beacons
 * - Periodic shooting stars streaking across the abyss
 * - Antigravity orbital cursor swirl + live constellation filaments near pointer
 */
export function CosmicStarfield({ paused = false }: CosmicStarfieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = mediaQuery.matches || paused;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const sprites = SPECTRAL_RGB.map(([r, g, b]) => createGlowSprite(r, g, b));
    const mouse = { x: -9999, y: -9999, active: false };

    const galacticSpineY = (t: number, w: number, h: number, timeSec: number) => {
      // Sweeping diagonal Milky Way arc from bottom-left to top-right
      const base = h * (0.9 - 0.78 * t);
      const curve =
        Math.sin(t * Math.PI * 1.85 + timeSec * 0.12) * (h * 0.055) +
        Math.cos(t * Math.PI * 3.4 - timeSec * 0.08) * (h * 0.02);
      return base + curve + (w > 0 ? 0 : 0);
    };

    const buildScene = (w: number, h: number) => {
      const count = Math.min(1050, Math.max(520, Math.floor((w * h) / 1850)));
      const stars: StarParticle[] = [];

      for (let i = 0; i < count; i++) {
        const inBand = i < count * 0.72;
        let x: number;
        let y: number;
        let bandOffset = 0;

        if (inBand) {
          const t = Math.random();
          const sx = t * w;
          const sy = galacticSpineY(t, w, h, 0);
          // Dense core concentration (box-muller approx)
          const g =
            (Math.random() + Math.random() + Math.random() + Math.random() - 2.0) * 0.52;
          // Bulge wider near galactic center (t ~ 0.48)
          const coreBulge = 1 + 0.65 * Math.exp(-Math.pow((t - 0.48) / 0.2, 2));
          const spread = Math.min(w, h) * 0.16 * coreBulge;
          bandOffset = g * spread;
          // Perpendicular vector to (-w, 0.78h)
          x = (sx + bandOffset * 0.58 + w) % w;
          y = (sy + bandOffset * 0.82 + h) % h;
        } else {
          x = Math.random() * w;
          y = Math.random() * h;
        }

        const roll = Math.random();
        const layer: 0 | 1 | 2 | 3 =
          roll < 0.54 ? 0 : roll < 0.85 ? 1 : roll < 0.975 ? 2 : 3;

        const baseSpeed =
          layer === 0 ? 0.14 : layer === 1 ? 0.3 : layer === 2 ? 0.52 : 0.68;
        const flowAngle = inBand
          ? -0.62 + (Math.random() - 0.5) * 0.24
          : -0.62 + (Math.random() - 0.5) * 1.6;

        const size =
          layer === 0
            ? 2.2 + Math.random() * 2.2
            : layer === 1
              ? 4.2 + Math.random() * 3.8
              : layer === 2
                ? 8.5 + Math.random() * 5.5
                : 15 + Math.random() * 9;

        stars.push({
          x,
          y,
          vx: Math.cos(flowAngle) * baseSpeed,
          vy: Math.sin(flowAngle) * baseSpeed,
          size,
          phase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.015 + Math.random() * 0.045,
          paletteIdx: Math.floor(Math.random() * SPECTRAL_RGB.length),
          alpha: layer === 0 ? 0.35 + Math.random() * 0.4 : 0.65 + Math.random() * 0.35,
          layer,
          inBand,
          bandOffset,
        });
      }

      const clouds: NebulaCloud[] = [
        // Radiant Sagittarius Galactic Core (warm gold + cyan + violet halo)
        { t: 0.48, perpOffset: 0, radius: 0.34, r: 99, g: 102, b: 241, alpha: 0.19, driftPhase: 0.2 },
        { t: 0.46, perpOffset: -0.02, radius: 0.22, r: 253, g: 224, b: 138, alpha: 0.12, driftPhase: 1.4 },
        { t: 0.22, perpOffset: 0.03, radius: 0.32, r: 14, g: 165, b: 233, alpha: 0.16, driftPhase: 2.1 },
        { t: 0.74, perpOffset: -0.03, radius: 0.35, r: 168, g: 85, b: 247, alpha: 0.17, driftPhase: 3.5 },
        { t: 0.1, perpOffset: 0.01, radius: 0.26, r: 56, g: 189, b: 248, alpha: 0.12, driftPhase: 4.2 },
        { t: 0.88, perpOffset: 0.02, radius: 0.28, r: 129, g: 140, b: 248, alpha: 0.14, driftPhase: 5.1 },
      ];

      return { stars, clouds };
    };

    let { stars, clouds } = buildScene(width, height);
    const meteors: ShootingStar[] = [];
    let animId = 0;
    let frameCount = 0;

    const spawnMeteor = (w: number, h: number) => {
      const startX = w * (0.2 + Math.random() * 0.75);
      const startY = h * (Math.random() * 0.42);
      const speed = 11 + Math.random() * 7;
      const angle = Math.PI * (0.72 + (Math.random() - 0.5) * 0.12);
      const hues = ["186, 230, 253", "254, 240, 138", "216, 180, 254"];
      meteors.push({
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * -1 + speed * 0.95,
        length: 95 + Math.random() * 90,
        life: 0,
        maxLife: 48 + Math.floor(Math.random() * 28),
        hue: hues[Math.floor(Math.random() * hues.length)],
      });
    };

    const renderFrame = (animate: boolean) => {
      frameCount += 1;
      const timeSec = animate ? frameCount / 60 : 0;

      // 1. Deep void base
      const bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "#01030a");
      bg.addColorStop(0.5, "#040817");
      bg.addColorStop(1, "#02040d");
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // 2. Volumetric Milky Way Nebula Clouds (additive screen blend)
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      const minDim = Math.max(width, height);

      for (const cl of clouds) {
        const wobbleX = Math.sin(timeSec * 0.25 + cl.driftPhase) * width * 0.025;
        const wobbleY = Math.cos(timeSec * 0.2 + cl.driftPhase) * height * 0.02;
        const cx = cl.t * width + cl.perpOffset * width + wobbleX;
        const cy = galacticSpineY(cl.t, width, height, timeSec) + cl.perpOffset * height + wobbleY;
        const rad = cl.radius * minDim;

        const g = ctx.createRadialGradient(cx, cy, rad * 0.04, cx, cy, rad);
        g.addColorStop(0, `rgba(${cl.r}, ${cl.g}, ${cl.b}, ${cl.alpha})`);
        g.addColorStop(0.5, `rgba(${cl.r}, ${cl.g}, ${cl.b}, ${(cl.alpha * 0.42).toFixed(3)})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // Subtle cursor gravitational lensing aura
      if (mouse.active && animate) {
        const mg = ctx.createRadialGradient(mouse.x, mouse.y, 4, mouse.x, mouse.y, 210);
        mg.addColorStop(0, "rgba(125, 211, 252, 0.14)");
        mg.addColorStop(0.45, "rgba(139, 92, 246, 0.06)");
        mg.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = mg;
        ctx.fillRect(mouse.x - 220, mouse.y - 220, 440, 440);
      }

      // 3. Flowing Star River & Hubble Diffraction Beacons
      const nearCursorStars: StarParticle[] = [];

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];

        if (animate) {
          s.phase += s.twinkleSpeed;
          const wave = s.inBand ? Math.sin(timeSec * 0.9 + s.x * 0.0045) * 0.22 : 0;
          let dx = s.vx;
          let dy = s.vy + wave;

          if (mouse.active) {
            const mx = s.x - mouse.x;
            const my = s.y - mouse.y;
            const d2 = mx * mx + my * my;
            const interactR = 175;
            if (d2 > 1 && d2 < interactR * interactR) {
              const d = Math.sqrt(d2);
              if (s.layer >= 1 && d < 135 && nearCursorStars.length < 22) {
                nearCursorStars.push(s);
              }
              const strength = ((interactR - d) / interactR) * (0.55 + s.layer * 0.38);
              // Orbital swirl + gentle antigravity lift
              dx += (mx / d) * strength * 0.7 - (my / d) * strength * 0.65;
              dy += (my / d) * strength * 0.7 + (mx / d) * strength * 0.65;
            }
          }

          s.x += dx;
          s.y += dy;

          if (s.x < -16) s.x = width + 16;
          if (s.x > width + 16) s.x = -16;
          if (s.y < -16) s.y = height + 16;
          if (s.y > height + 16) s.y = -16;
        }

        const twinkle = 0.55 + 0.45 * Math.sin(s.phase);
        const alpha = Math.min(1, s.alpha * twinkle);
        const drawSize = s.size * (0.82 + 0.34 * twinkle);

        ctx.globalAlpha = alpha;
        ctx.drawImage(
          sprites[s.paletteIdx],
          s.x - drawSize / 2,
          s.y - drawSize / 2,
          drawSize,
          drawSize,
        );

        // Hubble 4-point diffraction spikes on bright beacon stars
        if (s.layer === 3 || (s.layer === 2 && twinkle > 0.9)) {
          const [r, g, b] = SPECTRAL_RGB[s.paletteIdx];
          const spike = drawSize * (s.layer === 3 ? 1.55 : 0.95);
          ctx.globalAlpha = alpha * 0.65;
          ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
          ctx.lineWidth = s.layer === 3 ? 1.05 : 0.7;
          ctx.beginPath();
          ctx.moveTo(s.x - spike, s.y);
          ctx.lineTo(s.x + spike, s.y);
          ctx.moveTo(s.x, s.y - spike);
          ctx.lineTo(s.x, s.y + spike);
          ctx.stroke();

          if (s.layer === 3) {
            const diag = spike * 0.48;
            ctx.globalAlpha = alpha * 0.32;
            ctx.beginPath();
            ctx.moveTo(s.x - diag, s.y - diag);
            ctx.lineTo(s.x + diag, s.y + diag);
            ctx.moveTo(s.x + diag, s.y - diag);
            ctx.lineTo(s.x - diag, s.y + diag);
            ctx.stroke();
          }
        }
      }

      // 4. Live Constellation Filaments around user's cursor
      if (animate && nearCursorStars.length > 1) {
        ctx.lineWidth = 0.75;
        for (let i = 0; i < nearCursorStars.length; i++) {
          for (let j = i + 1; j < nearCursorStars.length; j++) {
            const a = nearCursorStars[i];
            const b = nearCursorStars[j];
            const dx = a.x - b.x;
            const dy = a.y - b.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 95) {
              const lineAlpha = (1 - dist / 95) * 0.28;
              ctx.globalAlpha = lineAlpha;
              ctx.strokeStyle = "rgb(125, 211, 252)";
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.stroke();
            }
          }
        }
      }

      // 5. Periodic Shooting Stars / Meteors
      if (animate) {
        if (meteors.length < 2 && Math.random() < 0.012) {
          spawnMeteor(width, height);
        }
        for (let mIdx = meteors.length - 1; mIdx >= 0; mIdx--) {
          const m = meteors[mIdx];
          m.x += m.vx;
          m.y += m.vy;
          m.life += 1;

          const progress = m.life / m.maxLife;
          const envAlpha = progress < 0.2 ? progress / 0.2 : 1 - (progress - 0.2) / 0.8;
          const speedMag = Math.hypot(m.vx, m.vy) || 1;
          const tailX = m.x - (m.vx / speedMag) * m.length;
          const tailY = m.y - (m.vy / speedMag) * m.length;

          ctx.globalAlpha = Math.max(0, envAlpha * 0.9);
          const tailGrad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
          tailGrad.addColorStop(0, `rgba(255, 255, 255, 1)`);
          tailGrad.addColorStop(0.25, `rgba(${m.hue}, 0.7)`);
          tailGrad.addColorStop(1, `rgba(${m.hue}, 0)`);

          ctx.strokeStyle = tailGrad;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();

          if (m.life >= m.maxLife || m.x < -120 || m.y > height + 120) {
            meteors.splice(mIdx, 1);
          }
        }
      }

      ctx.globalAlpha = 1;
      ctx.restore();

      if (animate) {
        animId = window.requestAnimationFrame(() => renderFrame(true));
      }
    };

    const syncLoop = () => {
      window.cancelAnimationFrame(animId);
      reduceMotion = mediaQuery.matches || paused;
      if (reduceMotion) {
        renderFrame(false);
      } else {
        renderFrame(true);
      }
    };

    const handleResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      const rebuilt = buildScene(width, height);
      stars = rebuilt.stars;
      clouds = rebuilt.clouds;
      if (reduceMotion) renderFrame(false);
    };

    const handleMouseMove = (e: MouseEvent) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
    };

    window.addEventListener("resize", handleResize);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mouseleave", handleMouseLeave);
    mediaQuery.addEventListener("change", syncLoop);

    syncLoop();

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", handleMouseLeave);
      mediaQuery.removeEventListener("change", syncLoop);
    };
  }, [paused]);

  return <canvas ref={canvasRef} className="cosmic-canvas" aria-hidden="true" />;
}
