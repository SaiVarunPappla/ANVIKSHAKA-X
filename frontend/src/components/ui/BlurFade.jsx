import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

export default function BlurFade({
  children,
  className = '',
  duration = 0.35,
  delay = 0,
  offset = 8,
  blur = '4px',
  inView = false,
  once = true,
}) {
  const ref = useRef(null);
  const [isInView, setIsInView] = useState(!inView);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!inView) {
      setIsInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsInView(true);
          if (once) {
            observer.unobserve(entry.target);
          }
        } else if (!once) {
          setIsInView(false);
        }
      },
      { threshold: 0.1 }
    );

    const currentRef = ref.current;
    if (currentRef) {
      observer.observe(currentRef);
    }

    return () => {
      if (currentRef) {
        observer.unobserve(currentRef);
      }
    };
  }, [inView, once]);

  return (
    <motion.div
      ref={ref}
      className={className}
      initial={{
        opacity: 0,
        y: prefersReducedMotion ? 0 : offset,
        filter: prefersReducedMotion ? 'none' : `blur(${blur})`,
      }}
      animate={{
        opacity: isInView ? 1 : 0,
        y: isInView ? 0 : offset,
        filter: isInView ? 'blur(0px)' : `blur(${blur})`,
      }}
      transition={{
        duration: prefersReducedMotion ? 0 : duration,
        delay: prefersReducedMotion ? 0 : delay,
        ease: 'easeOut',
      }}
    >
      {children}
    </motion.div>
  );
}
