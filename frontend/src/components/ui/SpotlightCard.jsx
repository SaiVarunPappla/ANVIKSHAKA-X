import { useRef, useState } from 'react';

/**
 * SpotlightCard - Matte-dark card with subtle mouse-following olive-teal hairline highlight
 * No heavy glow - precision 1px border with rgba(45, 212, 191, 0.08) spotlight
 * Used for Dashboard KPI cards and Quick Action tiles
 */
export default function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(45, 212, 191, 0.08)'
}) {
  const cardRef = useRef(null);
  const [mousePosition, setMousePosition] = useState({ x: 0, y: 0 });
  const [isHovered, setIsHovered] = useState(false);

  const handleMouseMove = (e) => {
    if (!cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    setMousePosition({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    });
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className={`relative overflow-hidden rounded-lg bg-[#0E1513] border border-[#223830] transition-colors ${className}`}
      style={{
        background: isHovered
          ? `radial-gradient(600px circle at ${mousePosition.x}px ${mousePosition.y}px, ${spotlightColor}, transparent 40%)`
          : undefined
      }}
    >
      {children}
    </div>
  );
}
