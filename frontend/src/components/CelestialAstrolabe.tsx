/**
 * Sacred-geometry Celestial Astrolabe & Event Horizon rings rendered behind the Hero Observatory.
 * Creates architectural cosmic scale and humbling astronomical depth.
 */
export function CelestialAstrolabe() {
  const ticks = Array.from({ length: 72 }, (_, idx) => idx * 5);

  return (
    <div className="celestial-astrolabe-wrap" aria-hidden="true">
      <svg
        className="celestial-astrolabe-svg"
        viewBox="0 0 800 800"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id="singularityGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#e0f2fe" stopOpacity="0.24" />
            <stop offset="32%" stopColor="#38bdf8" stopOpacity="0.1" />
            <stop offset="68%" stopColor="#818cf8" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#03050c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ringBeamA" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.65" />
            <stop offset="50%" stopColor="#c084fc" stopOpacity="0.18" />
            <stop offset="100%" stopColor="#fde68a" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id="ringBeamB" x1="100%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#818cf8" stopOpacity="0.5" />
            <stop offset="50%" stopColor="#38bdf8" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#e879f9" stopOpacity="0.45" />
          </linearGradient>
        </defs>

        <circle cx="400" cy="400" r="360" fill="url(#singularityGlow)" />

        {/* Outer slow-rotating degree scale ring */}
        <g className="astrolabe-spin-slow">
          <circle
            cx="400"
            cy="400"
            r="352"
            stroke="url(#ringBeamA)"
            strokeWidth="0.9"
            strokeOpacity="0.55"
          />
          <circle
            cx="400"
            cy="400"
            r="336"
            stroke="#94a3b8"
            strokeWidth="0.6"
            strokeDasharray="3 7"
            strokeOpacity="0.35"
          />
          {ticks.map((deg) => {
            const major = deg % 30 === 0;
            const r1 = 352;
            const r2 = major ? 338 : 346;
            const rad = (deg * Math.PI) / 180;
            const x1 = 400 + r1 * Math.cos(rad);
            const y1 = 400 + r1 * Math.sin(rad);
            const x2 = 400 + r2 * Math.cos(rad);
            const y2 = 400 + r2 * Math.sin(rad);
            return (
              <line
                key={deg}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={major ? "#fde68a" : "#7dd3fc"}
                strokeWidth={major ? "1.3" : "0.7"}
                strokeOpacity={major ? "0.65" : "0.28"}
              />
            );
          })}
        </g>

        {/* Counter-rotating celestial meridian ring with orbital nodes */}
        <g className="astrolabe-spin-reverse">
          <circle
            cx="400"
            cy="400"
            r="276"
            stroke="url(#ringBeamB)"
            strokeWidth="1.1"
            strokeDasharray="18 10 4 10"
            strokeOpacity="0.6"
          />
          <circle cx="676" cy="400" r="4" fill="#fde68a" fillOpacity="0.85" />
          <circle cx="124" cy="400" r="3.5" fill="#38bdf8" fillOpacity="0.85" />
          <circle cx="400" cy="124" r="3" fill="#c084fc" fillOpacity="0.8" />
        </g>

        {/* Tilted ecliptic ellipses suggesting 3D deep-space armillary sphere */}
        <ellipse
          cx="400"
          cy="400"
          rx="340"
          ry="128"
          transform="rotate(-24 400 400)"
          stroke="url(#ringBeamA)"
          strokeWidth="0.95"
          strokeOpacity="0.42"
        />
        <ellipse
          cx="400"
          cy="400"
          rx="310"
          ry="108"
          transform="rotate(32 400 400)"
          stroke="url(#ringBeamB)"
          strokeWidth="0.8"
          strokeDasharray="6 8"
          strokeOpacity="0.35"
        />

        {/* Subtle astronomical crosshairs */}
        <line x1="40" y1="400" x2="760" y2="400" stroke="#7dd3fc" strokeWidth="0.45" strokeOpacity="0.18" />
        <line x1="400" y1="40" x2="400" y2="760" stroke="#7dd3fc" strokeWidth="0.45" strokeOpacity="0.18" />
      </svg>
    </div>
  );
}
