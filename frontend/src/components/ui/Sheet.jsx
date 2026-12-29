import { useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

export default function Sheet({
  isOpen,
  onClose,
  side = 'right',
  children,
  title,
  className = '',
  showBackdrop = true,
  backdropBlocking = false,
}) {
  const sheetRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [isOpen, onClose]);

  const variants = {
    right: {
      initial: { x: '100%' },
      animate: { x: 0 },
      exit: { x: '100%' },
    },
    left: {
      initial: { x: '-100%' },
      animate: { x: 0 },
      exit: { x: '-100%' },
    },
  };

  const sideStyles = {
    right: 'right-0 border-l',
    left: 'left-0 border-r',
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {showBackdrop && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={backdropBlocking ? onClose : undefined}
              className={`fixed inset-0 z-40 ${
                backdropBlocking ? 'bg-black/50 cursor-pointer' : 'pointer-events-none'
              }`}
            />
          )}

          <motion.div
            ref={sheetRef}
            initial={variants[side].initial}
            animate={variants[side].animate}
            exit={variants[side].exit}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
            className={`fixed top-0 ${sideStyles[side]} z-50 h-full w-[540px] max-w-[92vw] overflow-hidden border-[#223830] bg-[#0E1513] shadow-tactical-lg ${className}`}
          >
            {/* Header */}
            {title && (
              <div className="flex items-center justify-between border-b border-[#223830] px-6 py-4">
                <h2 className="font-semibold text-text-primary text-lg uppercase tracking-wide">
                  {title}
                </h2>
                <button
                  onClick={onClose}
                  className="rounded p-1 text-text-secondary transition-colors hover:bg-tactical-structure hover:text-text-primary"
                  aria-label="Close"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            )}

            {/* Content */}
            <div className="h-full overflow-y-auto">
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}
