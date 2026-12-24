import { useEffect, useRef } from 'react';

/**
 * BorderBeam - Precision animated 1.5px light trace along container border
 * Used ONLY for active LangGraph nodes (running/awaiting_approval) or live Mission Brief streams
 * Colors: Sonar Teal #2DD4BF (running) or Amber #F59E0B (awaiting approval)
 */
export default function BorderBeam({
  color = '#2DD4BF', // Sonar Teal default
  duration = 3,
  delay = 0,
  className = ''
}) {
  const beamRef = useRef(null);

  useEffect(() => {
    if (!beamRef.current) return;

    // Respect prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      beamRef.current.style.opacity = '0.3';
      beamRef.current.style.animation = 'none';
      return;
    }

    beamRef.current.style.setProperty('--beam-color', color);
    beamRef.current.style.setProperty('--beam-duration', `${duration}s`);
    beamRef.current.style.setProperty('--beam-delay', `${delay}s`);
  }, [color, duration, delay]);

  return (
    <>
      <style>{`
        @keyframes beam-rotate {
          0% {
            transform: rotate(0deg);
          }
          100% {
            transform: rotate(360deg);
          }
        }

        .border-beam-container {
          pointer-events: none;
          position: absolute;
          inset: 0;
          border-radius: inherit;
          padding: 1.5px;
          background: linear-gradient(90deg, transparent, var(--beam-color), transparent);
          -webkit-mask: 
            linear-gradient(#fff 0 0) content-box, 
            linear-gradient(#fff 0 0);
          -webkit-mask-composite: xor;
          mask-composite: exclude;
          animation: beam-rotate var(--beam-duration) linear infinite;
          animation-delay: var(--beam-delay);
        }
      `}</style>
      <div ref={beamRef} className={`border-beam-container ${className}`} />
    </>
  );
}
