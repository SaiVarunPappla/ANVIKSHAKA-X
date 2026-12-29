import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

// C4ISR Terminal Header with status indicator
function TerminalHeader({ status = 'idle', title = 'TERMINAL' }) {
  const statusColors = {
    streaming: '#2DD4BF',
    complete: '#34D399',
    auth_hold: '#F59E0B',
    error: '#EF4444',
    idle: '#8BA39C',
  };

  return (
    <div className="flex items-center justify-between border-b border-[#223830] bg-[#070B0A] px-4 py-2">
      <div className="flex items-center gap-2">
        <div
          className="h-2 w-2 rounded-full animate-pulse"
          style={{ backgroundColor: statusColors[status] || statusColors.idle }}
        />
        <span className="font-mono text-xs font-semibold uppercase tracking-wider text-text-secondary">
          {title}
        </span>
      </div>
      {status !== 'idle' && (
        <span className="font-mono text-xs text-text-muted uppercase">
          {status.replace('_', ' ')}
        </span>
      )}
    </div>
  );
}

// Animated character span for typing effect
export function AnimatedSpan({ children, duration = 300, delay = 0, className = '' }) {
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setIsVisible(true), delay);
    return () => clearTimeout(timer);
  }, [delay]);

  return (
    <motion.span
      initial={{ opacity: 0 }}
      animate={{ opacity: isVisible ? 1 : 0 }}
      transition={{ duration: duration / 1000 }}
      className={className}
    >
      {children}
    </motion.span>
  );
}

// Typing animation for text lines
export function TypingAnimation({ text, duration = 22, className = '' }) {
  const [displayedText, setDisplayedText] = useState('');
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (currentIndex < text.length) {
      const timeout = setTimeout(() => {
        setDisplayedText((prev) => prev + text[currentIndex]);
        setCurrentIndex((prev) => prev + 1);
      }, duration);

      return () => clearTimeout(timeout);
    }
  }, [currentIndex, duration, text]);

  return (
    <span className={className}>
      {displayedText}
      {currentIndex < text.length && (
        <span className="animate-pulse">▋</span>
      )}
    </span>
  );
}

// Main Terminal component
export default function Terminal({
  children,
  status = 'idle',
  title = 'LANGGRAPH SSE TELEMETRY',
  sequence = false,
  className = '',
  maxHeight = 400,
}) {
  const scrollRef = useRef(null);

  // Auto-scroll to bottom when new content arrives
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [children]);

  return (
    <div
      className={`w-full rounded border border-[#223830] bg-[#070B0A] font-mono overflow-hidden ${className}`}
    >
      <TerminalHeader status={status} title={title} />
      
      <div
        ref={scrollRef}
        className="overflow-y-auto p-4 text-sm"
        style={{ maxHeight }}
      >
        {sequence ? (
          <AnimatePresence mode="wait">
            {Array.isArray(children) ? (
              children.map((line, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ delay: idx * 0.08 }}
                  className="mb-1"
                >
                  {line}
                </motion.div>
              ))
            ) : (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                {children}
              </motion.div>
            )}
          </AnimatePresence>
        ) : (
          <div className="space-y-1">
            {Array.isArray(children) ? children.map((line, idx) => (
              <div key={idx}>{line}</div>
            )) : children}
          </div>
        )}
      </div>
    </div>
  );
}

// Utility: Format trace line with color-coded tags
export function TerminalTraceLine({ timestamp, node, status, message }) {
  const statusColors = {
    START: 'text-tactical-sonar-teal',
    NODE: 'text-blue-400',
    REPLAN: 'text-yellow-400',
    'AUTH HOLD': 'text-orange-400',
    COMPLETE: 'text-green-400',
    ERROR: 'text-red-400',
    OK: 'text-green-400',
    WARN: 'text-yellow-400',
    ERR: 'text-red-400',
    PAUSED: 'text-orange-400',
  };

  return (
    <div className="font-mono text-xs leading-relaxed">
      <span className="text-text-muted">{timestamp}</span>
      {' | '}
      <span className="text-text-secondary">{node}</span>
      {' | '}
      <span className={`font-semibold ${statusColors[status] || 'text-text-primary'}`}>
        [{status}]
      </span>
      {' '}
      <span className="text-text-primary">{message}</span>
    </div>
  );
}
