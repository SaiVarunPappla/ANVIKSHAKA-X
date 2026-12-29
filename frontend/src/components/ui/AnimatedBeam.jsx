import { useEffect, useRef, useState, useCallback } from 'react';
import { motion } from 'framer-motion';

export default function AnimatedBeam({
  containerRef,
  fromRef,
  toRef,
  curvature = 0,
  reverse = false,
  pathColor = '#223830',
  pathWidth = 2,
  pathOpacity = 0.85,
  gradientStartColor = '#2DD4BF',
  gradientStopColor = '#5EEAD4',
  delay = 0,
  duration = 2,
  startXOffset = 0,
  startYOffset = 0,
  endXOffset = 0,
  endYOffset = 0,
}) {
  const [pathD, setPathD] = useState('');
  const [svgDimensions, setSvgDimensions] = useState({ width: 0, height: 0 });
  const pathRef = useRef(null);

  const updatePath = useCallback(() => {
    if (!containerRef?.current || !fromRef?.current || !toRef?.current) {
      return;
    }

    const containerRect = containerRef.current.getBoundingClientRect();
    const fromRect = fromRef.current.getBoundingClientRect();
    const toRect = toRef.current.getBoundingClientRect();

    // Calculate right-center of fromRef and left-center of toRef, strictly relative to containerRef
    const startX = (fromRect.right - containerRect.left) + startXOffset;
    const startY = (fromRect.top - containerRect.top) + (fromRect.height / 2) + startYOffset;
    const endX = (toRect.left - containerRect.left) + endXOffset;
    const endY = (toRect.top - containerRect.top) + (toRect.height / 2) + endYOffset;

    // Simple quadratic curve
    const controlX = startX + (endX - startX) / 2;
    const controlY = startY + (endY - startY) / 2 - curvature;

    const d = `M ${startX},${startY} Q ${controlX},${controlY} ${endX},${endY}`;
    setPathD(d);

    // Calculate SVG dimensions matching container exactly
    const width = containerRect.width;
    const height = containerRect.height;
    setSvgDimensions({ width, height });
  }, [containerRef, fromRef, toRef, curvature, startXOffset, startYOffset, endXOffset, endYOffset]);

  useEffect(() => {
    updatePath();

    if (!containerRef?.current) return;

    const resizeObserver = new ResizeObserver(updatePath);
    resizeObserver.observe(containerRef.current);

    // Also observe from/to refs for size changes
    if (fromRef?.current) resizeObserver.observe(fromRef.current);
    if (toRef?.current) resizeObserver.observe(toRef.current);

    return () => resizeObserver.disconnect();
  }, [updatePath, containerRef, fromRef, toRef]);

  if (!pathD) return null;

  const gradientId = `beam-gradient-${Math.random().toString(36).substr(2, 9)}`;

  return (
    <svg
      fill="none"
      width={svgDimensions.width}
      height={svgDimensions.height}
      xmlns="http://www.w3.org/2000/svg"
      className="pointer-events-none absolute left-0 top-0 z-0 hidden md:block"
      viewBox={`0 0 ${svgDimensions.width} ${svgDimensions.height}`}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <linearGradient id={gradientId} gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={gradientStartColor} stopOpacity="0" />
          <stop offset="50%" stopColor={gradientStartColor} stopOpacity="1" />
          <stop offset="100%" stopColor={gradientStopColor} stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Base track path */}
      <path
        d={pathD}
        stroke={pathColor}
        strokeWidth={pathWidth}
        strokeOpacity={pathOpacity}
        fill="none"
        strokeLinecap="round"
      />

      {/* Animated glowing pulse path */}
      <motion.path
        ref={pathRef}
        d={pathD}
        stroke={`url(#${gradientId})`}
        strokeWidth={pathWidth + 0.5}
        fill="none"
        strokeLinecap="round"
        strokeDasharray="24 120"
        initial={{ strokeDashoffset: reverse ? -144 : 144 }}
        animate={{ strokeDashoffset: reverse ? 144 : -144 }}
        transition={{
          duration,
          delay,
          repeat: Infinity,
          ease: 'linear',
        }}
      />
    </svg>
  );
}
