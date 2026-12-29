import { useEffect, useRef } from 'react';
import { useInView, useMotionValue, useSpring } from 'framer-motion';

/**
 * NumberTicker - Smooth animated counter for live KPI & telemetry
 * MW4 Tactical style with Geist Mono tabular-nums
 */
export default function NumberTicker({
  value,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
  duration = 1.5
}) {
  const ref = useRef(null);
  const motionValue = useMotionValue(0);
  const springValue = useSpring(motionValue, {
    damping: 30,
    stiffness: 100,
    duration: duration * 1000
  });
  const isInView = useInView(ref, { once: true, margin: '0px' });

  useEffect(() => {
    if (isInView) {
      motionValue.set(value);
    }
  }, [motionValue, isInView, value]);

  useEffect(() => {
    const unsubscribe = springValue.on('change', (latest) => {
      if (ref.current) {
        ref.current.textContent = `${prefix}${latest.toFixed(decimals)}${suffix}`;
      }
    });
    return unsubscribe;
  }, [springValue, decimals, prefix, suffix]);

  return (
    <span
      ref={ref}
      className={`font-mono tabular-nums ${className}`}
    >
      {prefix}0{suffix}
    </span>
  );
}
