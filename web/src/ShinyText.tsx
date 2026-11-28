import React from 'react';

interface ShinyTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  speed?: number; // duration in seconds
  shimmerColor?: string;
  className?: string;
}

export const ShinyText: React.FC<ShinyTextProps> = ({
  children,
  speed = 4,
  shimmerColor = 'rgba(255, 255, 255, 0.95)',
  className = '',
  style = {},
  ...props
}) => {
  return (
    <span
      className={`shiny-text ${className}`}
      style={{
        display: 'inline-block',
        background: `linear-gradient(120deg, var(--text-primary, #F5F5F5) 0%, var(--text-primary, #F5F5F5) 35%, ${shimmerColor} 50%, var(--text-primary, #F5F5F5) 65%, var(--text-primary, #F5F5F5) 100%)`,
        backgroundSize: '200% auto',
        color: 'transparent',
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        animation: `shinySweep ${speed}s linear infinite`,
        ...style,
      }}
      {...props}
    >
      {children}
    </span>
  );
};
