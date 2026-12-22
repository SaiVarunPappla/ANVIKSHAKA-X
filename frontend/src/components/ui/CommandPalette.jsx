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
    // Navigation
    { id: 'nav-dashboard', icon: Home, label: 'Dashboard', action: () => navigate('/') },
    { id: 'nav-mission', icon: Compass, label: 'Command Center - Mission Planner', action: () => navigate('/mission-planner') },
    { id: 'nav-fleet', icon: Wrench, label: 'Fleet & ML Maintenance', action: () => navigate('/maintenance') },
    { id: 'nav-doctrine', icon: BookOpen, label: 'Doctrine Vault - Hybrid RAG', action: () => navigate('/doctrine-vault') },
    { id: 'nav-analytics', icon: BarChart3, label: 'Analytics & Intel', action: () => navigate('/analytics') },
    { id: 'nav-chat', icon: MessageSquare, label: 'Tactical Chat', action: () => navigate('/chat') },
    
    // Quick Actions
    { id: 'mission-coastal', icon: Navigation, label: 'Launch Coastal Patrol Mission', action: () => {
      navigate('/mission-planner');
      // TODO: Auto-populate preset
    }},
    { id: 'mission-deep', icon: Radar, label: 'Launch Deep Sea High-Risk Mission', action: () => {
      navigate('/mission-planner');
      // TODO: Auto-populate preset
    }},
    { id: 'fleet-scan', icon: Search, label: 'Run ML Fleet Scan', action: () => {
      navigate('/maintenance');
      // TODO: Trigger scan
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
      setSelectedIndex((prev) => (prev + 1) % filteredCommands.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + filteredCommands.length) % filteredCommands.length);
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
      className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#070B0A] border border-[#223830] rounded-lg shadow-2xl"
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

        {/* Command List */}
        <div className="max-h-[60vh] overflow-y-auto">
          {filteredCommands.length === 0 ? (
            <div className="px-4 py-8 text-center text-gray-500 font-['Geist']">
              No commands found
            </div>
          ) : (
            <div className="py-2">
              {filteredCommands.map((cmd, index) => {
                const Icon = cmd.icon;
                return (
                  <button
                    key={cmd.id}
                    onClick={() => {
                      cmd.action();
                      onClose();
                    }}
                    className={`w-full flex items-center gap-3 px-4 py-3 text-left transition-colors font-['Geist'] ${
                      index === selectedIndex
                        ? 'bg-[#1B3B31] text-[#2DD4BF]'
                        : 'text-gray-300 hover:bg-[#0E1513]'
                    }`}
                  >
                    <Icon className="w-5 h-5 flex-shrink-0" />
                    <span>{cmd.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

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
