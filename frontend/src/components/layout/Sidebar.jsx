import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  Map, 
  LayoutDashboard, 
  Shield, 
  BookOpen, 
  BarChart3, 
  MessageSquare,
  Home,
  ChevronLeft,
  ChevronRight,
  X
} from 'lucide-react';

const navItems = [
  { path: '/', icon: Home, label: 'Overview' },
  { path: '/command', icon: Map, label: 'Command Center' },
  { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/fleet', icon: Shield, label: 'Fleet & ML' },
  { path: '/doctrine', icon: BookOpen, label: 'Doctrine RAG' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/chat', icon: MessageSquare, label: 'Commander Chat' },
];

/**
 * Collapsible tactical navigation rail
 * Desktop: Collapsible sidebar (220px <-> 64px)
 * Mobile: Hidden off-canvas, opens as slide-over drawer
 */
export const Sidebar = ({ mobileOpen, onMobileClose }) => {
  const location = useLocation();
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  // Auto-close mobile drawer on navigation
  const handleNavClick = () => {
    if (onMobileClose) {
      onMobileClose();
    }
  };
  
  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div 
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm md:hidden"
          onClick={onMobileClose}
        />
      )}
      
      {/* Sidebar */}
      <aside 
        className={`
          bg-tactical-panel border-r border-tactical-border flex flex-col transition-all duration-300
          ${isCollapsed ? 'md:w-16' : 'md:w-56'}
          fixed md:relative inset-y-0 left-0 z-50 w-64
          ${mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        {/* Brand / Toggle */}
        <div className="flex items-center justify-between border-b border-tactical-border px-4 py-4">
          {!isCollapsed && (
            <Link 
              to="/" 
              className="font-display text-sm font-bold uppercase tracking-wider text-tactical-sonar-teal"
              onClick={handleNavClick}
            >
              ANVIKSHAKA
            </Link>
          )}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden md:block rounded p-1.5 text-text-secondary transition-colors hover:bg-tactical-structure hover:text-text-primary"
              aria-label={isCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {isCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
            <button
              onClick={onMobileClose}
              className="md:hidden rounded p-1.5 text-text-secondary transition-colors hover:bg-tactical-structure hover:text-text-primary"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation */}
        <div className="flex-1 py-4 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path;
            
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={handleNavClick}
                className={`
                  group relative flex items-center gap-3 px-4 py-3 transition-colors
                  ${isActive 
                    ? 'text-tactical-sonar-teal bg-tactical-structure' 
                    : 'text-text-secondary hover:text-text-primary hover:bg-tactical-surface'
                  }
                `}
                title={isCollapsed ? item.label : undefined}
              >
                {/* Active indicator bar (left edge) */}
                {isActive && (
                  <div className="absolute left-0 top-0 bottom-0 w-1 bg-tactical-sonar-teal" />
                )}
                
                <Icon className={`w-5 h-5 flex-shrink-0 ${isCollapsed ? 'mx-auto' : ''}`} strokeWidth={1.75} />
                {!isCollapsed && <span className="font-medium text-sm">{item.label}</span>}

                {/* Tooltip for collapsed state */}
                {isCollapsed && (
                  <div className="pointer-events-none absolute left-full ml-2 hidden whitespace-nowrap rounded bg-tactical-panel border border-tactical-border px-3 py-1.5 text-xs text-text-primary shadow-tactical group-hover:block">
                    {item.label}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
        
        {/* System Version Footer */}
        {!isCollapsed && (
          <div className="px-4 py-4 border-t border-tactical-border">
            <p className="text-xs text-text-muted font-mono">
              ANVIKSHAKA-X v2.0
            </p>
            <p className="text-xs text-text-muted font-mono mt-1">
              LangGraph Multi-Agent
            </p>
          </div>
        )}
      </aside>
    </>
  );
};
