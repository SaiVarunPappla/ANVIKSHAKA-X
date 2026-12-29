import React from 'react';

/**
 * Tactical Input Component
 */
export const Input = React.forwardRef(({ 
  className = '', 
  type = 'text',
  ...props 
}, ref) => {
  return (
    <input
      type={type}
      ref={ref}
      className={`w-full px-3 py-2 bg-tactical-surface border border-tactical-border text-text-primary font-sans placeholder:text-text-muted focus:outline-none focus:border-tactical-sonar-teal focus:ring-1 focus:ring-tactical-sonar-teal transition-colors ${className}`}
      {...props}
    />
  );
});

Input.displayName = 'Input';
