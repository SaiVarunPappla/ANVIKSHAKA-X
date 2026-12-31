import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Circle, useMapEvents, useMap } from 'react-leaflet';
import { ReactFlow, Background, Controls } from '@xyflow/react';
import { useLocation } from 'react-router-dom';
import '@xyflow/react/dist/style.css';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';

import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Select } from '../components/ui/Select';
import { Badge } from '../components/ui/Badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/Tabs';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import { CommanderApprovalModal } from '../components/CommanderApprovalModal';
import TacticalGraphNode from '../components/TacticalGraphNode';
import Terminal, { TerminalTraceLine, TypingAnimation, AnimatedSpan } from '../components/ui/Terminal';

import { 
  getLiveMarineWeather, 
  checkRoute, 
  getGraphStructure,
  streamMission,
  resumeMission 
} from '../lib/api';

import { 
  Map as MapIcon, 
  Navigation, 
  Trash2, 
  Zap,
  Clock,
  Waves,
  Wind,
  Battery,
  AlertTriangle
} from 'lucide-react';

// Fix Leaflet default marker icon issue in Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Bay of Bengal center (off Visakhapatnam)
const DEFAULT_CENTER = [17.6868, 83.2185];
const DEFAULT_ZOOM = 7;

// Asset Safe Round-Trip Radius (NM to meters)
const ASSET_SAFE_RADIUS = {
  uav: 37.5 * 1852, // 37.5 NM = 69,450 meters
  auv: 25 * 1852,   // 25 NM = 46,300 meters
  torpedo: 15 * 1852 // 15 NM = 27,780 meters
};

// ReactFlow node types
const nodeTypes = {
  tactical: TacticalGraphNode
};

// Scenario Presets - moved into Bay of Bengal water
const SCENARIOS = {
  coastal: {
    name: 'Coastal Patrol (~15 NM)',
    waypoints: [
      { latitude: 17.68, longitude: 83.32 },   // Start near coast
      { latitude: 17.65, longitude: 83.48 },   // East into water
      { latitude: 17.55, longitude: 83.42 },   // Southeast route
    ],
  },
  deepSea: {
    name: 'Deep Sea High-Risk (~160 NM)',
    waypoints: [
      { latitude: 17.68, longitude: 83.32 },   // Start near coast
      { latitude: 17.50, longitude: 85.80 },   // Far east into deep water
      { latitude: 18.20, longitude: 86.50 },   // Northeast deep water
    ],
  },
};

/**
 * MapAutoFit - Auto-pan/fit map when waypoints change
 */
const MapAutoFit = ({ waypoints }) => {
  const map = useMap();
  
  useEffect(() => {
    if (waypoints.length > 0) {
      const bounds = L.latLngBounds(
        waypoints.map(wp => [wp.latitude, wp.longitude])
      );
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 12 });
    }
  }, [waypoints, map]);
  
  return null;
};

/**
 * MapResizeWatcher - Fixes grey tiles when sidebar hover-expands/collapses
 */
const MapResizeWatcher = () => {
  const map = useMap();
  
  useEffect(() => {
    if (!map) return;
    
    const container = map.getContainer();
    if (!container) return;
    
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    
    resizeObserver.observe(container);
    
    return () => resizeObserver.disconnect();
  }, [map]);
  
  return null;
};

/**
 * Map Click Handler - drops numbered waypoints
 */
const MapClickHandler = ({ onAddWaypoint }) => {
  useMapEvents({
    click: (e) => {
      onAddWaypoint({ latitude: e.latlng.lat, longitude: e.latlng.lng });
    },
  });
  return null;
};

/**
 * Live Mission Command Center
 * Complete rebuild - Zero glassmorphism, 100% tactical C4ISR interface
 */
