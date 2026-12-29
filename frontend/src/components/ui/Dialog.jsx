import React from 'react';
import { createPortal } from 'react-dom';

/**
 * Tactical Dialog / Modal Component (Human-in-the-Loop Commander Approval)
 * Uses React Portal to escape stacking context at z-[1400]
 */
export const Dialog = ({ open, onClose, children }) => {
  if (!open) return null;
  
  return createPortal(
    <div className="fixed inset-0 z-[1400] flex items-center justify-center">
      {/* Dark Backdrop with Blur */}
      <div 
        className="absolute inset-0 bg-black/75 backdrop-blur-sm"
        onClick={onClose}
      />
      
      {/* Modal Container */}
      <div className="relative z-10">
        {children}
      </div>
    </div>,
    document.body
  );
};

export const DialogContent = ({ children, className = '' }) => (
  <div className={`flex flex-col max-h-[88vh] w-[95vw] max-w-2xl overflow-hidden bg-[#0E1513] border border-[#223830] shadow-2xl ${className}`}>
    {children}
  </div>
);

export const DialogHeader = ({ children, className = '' }) => (
  <div className={`flex-shrink-0 px-5 py-4 border-b border-[#223830] ${className}`}>
    {children}
  </div>
);

export const DialogTitle = ({ children, className = '' }) => (
  <h2 className={`text-xl font-semibold text-[#E6F1EE] ${className}`}>
    {children}
  </h2>
);

export const DialogBody = ({ children, className = '' }) => (
  <div className={`flex-1 min-h-0 overflow-y-auto px-5 py-4 ${className}`}>
    {children}
  </div>
);

export const DialogFooter = ({ children, className = '' }) => (
  <div className={`flex-shrink-0 px-5 py-4 border-t border-[#223830] flex gap-3 justify-end ${className}`}>
    {children}
  </div>
);
