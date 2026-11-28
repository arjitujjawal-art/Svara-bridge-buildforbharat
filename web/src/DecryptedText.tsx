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
  ...props
}) => {
  const [displayText, setDisplayText] = useState<string>(text);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const timerRef = useRef<number | null>(null);

  const startDecryption = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsAnimating(true);

    const target = text;
    let iteration = 0;
    const totalLength = target.length;

    timerRef.current = window.setInterval(() => {
      let resolvedCount = sequential ? Math.floor(iteration / 2) : 0;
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
    if (animateOnMount) {
      startDecryption();
    } else {
      setDisplayText(text);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [text]);

  return (
    <span
      className={`decrypted-text ${className} ${isAnimating ? 'animating' : ''}`}
      onMouseEnter={() => {
        if (!isAnimating) startDecryption();
      }}
      aria-label={text}
      style={{ display: 'inline-block', fontVariantNumeric: 'tabular-nums' }}
      {...props}
    >
      {displayText}
    </span>
  );
};
