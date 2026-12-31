import { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import DotGrid from '../components/ui/DotGrid';
import ScrambledText from '../components/ui/ScrambledText';
import ShinyButton from '../components/ui/ShinyButton';
import NumberTicker from '../components/ui/NumberTicker';
import AnimatedBeam from '../components/ui/AnimatedBeam';
import CommandPalette from '../components/ui/CommandPalette';
import { ArrowRight } from 'lucide-react';

// API helpers
const getHealth = async () => {
  const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/health`);
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
};

const getDashboard = async () => {
  const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/dashboard`);
  if (!res.ok) throw new Error('Dashboard fetch failed');
  return res.json();
};

const getDocuments = async () => {
  const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/knowledge/documents`);
  if (!res.ok) throw new Error('Documents fetch failed');
  return res.json();
};

export default function EntryHero() {
  const navigate = useNavigate();
  const [health, setHealth] = useState(null);
  const [dashboardStats, setDashboardStats] = useState({
    fleetAssets: 0,
    sopChunks: 0,
    missionsLogged: 0,
    avgBattery: 0,
  });
  const [loading, setLoading] = useState(true);
  const [healthLoading, setHealthLoading] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Refs for AnimatedBeam
  const containerRef = useRef(null);
  const sourceRef = useRef(null);
  const ragRef = useRef(null);
  const hitlRef = useRef(null);

  // Listen for Ctrl+K to open CommandPalette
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

  // Fetch health + dashboard + documents with retry logic using allSettled
  useEffect(() => {
    let isMounted = true;
    const retryTimeouts = [];
    
    const fetchWithRetry = async (fetchFn, setter, maxRetries = 4) => {
      for (let attempt = 0; attempt < maxRetries; attempt++) {
        try {
          const result = await fetchFn();
          if (isMounted) {
            setter(result);
          }
          return { success: true, result };
        } catch (err) {
          console.error(`[EntryHero] Fetch attempt ${attempt + 1}/${maxRetries} failed:`, err);
          
          if (attempt < maxRetries - 1 && isMounted) {
            await new Promise(resolve => {
              const timeout = setTimeout(resolve, 3000);
              retryTimeouts.push(timeout);
            });
          }
        }
      }
      return { success: false, result: null };
    };
    
    const fetchData = async () => {
      // Use allSettled to run all 3 fetches independently
      const [healthResult, dashResult, docsResult] = await Promise.allSettled([
        fetchWithRetry(getHealth, (data) => {
          setHealth(data);
          setHealthLoading(false);
        }),
        fetchWithRetry(getDashboard, (data) => {
          setDashboardStats({
            fleetAssets: data.total_assets || 0,
            sopChunks: 0, // Will be overwritten by docs
            missionsLogged: data.total_missions || 0,
            avgBattery: Math.round(data.fleet_health_pct || 0),
          });
        }),
        fetchWithRetry(getDocuments, (data) => {
          const docList = Array.isArray(data) ? data : (data.documents || []);
          const totalChunks = docList.reduce((sum, doc) => sum + (doc.chunk_count || 0), 0);
          
          setDashboardStats(prev => ({
            ...prev,
            sopChunks: totalChunks
          }));
        })
      ]);
      
      // All requests completed (success or failure)
      if (isMounted) {
        setLoading(false);
        setHealthLoading(false);
      }
    };

    fetchData();
    
    return () => {
      isMounted = false;
      retryTimeouts.forEach(timeout => clearTimeout(timeout));
    };
  }, []);

  // Match Navbar.jsx exact status logic
  const getDotColor = (key) => {
    if (!health || healthLoading) return 'bg-[#F59E0B]'; // Amber while loading
    
    if (key === 'database') {
      return health.database === 'connected' && health.pgvector_enabled 
        ? 'bg-[#34D399]'  // Emerald-400
        : 'bg-gray-600';
    }
    if (key === 'ai') {
      return health.ai_available ? 'bg-[#34D399]' : 'bg-gray-600';
    }
    if (key === 'ml') {
      return health.ml_model_loaded ? 'bg-[#34D399]' : 'bg-gray-600';
    }
    return 'bg-gray-600';
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col bg-[#070B0A] overflow-x-hidden">
      {/* Full-bleed WebGL2 DotGrid background with 3D physics */}
      <div className="fixed inset-0 z-0">
        <DotGrid
          baseColor="#1b3b31"
          activeColor="#2dd4bf"
          shape="circle"
          dotSize={5}
          gap={18}
          proximity={140}
          strength={1}
          bounce={0.6}
          tension={0.4}
          returnDuration={0.8}
          shockRadius={320}
          shockStrength={5}
          swell={0.8}
          stretch={0.5}
          glow={0.5}
          fade={0.15}
          opacity={0.85}
          intro={true}
          mouseInteraction={true}
          clickShock={true}
        />
      </div>

      {/* Top Status Strip - Mobile Responsive */}
      <div className="relative z-10 flex flex-col sm:flex-row items-center justify-between border-b border-[#223830] bg-[#0E1513]/90 px-4 sm:px-6 py-3 backdrop-blur-sm gap-2 sm:gap-0">
        <div className="font-mono text-xs font-semibold uppercase tracking-widest text-tactical-sonar-teal text-center sm:text-left">
          ANVIKSHAKA-X // V2.0 MARITIME C4ISR
        </div>
        <div className="flex items-center gap-3 sm:gap-4">
          {/* Always render pills immediately - pulse amber while loading, emerald when ready */}
          <div className="flex items-center gap-1.5">
            <div 
              className={`h-2 w-2 rounded-full transition-colors ${
                healthLoading ? 'bg-[#F59E0B] animate-pulse' : getDotColor('database')
              }`} 
            />
            <span className="hidden sm:inline font-mono text-xs text-text-secondary">NEON PGVECTOR</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div 
              className={`h-2 w-2 rounded-full transition-colors ${
                healthLoading ? 'bg-[#F59E0B] animate-pulse' : getDotColor('ai')
              }`} 
            />
            <span className="hidden sm:inline font-mono text-xs text-text-secondary">GEMINI</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div 
              className={`h-2 w-2 rounded-full transition-colors ${
                healthLoading ? 'bg-[#F59E0B] animate-pulse' : getDotColor('ml')
              }`} 
            />
            <span className="hidden sm:inline font-mono text-xs text-text-secondary">RF ML</span>
          </div>
        </div>
      </div>

      {/* Center Focal Block - Responsive Padding - Transparent to show DotGrid */}
      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12 pointer-events-none">
        <div className="max-w-5xl text-center">
          {/* Main Title - Responsive Text Sizes */}
          <h1 className="mb-4 sm:mb-6 font-display text-6xl sm:text-7xl lg:text-8xl font-bold uppercase leading-none tracking-tight text-text-primary">
            ANVIKSHAKA-X
          </h1>

          {/* Animated Subtitle - Responsive */}
          <div className="mb-6 sm:mb-8">
            <ScrambledText
              intro={true}
              clickBurst={false}
              color="#E6F1EE"
              scrambleColor="#2DD4BF"
              duration={1.1}
              as="h2"
              className="font-display text-lg sm:text-2xl md:text-3xl lg:text-4xl font-semibold uppercase tracking-wide"
            >
              AUTONOMOUS NAVAL MISSION INTELLIGENCE & MULTI-AGENT COMMAND
            </ScrambledText>
          </div>

          {/* Operational Summary - Responsive */}
          <p className="mx-auto mb-8 sm:mb-12 max-w-3xl text-sm sm:text-base md:text-lg leading-relaxed text-text-secondary px-4">
            LangGraph 7-node self-correcting planner + Hybrid pgvector SOP RAG + Live Ocean Telemetry + Human-in-the-Loop Commander Authorization
          </p>

          {/* CTAs - Responsive Stack - Re-enable pointer events */}
          <div className="flex flex-col items-center justify-center gap-3 sm:gap-4 sm:flex-row pointer-events-auto">
            <ShinyButton
              label="ENTER COMMAND CENTER"
              onClick={() => navigate('/command')}
              className="w-full sm:w-auto"
            >
              <span className="flex items-center justify-center gap-2">
                ENTER COMMAND CENTER
                <ArrowRight className="w-4 h-4" />
              </span>
            </ShinyButton>
            <button
              onClick={() => navigate('/dashboard')}
              className="w-full sm:w-auto rounded-md border border-[#223830] bg-transparent px-6 py-3 font-mono text-sm font-semibold uppercase tracking-wider text-text-primary transition-all hover:border-tactical-sonar-teal/40 hover:bg-[#0E1513]"
            >
              SYSTEM DASHBOARD
            </button>
          </div>

          <p className="mt-4 sm:mt-6 font-mono text-xs text-text-muted pointer-events-auto">
            Press <kbd className="rounded border border-[#223830] bg-[#0E1513] px-2 py-1">Ctrl+K</kbd> for quick actions
          </p>
        </div>
      </div>

      {/* Bottom Live Architecture & Telemetry Preview Strip - Responsive */}
      <div className="relative z-10 border-t border-[#223830] bg-[#0E1513]/90 px-4 sm:px-6 py-3 backdrop-blur-sm">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Left: Live Architecture Diagram - Desktop Horizontal, Mobile Vertical */}
          <div className="relative">
            <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-tactical-sonar-teal">
              LIVE DATA FLOW
            </h3>
            {/* Tight inner container for AnimatedBeam positioning (ONLY the 3 cards, no heading/padding) */}
            <div ref={containerRef} className="relative flex flex-col md:flex-row items-center justify-between gap-4 md:gap-10 py-2">
              <div
                ref={sourceRef}
                className="relative z-10 flex h-16 w-full md:flex-1 items-center justify-center rounded border border-[#223830] bg-[#0E1513]/95 px-3 py-2 text-center font-mono text-xs text-text-secondary pointer-events-auto"
              >
                OPEN-METEO + PGVECTOR RAG + RF ML
              </div>
              <div
                ref={ragRef}
                className="relative z-10 flex h-16 w-full md:flex-1 items-center justify-center rounded border border-[#223830] bg-[#0E1513]/95 px-3 py-2 text-center font-mono text-xs text-text-secondary pointer-events-auto"
              >
                LANGGRAPH 7-NODE CORE
              </div>
              <div
                ref={hitlRef}
                className="relative z-10 flex h-16 w-full md:flex-1 items-center justify-center rounded border border-[#223830] bg-[#0E1513]/95 px-3 py-2 text-center font-mono text-xs text-text-secondary pointer-events-auto"
              >
                COMMANDER HITL GATE
              </div>

              {/* AnimatedBeam connects card centers horizontally (desktop only) */}
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={sourceRef}
                toRef={ragRef}
                pathColor="#223830"
                pathWidth={2}
                pathOpacity={0.8}
                gradientStartColor="#2DD4BF"
                gradientStopColor="#5EEAD4"
                duration={2.6}
                startXOffset={sourceRef.current ? sourceRef.current.offsetWidth / 2 : 0}
                endXOffset={ragRef.current ? -ragRef.current.offsetWidth / 2 : 0}
              />
              <AnimatedBeam
                containerRef={containerRef}
                fromRef={ragRef}
                toRef={hitlRef}
                pathColor="#223830"
                pathWidth={2}
                pathOpacity={0.8}
                gradientStartColor="#2DD4BF"
                gradientStopColor="#5EEAD4"
                duration={2.6}
                delay={1.3}
                startXOffset={ragRef.current ? ragRef.current.offsetWidth / 2 : 0}
                endXOffset={hitlRef.current ? -hitlRef.current.offsetWidth / 2 : 0}
              />
            </div>
          </div>

          {/* Right: Live Telemetry Preview - Responsive Grid */}
          <div>
            <h3 className="mb-3 font-mono text-xs font-semibold uppercase tracking-widest text-tactical-sonar-teal">
              SYSTEM TELEMETRY
            </h3>
            <div className="grid grid-cols-2 lg:grid-cols-2 gap-3 pointer-events-auto">
              <div className="rounded border border-[#223830] bg-[#121E1B] px-3 sm:px-4 py-2">
                <div className="mb-1 font-mono text-xs text-text-muted">FLEET ASSETS</div>
                <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-text-primary">
                  {loading ? (
                    <span className="text-[#7C968E] animate-pulse">---</span>
                  ) : (
                    <NumberTicker value={dashboardStats.fleetAssets} decimals={0} />
                  )}
                </div>
              </div>
              <div className="rounded border border-[#223830] bg-[#121E1B] px-3 sm:px-4 py-2">
                <div className="mb-1 font-mono text-xs text-text-muted">INDEXED SOP CHUNKS</div>
                <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-text-primary">
                  {loading ? (
                    <span className="text-[#7C968E] animate-pulse">---</span>
                  ) : (
                    <NumberTicker value={dashboardStats.sopChunks} decimals={0} />
                  )}
                </div>
              </div>
              <div className="rounded border border-[#223830] bg-[#121E1B] px-3 sm:px-4 py-2">
                <div className="mb-1 font-mono text-xs text-text-muted">MISSIONS LOGGED</div>
                <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-text-primary">
                  {loading ? (
                    <span className="text-[#7C968E] animate-pulse">---</span>
                  ) : (
                    <NumberTicker value={dashboardStats.missionsLogged} decimals={0} />
                  )}
                </div>
              </div>
              <div className="rounded border border-[#223830] bg-[#121E1B] px-3 sm:px-4 py-2">
                <div className="mb-1 font-mono text-xs text-text-muted">AVG FLEET BATTERY</div>
                <div className="font-mono text-xl sm:text-2xl font-bold tabular-nums text-text-primary">
                  {loading ? (
                    <span className="text-[#7C968E] animate-pulse">---</span>
                  ) : (
                    <NumberTicker value={dashboardStats.avgBattery} decimals={0} suffix="%" />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <CommandPalette isOpen={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
