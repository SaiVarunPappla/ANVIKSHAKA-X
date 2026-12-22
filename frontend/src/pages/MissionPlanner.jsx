import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, Circle, useMapEvents, useMap } from 'react-leaflet';
import { ReactFlow, Background, Controls } from '@xyflow/react';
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
  // Mission Parameters
  const [missionName, setMissionName] = useState('Operation Bay Guardian');
  const [missionType, setMissionType] = useState('reconnaissance');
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
      const cleanup = await streamMission(payload, (event) => {
        console.log('[SSE Event]:', event);
        
        // Update node state - map backend status to TacticalGraphNode status
        if (event.current_node) {
          let uiStatus = 'IDLE';
          const backendStatus = event.status || 'running';
          
          if (backendStatus === 'running' || backendStatus === 'in_progress') {
            uiStatus = 'RUNNING';
          } else if (backendStatus === 'completed' || backendStatus === 'done') {
            uiStatus = 'DONE';
          } else if (backendStatus === 'awaiting_approval' || backendStatus === 'interrupt') {
            uiStatus = 'AUTH_HOLD';
          } else if (backendStatus === 'replan') {
            uiStatus = 'REPLAN';
          } else if (backendStatus === 'error' || backendStatus === 'failed') {
            uiStatus = 'ERROR';
          }
          
          setNodeStates(prev => ({
            ...prev,
            [event.current_node]: uiStatus
          }));
        }
        
        // Handle execution trace
        if (event.execution_trace) {
          setExecutionTrace(event.execution_trace);
        }
        
        // Handle RAG citations
        if (event.rag_citations) {
          setSopCitations(event.rag_citations);
        }
        
        // Handle ML report
        if (event.maintenance_report) {
          setMlReport(event.maintenance_report);
        }
        
        // Handle HITL interrupt
        if (event.interrupt_required || event.status === 'awaiting_approval') {
          setApprovalPayload(event.interrupt_payload || event);
          setThreadId(event.thread_id);
          setShowApprovalModal(true);
        }
        
        // Handle final brief
        if (event.final_brief) {
          setFinalBrief(event.final_brief);
          setIsStreaming(false);
        }
        
        // Handle completion
        if (event.status === 'completed' || event.status === 'failed') {
          setIsStreaming(false);
        }
      });
      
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
      await resumeMission(threadId, 'approve', commanderNote);
      // Stream will continue automatically
    } catch (err) {
      console.error('Failed to resume mission:', err);
      alert('Failed to resume mission: ' + err.message);
    }
  };
  
  const handleAbort = async (commanderNote) => {
    if (!threadId) return;
    
    try {
      setShowApprovalModal(false);
      await resumeMission(threadId, 'abort', commanderNote);
      setIsStreaming(false);
      
      if (streamCleanup) {
        streamCleanup();
      }
    } catch (err) {
      console.error('Failed to abort mission:', err);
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
  
  return (
    <div className="flex-1 flex flex-col lg:flex-row gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      {/* LEFT PANEL - Interactive Ocean Map */}
      <div className="flex-1 flex flex-col gap-4 relative z-10">
        <Card className="flex-1 flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MapIcon className="w-5 h-5 text-tactical-sonar-teal" />
                <CardTitle>Tactical Waypoint Planner</CardTitle>
              </div>
              <div className="flex gap-2">
                <Button 
                  size="sm" 
                  variant="secondary"
                  onClick={() => loadScenario('coastal')}
                  disabled={isStreaming}
                  className="whitespace-nowrap"
                >
                  Coastal Patrol
                </Button>
                <Button 
                  size="sm" 
                  variant="secondary"
                  onClick={() => loadScenario('deepSea')}
                  disabled={isStreaming}
                  className="whitespace-nowrap"
                >
                  Deep Sea High-Risk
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
            </div>
          </CardHeader>
          
          <CardContent className="flex-1 p-0 relative">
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
              
              {waypoints.map((wp, idx) => {
                // Create numbered DivIcon for each waypoint
                const icon = L.divIcon({
                  className: 'custom-waypoint-marker',
                  html: `<div style="
                    width: 32px; 
                    height: 32px; 
                    background: #2DD4BF; 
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
                  ">${idx + 1}</div>`,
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
              
              {/* Safe Round-Trip Radius Ring around Waypoint 1 */}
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
          </CardContent>
        </Card>
        
        {/* Live Telemetry HUD Strip */}
        {(weather || routeAnalysis) && (
          <Card>
            <CardContent className="py-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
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
        )}
        
        {/* Mission Controls */}
        <Card>
          <CardContent className="py-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
              <div>
                <label className="text-xs text-text-muted block mb-1">Mission Type</label>
                <Select 
                  value={missionType} 
                  onChange={(e) => setMissionType(e.target.value)}
                  disabled={isStreaming}
                  className="w-full"
                >
                  <option value="reconnaissance">Reconnaissance</option>
                  <option value="surveillance">Surveillance</option>
                  <option value="patrol">Patrol</option>
                  <option value="search_rescue">Search & Rescue</option>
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
      </div>
      
      {/* RIGHT PANEL - LangGraph + Telemetry */}
      <div className="flex-1 flex flex-col gap-4 relative z-10">
        <Card className="flex-1 flex flex-col">
          <CardHeader>
            <CardTitle>Live LangGraph Execution</CardTitle>
          </CardHeader>
          
          <CardContent className="flex-1 p-0">
            <div style={{ height: '500px' }}>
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
        <Card className="flex-1 flex flex-col overflow-hidden">
          <CardContent className="flex-1 flex flex-col p-0 overflow-hidden">
            <Tabs defaultValue="trace" className="flex-1 flex flex-col">
              <TabsList className="px-4">
                <TabsTrigger value="trace">Execution Trace</TabsTrigger>
                <TabsTrigger value="sops">SOP Citations</TabsTrigger>
                <TabsTrigger value="ml">ML Fleet Check</TabsTrigger>
                <TabsTrigger value="brief">Command Brief</TabsTrigger>
              </TabsList>
              
              <TabsContent value="trace" className="flex-1 overflow-auto px-4">
                <div className="space-y-1 font-mono text-xs text-text-secondary">
                  {executionTrace.length === 0 ? (
                    <p className="text-text-muted">Awaiting mission launch...</p>
                  ) : (
                    executionTrace.map((line, idx) => (
                      <p key={idx} className="whitespace-pre-wrap">{line}</p>
                    ))
                  )}
                </div>
              </TabsContent>
              
              <TabsContent value="sops" className="flex-1 overflow-auto px-4">
                {sopCitations.length === 0 ? (
                  <p className="text-text-muted text-sm">No doctrine citations yet...</p>
                ) : (
                  <div className="space-y-3">
                    {sopCitations.map((cit, idx) => (
                      <div key={idx} className="border-l-2 border-tactical-sonar-teal pl-3">
                        <p className="text-xs text-text-muted font-mono">
                          {cit.source} § {cit.section} (score: {cit.score})
                        </p>
                        <p className="text-sm text-text-primary mt-1">{cit.text}</p>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
              
              <TabsContent value="ml" className="flex-1 overflow-auto px-4">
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
              
              <TabsContent value="brief" className="flex-1 overflow-auto px-4">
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
          </CardContent>
        </Card>
      </div>
      
      {/* Commander Approval Modal (HITL) */}
      <CommanderApprovalModal
        open={showApprovalModal}
        payload={approvalPayload}
        onApprove={handleApprove}
        onAbort={handleAbort}
      />
    </div>
  );
};
