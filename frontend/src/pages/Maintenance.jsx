import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Select } from '../components/ui/Select';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/Tabs';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import MagicCard from '../components/ui/MagicCard';
import BlurFade from '../components/ui/BlurFade';
import Sheet from '../components/ui/Sheet';
import NumberTicker from '../components/ui/NumberTicker';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Wrench, 
  RefreshCw, 
  Zap, 
  AlertTriangle, 
  Battery, 
  Clock, 
  Target,
  ChevronRight,
  MessageSquare
} from 'lucide-react';
import api from '../lib/api';

/**
 * Fleet & Predictive Maintenance Console
 * Zero glassmorphism - 100% tactical MW4 style
 * Wired to live RandomForestClassifier ML model
 */
export default function Maintenance() {
  const location = useLocation();
  const navigate = useNavigate();
  const [assets, setAssets] = useState([]);
  const [predictions, setPredictions] = useState(null);
  const [mergedData, setMergedData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [assetClassFilter, setAssetClassFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [inspectorView, setInspectorView] = useState('overview');
  
  // Prevent React 18 StrictMode double-firing
  const hasAutoScanned = useRef(false);
  
  useEffect(() => {
    if (!hasAutoScanned.current) {
      hasAutoScanned.current = true;
      loadAssetsAndScan();
    }
  }, []);
  
  // Handle triggerScan from CommandPalette
  useEffect(() => {
    if (location.state?.triggerScan && !scanning) {
      runFleetScan();
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);
  
  const loadAssetsAndScan = async () => {
    setLoading(true);
    try {
      // Load fleet assets
      const assetsResponse = await api.get('/assets');
      const assetsList = assetsResponse.data || [];
      setAssets(assetsList);
      
      // Run FAST ML scan (without AI narrative) if assets exist
      if (assetsList.length > 0) {
        setScanning(true);
        const predResponse = await api.post('/maintenance', { 
          asset_ids: null, 
          include_ai: false  // Fast initial load: ML-only, no Gemini narrative
        });
        const predictionsList = predResponse.data || [];
        setPredictions(predictionsList);
        
        // Merge predictions with assets
        const merged = predictionsList.map(pred => {
          // Find matching asset by asset_id or asset_name
          const matchedAsset = assetsList.find(
            a => a.asset_id === pred.asset_id || 
                 a.asset_name === pred.asset_name ||
                 a.id === pred.asset_id
          );
          
          return {
            ...pred,
            battery_health: matchedAsset?.battery_health ?? pred.battery_health ?? 0,
            operating_hours: matchedAsset?.operating_hours ?? pred.operating_hours ?? 0,
            mission_count: matchedAsset?.mission_count ?? pred.mission_count ?? 0
          };
        });
        
        setMergedData(merged);
        setScanning(false);
      }
    } catch (err) {
      console.error('Failed to load assets or scan:', err);
    } finally {
      setLoading(false);
      setScanning(false);
    }
  };
  
  const runFleetScan = async () => {
    setScanning(true);
    try {
      // Full ML + AI scan when user explicitly clicks "Run Live ML Fleet Scan"
      const predResponse = await api.post('/maintenance', { 
        asset_ids: null, 
        include_ai: true  // Full scan with Gemini narrative
      });
      const predictionsList = predResponse.data || [];
      setPredictions(predictionsList);
      
      // Merge with existing assets
      const merged = predictionsList.map(pred => {
        const matchedAsset = assets.find(
          a => a.asset_id === pred.asset_id || 
               a.asset_name === pred.asset_name ||
               a.id === pred.asset_id
        );
        
        return {
          ...pred,
          battery_health: matchedAsset?.battery_health ?? pred.battery_health ?? 0,
          operating_hours: matchedAsset?.operating_hours ?? pred.operating_hours ?? 0,
          mission_count: matchedAsset?.mission_count ?? pred.mission_count ?? 0
        };
      });
      
      setMergedData(merged);
    } catch (err) {
      console.error('Fleet scan failed:', err);
      alert('Fleet scan failed: ' + err.message);
    } finally {
      setScanning(false);
    }
  };
  
  const getRiskVariant = (riskLevel) => {
    if (riskLevel === 'critical') return 'critical';
    if (riskLevel === 'high') return 'caution';
    return 'nominal';
  };
  
  const getRiskLabel = (riskLevel) => {
    if (riskLevel === 'critical') return 'CRITICAL';
    if (riskLevel === 'high') return 'HIGH';
    if (riskLevel === 'medium') return 'CAUTION';
    return 'NOMINAL';
  };
  
  const getRecommendedAction = (pred) => {
    if (pred.risk_level === 'critical') return 'IMMEDIATE MAINTENANCE REQUIRED';
    if (pred.risk_level === 'high') return 'Schedule maintenance within 24h';
    if (pred.risk_level === 'medium') return 'Monitor closely, service within 72h';
    return 'Continue normal operations';
  };
  
  // Filter merged data
  const filteredPredictions = mergedData.filter(pred => {
    if (assetClassFilter !== 'all' && pred.asset_type !== assetClassFilter) return false;
    if (riskFilter !== 'all' && pred.risk_level !== riskFilter) return false;
    return true;
  });
  
  return (
    <div className="flex-1 flex flex-col gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      <div className="relative z-10 space-y-4">
        {/* Page Header */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <Wrench className="w-6 h-6 text-tactical-sonar-teal" strokeWidth={1.75} />
                <div>
                  <CardTitle>Fleet & Predictive Maintenance Console</CardTitle>
                  <p className="text-sm text-text-muted mt-1 font-mono">
                    Live ML-powered failure prediction (RandomForestClassifier)
                  </p>
                </div>
              </div>
              <Button
                variant="primary"
                onClick={runFleetScan}
                disabled={scanning}
                className="w-full sm:w-auto"
              >
                <Zap className={`w-4 h-4 ${scanning ? 'animate-pulse' : ''}`} strokeWidth={1.75} />
                {scanning ? 'Scanning Fleet...' : 'Run Live ML Fleet Scan'}
              </Button>
            </div>
          </CardHeader>
        </Card>
        
        {/* Filters & Stats with BlurFade + MagicCard */}
        {mergedData.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Total Assets */}
            <BlurFade delay={0} duration={0.4}>
              <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31">
                <CardContent className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                        Total Assets
                      </p>
                      <p className="text-2xl font-bold text-text-primary font-mono tabular-nums">
                        <NumberTicker value={mergedData.length} decimals={0} />
                      </p>
                    </div>
                    <Target className="w-8 h-8 text-tactical-sonar-teal" strokeWidth={1.75} />
                  </div>
                </CardContent>
              </MagicCard>
            </BlurFade>
            
            {/* Healthy Assets */}
            <BlurFade delay={0.06} duration={0.4}>
              <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31">
                <CardContent className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                        Healthy
                      </p>
                      <p className="text-2xl font-bold text-status-nominal font-mono tabular-nums">
                        <NumberTicker value={mergedData.filter(p => p.risk_level === 'low').length} decimals={0} />
                      </p>
                    </div>
                    <Battery className="w-8 h-8 text-status-nominal" strokeWidth={1.75} />
                  </div>
                </CardContent>
              </MagicCard>
            </BlurFade>
            
            {/* High Risk Assets */}
            <BlurFade delay={0.12} duration={0.4}>
              <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31">
                <CardContent className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                        High Risk
                      </p>
                      <p className="text-2xl font-bold text-status-caution font-mono tabular-nums">
                        <NumberTicker value={mergedData.filter(p => p.risk_level === 'high').length} decimals={0} />
                      </p>
                    </div>
                    <AlertTriangle className="w-8 h-8 text-status-caution" strokeWidth={1.75} />
                  </div>
                </CardContent>
              </MagicCard>
            </BlurFade>
            
            {/* Critical Assets */}
            <BlurFade delay={0.18} duration={0.4}>
              <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31">
                <CardContent className="py-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                        Critical
                      </p>
                      <p className="text-2xl font-bold text-status-critical font-mono tabular-nums">
                        <NumberTicker value={mergedData.filter(p => p.risk_level === 'critical').length} decimals={0} />
                      </p>
                    </div>
                    <Wrench className="w-8 h-8 text-status-critical" strokeWidth={1.75} />
                  </div>
                </CardContent>
              </MagicCard>
            </BlurFade>
          </div>
        )}
        
        {/* Main Table */}
        <Card className="relative overflow-hidden">
          {/* ML Scanline Sweep Animation */}
          {scanning && (
            <motion.div
              className="absolute top-0 left-0 right-0 h-0.5 bg-tactical-sonar-teal shadow-[0_0_8px_rgba(45,212,191,0.8)] z-10"
              initial={{ scaleX: 0, transformOrigin: 'left' }}
              animate={{ scaleX: 1 }}
              transition={{ duration: 2, ease: 'easeInOut', repeat: Infinity }}
            />
          )}
          
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <CardTitle className="text-base">Fleet Health Analysis</CardTitle>
              
              {predictions && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-text-muted font-mono whitespace-nowrap">Asset Class:</label>
                    <Select 
                      value={assetClassFilter} 
                      onChange={(e) => setAssetClassFilter(e.target.value)}
                      className="w-full sm:w-32"
                    >
                      <option value="all">All</option>
                      <option value="drone">UAV</option>
                      <option value="auv">AUV</option>
                      <option value="torpedo">Torpedo</option>
                      <option value="launcher">Launcher</option>
                    </Select>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-text-muted font-mono whitespace-nowrap">Risk Tier:</label>
                    <Select 
                      value={riskFilter} 
                      onChange={(e) => setRiskFilter(e.target.value)}
                      className="w-full sm:w-32"
                    >
                      <option value="all">All</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Caution</option>
                      <option value="low">Nominal</option>
                    </Select>
                  </div>
                </div>
              )}
            </div>
          </CardHeader>
          
          <CardContent className="p-0">
            {loading ? (
              <div className="flex items-center justify-center py-12">
                <RefreshCw className="w-6 h-6 text-tactical-sonar-teal animate-spin" strokeWidth={1.75} />
                <span className="ml-2 text-sm text-text-muted font-mono">Loading assets...</span>
              </div>
            ) : !predictions ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <Wrench className="w-12 h-12 text-text-muted mb-3" strokeWidth={1.5} />
                <p className="text-text-muted font-mono">No scan data yet</p>
                <p className="text-xs text-text-muted mt-1 font-mono">Run fleet scan to begin analysis</p>
              </div>
            ) : filteredPredictions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <AlertTriangle className="w-12 h-12 text-text-muted mb-3" strokeWidth={1.5} />
                <p className="text-text-muted font-mono">No assets match current filters</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-[800px] w-full">
                  <thead>
                    <tr className="border-b border-tactical-border bg-tactical-structure">
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Asset Name / ID
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Class
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Battery Health
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Operating Hours
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Mission Count
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        ML Failure Prob
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Risk Tier
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                        Recommended Action
                      </th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredPredictions.map((pred, idx) => {
                      const failurePercent = (pred.failure_probability * 100).toFixed(1);
                      const batteryHealth = pred.battery_health || 0;
                      
                      // Semantic colors: >= 70% green, 40-69% amber, < 40% red
                      const getBatteryColor = (health) => {
                        if (health >= 70) return 'bg-[#34D399]';
                        if (health >= 40) return 'bg-[#F59E0B]';
                        return 'bg-[#EF4444]';
                      };
                      
                      return (
                        <tr 
                          key={idx}
                          onClick={() => {
                            setSelectedAsset(pred);
                            setInspectorView('overview');
                            setIsSheetOpen(true);
                          }}
                          className="border-b border-tactical-border hover:bg-tactical-structure transition-colors cursor-pointer"
                        >
                          <td className="px-4 py-3 text-sm text-text-primary font-mono font-semibold">
                            {pred.asset_name}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="neutral" className="font-mono uppercase text-xs">
                              {pred.asset_type}
                            </Badge>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <div className="w-24 h-2 bg-tactical-structure rounded-full overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${getBatteryColor(batteryHealth)}`}
                                  style={{ width: `${batteryHealth}%` }}
                                />
                              </div>
                              <span className="text-xs font-mono tabular-nums text-text-secondary">
                                {batteryHealth.toFixed(0)}%
                              </span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-sm font-mono tabular-nums text-text-secondary">
                            {pred.operating_hours || 0}h
                          </td>
                          <td className="px-4 py-3 text-sm font-mono tabular-nums text-text-secondary">
                            {pred.mission_count || 0}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`text-sm font-mono font-bold tabular-nums ${
                              pred.risk_level === 'critical' ? 'text-status-critical' :
                              pred.risk_level === 'high' ? 'text-status-caution' :
                              'text-status-nominal'
                            }`}>
                              {failurePercent}%
                            </span>
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={getRiskVariant(pred.risk_level)} className="font-mono text-xs">
                              {getRiskLabel(pred.risk_level)}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 text-xs text-text-secondary font-mono">
                            {getRecommendedAction(pred)}
                          </td>
                          <td className="px-4 py-3">
                            <ChevronRight className="w-5 h-5 text-text-muted" strokeWidth={1.75} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      
      {/* Multi-View Asset Inspector Sheet */}
      <Sheet
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        title={selectedAsset ? `Asset Inspector: ${selectedAsset.asset_name}` : 'Asset Inspector'}
        side="right"
        showBackdrop={true}
        backdropBlocking={true}
      >
        {selectedAsset && (
          <div className="h-full flex flex-col">
            {/* View Tabs */}
            <Tabs value={inspectorView} onValueChange={setInspectorView} className="flex-1 flex flex-col">
              <TabsList className="px-6 border-b border-tactical-border">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="diagnostics">ML Diagnostics</TabsTrigger>
                <TabsTrigger value="protocol">Service Protocol</TabsTrigger>
              </TabsList>
              
              {/* Overview */}
              <TabsContent value="overview" className="flex-1 p-6 space-y-4">
                <AnimatePresence mode="wait">
                  <motion.div
                    key="overview"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="space-y-4"
                  >
                    <div>
                      <p className="text-xs text-text-muted uppercase tracking-wider mb-2">Unit Class</p>
                      <Badge variant="neutral" className="font-mono text-sm uppercase">
                        {selectedAsset.asset_type}
                      </Badge>
                    </div>
                    
                    <div>
                      <p className="text-xs text-text-muted uppercase tracking-wider mb-2">Operational Status</p>
                      <Badge 
                        variant={
                          selectedAsset.risk_level === 'critical' ? 'critical' :
                          selectedAsset.risk_level === 'high' ? 'caution' :
                          'nominal'
                        }
                        className="font-mono text-sm"
                      >
                        {getRiskLabel(selectedAsset.risk_level)}
                      </Badge>
                    </div>
                    
                    <div className="p-4 bg-tactical-structure rounded">
                      <p className="text-xs text-text-muted uppercase tracking-wider mb-3">Live Battery Gauge</p>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-3 bg-tactical-surface rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              selectedAsset.battery_health >= 70 ? 'bg-[#34D399]' :
                              selectedAsset.battery_health >= 40 ? 'bg-[#F59E0B]' :
                              'bg-[#EF4444]'
                            }`}
                            style={{ width: `${selectedAsset.battery_health || 0}%` }}
                          />
                        </div>
                        <span className="text-lg font-mono font-bold text-text-primary tabular-nums">
                          {(selectedAsset.battery_health || 0).toFixed(0)}%
                        </span>
                      </div>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-3 bg-tactical-structure rounded">
                        <p className="text-xs text-text-muted uppercase tracking-wider mb-1">Operating Hours</p>
                        <p className="text-lg font-mono font-semibold text-text-primary tabular-nums">
                          {selectedAsset.operating_hours || 0}h
                        </p>
                      </div>
                      
                      <div className="p-3 bg-tactical-structure rounded">
                        <p className="text-xs text-text-muted uppercase tracking-wider mb-1">Mission Count</p>
                        <p className="text-lg font-mono font-semibold text-text-primary tabular-nums">
                          {selectedAsset.mission_count || 0}
                        </p>
                      </div>
                    </div>
                    
                    <div className="p-4 bg-tactical-structure rounded">
                      <p className="text-xs text-text-muted uppercase tracking-wider mb-3">ML Failure Probability</p>
                      <div className="flex items-center gap-3">
                        <div className="flex-1 h-3 bg-tactical-surface rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              selectedAsset.risk_level === 'critical' ? 'bg-status-critical' :
                              selectedAsset.risk_level === 'high' ? 'bg-status-caution' :
                              'bg-status-nominal'
                            }`}
                            style={{ width: `${(selectedAsset.failure_probability * 100) || 0}%` }}
                          />
                        </div>
                        <span className={`text-lg font-mono font-bold tabular-nums ${
                          selectedAsset.risk_level === 'critical' ? 'text-status-critical' :
                          selectedAsset.risk_level === 'high' ? 'text-status-caution' :
                          'text-status-nominal'
                        }`}>
                          {((selectedAsset.failure_probability * 100) || 0).toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </TabsContent>
              
              {/* ML Diagnostics */}
              <TabsContent value="diagnostics" className="flex-1 p-6 space-y-4">
                <AnimatePresence mode="wait">
                  <motion.div
                    key="diagnostics"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-tactical-sonar-teal mb-3">Feature-Driver Breakdown</h3>
                      
                      <div className="space-y-3">
                        <div className="p-3 bg-tactical-structure rounded">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted uppercase tracking-wider">Battery Health</span>
                            <Badge variant={
                              selectedAsset.battery_health >= 70 ? 'nominal' : 
                              selectedAsset.battery_health >= 40 ? 'caution' : 
                              'critical'
                            }>
                              {selectedAsset.battery_health >= 70 ? 'GOOD' : 
                               selectedAsset.battery_health >= 40 ? 'DEGRADED' : 
                               'CRITICAL'}
                            </Badge>
                          </div>
                          <p className="text-sm text-text-primary leading-relaxed">
                            Current: {(selectedAsset.battery_health || 0).toFixed(0)}% 
                            {selectedAsset.battery_health < 100 && ` (${(100 - selectedAsset.battery_health).toFixed(0)}% below optimal benchmark)`}
                          </p>
                        </div>
                        
                        <div className="p-3 bg-tactical-structure rounded">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted uppercase tracking-wider">Operating Hours</span>
                            <Badge variant={
                              selectedAsset.operating_hours < 300 ? 'nominal' : 
                              selectedAsset.operating_hours < 400 ? 'caution' : 
                              'critical'
                            }>
                              {selectedAsset.operating_hours < 300 ? 'NOMINAL' : 
                               selectedAsset.operating_hours < 400 ? 'ELEVATED' : 
                               'HIGH FATIGUE'}
                            </Badge>
                          </div>
                          <p className="text-sm text-text-primary leading-relaxed">
                            Current: {selectedAsset.operating_hours || 0}h (benchmark: 400h safe limit)
                          </p>
                        </div>
                        
                        <div className="p-3 bg-tactical-structure rounded">
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-text-muted uppercase tracking-wider">Mission Count</span>
                            <Badge variant={
                              selectedAsset.mission_count < 40 ? 'nominal' : 
                              selectedAsset.mission_count < 50 ? 'caution' : 
                              'critical'
                            }>
                              {selectedAsset.mission_count < 40 ? 'NOMINAL' : 
                               selectedAsset.mission_count < 50 ? 'MODERATE' : 
                               'HIGH USAGE'}
                            </Badge>
                          </div>
                          <p className="text-sm text-text-primary leading-relaxed">
                            Current: {selectedAsset.mission_count || 0} missions (benchmark: 50-mission fatigue limit)
                          </p>
                        </div>
                      </div>
                    </div>
                    
                    <div className="p-4 bg-tactical-mw4-olive border border-tactical-sonar-teal/30 rounded">
                      <h4 className="text-xs text-tactical-sonar-teal uppercase tracking-wider mb-2">AI Maintenance Recommendation</h4>
                      <p className="text-sm text-text-primary leading-relaxed">
                        {getRecommendedAction(selectedAsset)}
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </TabsContent>
              
              {/* Service Protocol */}
              <TabsContent value="protocol" className="flex-1 p-6 space-y-4">
                <AnimatePresence mode="wait">
                  <motion.div
                    key="protocol"
                    initial={{ opacity: 0, x: 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                    className="space-y-4"
                  >
                    <div>
                      <h3 className="text-sm font-semibold text-tactical-sonar-teal mb-3">
                        Readiness Checklist ({getRiskLabel(selectedAsset.risk_level)} Tier)
                      </h3>
                      
                      <div className="space-y-2">
                        {selectedAsset.risk_level === 'critical' || selectedAsset.risk_level === 'high' ? (
                          <>
                            <div className="p-3 bg-tactical-structure rounded flex items-start gap-3">
                              <AlertTriangle className="w-5 h-5 text-status-critical flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                              <div className="flex-1">
                                <p className="text-sm font-semibold text-text-primary mb-1">Emergency Battery Inspection</p>
                                <p className="text-xs text-text-muted">Check cell voltage, internal resistance, thermal runaway indicators</p>
                              </div>
                            </div>
                            
                            <div className="p-3 bg-tactical-structure rounded flex items-start gap-3">
                              <Wrench className="w-5 h-5 text-status-caution flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                              <div className="flex-1">
                                <p className="text-sm font-semibold text-text-primary mb-1">Propulsion System Check</p>
                                <p className="text-xs text-text-muted">Motor alignment, bearing wear, control surface integrity</p>
                              </div>
                            </div>
                            
                            <div className="p-3 bg-tactical-structure rounded flex items-start gap-3">
                              <Clock className="w-5 h-5 text-text-secondary flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                              <div className="flex-1">
                                <p className="text-sm font-semibold text-text-primary mb-1">Sensor Calibration & Firmware Update</p>
                                <p className="text-xs text-text-muted">Recalibrate navigation sensors, apply latest firmware patches</p>
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="p-3 bg-tactical-structure rounded flex items-start gap-3">
                              <Battery className="w-5 h-5 text-status-nominal flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                              <div className="flex-1">
                                <p className="text-sm font-semibold text-text-primary mb-1">Routine Battery Check</p>
                                <p className="text-xs text-text-muted">Verify charge capacity, inspect connections</p>
                              </div>
                            </div>
                            
                            <div className="p-3 bg-tactical-structure rounded flex items-start gap-3">
                              <Wrench className="w-5 h-5 text-status-nominal flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                              <div className="flex-1">
                                <p className="text-sm font-semibold text-text-primary mb-1">Standard Inspection</p>
                                <p className="text-xs text-text-muted">Visual hull check, sensor wipe-down, software log review</p>
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    </div>
                    
                    <Button
                      variant="primary"
                      className="w-full"
                      onClick={() => {
                        const prefill = `Generate a step-by-step maintenance and recovery protocol for ${selectedAsset.asset_name} (battery ${(selectedAsset.battery_health || 0).toFixed(0)}%, ${selectedAsset.operating_hours || 0}h operating hours, ML failure probability ${((selectedAsset.failure_probability * 100) || 0).toFixed(1)}%).`;
                        navigate('/chat', { state: { prefill } });
                      }}
                    >
                      <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
                      Dispatch to Tactical Chat
                    </Button>
                  </motion.div>
                </AnimatePresence>
              </TabsContent>
            </Tabs>
          </div>
        )}
      </Sheet>
    </div>
  );
}