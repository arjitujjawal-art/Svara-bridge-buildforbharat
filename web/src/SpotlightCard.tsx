import React, { useEffect, useRef, useState } from 'react';

interface SpotlightCardProps extends React.HTMLAttributes<HTMLElement> {
  as?: React.ElementType;
  children: React.ReactNode;
  spotlightColor?: string;
  spotlightSize?: number;
  className?: string;
  shineBorder?: boolean;
  bento?: boolean;
  bracket?: boolean;
}

const MAX_TILT_DEG = 3.5;

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  as: Component = 'div',
  children,
  spotlightColor = 'rgba(22, 171, 169, 0.12)',
  spotlightSize = 420,
  className = '',
  shineBorder = false,
  bento = false,
  bracket = false,
  style = {},
  onMouseMove,
  onMouseEnter,
  onMouseLeave,
  ...props
}) => {
  const cardRef = useRef<HTMLElement>(null);
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [tilt, setTilt] = useState<{ rotateX: number; rotateY: number }>({ rotateX: 0, rotateY: 0 });
  const [opacity, setOpacity] = useState<number>(0);
  const [isHovered, setIsHovered] = useState<boolean>(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setPosition({ x, y });

      if (!prefersReducedMotion && rect.width > 0 && rect.height > 0) {
        const nx = Math.max(-1, Math.min(1, ((x / rect.width) - 0.5) * 2));
        const ny = Math.max(-1, Math.min(1, ((y / rect.height) - 0.5) * 2));
        setTilt({
          rotateX: -ny * MAX_TILT_DEG,
          rotateY: nx * MAX_TILT_DEG,
        });
      }
    }
    onMouseMove?.(e);
  };

  const handleMouseEnter = (e: React.MouseEvent<HTMLElement>) => {
    setOpacity(1);
    setIsHovered(true);
    onMouseEnter?.(e);
  };

  const handleMouseLeave = (e: React.MouseEvent<HTMLElement>) => {
    setOpacity(0);
    setIsHovered(false);
    setTilt({ rotateX: 0, rotateY: 0 });
    onMouseLeave?.(e);
  };

  const spatialTransform = prefersReducedMotion
    ? undefined
    : isHovered
      ? `perspective(1100px) rotateX(${tilt.rotateX.toFixed(2)}deg) rotateY(${tilt.rotateY.toFixed(2)}deg) scale3d(1.006, 1.006, 1.006)`
      : 'perspective(1100px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)';

  const specularSize = Math.round(spotlightSize * 0.55);

  const resolvedClassName = [
    'spotlight-card',
    bento ? 'svara-bento-card' : '',
    shineBorder ? 'svara-shine-border' : '',
    bracket ? 'svara-lab-bracket' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <Component
      ref={cardRef as any}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      className={resolvedClassName}
      style={{
        position: 'relative',
        overflow: 'hidden',
        transformStyle: prefersReducedMotion ? undefined : 'preserve-3d',
        transform: spatialTransform,
        transition: prefersReducedMotion
          ? undefined
          : isHovered
            ? 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1), border-color 180ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 220ms cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 420ms cubic-bezier(0.16, 1, 0.3, 1), border-color 220ms cubic-bezier(0.16, 1, 0.3, 1), box-shadow 320ms cubic-bezier(0.16, 1, 0.3, 1)',
        willChange: prefersReducedMotion ? undefined : 'transform',
        ...style,
      }}
      {...props}
    >
      {shineBorder && <div className="svara-shine-border-ring" aria-hidden="true" />}
      <div
        className="spotlight-overlay"
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          opacity,
          transition: prefersReducedMotion ? 'none' : 'opacity 300ms cubic-bezier(0.16, 1, 0.3, 1)',
          background: [
            `radial-gradient(${specularSize}px circle at ${position.x}px ${position.y}px, rgba(255, 255, 255, 0.52), rgba(198, 236, 235, 0.16) 36%, transparent 66%)`,
            `radial-gradient(${spotlightSize}px circle at ${position.x}px ${position.y}px, ${spotlightColor}, rgba(0, 84, 83, 0.05) 38%, rgba(242, 92, 84, 0.035) 68%, transparent 78%)`,
          ].join(', '),
          zIndex: 1,
        }}
      />
      <div style={{ position: 'relative', zIndex: 2, width: '100%', height: '100%' }}>
        {children}
      </div>
    </Component>
  );
};
