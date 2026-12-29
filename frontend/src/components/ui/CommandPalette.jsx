import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Home,
  Compass,
  Wrench,
  BookOpen,
  BarChart3,
  MessageSquare,
  Search,
  Navigation,
  Radar,
  X
} from 'lucide-react';
import AnimatedList from './AnimatedList';

/**
 * CommandPalette - Global keyboard-driven tactical command palette (Ctrl+K / Cmd+K)
 * Instant navigation to all 6 views, preset mission launch, ML Fleet Scan, Hybrid RAG search
 * shadcn/ui & 21st.dev inspired
 */
export default function CommandPalette({ isOpen, onClose }) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef(null);

  const commands = [
    // Navigation (match App.jsx routes exactly)
    { id: 'nav-overview', icon: Home, label: 'Overview - Entry Hero', action: () => navigate('/') },
    { id: 'nav-mission', icon: Compass, label: 'Command Center - Mission Planner', action: () => navigate('/command') },
    { id: 'nav-dashboard', icon: Home, label: 'Dashboard', action: () => navigate('/dashboard') },
    { id: 'nav-fleet', icon: Wrench, label: 'Fleet & ML Maintenance', action: () => navigate('/fleet') },
    { id: 'nav-doctrine', icon: BookOpen, label: 'Doctrine Vault - Hybrid RAG', action: () => navigate('/doctrine') },
    { id: 'nav-analytics', icon: BarChart3, label: 'Analytics & Intel', action: () => navigate('/analytics') },
    { id: 'nav-chat', icon: MessageSquare, label: 'Tactical Chat', action: () => navigate('/chat') },
    
    // Quick Actions with preset state
    { id: 'mission-coastal', icon: Navigation, label: 'Launch Coastal Patrol Mission', action: () => {
      navigate('/command', { state: { preset: 'coastal' } });
    }},
    { id: 'mission-deep', icon: Radar, label: 'Launch Deep Sea High-Risk Mission', action: () => {
      navigate('/command', { state: { preset: 'deepSea' } });
    }},
    { id: 'fleet-scan', icon: Search, label: 'Run ML Fleet Scan', action: () => {
      navigate('/fleet', { state: { triggerScan: true } });
    }}
  ];

  const filteredCommands = query.length > 0
    ? commands.filter(cmd =>
        cmd.label.toLowerCase().includes(query.toLowerCase())
      )
    : commands;

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.min(prev + 1, filteredCommands.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        filteredCommands[selectedIndex].action();
        onClose();
      }
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[1300] flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#070B0A] border border-[#223830] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#223830]">
          <Search className="w-5 h-5 text-[#2DD4BF]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search commands or navigate..."
            className="flex-1 bg-transparent text-white placeholder-gray-500 outline-none font-['Geist']"
          />
          <button
            onClick={onClose}
            className="p-1 hover:bg-[#1B3B31] rounded transition-colors"
          >
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </div>

        {/* Command List with AnimatedList */}
        <AnimatedList
          items={filteredCommands}
          selectedIndex={selectedIndex}
          onSelectedIndexChange={setSelectedIndex}
          animation="pop"
          accentColor="#2DD4BF"
          frame={false}
          width="100%"
          maxHeight={560}
          renderItem={(cmd, isSelected) => {
            const Icon = cmd.icon;
            return (
              <div
                onClick={() => {
                  cmd.action();
                  onClose();
                }}
                className="flex items-center gap-3 w-full"
              >
                <Icon className="w-5 h-5 flex-shrink-0 text-tactical-sonar-teal" />
                <span className="font-mono text-sm text-text-primary">{cmd.label}</span>
              </div>
            );
          }}
        />

        {/* Footer Hint */}
        <div className="px-4 py-2 border-t border-[#223830] flex items-center gap-4 text-xs text-gray-500 font-['Geist_Mono']">
          <span>↑↓ Navigate</span>
          <span>↵ Select</span>
          <span>ESC Close</span>
        </div>
      </div>
    </div>
  );
}
