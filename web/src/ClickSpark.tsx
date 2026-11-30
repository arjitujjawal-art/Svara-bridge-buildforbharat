import React, { useRef, useEffect, useCallback } from 'react';

interface Spark {
  x: number;
  y: number;
  angle: number;
  startTime: number;
  color: string;
}

interface ClickSparkProps {
  children?: React.ReactNode;
  sparkColor?: string;
  sparkSize?: number;
  sparkRadius?: number;
  sparkCount?: number;
  duration?: number;
}

const SPATIAL_PALETTE = ['#005453', '#16ABA9', '#F25C54', '#0F9D9A'];

export const ClickSpark: React.FC<ClickSparkProps> = ({
  children,
  sparkColor = '#16ABA9',
  sparkSize = 9,
  sparkRadius = 22,
  sparkCount = 8,
  duration = 420,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sparksRef = useRef<Spark[]>([]);
  const animIdRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(window.innerWidth * dpr);
      canvas.height = Math.round(window.innerHeight * dpr);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const drawSparks = useCallback(
    (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        animIdRef.current = null;
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        animIdRef.current = null;
        return;
      }

      const dpr = window.devicePixelRatio || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

      sparksRef.current = sparksRef.current.filter((spark) => {
        const elapsed = now - spark.startTime;
        if (elapsed >= duration) return false;

        const progress = elapsed / duration;
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const currentDist = easeOut * sparkRadius;
        const currentAlpha = 1 - progress;

        const startX = spark.x + Math.cos(spark.angle) * (currentDist * 0.48);
        const startY = spark.y + Math.sin(spark.angle) * (currentDist * 0.48);
        const endX = spark.x + Math.cos(spark.angle) * (currentDist + sparkSize * (1 - progress * 0.25));
        const endY = spark.y + Math.sin(spark.angle) * (currentDist + sparkSize * (1 - progress * 0.25));

        ctx.save();
        ctx.strokeStyle = spark.color;
        ctx.globalAlpha = currentAlpha;
        ctx.lineWidth = 1.6 * (1 - progress * 0.35);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.restore();

        return true;
      });

      if (sparksRef.current.length > 0) {
        animIdRef.current = requestAnimationFrame(drawSparks);
      } else {
        animIdRef.current = null;
      }
    },
    [duration, sparkRadius, sparkSize]
  );

  const triggerSpark = useCallback(
    (x: number, y: number) => {
      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

      const now = performance.now();
      const usePalette = sparkColor.trim().toLowerCase() === '#16aba9' || sparkColor.trim().toLowerCase() === '#2563eb';
      const newSparks: Spark[] = [];

      for (let i = 0; i < sparkCount; i++) {
        const angle = (i * 2 * Math.PI) / sparkCount + (Math.random() - 0.5) * 0.2;
        const color = usePalette
          ? SPATIAL_PALETTE[i % SPATIAL_PALETTE.length]
          : i % 3 === 1
            ? '#F25C54'
            : sparkColor;
        newSparks.push({ x, y, angle, startTime: now, color });
      }
      sparksRef.current.push(...newSparks);

      if (animIdRef.current === null) {
        animIdRef.current = requestAnimationFrame(drawSparks);
      }
    },
    [drawSparks, sparkColor, sparkCount]
  );

  useEffect(() => {
    return () => {
      if (animIdRef.current !== null) {
        cancelAnimationFrame(animIdRef.current);
        animIdRef.current = null;
      }
    };
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    triggerSpark(e.clientX, e.clientY);
  };

  return (
    <div onClickCapture={handleClick} style={{ width: '100%', minHeight: '100%' }}>
      <canvas
        ref={canvasRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100vw',
          height: '100vh',
          pointerEvents: 'none',
          zIndex: 9999,
        }}
      />
      {children}
    </div>
  );
};
