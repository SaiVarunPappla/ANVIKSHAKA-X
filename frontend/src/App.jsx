import { Routes, Route, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/layout/Navbar';
import { MissionPlanner } from './pages/MissionPlanner';
import { DoctrineVault } from './pages/DoctrineVault';
import EntryHero from './pages/EntryHero';

// Rebuilt pages with MW4 Tactical style (zero emojis, zero glassmorphism)
import Dashboard from './pages/Dashboard';
import Maintenance from './pages/Maintenance';
import Analytics from './pages/Analytics';
import Chat from './pages/Chat';

// New collapsible sidebar system
import { SidebarProvider, DesktopSidebar, MobileSidebarDrawer } from './components/ui/SidebarPrimitives';
import { Radar, LayoutDashboard, Target, Ship, FileText, BarChart3, MessageSquare } from 'lucide-react';

const sidebarLinks = [
  { to: '/', label: 'Overview', icon: Radar },
  { to: '/dashboard', label: 'Command Dashboard', icon: LayoutDashboard },
  { to: '/command', label: 'Mission Planner', icon: Target },
  { to: '/fleet', label: 'Fleet Maintenance', icon: Ship },
  { to: '/doctrine', label: 'Doctrine Vault', icon: FileText },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/chat', label: 'Tactical Chat', icon: MessageSquare },
];

function App() {
  const location = useLocation();
  
  // Entry Hero is standalone (no sidebar/navbar chrome)
  const isEntryHero = location.pathname === '/';

  if (isEntryHero) {
    return (
      <ErrorBoundary>
        <Routes location={location}>
          <Route path="/" element={<EntryHero />} />
        </Routes>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <SidebarProvider>
        <div className="min-h-screen bg-tactical-canvas text-text-primary flex overflow-hidden">
          <DesktopSidebar links={sidebarLinks} />
          <MobileSidebarDrawer links={sidebarLinks} />
          
          <div className="flex-1 flex flex-col min-w-0">
            <Navbar />
            <main className="flex-1 overflow-y-auto">
              <Routes location={location}>
                <Route path="/command" element={<MissionPlanner />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/fleet" element={<Maintenance />} />
                <Route path="/doctrine" element={<DoctrineVault />} />
                <Route path="/analytics" element={<Analytics />} />
                <Route path="/chat" element={<Chat />} />
              </Routes>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </ErrorBoundary>
  );
}

export default App;