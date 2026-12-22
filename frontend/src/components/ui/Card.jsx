import React from 'react';

/**
 * Tactical Card Component (MW4 style - NO GLASSMORPHISM)
 * Matte dark panels with crisp 1px borders
 */
export const Card = ({ children, className = '', ...props }) => {
  return (
    <div
      className={`bg-tactical-panel border border-tactical-border shadow-tactical ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};

export const CardHeader = ({ children, className = '' }) => (
  <div className={`px-4 py-3 border-b border-tactical-border ${className}`}>
    {children}
  </div>
);

export const CardTitle = ({ children, className = '' }) => (
  <h3 className={`text-lg font-semibold text-text-primary ${className}`}>
    {children}
  </h3>
);

export const CardContent = ({ children, className = '' }) => (
  <div className={`px-4 py-4 ${className}`}>
    {children}
  </div>
);
