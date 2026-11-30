import React, { useRef, useState, useEffect } from 'react';

interface MagnetProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  padding?: number;
  magnetStrength?: number;
  active?: boolean;
}

interface MagnetState {
  x: number;
  y: number;
  rx: number;
  ry: number;
  engaged: boolean;
}

const REST_STATE: MagnetState = { x: 0, y: 0, rx: 0, ry: 0, engaged: false };

export const Magnet: React.FC<MagnetProps> = ({
  children,
  padding = 60,
  magnetStrength = 3,
  active = true,
  className = '',
  style = {},
  ...props
}) => {
  const magnetRef = useRef<HTMLDivElement>(null);
  const engagedRef = useRef<boolean>(false);
  const [motion, setMotion] = useState<MagnetState>(REST_STATE);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setPrefersReducedMotion(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (!active || prefersReducedMotion) {
      engagedRef.current = false;
      setMotion(REST_STATE);
      return;
    }

    const reset = () => {
      if (!engagedRef.current) return;
      engagedRef.current = false;
      setMotion(REST_STATE);
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!magnetRef.current) return;
      const rect = magnetRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;

      const dist = Math.hypot(e.clientX - centerX, e.clientY - centerY);
      const maxDist = Math.max(rect.width, rect.height) / 2 + padding;

      if (dist < maxDist) {
        const deltaX = (e.clientX - centerX) / magnetStrength;
        const deltaY = (e.clientY - centerY) / magnetStrength;
        const ry = Math.max(-3.5, Math.min(3.5, deltaX * 0.22));
        const rx = Math.max(-3.5, Math.min(3.5, -deltaY * 0.22));
        engagedRef.current = true;
        setMotion({ x: deltaX, y: deltaY, rx, ry, engaged: true });
      } else {
        reset();
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseleave', reset);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', reset);
    };
  }, [active, padding, magnetStrength, prefersReducedMotion]);

  const transform = prefersReducedMotion
    ? undefined
    : motion.engaged
      ? `perspective(800px) translate3d(${motion.x.toFixed(2)}px, ${motion.y.toFixed(2)}px, 6px) rotateX(${motion.rx.toFixed(2)}deg) rotateY(${motion.ry.toFixed(2)}deg)`
      : 'perspective(800px) translate3d(0px, 0px, 0px) rotateX(0deg) rotateY(0deg)';

  return (
    <div
      ref={magnetRef}
      className={`magnet-wrapper ${className}`.trim()}
      style={{
        display: 'inline-block',
        transformStyle: prefersReducedMotion ? undefined : 'preserve-3d',
        transform,
        transition: prefersReducedMotion
          ? undefined
          : motion.engaged
            ? 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)'
            : 'transform 520ms cubic-bezier(0.22, 1.28, 0.36, 1)',
        willChange: prefersReducedMotion ? undefined : 'transform',
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
};
