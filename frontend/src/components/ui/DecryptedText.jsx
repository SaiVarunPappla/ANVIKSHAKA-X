import { useEffect, useState } from 'react';

/**
 * DecryptedText - Fast military-terminal character decode reveal (450ms)
 * Used ONLY on active Mission Callsigns and Command Center sector headers
 */
export default function DecryptedText({
  text,
  className = '',
  delay = 0,
  speed = 30 // ms per character
}) {
  const [displayText, setDisplayText] = useState('');
  const [isDecrypting, setIsDecrypting] = useState(true);

  useEffect(() => {
    // Respect prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setDisplayText(text);
      setIsDecrypting(false);
      return;
    }

    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789@#$%&';
    let iteration = 0;

    const timeout = setTimeout(() => {
      const interval = setInterval(() => {
        setDisplayText((prev) =>
          text
            .split('')
            .map((char, index) => {
              if (index < iteration) {
                return text[index];
              }
              if (char === ' ') return ' ';
              return chars[Math.floor(Math.random() * chars.length)];
            })
            .join('')
        );

        if (iteration >= text.length) {
          clearInterval(interval);
          setIsDecrypting(false);
        }

        iteration += 1 / 3;
      }, speed);

      return () => clearInterval(interval);
    }, delay);

    return () => clearTimeout(timeout);
  }, [text, delay, speed]);

  return (
    <span className={`font-mono ${isDecrypting ? 'opacity-80' : ''} ${className}`}>
      {displayText}
    </span>
  );
}
