import React from 'react';

interface CircularTextProps extends React.HTMLAttributes<HTMLDivElement> {
  text: string;
  spinDuration?: number;
  radius?: number;
  className?: string;
  onHover?: 'speedUp' | 'pause' | 'none';
}

export const CircularText: React.FC<CircularTextProps> = ({
  text,
  spinDuration = 20,
  radius = 45,
  className = '',
  onHover = 'speedUp',
  style = {},
  ...props
}) => {
  const characters = Array.from(text);
  const totalChars = characters.length;
  const angleStep = 360 / totalChars;

  return (
    <div
      className={`circular-text-container ${className} hover-${onHover}`}
      style={{
        position: 'relative',
        width: `${radius * 2}px`,
        height: `${radius * 2}px`,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        animation: `circularSpin ${spinDuration}s linear infinite`,
        ...style,
      }}
      aria-label={text}
      {...props}
    >
      {characters.map((char, index) => {
        const angle = index * angleStep;
        return (
          <span
            key={index}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: `translate(-50%, -50%) rotate(${angle}deg) translateY(-${radius - 10}px)`,
              fontSize: '8px',
              fontFamily: 'monospace',
              fontWeight: 600,
              letterSpacing: '1px',
              textTransform: 'uppercase',
              color: 'var(--text-secondary, #A1A1A1)',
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
