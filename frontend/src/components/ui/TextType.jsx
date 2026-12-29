import { useEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import './TextType.css';

/**
 * TextType - GSAP-powered cursor-glide typing animation
 * React Bits inspired, MW4 Tactical styled
 */
export default function TextType({
  children,
  typingSpeed = 42,
  deletingSpeed = 32,
  pauseDuration = 2000,
  mistakes = 0,
  mistakeChance = 0,
  cursorStyle = 'block',
  loop = false,
  className = '',
  as: Component = 'span',
}) {
  const textRef = useRef(null);
  const cursorRef = useRef(null);
  const [isTyping, setIsTyping] = useState(true);

  useEffect(() => {
    if (!textRef.current || !cursorRef.current) return;

    const text = typeof children === 'string' ? children : '';
    const chars = text.split('');
    let timeline = gsap.timeline({ paused: false });
    
    textRef.current.textContent = '';

    // Typing phase
    chars.forEach((char, i) => {
      timeline.to(textRef.current, {
        duration: typingSpeed / 1000,
        onStart: () => {
          if (textRef.current) {
            textRef.current.textContent += char;
          }
        },
      });
    });

    // Pause before looping delete (if loop enabled)
    if (loop) {
      timeline.to({}, { duration: pauseDuration / 1000 });

      // Deleting phase
      for (let i = chars.length; i > 0; i--) {
        timeline.to(textRef.current, {
          duration: deletingSpeed / 1000,
          onStart: () => {
            if (textRef.current) {
              textRef.current.textContent = textRef.current.textContent.slice(0, -1);
            }
          },
        });
      }

      timeline.to({}, { duration: pauseDuration / 1000 / 2 });
      timeline.repeat(-1);
    } else {
      timeline.to({}, {
        duration: 0.1,
        onComplete: () => setIsTyping(false),
      });
    }

    return () => {
      timeline.kill();
    };
  }, [children, typingSpeed, deletingSpeed, pauseDuration, loop]);

  return (
    <Component className={`text-type-wrapper ${className}`}>
      <span ref={textRef} className="text-type-text" />
      <span
        ref={cursorRef}
        className={`text-type-cursor ${cursorStyle} ${!isTyping && !loop ? 'blink' : ''}`}
      />
    </Component>
  );
}
