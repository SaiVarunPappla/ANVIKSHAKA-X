import React from 'react';

/**
 * Tactical Select Component
 */
export const Select = React.forwardRef(({ 
  children,
  className = '', 
  ...props 
}, ref) => {
  return (
    <select
      ref={ref}
      className={`w-full px-3 py-2 bg-tactical-surface border border-tactical-border text-text-primary font-sans focus:outline-none focus:border-tactical-sonar-teal focus:ring-1 focus:ring-tactical-sonar-teal transition-colors appearance-none ${className}`}
      {...props}
    >
      {children}
    </select>
  );
});

Select.displayName = 'Select';
