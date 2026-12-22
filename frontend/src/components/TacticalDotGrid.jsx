import React from 'react';

/**
 * Tactical Dot Grid Background
 * Ultra-subtle coordinate matrix inspired by React Bits DotGrid
 * ~10% opacity in tactical olive/sonar teal
 * Never used behind maps or dense tables
 */
export const TacticalDotGrid = ({ className = '' }) => {
  return (
    <div className={`absolute inset-0 overflow-hidden pointer-events-none ${className}`}>
      <svg
        width="100%"
        height="100%"
        xmlns="http://www.w3.org/2000/svg"
        className="opacity-10"
      >
        <defs>
          <pattern
            id="tactical-dot-grid"
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1" cy="1" r="1" fill="#2DD4BF" opacity="0.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#tactical-dot-grid)" />
      </svg>
    </div>
  );
};
