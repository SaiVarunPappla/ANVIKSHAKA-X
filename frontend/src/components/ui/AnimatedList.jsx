import { useState, useRef, useEffect, useCallback } from 'react';
import './AnimatedList.css';

export default function AnimatedList({
  items = [],
  renderItem,
  selectedIndex = 0,
  onSelectedIndexChange,
  animation = 'pop', // 'pop' | 'slide' | 'fade'
  accentColor = '#2DD4BF',
  frame = true,
  width = 'auto',
  maxHeight = 400,
  className = '',
}) {
  const [internalSelectedIndex, setInternalSelectedIndex] = useState(selectedIndex);
  const [ringPosition, setRingPosition] = useState({ top: 0, height: 0 });
  const [ringVelocity, setRingVelocity] = useState(0);
  const [mounted, setMounted] = useState(false);
  
  const listRef = useRef(null);
  const itemRefs = useRef([]);
  const animationFrameRef = useRef(null);

  const currentIndex = onSelectedIndexChange !== undefined ? selectedIndex : internalSelectedIndex;

  useEffect(() => {
    setMounted(true);
  }, []);

  // Spring physics for selection ring
  const animateRing = useCallback(() => {
    if (itemRefs.current[currentIndex]) {
      const targetElement = itemRefs.current[currentIndex];
      const targetTop = targetElement.offsetTop;
      const targetHeight = targetElement.offsetHeight;

      setRingPosition((prev) => {
        const diff = targetTop - prev.top;
        const springForce = diff * 0.3;
        const dampingForce = ringVelocity * 0.7;
        const acceleration = springForce - dampingForce;
        const newVelocity = ringVelocity + acceleration;
        
        setRingVelocity(newVelocity);

        const newTop = prev.top + newVelocity;
        const newHeight = prev.height + (targetHeight - prev.height) * 0.25;

        // Stop animation when settled
        if (Math.abs(diff) < 0.5 && Math.abs(newVelocity) < 0.5) {
          return { top: targetTop, height: targetHeight };
        }

        animationFrameRef.current = requestAnimationFrame(animateRing);
        return { top: newTop, height: newHeight };
      });
    }
  }, [currentIndex, ringVelocity]);

  useEffect(() => {
    if (mounted && itemRefs.current[currentIndex]) {
      animateRing();
    }
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [currentIndex, mounted, animateRing]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!items.length) return;

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        const nextIndex = Math.min(currentIndex + 1, items.length - 1);
        if (onSelectedIndexChange) {
          onSelectedIndexChange(nextIndex);
        } else {
          setInternalSelectedIndex(nextIndex);
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        const prevIndex = Math.max(currentIndex - 1, 0);
        if (onSelectedIndexChange) {
          onSelectedIndexChange(prevIndex);
        } else {
          setInternalSelectedIndex(prevIndex);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentIndex, items.length, onSelectedIndexChange]);

  // Scroll selected item into view
  useEffect(() => {
    if (listRef.current && itemRefs.current[currentIndex]) {
      const listElement = listRef.current;
      const itemElement = itemRefs.current[currentIndex];
      const itemTop = itemElement.offsetTop;
      const itemBottom = itemTop + itemElement.offsetHeight;
      const scrollTop = listElement.scrollTop;
      const scrollBottom = scrollTop + listElement.clientHeight;

      if (itemTop < scrollTop + 40) {
        listElement.scrollTo({ top: itemTop - 40, behavior: 'smooth' });
      } else if (itemBottom > scrollBottom - 40) {
        listElement.scrollTo({ top: itemBottom - listElement.clientHeight + 40, behavior: 'smooth' });
      }
    }
  }, [currentIndex]);

  const handleItemClick = (index) => {
    if (onSelectedIndexChange) {
      onSelectedIndexChange(index);
    } else {
      setInternalSelectedIndex(index);
    }
  };

  const handleMouseEnter = (index) => {
    if (onSelectedIndexChange) {
      onSelectedIndexChange(index);
    } else {
      setInternalSelectedIndex(index);
    }
  };

  if (!items.length) {
    return (
      <div
        className={`animated-list-empty ${className}`}
        style={{
          width: width === 'auto' ? '100%' : width,
          maxHeight,
        }}
      >
        <span className="text-text-muted font-mono text-sm">No items</span>
      </div>
    );
  }

  return (
    <div
      className={`animated-list ${frame ? 'with-frame' : 'no-frame'} ${className}`}
      style={{
        '--al-accent': accentColor,
        width: width === 'auto' ? '100%' : width,
        maxHeight,
      }}
    >
      <div
        ref={listRef}
        className="animated-list-scroll"
      >
        <div className="animated-list-items">
          {/* Selection ring indicator */}
          {mounted && (
            <div
              className="animated-list-ring"
              style={{
                top: `${ringPosition.top}px`,
                height: `${ringPosition.height}px`,
              }}
            />
          )}

          {/* Items */}
          {items.map((item, index) => {
            const isSelected = index === currentIndex;
            const animationClass = `animated-list-item-${animation}`;
            const animationDelay = `${index * 0.05}s`;

            return (
              <div
                key={item.id || index}
                ref={(el) => (itemRefs.current[index] = el)}
                className={`animated-list-item ${animationClass} ${isSelected ? 'selected' : ''}`}
                style={{ animationDelay }}
                onClick={() => handleItemClick(index)}
                onMouseEnter={() => handleMouseEnter(index)}
              >
                {renderItem ? renderItem(item, isSelected) : (
                  <div className="flex items-center gap-3">
                    {item.icon && <item.icon className="w-5 h-5 flex-shrink-0 text-tactical-sonar-teal" />}
                    <div className="flex-1 min-w-0">
                      <div className="font-mono text-sm text-text-primary truncate">
                        {item.label || item.title}
                      </div>
                      {item.description && (
                        <div className="font-mono text-xs text-text-muted truncate">
                          {item.description}
                        </div>
                      )}
                    </div>
                    {item.badge && (
                      <span className="font-mono text-xs text-text-muted">
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Scroll fade masks */}
        <div className="animated-list-fade-top" />
        <div className="animated-list-fade-bottom" />
      </div>
    </div>
  );
}
