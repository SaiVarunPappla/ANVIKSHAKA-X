import React from 'react';

/**
 * Tactical Status Badge (Operational status only - never decorative)
 */
export const Badge = ({ children, variant = 'default', className = '' }) => {
  const variants = {
    default: 'bg-tactical-structure text-text-primary border-tactical-border',
    nominal: 'bg-status-nominal bg-opacity-20 text-status-nominal border-status-nominal',
    caution: 'bg-status-caution bg-opacity-20 text-status-caution border-status-caution',
    critical: 'bg-status-critical bg-opacity-20 text-status-critical border-status-critical',
    sonar: 'bg-tactical-sonar-teal bg-opacity-20 text-tactical-sonar-teal border-tactical-sonar-teal',
  };
  
  return (
    <span className={`inline-flex items-center px-2 py-1 text-xs font-mono font-medium border ${variants[variant]} ${className}`}>
      {children}
    </span>
  );
};
