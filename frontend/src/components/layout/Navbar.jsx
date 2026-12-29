import React, { useState, useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Search, Database, Cpu, Radio } from 'lucide-react';
import { getHealth } from '../../lib/api';
import { Badge } from '../ui/Badge';
import CommandPalette from '../ui/CommandPalette';
import { SidebarToggle } from '../ui/SidebarPrimitives';

const pageTitles = {
  '/': 'Overview',
  '/command': 'Command Center',
  '/dashboard': 'Command Dashboard',
  '/fleet': 'Fleet & ML Maintenance',
  '/doctrine': 'Doctrine Vault',
  '/analytics': 'Analytics & Intel',
  '/chat': 'Tactical Chat'
};

/**
 * Top Navigation with Live System Telemetry + Command Palette + Mobile Menu
 * Wired directly to GET /api/health + Ctrl+K Command Palette
 */
export const Navbar = () => {
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'ANVIKSHAKA-X';
  const [time, setTime] = useState(new Date());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    const timer = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
  
  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const data = await getHealth();
        setHealth(data);
        setLoading(false);
      } catch (err) {
        console.error('Failed to fetch health:', err);
        setLoading(false);
      }
    };
    
    fetchHealth();
    const interval = setInterval(fetchHealth, 60000); // Refresh every 60s
    
    return () => clearInterval(interval);
  }, []);
  
  return (
    <>
      <nav className="h-12 bg-tactical-panel border-b border-tactical-border flex items-center justify-between px-4 md:px-6">
        {/* Mobile Menu Button */}
        <SidebarToggle />
        
        {/* Title */}
        <div className="flex-1">
          <h2 className="text-base md:text-lg font-bold text-text-primary tracking-tight">
            {title}
          </h2>
        </div>
        
        {/* Center: Telemetry Badges + Command Palette Trigger */}
        <div className="flex items-center gap-2 md:gap-3">
          {/* Telemetry Status Badges - Hide labels on mobile */}
          {!loading && health && (
            <div className="flex items-center gap-1.5 md:gap-2 px-2 md:px-3 py-1.5 bg-tactical-canvas border border-tactical-border rounded-md">
              <div className="flex items-center gap-1 md:gap-1.5">
                <Database className="w-3 md:w-3.5 h-3 md:h-3.5 text-tactical-sonar-teal" />
                <span className={`w-1.5 h-1.5 rounded-full ${
                  health.database === 'connected' && health.pgvector_enabled 
                    ? 'bg-tactical-sonar-teal' 
                    : 'bg-gray-600'
                }`} />
                <span className="hidden sm:inline text-[10px] font-mono text-text-muted">NEON</span>
              </div>
              <div className="w-px h-3 bg-tactical-border" />
              <div className="flex items-center gap-1 md:gap-1.5">
                <Cpu className="w-3 md:w-3.5 h-3 md:h-3.5 text-tactical-sonar-teal" />
                <span className={`w-1.5 h-1.5 rounded-full ${
                  health.ai_available ? 'bg-tactical-sonar-teal' : 'bg-gray-600'
                }`} />
                <span className="hidden sm:inline text-[10px] font-mono text-text-muted">GEMINI</span>
              </div>
              <div className="w-px h-3 bg-tactical-border" />
              <div className="flex items-center gap-1 md:gap-1.5">
                <Radio className="w-3 md:w-3.5 h-3 md:h-3.5 text-tactical-sonar-teal" />
                <span className={`w-1.5 h-1.5 rounded-full ${
                  health.ml_model_loaded ? 'bg-tactical-sonar-teal' : 'bg-gray-600'
                }`} />
                <span className="hidden sm:inline text-[10px] font-mono text-text-muted">RF ML</span>
              </div>
            </div>
          )}

          {/* Command Palette Trigger */}
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex items-center gap-2 px-2 md:px-3 py-1.5 bg-tactical-canvas border border-tactical-border rounded-md hover:bg-tactical-panel hover:border-tactical-sonar-teal/30 transition-colors group"
          >
            <Search className="w-3.5 h-3.5 text-text-muted group-hover:text-tactical-sonar-teal" />
            <span className="hidden sm:inline text-xs font-mono text-text-muted group-hover:text-tactical-sonar-teal">Ctrl+K</span>
          </button>
        </div>
        
        {/* Clock - Hide on mobile */}
        <div className="hidden md:block flex-1 text-right">
          <p className="text-sm font-mono font-bold text-tactical-sonar-teal tabular-nums">
            {time.toLocaleTimeString('en-GB')}
          </p>
          <p className="text-[10px] font-mono text-text-muted tracking-wider">UTC</p>
        </div>
      </nav>

      <CommandPalette isOpen={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </>
  );
};
