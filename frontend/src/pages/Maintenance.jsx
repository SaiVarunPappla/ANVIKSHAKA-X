import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Badge } from '../components/ui/Badge';
import { Select } from '../components/ui/Select';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import { 
  Wrench, 
  RefreshCw, 
  Zap, 
  AlertTriangle, 
  Battery, 
  Clock, 
  Target 
} from 'lucide-react';
import api from '../lib/api';

/**
 * Fleet & Predictive Maintenance Console
 * Zero glassmorphism - 100% tactical MW4 style
 * Wired to live RandomForestClassifier ML model
 */
export default function Maintenance() {
  const location = useLocation();
  const [assets, setAssets] = useState([]);
  const [predictions, setPredictions] = useState(null);
  const [mergedData, setMergedData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [assetClassFilter, setAssetClassFilter] = useState('all');
  const [riskFilter, setRiskFilter] = useState('all');
  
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
      
      // Run ML scan if assets exist
      if (assetsList.length > 0) {
        setScanning(true);
        const predResponse = await api.post('/maintenance', { asset_ids: null });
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
      const predResponse = await api.post('/maintenance', { asset_ids: null });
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
            <div className="flex items-center justify-between">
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
              >
                <Zap className={`w-4 h-4 ${scanning ? 'animate-pulse' : ''}`} strokeWidth={1.75} />
                {scanning ? 'Scanning Fleet...' : 'Run Live ML Fleet Scan'}
              </Button>
            </div>
          </CardHeader>
        </Card>
        
        {/* Filters & Stats */}
        {mergedData.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Total Assets */}
            <Card>
              <CardContent className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wider font-semibold mb-1">
                      Total Assets
                    </p>
                    <p className="text-2xl font-bold text-text-primary font-mono tabular-nums">
                      {mergedData.length}
                    </p>
                  </div>
                  <Target className="w-8 h-8 text-tactical-sonar-teal" strokeWidth={1.75} />
                </div>
              </CardContent>
            </Card>
            
            {/* Healthy Assets */}
            <Card>
              <CardContent className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wider font-semibold mb-1">
                      Healthy
                    </p>
                    <p className="text-2xl font-bold text-status-nominal font-mono tabular-nums">
                      {mergedData.filter(p => p.risk_level === 'low').length}
                    </p>
                  </div>
                  <Battery className="w-8 h-8 text-status-nominal" strokeWidth={1.75} />
                </div>
              </CardContent>
            </Card>
            
            {/* High Risk Assets */}
            <Card>
              <CardContent className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wider font-semibold mb-1">
                      High Risk
                    </p>
                    <p className="text-2xl font-bold text-status-caution font-mono tabular-nums">
                      {mergedData.filter(p => p.risk_level === 'high').length}
                    </p>
                  </div>
                  <AlertTriangle className="w-8 h-8 text-status-caution" strokeWidth={1.75} />
                </div>
              </CardContent>
            </Card>
            
            {/* Critical Assets */}
            <Card>
              <CardContent className="py-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-text-muted uppercase tracking-wider font-semibold mb-1">
                      Critical
                    </p>
                    <p className="text-2xl font-bold text-status-critical font-mono tabular-nums">
                      {mergedData.filter(p => p.risk_level === 'critical').length}
                    </p>
                  </div>
                  <Wrench className="w-8 h-8 text-status-critical" strokeWidth={1.75} />
                </div>
              </CardContent>
            </Card>
          </div>
        )}
        
        {/* Main Table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Fleet Health Analysis</CardTitle>
              
              {predictions && (
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-text-muted font-mono">Asset Class:</label>
                    <Select 
                      value={assetClassFilter} 
                      onChange={(e) => setAssetClassFilter(e.target.value)}
                      className="w-32"
                    >
                      <option value="all">All</option>
                      <option value="drone">UAV</option>
                      <option value="auv">AUV</option>
                      <option value="torpedo">Torpedo</option>
                      <option value="launcher">Launcher</option>
                    </Select>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-text-muted font-mono">Risk Tier:</label>
                    <Select 
                      value={riskFilter} 
                      onChange={(e) => setRiskFilter(e.target.value)}
                      className="w-32"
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
                <table className="w-full">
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
                          className="border-b border-tactical-border hover:bg-tactical-structure transition-colors"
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
    </div>
  );
}
