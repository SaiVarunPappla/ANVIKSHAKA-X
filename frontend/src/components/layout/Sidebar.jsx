import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  Map, 
  LayoutDashboard, 
  Shield, 
  BookOpen, 
  BarChart3, 
  MessageSquare 
} from 'lucide-react';

const navItems = [
  { path: '/', icon: Map, label: 'Command Center' },
  { path: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/fleet', icon: Shield, label: 'Fleet & ML' },
  { path: '/doctrine', icon: BookOpen, label: 'Doctrine RAG' },
  { path: '/analytics', icon: BarChart3, label: 'Analytics' },
  { path: '/chat', icon: MessageSquare, label: 'Commander Chat' },
];

/**
 * Matte-dark left command sidebar with crisp borders
 * Active Sonar Teal left indicator bar
 */
export const Sidebar = () => {
  const location = useLocation();
  
  return (
    <aside className="w-64 bg-tactical-panel border-r border-tactical-border flex flex-col">
      <div className="flex-1 py-6">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;
          
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`
                flex items-center gap-3 px-6 py-3 transition-colors relative
                ${isActive 
                  ? 'text-tactical-sonar-teal bg-tactical-structure' 
                  : 'text-text-secondary hover:text-text-primary hover:bg-tactical-surface'
                }
              `}
            >
              {/* Active indicator bar (left edge) */}
              {isActive && (
                <div className="absolute left-0 top-0 bottom-0 w-1 bg-tactical-sonar-teal" />
              )}
              
              <Icon className="w-5 h-5" strokeWidth={1.75} />
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
      
      {/* System Version Footer */}
      <div className="px-6 py-4 border-t border-tactical-border">
        <p className="text-xs text-text-muted font-mono">
          ANVIKSHAKA-X v2.0
        </p>
        <p className="text-xs text-text-muted font-mono mt-1">
          LangGraph Multi-Agent
        </p>
      </div>
    </aside>
  );
};
