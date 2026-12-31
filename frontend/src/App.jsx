import { Routes, Route, useLocation } from 'react-router-dom';
import { lazy, Suspense } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/layout/Navbar';
import EntryHero from './pages/EntryHero'; // Eager-loaded for instant `/` paint

// Lazy-loaded route pages for code-splitting
const MissionPlanner = lazy(() => import('./pages/MissionPlanner'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Maintenance = lazy(() => import('./pages/Maintenance'));
const DoctrineVault = lazy(() => import('./pages/DoctrineVault'));
const Analytics = lazy(() => import('./pages/Analytics'));
const Chat = lazy(() => import('./pages/Chat'));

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

// Dark MW4-style loading fallback
const LoadingFallback = () => (
  <div className="flex items-center justify-center min-h-screen" style={{ backgroundColor: '#070B0A' }}>
    <div className="text-center">
      <div className="inline-block w-8 h-8 border-4 border-[#82CB15] border-t-transparent rounded-full animate-spin mb-3" />
      <p className="text-sm font-mono uppercase tracking-wider" style={{ color: '#A7C4BC' }}>
        Loading Module...
      </p>
    </div>
  </div>
);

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
              <Suspense fallback={<LoadingFallback />}>
                <Routes location={location}>
                  <Route path="/command" element={<MissionPlanner />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/fleet" element={<Maintenance />} />
                  <Route path="/doctrine" element={<DoctrineVault />} />
                  <Route path="/analytics" element={<Analytics />} />
                  <Route path="/chat" element={<Chat />} />
                </Routes>
              </Suspense>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </ErrorBoundary>
  );
}

export default App;