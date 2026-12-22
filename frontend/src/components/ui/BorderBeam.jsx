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
        @keyframes beam-trace {
          0% {
            offset-distance: 0%;
            opacity: 0;
          }
          5% {
            opacity: 1;
          }
          95% {
            opacity: 1;
          }
          100% {
            offset-distance: 100%;
            opacity: 0;
          }
        }

        .border-beam {
          position: absolute;
          inset: 0;
          pointer-events: none;
          border-radius: inherit;
        }

        .border-beam::before {
          content: '';
          position: absolute;
          width: 80px;
          height: 80px;
          background: linear-gradient(
            90deg,
            transparent,
            var(--beam-color),
            transparent
          );
          offset-path: content-box;
          offset-distance: 0%;
          animation: beam-trace var(--beam-duration) linear infinite;
          animation-delay: var(--beam-delay);
          filter: blur(2px);
          border-radius: inherit;
          inset: -1.5px;
          border: 1.5px solid transparent;
        }
      `}</style>
      <div ref={beamRef} className={`border-beam ${className}`} />
    </>
  );
}
