import { createContext, useContext, useState, useEffect } from 'react';
import { NavLink } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Menu } from 'lucide-react';

// Sidebar Context
const SidebarContext = createContext({
  isOpen: false,
  isHovered: false,
  setIsHovered: () => {},
  toggleSidebar: () => {},
  closeSidebar: () => {},
  isPinned: false,
  togglePin: () => {},
});

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) {
    throw new Error('useSidebar must be used within SidebarProvider');
  }
  return context;
}

export function SidebarProvider({ children, defaultOpen = false }) {
  const [isOpen, setIsOpen] = useState(false); // Mobile drawer state
  const [isHovered, setIsHovered] = useState(false); // Desktop hover state
  const [isPinned, setIsPinned] = useState(defaultOpen); // Desktop pin state

  const toggleSidebar = () => setIsOpen(!isOpen);
  const closeSidebar = () => setIsOpen(false);
  const togglePin = () => setIsPinned(!isPinned);

  return (
    <SidebarContext.Provider
      value={{
        isOpen,
        isHovered,
        setIsHovered,
        toggleSidebar,
        closeSidebar,
        isPinned,
        togglePin,
      }}
    >
      {children}
    </SidebarContext.Provider>
  );
}

// Desktop Sidebar - Hover-expand or pinned
export function DesktopSidebar({ links, className = '' }) {
  const { isHovered, setIsHovered, isPinned } = useSidebar();
  const isExpanded = isHovered || isPinned;

  return (
    <motion.aside
      className={`hidden md:flex flex-col h-full border-r border-[#223830] bg-[#090F0D] ${className}`}
      initial={false}
      animate={{ width: isExpanded ? 220 : 64 }}
      transition={{ duration: 0.25, ease: 'easeInOut' }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <div className="flex flex-col gap-1 p-2 group/sidebar">
        {links.map((link) => (
          <SidebarLink key={link.to} link={link} isExpanded={isExpanded} />
        ))}
      </div>
    </motion.aside>
  );
}

// Mobile Sidebar Drawer - Full-screen overlay
export function MobileSidebarDrawer({ links }) {
  const { isOpen, closeSidebar } = useSidebar();

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Backdrop */}
          <motion.div
            className="fixed inset-0 bg-black/50 z-[1200] md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeSidebar}
          />
          
          {/* Drawer */}
          <motion.div
            className="fixed left-0 top-0 bottom-0 w-72 bg-[#070B0A] border-r border-[#223830] z-[1201] md:hidden overflow-y-auto"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 300 }}
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#223830] bg-[#0E1513] px-4 py-3">
              <span className="font-mono text-xs font-semibold uppercase tracking-widest text-tactical-sonar-teal">
                NAVIGATION
              </span>
              <button
                onClick={closeSidebar}
                className="rounded p-1 hover:bg-[#1B3B31]/30 text-text-secondary hover:text-text-primary transition-colors"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Links */}
            <div className="flex flex-col gap-1 p-2">
              {links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={closeSidebar}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-md px-4 py-3 font-mono text-sm transition-all ${
                      isActive
                        ? 'bg-[#1B3B31]/60 text-tactical-sonar-teal border-l-2 border-tactical-sonar-teal'
                        : 'text-text-muted hover:text-text-primary hover:bg-[#0E1513]'
                    }`
                  }
                >
                  {link.icon && <link.icon className="w-5 h-5 flex-shrink-0" />}
                  <span>{link.label}</span>
                </NavLink>
              ))}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// Individual Sidebar Link for desktop
export function SidebarLink({ link, isExpanded }) {
  return (
    <NavLink
      to={link.to}
      className={({ isActive }) =>
        `relative flex items-center gap-3 rounded-md px-3 py-2.5 font-mono text-sm transition-all group ${
          isActive
            ? 'bg-[#1B3B31]/60 text-tactical-sonar-teal border-l-2 border-tactical-sonar-teal'
            : 'text-text-muted hover:text-text-primary hover:bg-[#0E1513]'
        }`
      }
    >
      {link.icon && (
        <link.icon className="w-5 h-5 flex-shrink-0" />
      )}
      <motion.span
        className="whitespace-nowrap overflow-hidden"
        initial={false}
        animate={{
          opacity: isExpanded ? 1 : 0,
          x: isExpanded ? 0 : -10,
        }}
        transition={{ duration: 0.2 }}
      >
        {link.label}
      </motion.span>
    </NavLink>
  );
}

// Hamburger Toggle Button (for mobile - place in Navbar)
export function SidebarToggle({ className = '' }) {
  const { toggleSidebar } = useSidebar();

  return (
    <button
      onClick={toggleSidebar}
      className={`md:hidden rounded p-2 hover:bg-[#1B3B31]/30 text-text-secondary hover:text-text-primary transition-colors ${className}`}
      aria-label="Toggle menu"
    >
      <Menu className="w-5 h-5" />
    </button>
  );
}
