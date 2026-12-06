import { useEffect, useRef } from "react";

interface CosmicStarfieldProps {
  paused?: boolean;
}

interface StarParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseRadius: number;
  twinklePhase: number;
  twinkleSpeed: number;
  color: string;
  alpha: number;
  layer: 0 | 1 | 2; // 0: deep dust, 1: flowing Milky Way stream, 2: bright foreground snow/starlight
  inMilkyWay: boolean;
}

const STAR_PALETTE = [
  "224, 242, 254", // icy starlight blue
  "199, 210, 254", // soft indigo
  "233, 213, 255", // nebula violet
  "254, 243, 199", // warm stellar gold
  "165, 243, 252", // cyan shimmer
  "255, 255, 255", // pure diamond white
];

/**
 * Interactive 60fps Cosmic Milky Way & Antigravity Starlight Canvas.
 * Evokes the vast, humbling infinity of knowledge while strictly honoring `prefers-reduced-motion`.
 */
export function CosmicStarfield({ paused = false }: CosmicStarfieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduceMotion = mediaQuery.matches || paused;

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const mouse = { x: -9999, y: -9999, active: false };

    const createParticles = (w: number, h: number): StarParticle[] => {
      const area = w * h;
      const count = Math.min(460, Math.max(220, Math.floor(area / 5200)));
      const particles: StarParticle[] = [];

      for (let i = 0; i < count; i++) {
        const inMilkyWay = i < count * 0.58;
        let x: number;
        let y: number;

        if (inMilkyWay) {
          // Diagonal S-curve galactic river from bottom-left toward top-right
          const t = Math.random();
          const spineX = t * w;
          const spineY = h * (0.84 - 0.68 * t) + Math.sin(t * Math.PI * 2.2) * (h * 0.065);
          // Gaussian-like spread around galactic spine
          const gaussian = (Math.random() + Math.random() + Math.random() - 1.5) * 0.68;
          const spread = Math.min(w, h) * 0.22;
          x = (spineX + gaussian * spread * 0.7 + w) % w;
          y = (spineY + gaussian * spread + h) % h;
        } else {
          x = Math.random() * w;
          y = Math.random() * h;
        }

        const layerRoll = Math.random();
        const layer: 0 | 1 | 2 = layerRoll < 0.5 ? 0 : layerRoll < 0.86 ? 1 : 2;
        const speedScale = layer === 0 ? 0.12 : layer === 1 ? 0.26 : 0.44;
        // Gentle galactic drift along the diagonal stream
        const angle = inMilkyWay ? -0.52 + (Math.random() - 0.5) * 0.35 : Math.random() * Math.PI * 2;

        particles.push({
          x,
          y,
          vx: Math.cos(angle) * speedScale,
          vy: Math.sin(angle) * speedScale,
          baseRadius:
            layer === 0
              ? 0.55 + Math.random() * 0.65
              : layer === 1
                ? 0.95 + Math.random() * 0.95
                : 1.45 + Math.random() * 1.25,
          twinklePhase: Math.random() * Math.PI * 2,
          twinkleSpeed: 0.012 + Math.random() * 0.032,
          color: STAR_PALETTE[Math.floor(Math.random() * STAR_PALETTE.length)],
          alpha: layer === 0 ? 0.38 + Math.random() * 0.35 : 0.55 + Math.random() * 0.45,
          layer,
          inMilkyWay,
        });
      }
      return particles;
    };

    let stars = createParticles(width, height);
    let animId = 0;
    let tick = 0;

    const drawNebulaWash = (c: CanvasRenderingContext2D, w: number, h: number, timeOffset: number) => {
      c.clearRect(0, 0, w, h);

      // Deep cosmos abyssal base
      const bgGrad = c.createLinearGradient(0, 0, w, h);
      bgGrad.addColorStop(0, "#03050c");
      bgGrad.addColorStop(0.45, "#060a19");
      bgGrad.addColorStop(1, "#040712");
      c.fillStyle = bgGrad;
      c.fillRect(0, 0, w, h);

      // Flowing Milky Way luminous nebula clouds
      const driftX = Math.sin(timeOffset * 0.0004) * w * 0.04;
      const driftY = Math.cos(timeOffset * 0.0003) * h * 0.03;

      c.save();
      c.globalCompositeOperation = "screen";

      const neb1 = c.createRadialGradient(
        w * 0.28 + driftX,
        h * 0.66 + driftY,
        10,
        w * 0.28 + driftX,
        h * 0.66 + driftY,
        Math.max(w, h) * 0.48,
      );
      neb1.addColorStop(0, "rgba(56, 189, 248, 0.13)");
      neb1.addColorStop(0.45, "rgba(99, 102, 241, 0.08)");
      neb1.addColorStop(1, "rgba(3, 5, 12, 0)");
      c.fillStyle = neb1;
      c.fillRect(0, 0, w, h);

      const neb2 = c.createRadialGradient(
        w * 0.72 - driftX,
        h * 0.3 - driftY,
        10,
        w * 0.72 - driftX,
        h * 0.3 - driftY,
        Math.max(w, h) * 0.52,
      );
      neb2.addColorStop(0, "rgba(168, 85, 247, 0.13)");
      neb2.addColorStop(0.5, "rgba(59, 130, 246, 0.07)");
      neb2.addColorStop(1, "rgba(3, 5, 12, 0)");
      c.fillStyle = neb2;
      c.fillRect(0, 0, w, h);

      const coreGlow = c.createRadialGradient(
        w * 0.5,
        h * 0.48,
        5,
        w * 0.5,
        h * 0.48,
        Math.max(w, h) * 0.36,
      );
      coreGlow.addColorStop(0, "rgba(253, 230, 138, 0.055)");
      coreGlow.addColorStop(0.5, "rgba(125, 211, 252, 0.045)");
      coreGlow.addColorStop(1, "rgba(3, 5, 12, 0)");
      c.fillStyle = coreGlow;
      c.fillRect(0, 0, w, h);

      c.restore();
    };

    const renderFrame = (animate: boolean) => {
      tick += 1;
      drawNebulaWash(ctx, width, height, animate ? tick * 16 : 0);

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];

        if (animate) {
          s.twinklePhase += s.twinkleSpeed;
          // Subtle wave undulation along the Milky Way ribbon
          const flowWave = s.inMilkyWay ? Math.sin(tick * 0.008 + s.x * 0.003) * 0.14 : 0;
          let dx = s.vx;
          let dy = s.vy + flowWave;

          // Gentle Antigravity cursor repulsion/swirl field
          if (mouse.active) {
            const mx = s.x - mouse.x;
            const my = s.y - mouse.y;
            const distSq = mx * mx + my * my;
            const radius = 150;
            if (distSq > 1 && distSq < radius * radius) {
              const dist = Math.sqrt(distSq);
              const force = ((radius - dist) / radius) * (s.layer === 2 ? 1.35 : 0.75);
              // Tangential swirl + soft outward float
              dx += (mx / dist) * force * 0.85 - (my / dist) * force * 0.35;
              dy += (my / dist) * force * 0.85 + (mx / dist) * force * 0.35;
            }
          }

          s.x += dx;
          s.y += dy;

          if (s.x < -8) s.x = width + 8;
          if (s.x > width + 8) s.x = -8;
          if (s.y < -8) s.y = height + 8;
          if (s.y > height + 8) s.y = -8;
        }

        const twinkle = 0.62 + 0.38 * Math.sin(s.twinklePhase);
        const alpha = Math.min(1, s.alpha * twinkle);
        const r = s.baseRadius * (0.9 + 0.22 * twinkle);

        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${s.color}, ${alpha.toFixed(3)})`;
        ctx.fill();

        // Sparkle cross-flare on bright foreground stars
        if (s.layer === 2 && twinkle > 0.84) {
          const flareLen = r * 3.6;
          ctx.strokeStyle = `rgba(${s.color}, ${(alpha * 0.42).toFixed(3)})`;
          ctx.lineWidth = 0.75;
          ctx.beginPath();
          ctx.moveTo(s.x - flareLen, s.y);
          ctx.lineTo(s.x + flareLen, s.y);
          ctx.moveTo(s.x, s.y - flareLen);
          ctx.lineTo(s.x, s.y + flareLen);
          ctx.stroke();
        }
      }

      if (animate) {
        animId = window.requestAnimationFrame(() => renderFrame(true));
      }
    };

    const startOrRenderStatic = () => {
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
      stars = createParticles(width, height);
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
    mediaQuery.addEventListener("change", startOrRenderStatic);

    startOrRenderStatic();

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseleave", handleMouseLeave);
      mediaQuery.removeEventListener("change", startOrRenderStatic);
    };
  }, [paused]);

  return <canvas ref={canvasRef} className="cosmic-canvas" aria-hidden="true" />;
}
