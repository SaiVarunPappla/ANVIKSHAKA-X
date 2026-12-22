import React from 'react';

/**
 * Tactical Dialog / Modal Component (Human-in-the-Loop Commander Approval)
 */
export const Dialog = ({ open, onClose, children }) => {
  if (!open) return null;
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 bg-black bg-opacity-80"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="relative z-10 max-w-3xl w-full mx-4 max-h-[90vh] overflow-auto">
        {children}
      </div>
    </div>
  );
};

export const DialogContent = ({ children, className = '' }) => (
  <div className={`bg-tactical-panel border border-tactical-border shadow-tactical-lg ${className}`}>
    {children}
  </div>
);

export const DialogHeader = ({ children, className = '' }) => (
  <div className={`px-6 py-4 border-b border-tactical-border ${className}`}>
    {children}
  </div>
);

export const DialogTitle = ({ children, className = '' }) => (
  <h2 className={`text-xl font-semibold text-text-primary ${className}`}>
    {children}
  </h2>
);

export const DialogBody = ({ children, className = '' }) => (
  <div className={`px-6 py-4 ${className}`}>
    {children}
  </div>
);

export const DialogFooter = ({ children, className = '' }) => (
  <div className={`px-6 py-4 border-t border-tactical-border flex gap-3 justify-end ${className}`}>
    {children}
  </div>
);
