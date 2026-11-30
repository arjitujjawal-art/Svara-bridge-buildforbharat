import React, { useEffect, useState } from 'react';

interface CircularTextProps extends React.HTMLAttributes<HTMLDivElement> {
  text: string;
  spinDuration?: number;
  radius?: number;
  className?: string;
  onHover?: 'speedUp' | 'pause' | 'none';
  tone?: 'emerald' | 'light';
}

export const CircularText: React.FC<CircularTextProps> = ({
  text,
  spinDuration = 20,
  radius = 45,
  className = '',
  onHover = 'speedUp',
  tone = 'emerald',
  style = {},
  ...props
}) => {
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const characters = Array.from(text);
  const totalChars = characters.length;
  const angleStep = totalChars > 0 ? 360 / totalChars : 0;

  return (
    <div
      className={`circular-text-container ${className} hover-${onHover}`.trim()}
      style={{
        position: 'relative',
        width: `${radius * 2}px`,
        height: `${radius * 2}px`,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        animation: prefersReducedMotion ? 'none' : `circularSpin ${spinDuration}s linear infinite`,
        ...style,
      }}
      aria-label={text}
      {...props}
    >
      {characters.map((char, index) => {
        const angle = index * angleStep;
        const isAccentGlyph = char === '•' || char === '·' || char === '✧';
        return (
          <span
            key={index}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-${radius - 10}px)`,
              fontSize: isAccentGlyph ? '9px' : '8px',
              fontFamily: 'var(--font-mono)',
              fontWeight: 700,
              letterSpacing: '1px',
              textTransform: 'uppercase',
              color: isAccentGlyph
                ? '#F25C54'
                : tone === 'light'
                  ? '#C6ECEB'
                  : 'var(--text-secondary, #2B6160)',
              userSelect: 'none',
              pointerEvents: 'none',
            }}
          >
            {char}
          </span>
        );
      })}
    </div>
  );
};
