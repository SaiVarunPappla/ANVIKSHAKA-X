import { useEffect, useRef, useState } from 'react';
import './ScrambledText.css';

const SCRAMBLE_CHARS = '!<>-_\\/[]{}—=+*^?#________01';
const DECODE_DURATION = 900; // ms
const FRAME_RATE = 60; // fps

/**
 * ScrambledText - Pure React character decode animation
 * 
 * Zero GSAP, zero DOM mutation, zero duplicates.
 * Runs a crisp 900ms scramble-to-decode animation ONCE on mount,
 * using requestAnimationFrame + React state.
 * 
 * Features:
 * - Single clean render (no DOM duplication)
 * - Respects prefers-reduced-motion
 * - Scrambling chars in #2DD4BF, resolved in #E6F1EE
 * - break-words wrapping on mobile
 */
export default function ScrambledText({
  children,
  intro = true,
  clickBurst = false, // Not implemented in pure React version (remove if needed)
  color = '#E6F1EE',
  scrambleColor = '#2DD4BF',
  duration = DECODE_DURATION,
  as: Component = 'div',
  className = '',
}) {
  const [displayText, setDisplayText] = useState('');
  const hasRunRef = useRef(false);
  const rafRef = useRef(null);
  
  const targetText = typeof children === 'string' ? children : '';

  useEffect(() => {
    // Only run ONCE on mount
    if (hasRunRef.current || !intro || !targetText) {
      setDisplayText(targetText);
      return;
    }
    
    hasRunRef.current = true;

    // Check for reduced motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setDisplayText(targetText);
      return;
    }

    const startTime = performance.now();
    const textLength = targetText.length;
    
    const animate = (currentTime) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      
      // Calculate how many characters have been fully decoded
      const decodedCount = Math.floor(progress * textLength);
      
      let result = '';
      for (let i = 0; i < textLength; i++) {
        if (i < decodedCount) {
          // Character is fully decoded - show actual character
          result += targetText[i];
        } else if (i === decodedCount) {
          // Currently decoding - show random scramble char
          result += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        } else {
          // Not yet reached - show random scramble
          result += SCRAMBLE_CHARS[Math.floor(Math.random() * SCRAMBLE_CHARS.length)];
        }
      }
      
      setDisplayText(result);
      
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate);
      } else {
        // Animation complete - set final text
        setDisplayText(targetText);
      }
    };
    
    rafRef.current = requestAnimationFrame(animate);
    
    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, [targetText, intro, duration]);

  return (
    <Component 
      className={`scrambled-text ${className}`}
      style={{
        color: color,
        wordBreak: 'break-word',
        overflowWrap: 'break-word'
      }}
    >
      {displayText.split('').map((char, idx) => {
        const decodedCount = Math.floor((displayText.length / targetText.length) * targetText.length);
        const isDecoded = idx < decodedCount || displayText === targetText;
        
        return (
          <span
            key={idx}
            style={{
              color: isDecoded ? color : scrambleColor,
              transition: 'color 0.1s ease'
            }}
          >
            {char}
          </span>
        );
      })}
    </Component>
  );
}
