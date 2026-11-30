import React from 'react';

interface ShinyTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  speed?: number;
  shimmerColor?: string;
  className?: string;
}

/**
 * Editorial display ink wrapper.
 * Renders crisp solid ink (no mid-word WebKitTextFillColor clipping) so display serif
 * and Devanagari scripts remain sharp at every viewport width and pixel ratio.
 */
export const ShinyText: React.FC<ShinyTextProps> = ({
  children,
  speed: _speed,
  shimmerColor: _shimmerColor,
  className = '',
  style = {},
  ...props
}) => {
  return (
    <span
      className={`shiny-text ${className}`.trim()}
      style={{
        display: 'inline',
        color: 'inherit',
        ...style,
      }}
      {...props}
    >
      {children}
    </span>
  );
};
