export function LiquidGlassDefs() {
  return (
    <svg
      aria-hidden="true"
      style={{
        position: "absolute",
        width: 0,
        height: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}
    >
      <defs>
        <linearGradient id="svara-prism-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#16ABA9" stopOpacity="0.95" />
          <stop offset="38%" stopColor="#005453" stopOpacity="0.95" />
          <stop offset="72%" stopColor="#C6ECEB" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#F25C54" stopOpacity="0.95" />
        </linearGradient>

        <radialGradient id="svara-orb-caustic" cx="34%" cy="28%" r="70%" fx="28%" fy="22%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
          <stop offset="34%" stopColor="#C6ECEB" stopOpacity="0.82" />
          <stop offset="62%" stopColor="#16ABA9" stopOpacity="0.34" />
          <stop offset="84%" stopColor="#005453" stopOpacity="0.28" />
          <stop offset="96%" stopColor="#F25C54" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#16ABA9" stopOpacity="0" />
        </radialGradient>

        <filter id="svara-goo-capsule">
          <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
          <feColorMatrix
            in="blur"
            mode="matrix"
            values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"
            result="goo"
          />
          <feBlend in="SourceGraphic" in2="goo" />
        </filter>
      </defs>
    </svg>
  );
}
