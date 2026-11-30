import React, { useState, useEffect, useRef } from 'react';

interface DecryptedTextProps extends React.HTMLAttributes<HTMLSpanElement> {
  text: string;
  speed?: number;
  maxIterations?: number;
  sequential?: boolean;
  characters?: string;
  animateOnMount?: boolean;
  className?: string;
}

export const DecryptedText: React.FC<DecryptedTextProps> = ({
  text,
  speed = 35,
  maxIterations = 6,
  sequential = true,
  characters = '0123456789_/+*#~$%&=',
  animateOnMount = true,
  className = '',
  style = {},
  onMouseEnter,
  ...props
}) => {
  const [displayText, setDisplayText] = useState<string>(text);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const startDecryption = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplayText(text);
      setIsAnimating(false);
      return;
    }

    if (timerRef.current) clearInterval(timerRef.current);
    setIsAnimating(true);

    const target = text;
    let iteration = 0;
    const totalLength = target.length;

    timerRef.current = window.setInterval(() => {
      const resolvedCount = sequential ? Math.floor(iteration / 2) : 0;
      let currentResult = '';

      for (let i = 0; i < totalLength; i++) {
        if (target[i] === ' ') {
          currentResult += ' ';
          continue;
        }

        if (sequential && i < resolvedCount) {
          currentResult += target[i];
        } else if (iteration >= maxIterations) {
          currentResult += target[i];
        } else {
          const randChar = characters[Math.floor(Math.random() * characters.length)];
          currentResult += randChar;
        }
      }

      setDisplayText(currentResult);
      iteration++;

      if (iteration > maxIterations + (sequential ? totalLength * 2 : 0)) {
        if (timerRef.current) clearInterval(timerRef.current);
        setDisplayText(target);
        setIsAnimating(false);
      }
    }, speed);
  };

  useEffect(() => {
    if (animateOnMount && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      startDecryption();
    } else {
      setDisplayText(text);
      setIsAnimating(false);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [text]);

  return (
    <span
      className={`decrypted-text ${className} ${isAnimating ? 'animating' : ''}`.trim()}
      onMouseEnter={(e) => {
        if (!isAnimating) startDecryption();
        onMouseEnter?.(e);
      }}
      aria-label={text}
      style={{
        display: 'inline-block',
        fontVariantNumeric: 'tabular-nums lining-nums',
        color: isAnimating ? '#16ABA9' : 'inherit',
        transition: 'color 180ms cubic-bezier(0.16, 1, 0.3, 1)',
        ...style,
      }}
      {...props}
    >
      {displayText}
    </span>
  );
};
