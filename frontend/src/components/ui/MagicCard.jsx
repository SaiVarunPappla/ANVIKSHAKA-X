import { useEffect, useRef } from 'react';
import { motion, useMotionValue, useMotionTemplate, useReducedMotion } from 'framer-motion';

export default function MagicCard({
  children,
  className = '',
  gradientFrom = '#2DD4BF',
  gradientTo = '#1B3B31',
}) {
  const cardRef = useRef(null);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const prefersReducedMotion = useReducedMotion();

  // Subtle pointer-tracking hairline border glow + faint interior wash on hover only
  const borderGlow = useMotionTemplate`
    radial-gradient(
      180px circle at ${mouseX}px ${mouseY}px,
      ${gradientFrom} 0%,
      ${gradientTo} 100%
    )
  `;

  useEffect(() => {
    if (prefersReducedMotion) return;

    const card = cardRef.current;
    if (!card) return;

    const handleMouseMove = (e) => {
      const rect = card.getBoundingClientRect();
      mouseX.set(e.clientX - rect.left);
      mouseY.set(e.clientY - rect.top);
    };

    const handleMouseLeave = () => {
      mouseX.set(0);
      mouseY.set(0);
    };

    card.addEventListener('mousemove', handleMouseMove);
    card.addEventListener('mouseleave', handleMouseLeave);

    return () => {
      card.removeEventListener('mousemove', handleMouseMove);
      card.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, [mouseX, mouseY, prefersReducedMotion]);

  return (
    <div
      ref={cardRef}
      className={`group relative overflow-hidden rounded-lg border border-[#223830] bg-[#0E1513] ${className}`}
    >
      {/* Subtle hairline border glow on hover */}
      {!prefersReducedMotion && (
        <motion.div
          className="pointer-events-none absolute -inset-px rounded-lg opacity-0 transition-opacity duration-300 group-hover:opacity-30"
          style={{
            background: borderGlow,
          }}
        />
      )}

      {/* Very faint interior hover wash */}
      {!prefersReducedMotion && (
        <motion.div
          className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-20"
          style={{
            background: useMotionTemplate`
              radial-gradient(
                240px circle at ${mouseX}px ${mouseY}px,
                ${gradientFrom}20 0%,
                transparent 100%
              )
            `,
          }}
        />
      )}

      {/* Content layer */}
      <div className="relative z-10">
        {children}
      </div>
    </div>
  );
}