export const MissionPlanner = () => {
  const location = useLocation();
  
  // Mission Parameters
  const [missionName, setMissionName] = useState('Operation Bay Guardian');
  const [missionType, setMissionType] = useState('Reconnaissance');
  const [threatLevel, setThreatLevel] = useState('medium');
  const [assetType, setAssetType] = useState('uav');
  const [droneCount, setDroneCount] = useState(2);
  const [auvCount, setAuvCount] = useState(1);
  
  // Waypoints & Route Data
  const [waypoints, setWaypoints] = useState([]);
  const [weather, setWeather] = useState(null);
  const [routeAnalysis, setRouteAnalysis] = useState(null);
  
  // LangGraph Execution
  const [graphNodes, setGraphNodes] = useState([]);
  const [graphEdges, setGraphEdges] = useState([]);
  const [nodeStates, setNodeStates] = useState({});
  const [executionTrace, setExecutionTrace] = useState([]);
  const [sopCitations, setSopCitations] = useState([]);
  const [mlReport, setMlReport] = useState(null);
  const [finalBrief, setFinalBrief] = useState(null);
  
  // Mission Control
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamCleanup, setStreamCleanup] = useState(null);
  const [threadId, setThreadId] = useState(null);
  
  // HITL Approval Modal
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalPayload, setApprovalPayload] = useState(null);
  
  // Load graph structure on mount
  useEffect(() => {
    const loadGraph = async () => {
      try {
        const data = await getGraphStructure();
        
        // Check if data has expected structure
        if (!data || !data.nodes || !data.edges) {
          console.error('Invalid graph structure response:', data);
          return;
        }
        
        // Convert to ReactFlow format with tactical type
        const nodes = data.nodes.map((node, idx) => ({
          id: node.id,
          type: 'tactical',
          data: { 
            id: node.id,
            label: node.label || node.id,
            status: 'IDLE',
            elapsedMs: 0
          },
          position: { 
            x: (idx % 3) * 250, 
            y: Math.floor(idx / 3) * 120 
          },
        }));
        
        const edges = data.edges.map((edge, idx) => ({
          id: `e${idx}`,
          source: edge.source,
          target: edge.target,
          label: edge.label || '',
          animated: false,
          style: { stroke: '#3D6B5D', strokeWidth: 2 },
          type: 'smoothstep'
        }));
        
        setGraphNodes(nodes);
        setGraphEdges(edges);
        
        // Initialize all nodes as IDLE
        const initialStates = {};
        nodes.forEach(n => {
          initialStates[n.id] = 'IDLE';
        });
        setNodeStates(initialStates);
        
      } catch (err) {
        console.error('Failed to load graph structure:', err);
        // Don't crash - just log and continue with empty graph
        setGraphNodes([]);
        setGraphEdges([]);
      }
    };
    
    loadGraph();
  }, []);
  
  // Load preset from CommandPalette navigation
  useEffect(() => {
    if (location.state?.preset) {
      const presetKey = location.state.preset;
      if (SCENARIOS[presetKey]) {
        console.log('[MissionPlanner] Loading preset:', presetKey);
        loadScenario(presetKey);
        // Clear state to prevent reload on future navigations
        window.history.replaceState({}, document.title);
      }
    }
  }, [location.state]);
  
  // Auto-fetch weather & route analysis when waypoints change
  useEffect(() => {
    if (waypoints.length === 0) {
      setWeather(null);
      setRouteAnalysis(null);
      return;
    }
    
    // Debounce: only fetch when first waypoint coordinate actually changes
    const firstWpKey = waypoints.length > 0 
      ? `${waypoints[0].latitude.toFixed(4)},${waypoints[0].longitude.toFixed(4)}`
      : '';
    
    const fetchData = async () => {
      try {
        // Fetch weather for first waypoint only if it changed
        if (firstWpKey && (!weather || weather._wpKey !== firstWpKey)) {
          const weatherData = await getLiveMarineWeather(
            waypoints[0].latitude,
            waypoints[0].longitude
          );
          if (weatherData) {
            weatherData._wpKey = firstWpKey;  // Track which waypoint this is for
            setWeather(weatherData);
          }
        }
        
        // Check route if we have at least 2 waypoints
        if (waypoints.length >= 2) {
          const routeData = await checkRoute(waypoints, assetType, 100);
          setRouteAnalysis(routeData || null);
        } else {
          setRouteAnalysis(null);
        }
      } catch (err) {
        console.error('Failed to fetch telemetry:', err);
      }
    };
    
    // Debounce by 500ms
    const timer = setTimeout(fetchData, 500);
    return () => clearTimeout(timer);
  }, [waypoints, assetType]);
  
  // Waypoint Management
  const addWaypoint = (wp) => {
    setWaypoints([...waypoints, wp]);
  };
  
  const clearWaypoints = () => {
    setWaypoints([]);
  };
  
  const loadScenario = (scenario) => {
    setWaypoints(SCENARIOS[scenario].waypoints);
  };
  
  // Mission Launch
  const launchMission = async () => {
    if (waypoints.length < 2) {
      alert('Please add at least 2 waypoints');
      return;
    }
    
    setIsStreaming(true);
    setExecutionTrace([]);
    setSopCitations([]);
    setMlReport(null);
    setFinalBrief(null);
    setShowApprovalModal(false);
    
    // Reset node states
    const resetStates = {};
    graphNodes.forEach(n => {
      resetStates[n.id] = 'IDLE';
    });
    setNodeStates(resetStates);
    
    const payload = {
      mission_name: missionName,
      mission_type: missionType,
      threat_level: threatLevel,
      duration_hours: 12,
      waypoints: waypoints,
      requested_assets: {
        drone: droneCount,
        auv: auvCount
      }
    };
    
    try {
      const cleanup = await streamMission(
        payload,
        (event) => {
          console.log('[Mission] SSE Event:', event);
          
          // Handle different event types
          if (event.type === 'start') {
            setThreadId(event.thread_id);
            setExecutionTrace(prev => [...prev, `[START] Mission ${event.mission_name} initiated (Thread: ${event.thread_id})`]);
          }
          
          else if (event.type === 'node_update') {
            const nodeName = event.node;
            const nodeStatus = event.status || 'completed';
            
            // Map to TacticalGraphNode status
            let uiStatus = 'DONE';
            if (nodeStatus === 'running' || nodeStatus === 'in_progress') {
              uiStatus = 'RUNNING';
            } else if (nodeStatus === 'completed' || nodeStatus === 'done') {
              uiStatus = 'DONE';
            }
            
            // Update node state
            setNodeStates(prev => ({
              ...prev,
              [nodeName]: uiStatus
            }));
            
            // Predict next node and mark it as RUNNING (for live progress during 3-5s Gemini calls)
            // Simple heuristic: if a node completes, mark its first successor as RUNNING
            const nodeIndex = graphNodes.findIndex(n => n.id === nodeName);
            if (nodeIndex !== -1 && nodeIndex < graphNodes.length - 1) {
              const nextNode = graphNodes[nodeIndex + 1];
              if (nextNode && nextNode.id !== 'commander_approval') {
                setNodeStates(prev => ({
                  ...prev,
                  [nextNode.id]: 'RUNNING'
                }));
              }
            }
            
            // Update execution trace
            if (event.trace && Array.isArray(event.trace)) {
              setExecutionTrace(prev => [...prev, ...event.trace]);
            }
            
            // Update state tabs
            if (event.state) {
              // SOP Citations
              if (event.state.rag_citations) {
                setSopCitations(event.state.rag_citations);
              }
              
              // ML Fleet Check
              if (event.state.maintenance_report) {
                setMlReport(event.state.maintenance_report);
              }
              
              // Final Brief
              if (event.state.supervisor_brief) {
                setFinalBrief(event.state.supervisor_brief);
              }
            }
          }
          
          else if (event.type === 'interrupt_required') {
            // HITL Approval Required
            setThreadId(event.thread_id);
            setApprovalPayload(event.payload);
            
            // Highlight commander_approval node
            setNodeStates(prev => ({
              ...prev,
              [event.node || 'commander_approval']: 'AUTH_HOLD'
            }));
            
            // Stop streaming flag and show modal
            setIsStreaming(false);
            setShowApprovalModal(true);
            
            setExecutionTrace(prev => [...prev, `[INTERRUPT] Mission paused for Commander approval`]);
          }
          
          else if (event.type === 'complete') {
            // Mission completed
            if (event.final_brief) {
              setFinalBrief(event.final_brief);
            }
            if (event.mission_id) {
              setExecutionTrace(prev => [...prev, `[COMPLETE] Mission saved with ID=${event.mission_id}`]);
            }
            setIsStreaming(false);
          }
          
          else if (event.type === 'error') {
            // Error occurred
            setExecutionTrace(prev => [...prev, `[ERROR] ${event.message}`]);
            setIsStreaming(false);
            alert(`Mission error: ${event.message}`);
          }
        },
        () => {
          // onDone callback - ALWAYS called in finally block
          console.log('[Mission] Stream completed or aborted');
          setIsStreaming(false);
        }
      );
      
      setStreamCleanup(() => cleanup);
      
    } catch (err) {
      console.error('Mission launch failed:', err);
      setIsStreaming(false);
      alert('Mission launch failed: ' + err.message);
    }
  };
  
  // Commander Approval Actions
  const handleApprove = async (commanderNote) => {
    if (!threadId) return;
    
    try {
      setShowApprovalModal(false);
      setIsStreaming(true); // Resume streaming state
      
      const result = await resumeMission(threadId, 'approve', commanderNote);
      
      // Resume successful - populate final brief and mark complete
      if (result.supervisor_brief) {
        setFinalBrief(result.supervisor_brief);
        setExecutionTrace(prev => [...prev, `[APPROVED] Commander authorized mission continuation`, ...result.execution_trace]);
        
        // Mark commander_approval, resource_optimizer, and final_brief nodes as DONE
        setNodeStates(prev => ({
          ...prev,
          'commander_approval': 'DONE',
          'resource_optimizer': 'DONE',
          'final_brief': 'DONE'
        }));
      }
      
      setIsStreaming(false);
      
    } catch (err) {
      console.error('Failed to resume mission:', err);
      setIsStreaming(false);
      alert('Failed to resume mission: ' + err.message);
    }
  };
  
  const handleAbort = async (commanderNote) => {
    if (!threadId) return;
    
    try {
      setShowApprovalModal(false);
      await resumeMission(threadId, 'abort', commanderNote);
      
      setExecutionTrace(prev => [...prev, `[ABORTED] Commander aborted mission: ${commanderNote}`]);
      
      // Mark commander_approval node as ERROR (aborted state)
      setNodeStates(prev => ({
        ...prev,
        'commander_approval': 'ERROR'
      }));
      
      setIsStreaming(false);
      
      if (streamCleanup) {
        streamCleanup();
      }
    } catch (err) {
      console.error('Failed to abort mission:', err);
      setIsStreaming(false);
      alert('Failed to abort mission: ' + err.message);
    }
  };
  
  // Apply dynamic node styling and edge animation
  const styledNodes = graphNodes.map(node => ({
    ...node,
    data: {
      ...node.data,
      status: nodeStates[node.id] || 'IDLE'
    }
  }));
  
  const styledEdges = graphEdges.map(edge => {
    const sourceState = nodeStates[edge.source];
    const targetState = nodeStates[edge.target];
    const isActive = sourceState === 'RUNNING' || targetState === 'RUNNING';
    
    return {
      ...edge,
      animated: isActive,
      style: {
        stroke: isActive ? '#2DD4BF' : '#3D6B5D',
        strokeWidth: isActive ? 3 : 2
      }
    };
  });
  
  // Sheet state for LangGraph panel
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  
  return (
    <>
      {/* DESKTOP LAYOUT (lg+): Relative container with absolute HUDs */}
      <div className="hidden lg:block relative w-full h-[calc(100vh-3rem)] overflow-hidden">
        <TacticalDotGrid />
        
        {/* Full-Width Leaflet Map */}
        <div className="absolute inset-0 z-0">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            style={{ height: '100%', width: '100%' }}
            className="z-0"
          >
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
              className="tactical-map-tiles"
            />
            
            <MapClickHandler onAddWaypoint={addWaypoint} />
            <MapAutoFit waypoints={waypoints} />
            <MapResizeWatcher />
            
            {waypoints.map((wp, idx) => {
              const isWaypoint1 = idx === 0;
              const isViolated = routeAnalysis?.reserve_rule_violated;
              const pingColor = isViolated ? '#EF4444' : '#2DD4BF';
              const markerBg = isViolated ? '#EF4444' : '#2DD4BF';
              
              const icon = L.divIcon({
                className: 'custom-waypoint-marker',
                html: `<div style="
                  position: relative;
                  width: 32px; 
                  height: 32px; 
                  background: ${markerBg}; 
                  border: 2px solid #0E1513; 
                  border-radius: 50%; 
                  display: flex; 
                  align-items: center; 
                  justify-content: center; 
                  color: #0E1513; 
                  font-weight: 700; 
                  font-size: 14px;
                  font-family: 'Geist Mono', monospace;
                  box-shadow: 0 0 8px rgba(45, 212, 191, 0.6);
                ">
                  ${isWaypoint1 ? `<span class="waypoint-radar-ping" style="
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    border-radius: 50%;
                    background: ${pingColor};
                  "></span>` : ''}
                  <span style="position: relative; z-index: 1;">${idx + 1}</span>
                </div>`,
                iconSize: [32, 32],
                iconAnchor: [16, 16]
              });
              
              return (
                <Marker 
                  key={idx} 
                  position={[wp.latitude, wp.longitude]}
                  icon={icon}
                  title={`WP ${idx + 1}`}
                />
              );
            })}
            
            {waypoints.length >= 2 && (
              <Polyline
                positions={waypoints.map(wp => [wp.latitude, wp.longitude])}
                pathOptions={{
                  color: '#2DD4BF',
                  weight: 3,
                  opacity: 0.8,
                  dashArray: '10, 5'
                }}
              />
            )}
            
            {waypoints.length > 0 && (
              <Circle
                center={[waypoints[0].latitude, waypoints[0].longitude]}
                radius={ASSET_SAFE_RADIUS[assetType] || ASSET_SAFE_RADIUS.uav}
                pathOptions={{
                  color: routeAnalysis?.reserve_rule_violated ? '#EF4444' : '#2DD4BF',
                  weight: 2,
                  opacity: 0.6,
                  dashArray: '5, 5',
                  fillOpacity: 0.1
                }}
              />
            )}
          </MapContainer>
        </div>
        
        {/* Floating Top-Left Mission Control HUD */}
        <div className="absolute top-4 left-4 w-80 z-[400]">
          <Card className="shadow-xl">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <MapIcon className="w-5 h-5 text-tactical-sonar-teal" />
                <CardTitle className="text-base">Mission Control</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Button 
                  size="sm" 
                  variant="secondary"
                  onClick={() => loadScenario('coastal')}
                  disabled={isStreaming}
                  className="flex-1 text-xs"
                >
                  Coastal
                </Button>
                <Button 
                  size="sm" 
                  variant="secondary"
                  onClick={() => loadScenario('deepSea')}
                  disabled={isStreaming}
                  className="flex-1 text-xs"
                >
                  Deep Sea
                </Button>
                <Button 
                  size="sm" 
                  variant="ghost"
                  onClick={clearWaypoints}
                  disabled={isStreaming}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
              
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-text-muted block mb-1">Mission Type</label>
                  <Select 
                    value={missionType} 
                    onChange={(e) => setMissionType(e.target.value)}
                    disabled={isStreaming}
                    className="text-sm"
                  >
                    <option value="Reconnaissance">Reconnaissance</option>
                    <option value="Surveillance">Surveillance</option>
                    <option value="Patrol">Patrol</option>
                    <option value="Search & Rescue">Search & Rescue</option>
                  </Select>
                </div>
                
                <div>
                  <label className="text-xs text-text-muted block mb-1">Threat Level</label>
                  <Select 
                    value={threatLevel} 
                    onChange={(e) => setThreatLevel(e.target.value)}
                    disabled={isStreaming}
                    className="text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </Select>
                </div>
                
                <div>
                  <label className="text-xs text-text-muted block mb-1">UAV/Drones</label>
                  <Input 
                    type="number" 
                    value={droneCount} 
                    onChange={(e) => setDroneCount(parseInt(e.target.value))}
                    min={0}
                    max={10}
                    disabled={isStreaming}
                    className="text-sm"
                  />
                </div>
                
                <div>
                  <label className="text-xs text-text-muted block mb-1">AUVs</label>
                  <Input 
                    type="number" 
                    value={auvCount} 
                    onChange={(e) => setAuvCount(parseInt(e.target.value))}
                    min={0}
                    max={5}
                    disabled={isStreaming}
                    className="text-sm"
                  />
                </div>
              </div>
              
              <Button 
                variant="primary" 
                className="w-full"
                onClick={launchMission}
                disabled={isStreaming || waypoints.length < 2}
              >
                <Zap className="w-4 h-4" />
                {isStreaming ? 'Mission In Progress...' : 'Launch Mission'}
              </Button>
            </CardContent>
          </Card>
        </div>
        
        {/* Floating Bottom-Left Telemetry HUD Strip */}
        {(weather || routeAnalysis) && (
          <div className="absolute bottom-4 left-4 right-4 max-w-3xl z-[400]">
            <Card className="shadow-xl">
              <CardContent className="py-3">
                <div className="grid grid-cols-4 gap-4">
                  {weather && (
                    <>
                      <div className="flex items-center gap-2">
                        <Waves className="w-4 h-4 text-text-secondary" />
                        <div>
                          <p className="text-xs text-text-muted">Wave Height</p>
                          <p className="text-sm font-mono text-text-primary">{weather.wave_height_m}m</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <Wind className="w-4 h-4 text-text-secondary" />
                        <div>
                          <p className="text-xs text-text-muted">Wind Speed</p>
                          <p className="text-sm font-mono text-text-primary">{weather.wind_speed_knots}kt</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <Navigation className="w-4 h-4 text-text-secondary" />
                        <div>
                          <p className="text-xs text-text-muted">Sea State</p>
                          <p className="text-sm font-mono text-text-primary">DS-{weather.douglas_sea_state}</p>
                        </div>
                      </div>
                    </>
                  )}
                  
                  {routeAnalysis && (
                    <div className="flex items-center gap-2">
                      <Battery className="w-4 h-4 text-text-secondary" />
                      <div>
                        <p className="text-xs text-text-muted">Battery Reserve</p>
                        <p className={`text-sm font-mono font-semibold ${
                          routeAnalysis.reserve_rule_violated 
                            ? 'text-status-critical' 
                            : 'text-status-nominal'
                        }`}>
                          {routeAnalysis.battery_reserve_pct}%
                          {routeAnalysis.reserve_rule_violated && (
                            <AlertTriangle className="w-3 h-3 inline ml-1" />
                          )}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                
                {routeAnalysis && (
                  <div className="mt-3 pt-3 border-t border-tactical-border">
                    <p className="text-xs text-text-muted">
                      Total Distance: <span className="text-text-primary font-mono">{routeAnalysis.total_distance_nm} NM</span>
                      {routeAnalysis.reserve_rule_violated && (
                        <Badge variant="critical" className="ml-2">RESERVE VIOLATION</Badge>
                      )}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
        
        {/* Floating Top-Right LangGraph Status Pill */}
        <div className="absolute top-4 right-4 z-[400]">
          <Button
            variant={isStreaming ? "primary" : "secondary"}
            onClick={() => setIsSheetOpen(true)}
            className="shadow-xl"
          >
            <div className="flex items-center gap-2">
              {isStreaming && (
                <div className="w-2 h-2 bg-tactical-sonar-teal rounded-full animate-pulse" />
              )}
              <span className="font-mono text-sm">LangGraph</span>
            </div>
          </Button>
        </div>
        
        {/* Right-Side LangGraph Sheet (Desktop) */}
        {isSheetOpen && (
          <>
            {/* Backdrop */}
            <div 
              className="absolute inset-0 bg-black/40 z-[999]"
              onClick={() => setIsSheetOpen(false)}
            />
            
            {/* Sheet Panel */}
            <div className="absolute top-0 right-0 bottom-0 w-[540px] bg-tactical-surface border-l border-tactical-border shadow-2xl z-[1000] overflow-hidden flex flex-col">
              <div className="p-4 border-b border-tactical-border flex items-center justify-between">
                <h2 className="text-lg font-semibold text-text-primary">Live LangGraph Execution</h2>
                <Button variant="ghost" size="sm" onClick={() => setIsSheetOpen(false)}>
                  ✕
                </Button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* ReactFlow Graph */}
                <Card>
                  <CardContent className="p-0">
                    <div style={{ height: '400px' }}>
                      <ReactFlow
                        nodes={styledNodes}
                        edges={styledEdges}
                        nodeTypes={nodeTypes}
                        fitView
                        className="bg-tactical-surface"
                      >
                        <Background color="#223830" gap={16} />
                        <Controls />
                      </ReactFlow>
                    </div>
                  </CardContent>
                </Card>
                
                {/* Tabbed Telemetry Output */}
                <Card className="flex flex-col">
                  <Tabs defaultValue="trace" className="flex-1 flex flex-col">
                    <TabsList className="px-4">
                      <TabsTrigger value="trace">Trace</TabsTrigger>
                      <TabsTrigger value="sops">SOPs</TabsTrigger>
                      <TabsTrigger value="ml">ML</TabsTrigger>
                      <TabsTrigger value="brief">Brief</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="trace" className="px-4 py-2">
                      <Terminal
                        status={isStreaming ? 'streaming' : 'idle'}
                        title="LANGGRAPH SSE TELEMETRY"
                        sequence={false}
                        maxHeight={256}
                      >
                        {executionTrace.length === 0 ? (
                          <TypingAnimation
                            text="AWAITING MISSION LAUNCH... SYSTEM STANDING BY"
                            duration={22}
                            className="text-text-muted"
                          />
                        ) : (
                          executionTrace.map((line, idx) => (
                            <AnimatedSpan key={idx} duration={150} delay={idx * 20}>
                              <div className={`
                                ${line.includes('[START]') ? 'text-tactical-sonar-teal' : ''}
                                ${line.includes('[NODE]') ? 'text-blue-400' : ''}
                                ${line.includes('[REPLAN]') ? 'text-yellow-400' : ''}
                                ${line.includes('[AUTH HOLD]') || line.includes('[INTERRUPT]') ? 'text-orange-400' : ''}
                                ${line.includes('[COMPLETE]') || line.includes('[APPROVED]') ? 'text-green-400' : ''}
                                ${line.includes('[ERROR]') || line.includes('[ABORTED]') ? 'text-red-400' : ''}
                                ${!line.match(/\[(START|NODE|REPLAN|AUTH HOLD|INTERRUPT|COMPLETE|APPROVED|ERROR|ABORTED)\]/) ? 'text-text-secondary' : ''}
                              `}>
                                {line}
                              </div>
                            </AnimatedSpan>
                          ))
                        )}
                      </Terminal>
                    </TabsContent>
                    
                    <TabsContent value="sops" className="max-h-64 overflow-y-auto px-4">
                      {sopCitations.length === 0 ? (
                        <p className="text-text-muted text-sm">No doctrine citations yet...</p>
                      ) : (
                        <div className="space-y-3">
                          {sopCitations.map((cit, idx) => (
                            <div key={idx} className="p-3 border border-tactical-border rounded bg-tactical-structure">
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge variant="neutral" className="font-mono text-xs">
                                    {cit.source || cit.document_name}
                                  </Badge>
                                  {cit.section && (
                                    <Badge variant="neutral" className="font-mono text-xs">
                                      § {cit.section}
                                    </Badge>
                                  )}
                                </div>
                                {/* Visual RRF relevance meter bar */}
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-2 bg-[#0E1513] rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-tactical-sonar-teal rounded-full"
                                      style={{ width: `${Math.min((cit.score || 0) * 100, 100)}%` }}
                                    />
                                  </div>
                                  <span className="text-xs text-tactical-sonar-teal font-mono font-semibold whitespace-nowrap">
                                    {cit.score?.toFixed(3) || 'N/A'}
                                  </span>
                                </div>
                              </div>
                              <p className="text-sm text-text-primary leading-relaxed">
                                {(cit.text || cit.content || '')
                                  .replace(/^#{1,3}\s+/gm, '')
                                  .replace(/\*\*/g, '')
                                  .trim()}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </TabsContent>
                    
                    <TabsContent value="ml" className="max-h-64 overflow-y-auto px-4">
                      {!mlReport ? (
                        <p className="text-text-muted text-sm">No ML report yet...</p>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-sm text-text-primary">
                            Total Assets: <span className="font-mono">{mlReport.total_assets}</span>
                          </p>
                          <p className="text-sm text-text-primary">
                            Healthy: <span className="font-mono text-status-nominal">{mlReport.healthy_assets}</span>
                          </p>
                          <p className="text-sm text-text-primary">
                            Critical: <span className="font-mono text-status-critical">{mlReport.critical_assets}</span>
                          </p>
                        </div>
                      )}
                    </TabsContent>
                    
                    <TabsContent value="brief" className="max-h-64 overflow-y-auto px-4">
                      {!finalBrief ? (
                        <p className="text-text-muted text-sm">Awaiting final brief...</p>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <h4 className="text-sm font-semibold text-tactical-sonar-teal mb-1">Mission Header</h4>
                            <p className="text-sm text-text-primary">{finalBrief.mission_header?.mission_name}</p>
                            <p className="text-xs text-text-muted">{finalBrief.mission_header?.mission_type}</p>
                          </div>
                          
                          {finalBrief.mission_plan && (
                            <div>
                              <h4 className="text-sm font-semibold text-tactical-sonar-teal mb-1">Objective</h4>
                              <p className="text-sm text-text-primary">{finalBrief.mission_plan.objective}</p>
                            </div>
                          )}
                          
                          {finalBrief.risk_assessment && (
                            <div>
                              <h4 className="text-sm font-semibold text-tactical-sonar-teal mb-1">Risk Assessment</h4>
                              <Badge variant={
                                finalBrief.risk_assessment.risk_level === 'CRITICAL' ? 'critical' :
                                finalBrief.risk_assessment.risk_level === 'HIGH' ? 'caution' : 'nominal'
                              }>
                                {finalBrief.risk_assessment.risk_level} (Score: {finalBrief.risk_assessment.risk_score})
                              </Badge>
                            </div>
                          )}
                        </div>
                      )}
                    </TabsContent>
                  </Tabs>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
      
      {/* MOBILE LAYOUT (< lg): Stacked flow */}
      <div className="lg:hidden flex flex-col relative">
        <TacticalDotGrid />
        
        {/* Interactive Map at Top */}
        <div className="h-[45vh] min-h-[300px] relative z-0">
          <MapContainer
            center={DEFAULT_CENTER}
            zoom={DEFAULT_ZOOM}
            style={{ height: '100%', width: '100%' }}
            className="z-0"
          >
            <TileLayer
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'
              className="tactical-map-tiles"
            />
            
            <MapClickHandler onAddWaypoint={addWaypoint} />
            <MapAutoFit waypoints={waypoints} />
            <MapResizeWatcher />
            
            {waypoints.map((wp, idx) => {
              const isWaypoint1 = idx === 0;
              const isViolated = routeAnalysis?.reserve_rule_violated;
              const pingColor = isViolated ? '#EF4444' : '#2DD4BF';
              const markerBg = isViolated ? '#EF4444' : '#2DD4BF';
              
              const icon = L.divIcon({
                className: 'custom-waypoint-marker',
                html: `<div style="
                  position: relative;
                  width: 32px; 
                  height: 32px; 
                  background: ${markerBg}; 
                  border: 2px solid #0E1513; 
                  border-radius: 50%; 
                  display: flex; 
                  align-items: center; 
                  justify-content: center; 
                  color: #0E1513; 
                  font-weight: 700; 
                  font-size: 14px;
                  font-family: 'Geist Mono', monospace;
                  box-shadow: 0 0 8px rgba(45, 212, 191, 0.6);
                ">
                  ${isWaypoint1 ? `<span class="waypoint-radar-ping" style="
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    border-radius: 50%;
                    background: ${pingColor};
                  "></span>` : ''}
                  <span style="position: relative; z-index: 1;">${idx + 1}</span>
                </div>`,
                iconSize: [32, 32],
                iconAnchor: [16, 16]
              });
              
              return (
                <Marker 
                  key={idx} 
                  position={[wp.latitude, wp.longitude]}
                  icon={icon}
                  title={`WP ${idx + 1}`}
                />
              );
            })}
            
            {waypoints.length >= 2 && (
              <Polyline
                positions={waypoints.map(wp => [wp.latitude, wp.longitude])}
                pathOptions={{
                  color: '#2DD4BF',
                  weight: 3,
                  opacity: 0.8,
                  dashArray: '10, 5'
                }}
              />
            )}
            
            {waypoints.length > 0 && (
              <Circle
                center={[waypoints[0].latitude, waypoints[0].longitude]}
                radius={ASSET_SAFE_RADIUS[assetType] || ASSET_SAFE_RADIUS.uav}
                pathOptions={{
                  color: routeAnalysis?.reserve_rule_violated ? '#EF4444' : '#2DD4BF',
                  weight: 2,
                  opacity: 0.6,
                  dashArray: '5, 5',
                  fillOpacity: 0.1
                }}
              />
            )}
          </MapContainer>
        </div>
        
        {/* Content Below Map */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 relative z-10">
          {/* Compact Telemetry HUD Strip */}
          {(weather || routeAnalysis) && (
            <Card>
              <CardContent className="py-3">
                <div className="grid grid-cols-2 gap-3">
                  {weather && (
                    <>
                      <div className="flex items-center gap-2">
                        <Waves className="w-4 h-4 text-text-secondary" />
                        <div>
                          <p className="text-xs text-text-muted">Wave Height</p>
                          <p className="text-sm font-mono text-text-primary">{weather.wave_height_m}m</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <Wind className="w-4 h-4 text-text-secondary" />
                        <div>
                          <p className="text-xs text-text-muted">Wind Speed</p>
                          <p className="text-sm font-mono text-text-primary">{weather.wind_speed_knots}kt</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <Navigation className="w-4 h-4 text-text-secondary" />
                        <div>
                          <p className="text-xs text-text-muted">Sea State</p>
                          <p className="text-sm font-mono text-text-primary">DS-{weather.douglas_sea_state}</p>
                        </div>
                      </div>
                    </>
                  )}
                  
                  {routeAnalysis && (
                    <div className="flex items-center gap-2">
                      <Battery className="w-4 h-4 text-text-secondary" />
                      <div>
                        <p className="text-xs text-text-muted">Battery</p>
                        <p className={`text-sm font-mono font-semibold ${
                          routeAnalysis.reserve_rule_violated 
                            ? 'text-status-critical' 
                            : 'text-status-nominal'
                        }`}>
                          {routeAnalysis.battery_reserve_pct}%
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                
                {routeAnalysis && (
                  <div className="mt-3 pt-3 border-t border-tactical-border">
                    <p className="text-xs text-text-muted">
                      Total Distance: <span className="text-text-primary font-mono">{routeAnalysis.total_distance_nm} NM</span>
                      {routeAnalysis.reserve_rule_violated && (
                        <Badge variant="critical" className="ml-2">RESERVE VIOLATION</Badge>
                      )}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
          
          {/* Mission Control Card */}
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <MapIcon className="w-5 h-5 text-tactical-sonar-teal" />
                  <CardTitle>Mission Control</CardTitle>
                </div>
              </div>
            </CardHeader>
            
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Button 
                  size="sm" 
                  variant="secondary"
                  onClick={() => loadScenario('coastal')}
                  disabled={isStreaming}
                  className="flex-1"
                >
                  Coastal
                </Button>
                <Button 
                  size="sm" 
                  variant="secondary"
                  onClick={() => loadScenario('deepSea')}
                  disabled={isStreaming}
                  className="flex-1"
                >
                  Deep Sea
                </Button>
                <Button 
                  size="sm" 
                  variant="ghost"
                  onClick={clearWaypoints}
                  disabled={isStreaming}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs text-text-muted block mb-1">Mission Type</label>
                  <Select 
                    value={missionType} 
                    onChange={(e) => setMissionType(e.target.value)}
                    disabled={isStreaming}
                  >
                    <option value="Reconnaissance">Reconnaissance</option>
                    <option value="Surveillance">Surveillance</option>
                    <option value="Patrol">Patrol</option>
                    <option value="Search & Rescue">Search & Rescue</option>
                  </Select>
                </div>
                
                <div>
                  <label className="text-xs text-text-muted block mb-1">Threat Level</label>
                  <Select 
                    value={threatLevel} 
                    onChange={(e) => setThreatLevel(e.target.value)}
                    disabled={isStreaming}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </Select>
                </div>
                
                <div>
                  <label className="text-xs text-text-muted block mb-1">UAV/Drones</label>
                  <Input 
                    type="number" 
                    value={droneCount} 
                    onChange={(e) => setDroneCount(parseInt(e.target.value))}
                    min={0}
                    max={10}
                    disabled={isStreaming}
                  />
                </div>
                
                <div>
                  <label className="text-xs text-text-muted block mb-1">AUVs</label>
                  <Input 
                    type="number" 
                    value={auvCount} 
                    onChange={(e) => setAuvCount(parseInt(e.target.value))}
                    min={0}
                    max={5}
                    disabled={isStreaming}
                  />
                </div>
              </div>
              
              <Button 
                variant="primary" 
                className="w-full"
                onClick={launchMission}
                disabled={isStreaming || waypoints.length < 2}
              >
                <Zap className="w-4 h-4" />
                {isStreaming ? 'Mission In Progress...' : 'Launch Mission'}
              </Button>
            </CardContent>
          </Card>
          
          {/* Sticky "View LangGraph" Button (Mobile) */}
          <div className="sticky bottom-4 z-[400]">
            <Button
              variant={isStreaming ? "primary" : "secondary"}
              onClick={() => setIsSheetOpen(true)}
              className="w-full shadow-xl"
            >
              <div className="flex items-center gap-2">
                {isStreaming && (
                  <div className="w-2 h-2 bg-tactical-sonar-teal rounded-full animate-pulse" />
                )}
                <span className="font-mono">View LangGraph Execution</span>
              </div>
            </Button>
          </div>
        </div>
        
        {/* Full-Width LangGraph Sheet (Mobile) */}
        {isSheetOpen && (
          <>
            {/* Backdrop */}
            <div 
              className="fixed inset-0 bg-black/60 z-[999]"
              onClick={() => setIsSheetOpen(false)}
            />
            
            {/* Sheet Panel */}
            <div className="fixed inset-x-0 top-0 bottom-0 bg-tactical-surface z-[1000] overflow-hidden flex flex-col">
              <div className="p-4 border-b border-tactical-border flex items-center justify-between">
                <h2 className="text-lg font-semibold text-text-primary">LangGraph Execution</h2>
                <Button variant="ghost" size="sm" onClick={() => setIsSheetOpen(false)}>
                  ✕
                </Button>
              </div>
              
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {/* ReactFlow Graph */}
                <Card>
                  <CardContent className="p-0">
                    <div style={{ height: '300px' }}>
                      <ReactFlow
                        nodes={styledNodes}
                        edges={styledEdges}
                        nodeTypes={nodeTypes}
                        fitView
                        className="bg-tactical-surface"
                      >
                        <Background color="#223830" gap={16} />
                        <Controls />
                      </ReactFlow>
                    </div>
                  </CardContent>
                </Card>
                
                {/* Tabbed Telemetry Output */}
                <Card className="flex flex-col">
                  <Tabs defaultValue="trace" className="flex-1 flex flex-col">
                    <TabsList className="px-4">
                      <TabsTrigger value="trace">Trace</TabsTrigger>
                      <TabsTrigger value="sops">SOPs</TabsTrigger>
                      <TabsTrigger value="ml">ML</TabsTrigger>
                      <TabsTrigger value="brief">Brief</TabsTrigger>
                    </TabsList>
                    
                    <TabsContent value="trace" className="px-4 py-2">
                      <Terminal
                        status={isStreaming ? 'streaming' : 'idle'}
                        title="LANGGRAPH SSE TELEMETRY"
                        sequence={false}
                        maxHeight={256}
                      >
                        {executionTrace.length === 0 ? (
                          <TypingAnimation
                            text="AWAITING MISSION LAUNCH... SYSTEM STANDING BY"
                            duration={22}
                            className="text-text-muted"
                          />
                        ) : (
                          executionTrace.map((line, idx) => (
                            <AnimatedSpan key={idx} duration={150} delay={idx * 20}>
                              <div className={`
                                ${line.includes('[START]') ? 'text-tactical-sonar-teal' : ''}
                                ${line.includes('[NODE]') ? 'text-blue-400' : ''}
                                ${line.includes('[REPLAN]') ? 'text-yellow-400' : ''}
                                ${line.includes('[AUTH HOLD]') || line.includes('[INTERRUPT]') ? 'text-orange-400' : ''}
                                ${line.includes('[COMPLETE]') || line.includes('[APPROVED]') ? 'text-green-400' : ''}
                                ${line.includes('[ERROR]') || line.includes('[ABORTED]') ? 'text-red-400' : ''}
                                ${!line.match(/\[(START|NODE|REPLAN|AUTH HOLD|INTERRUPT|COMPLETE|APPROVED|ERROR|ABORTED)\]/) ? 'text-text-secondary' : ''}
                              `}>
                                {line}
                              </div>
                            </AnimatedSpan>
                          ))
                        )}
                      </Terminal>
                    </TabsContent>
                    
                    <TabsContent value="sops" className="max-h-64 overflow-y-auto px-4">
                      {sopCitations.length === 0 ? (
                        <p className="text-text-muted text-sm">No doctrine citations yet...</p>
                      ) : (
                        <div className="space-y-3">
                          {sopCitations.map((cit, idx) => (
                            <div key={idx} className="p-3 border border-tactical-border rounded bg-tactical-structure">
                              <div className="flex items-center justify-between mb-2">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <Badge variant="neutral" className="font-mono text-xs">
                                    {cit.source || cit.document_name}
                                  </Badge>
                                  {cit.section && (
                                    <Badge variant="neutral" className="font-mono text-xs">
                                      § {cit.section}
                                    </Badge>
                                  )}
                                </div>
                                {/* Visual RRF relevance meter bar */}
                                <div className="flex items-center gap-2">
                                  <div className="w-16 h-2 bg-[#0E1513] rounded-full overflow-hidden">
                                    <div
                                      className="h-full bg-tactical-sonar-teal rounded-full"
                                      style={{ width: `${Math.min((cit.score || 0) * 100, 100)}%` }}
                                    />
                                  </div>
                                  <span className="text-xs text-tactical-sonar-teal font-mono font-semibold whitespace-nowrap">
                                    {cit.score?.toFixed(3) || 'N/A'}
                                  </span>
                                </div>
                              </div>
                              <p className="text-sm text-text-primary leading-relaxed">
                                {(cit.text || cit.content || '')
                                  .replace(/^#{1,3}\s+/gm, '')
                                  .replace(/\*\*/g, '')
                                  .trim()}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </TabsContent>
                    
                    <TabsContent value="ml" className="max-h-64 overflow-y-auto px-4">
                      {!mlReport ? (
                        <p className="text-text-muted text-sm">No ML report yet...</p>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-sm text-text-primary">
                            Total Assets: <span className="font-mono">{mlReport.total_assets}</span>
                          </p>
                          <p className="text-sm text-text-primary">
                            Healthy: <span className="font-mono text-status-nominal">{mlReport.healthy_assets}</span>
                          </p>
                          <p className="text-sm text-text-primary">
                            Critical: <span className="font-mono text-status-critical">{mlReport.critical_assets}</span>
                          </p>
                        </div>
                      )}
                    </TabsContent>
                    
                    <TabsContent value="brief" className="max-h-64 overflow-y-auto px-4">
                      {!finalBrief ? (
                        <p className="text-text-muted text-sm">Awaiting final brief...</p>
                      ) : (
                        <div className="space-y-3">
                          <div>
                            <h4 className="text-sm font-semibold text-tactical-sonar-teal mb-1">Mission Header</h4>
                            <p className="text-sm text-text-primary">{finalBrief.mission_header?.mission_name}</p>
                            <p className="text-xs text-text-muted">{finalBrief.mission_header?.mission_type}</p>
                          </div>
                          
                          {finalBrief.mission_plan && (
                            <div>
                              <h4 className="text-sm font-semibold text-tactical-sonar-teal mb-1">Objective</h4>
                              <p className="text-sm text-text-primary">{finalBrief.mission_plan.objective}</p>
                            </div>
                          )}
                          
                          {finalBrief.risk_assessment && (
                            <div>
                              <h4 className="text-sm font-semibold text-tactical-sonar-teal mb-1">Risk Assessment</h4>
                              <Badge variant={
                                finalBrief.risk_assessment.risk_level === 'CRITICAL' ? 'critical' :
                                finalBrief.risk_assessment.risk_level === 'HIGH' ? 'caution' : 'nominal'
                              }>
                                {finalBrief.risk_assessment.risk_level} (Score: {finalBrief.risk_assessment.risk_score})
                              </Badge>
                            </div>
                          )}
                        </div>
                      )}
                    </TabsContent>
                  </Tabs>
                </Card>
              </div>
            </div>
          </>
        )}
      </div>
      
      {/* Commander Approval Modal (HITL) - renders above everything */}
      <CommanderApprovalModal
        open={showApprovalModal}
        payload={approvalPayload}
        onApprove={handleApprove}
        onAbort={handleAbort}
      />
    </>
  );
};

export default MissionPlanner;
