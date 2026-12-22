import React from 'react';

/**
 * Tactical Button Component (MW4 / Warzone style)
 * Zero glassmorphism, crisp borders, Sonar Teal accent
 */
export const Button = ({ 
  children, 
  variant = 'primary', 
  size = 'md', 
  disabled = false,
  onClick,
  className = '',
  ...props 
}) => {
  const baseStyles = 'font-sans font-medium transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2';
  
  const variants = {
    primary: 'bg-tactical-sonar-teal text-tactical-canvas hover:bg-opacity-90 border border-tactical-sonar-teal',
    secondary: 'bg-tactical-structure text-text-primary hover:bg-opacity-80 border border-tactical-border',
    danger: 'bg-status-critical text-white hover:bg-opacity-90 border border-status-critical',
    ghost: 'bg-transparent text-text-primary hover:bg-tactical-structure border border-tactical-border',
  };
  
  const sizes = {
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-base',
    lg: 'px-6 py-3 text-lg',
  };
  
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`${baseStyles} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
};
