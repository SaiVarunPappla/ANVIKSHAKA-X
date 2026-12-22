import { Routes, Route, useLocation } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/layout/Navbar';
import { Sidebar } from './components/layout/Sidebar';
import { MissionPlanner } from './pages/MissionPlanner';
import { DoctrineVault } from './pages/DoctrineVault';

// Rebuilt pages with MW4 Tactical style (zero emojis, zero glassmorphism)
import Dashboard from './pages/Dashboard';
import Maintenance from './pages/Maintenance';
import Analytics from './pages/Analytics';
import Chat from './pages/Chat';

function App() {
  const location = useLocation();

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-tactical-canvas text-text-primary flex overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col">
          <Navbar />
          <main className="flex-1 overflow-y-auto">
            <Routes location={location}>
              <Route path="/" element={<MissionPlanner />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/fleet" element={<Maintenance />} />
              <Route path="/doctrine" element={<DoctrineVault />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/chat" element={<Chat />} />
            </Routes>
          </main>
        </div>
      </div>
    </ErrorBoundary>
  );
}

export default App;