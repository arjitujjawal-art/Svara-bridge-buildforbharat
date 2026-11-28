import React, { useRef, useEffect, useCallback } from 'react';

interface Spark {
  x: number;
  y: number;
  angle: number;
  startTime: number;
}

interface ClickSparkProps {
  children?: React.ReactNode;
  sparkColor?: string;
  sparkSize?: number;
  sparkRadius?: number;
  sparkCount?: number;
  duration?: number;
}

export const ClickSpark: React.FC<ClickSparkProps> = ({
  children,
  sparkColor = '#FFFFFF',
  sparkSize = 10,
  sparkRadius = 24,
  sparkCount = 8,
  duration = 450,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sparksRef = useRef<Spark[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const triggerSpark = useCallback(
    (x: number, y: number) => {
      const now = performance.now();
      const newSparks: Spark[] = [];
      for (let i = 0; i < sparkCount; i++) {
        const angle = (i * 2 * Math.PI) / sparkCount + (Math.random() - 0.5) * 0.2;
        newSparks.push({ x, y, angle, startTime: now });
      }
      sparksRef.current.push(...newSparks);
    },
    [sparkCount]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const render = (now: number) => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      sparksRef.current = sparksRef.current.filter((spark) => {
        const elapsed = now - spark.startTime;
        if (elapsed >= duration) return false;

        const progress = elapsed / duration;
        const easeOut = 1 - Math.pow(1 - progress, 3);
        const currentDist = easeOut * sparkRadius;
        const currentAlpha = 1 - progress;

        const startX = spark.x + Math.cos(spark.angle) * (currentDist * 0.5);
        const startY = spark.y + Math.sin(spark.angle) * (currentDist * 0.5);
        const endX = spark.x + Math.cos(spark.angle) * (currentDist + sparkSize);
        const endY = spark.y + Math.sin(spark.angle) * (currentDist + sparkSize);

        ctx.save();
        ctx.strokeStyle = sparkColor;
        ctx.globalAlpha = currentAlpha;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, startY);
        ctx.lineTo(endX, endY);
        ctx.stroke();
        ctx.restore();

        return true;
      });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [duration, sparkColor, sparkRadius, sparkSize]);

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
