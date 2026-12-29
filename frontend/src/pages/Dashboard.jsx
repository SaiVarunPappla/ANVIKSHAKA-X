import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import MagicCard from '../components/ui/MagicCard';
import BlurFade from '../components/ui/BlurFade';
import Sheet from '../components/ui/Sheet';
import NumberTicker from '../components/ui/NumberTicker';
import { 
  Activity, 
  Shield, 
  Battery, 
  Wrench, 
  TrendingUp, 
  ChevronRight,
  AlertTriangle,
  Search,
  Download,
  MessageSquare
} from 'lucide-react';
import api from '../lib/api';

/**
 * Tactical Dashboard - Zero glassmorphism, 100% real data from Neon
 */
export default function Dashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMission, setSelectedMission] = useState(null);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  
  useEffect(() => {
    api.get('/dashboard')
      .then(res => {
        setData(res.data);
        setLoading(false);
      })
      .catch(err => {
        console.error('Dashboard load failed:', err);
        setLoading(false);
      });
  }, []);
  
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Activity className="w-12 h-12 text-tactical-sonar-teal mx-auto mb-3 animate-pulse" strokeWidth={1.75} />
          <p className="text-text-muted font-mono">Loading tactical overview...</p>
        </div>
      </div>
    );
  }
  
  if (!data) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <AlertTriangle className="w-12 h-12 text-status-critical mx-auto mb-3" strokeWidth={1.75} />
          <p className="text-status-critical font-mono">Backend connection failed</p>
        </div>
      </div>
    );
  }
  
  // Prepare chart data for fleet health (real data from backend)
  const fleetHealthData = data.fleet_health_trend?.map(d => ({
    name: d.day || 'N/A',
    health: d.health || 0,
  })) || [];
  
  // Filter and search missions
  const filteredMissions = (data.recent_missions || []).filter(m => {
    const matchesStatus = filterStatus === 'ALL' || 
      (filterStatus === 'COMPLETED' && m.status?.toLowerCase() === 'completed') ||
      (filterStatus === 'ACTIVE' && m.status?.toLowerCase() === 'active') ||
      (filterStatus === 'HIGH RISK' && m.risk_score >= 70);
    
    const matchesSearch = !searchQuery || 
      m.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      m.mission_type?.toLowerCase().includes(searchQuery.toLowerCase());
    
    return matchesStatus && matchesSearch;
  });
  
  const handleMissionClick = (mission) => {
    setSelectedMission(mission);
    setIsSheetOpen(true);
  };
  
  const exportMissionBrief = (mission) => {
    const mdContent = `# Mission Brief: ${mission.name}

**Mission ID:** ${mission.id}
**Type:** ${mission.mission_type}
**Status:** ${mission.status}
**Threat Level:** ${mission.threat_level || 'N/A'}
**Duration:** ${mission.duration_hours || 'N/A'}h
**Risk Score:** ${mission.risk_score}/100
**Success Probability:** ${mission.success_probability}%

## Created
${new Date(mission.created_at).toLocaleString()}
`;
    
    const dataUri = 'data:text/markdown;charset=utf-8,' + encodeURIComponent(mdContent);
    const exportFileDefaultName = `mission_${mission.id}_brief.md`;
    
    const linkElement = document.createElement('a');
    linkElement.setAttribute('href', dataUri);
    linkElement.setAttribute('download', exportFileDefaultName);
    linkElement.click();
  };
  
  const analyzeMissionInChat = (mission) => {
    const prefill = `Analyze mission ${mission.name} (${mission.mission_type}, risk ${mission.risk_score}/100, status ${mission.status}) and recommend tactical improvements.`;
    navigate('/chat', { state: { prefill } });
  };
  
  return (
    <div className="flex-1 flex flex-col gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      <div className="relative z-10 space-y-4">
        {/* KPI Cards with BlurFade + MagicCard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Active Missions */}
          <BlurFade delay={0} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-2">
                    Active Missions
                  </p>
                  <p className="text-4xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={data.active_missions || 0} decimals={0} />
                  </p>
                  <p className="text-xs text-text-muted mt-2 font-mono">
                    of <NumberTicker value={data.total_missions || 0} decimals={0} /> total operations
                  </p>
                </div>
                <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                  <Activity className="w-6 h-6 text-[#2DD4BF]" strokeWidth={1.75} />
                </div>
              </div>
            </MagicCard>
          </BlurFade>
          
          {/* Fleet Readiness */}
          <BlurFade delay={0.06} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-2">
                    Fleet Readiness
                  </p>
                  <p className="text-4xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={data.fleet_health_pct || 0} decimals={0} suffix="%" />
                  </p>
                  <p className="text-xs text-text-muted mt-2 font-mono">
                    <NumberTicker value={data.total_assets || 0} decimals={0} /> assets deployed
                  </p>
                </div>
                <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                  <Shield className="w-6 h-6 text-[#34D399]" strokeWidth={1.75} />
                </div>
              </div>
            </MagicCard>
          </BlurFade>
          
          {/* Average Battery */}
          <BlurFade delay={0.12} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-2">
                    Average Battery
                  </p>
                  <p className="text-4xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={data.fleet_health_pct || 0} decimals={0} suffix="%" />
                  </p>
                  <p className="text-xs text-text-muted mt-2 font-mono">
                    Fleet power reserve
                  </p>
                </div>
                <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                  <Battery className="w-6 h-6 text-[#34D399]" strokeWidth={1.75} />
                </div>
              </div>
            </MagicCard>
          </BlurFade>
          
          {/* Critical Alerts */}
          <BlurFade delay={0.18} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-2">
                    Critical Alerts
                  </p>
                  <p className="text-4xl font-bold text-[#EF4444] font-mono tabular-nums">
                    <NumberTicker value={data.assets_needing_maintenance || 0} decimals={0} />
                  </p>
                  <p className="text-xs text-text-muted mt-2 font-mono">
                    Assets require service
                  </p>
                </div>
                <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                  <Wrench className="w-6 h-6 text-[#EF4444]" strokeWidth={1.75} />
                </div>
              </div>
            </MagicCard>
          </BlurFade>
        </div>
        
        {/* Charts Row with BlurFade */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Fleet Health Chart */}
          <BlurFade delay={0.24} duration={0.4}>
            <Card className="flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                  <CardTitle className="text-base">Fleet Health Trend</CardTitle>
                </div>
              </CardHeader>
            <CardContent className="flex-1">
              {fleetHealthData.length === 0 ? (
                <div className="flex items-center justify-center h-48">
                  <p className="text-sm text-text-muted font-mono">No fleet data available</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <LineChart data={fleetHealthData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#223830" />
                    <XAxis 
                      dataKey="name" 
                      tick={{ fill: '#8BA39C', fontSize: 11, fontFamily: 'Geist Mono' }} 
                      stroke="#223830"
                    />
                    <YAxis 
                      tick={{ fill: '#8BA39C', fontSize: 11, fontFamily: 'Geist Mono' }} 
                      stroke="#223830"
                      domain={[0, 100]}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        background: '#0E1513', 
                        border: '1px solid #223830',
                        borderRadius: '4px',
                        fontFamily: 'Geist Mono'
                      }}
                      labelStyle={{ color: '#E6F1EE', fontSize: 11 }}
                      itemStyle={{ color: '#2DD4BF', fontSize: 11 }}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="health" 
                      stroke="#2DD4BF" 
                      strokeWidth={2}
                      dot={{ fill: '#2DD4BF', r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
            </Card>
          </BlurFade>
          
          {/* Mission Distribution Chart */}
          <BlurFade delay={0.30} duration={0.4}>
            <Card className="flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                  <CardTitle className="text-base">Mission Distribution</CardTitle>
                </div>
              </CardHeader>
            <CardContent className="flex-1">
              {!data.recent_missions || data.recent_missions.length === 0 ? (
                <div className="flex items-center justify-center h-48">
                  <p className="text-sm text-text-muted font-mono">No mission data available</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={(() => {
                    // Group missions by type (case-insensitive) and count them
                    const typeCounts = {};
                    data.recent_missions.forEach(m => {
                      const type = (m.mission_type || 'unknown').trim();
                      // Normalize to Title Case (capitalize every word) for consistent grouping
                      const normalized = type.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
                      typeCounts[normalized] = (typeCounts[normalized] || 0) + 1;
                    });
                    return Object.entries(typeCounts).map(([type, count]) => ({
                      mission_type: type,
                      count: count
                    }));
                  })()}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#223830" />
                    <XAxis 
                      dataKey="mission_type" 
                      tick={{ fill: '#8BA39C', fontSize: 11, fontFamily: 'Geist Mono' }} 
                      stroke="#223830"
                    />
                    <YAxis 
                      tick={{ fill: '#8BA39C', fontSize: 11, fontFamily: 'Geist Mono' }} 
                      stroke="#223830"
                      allowDecimals={false}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        background: '#0E1513', 
                        border: '1px solid #223830',
                        borderRadius: '4px',
                        fontFamily: 'Geist Mono'
                      }}
                      labelStyle={{ color: '#E6F1EE', fontSize: 11 }}
                      itemStyle={{ color: '#2DD4BF', fontSize: 11 }}
                    />
                    <Bar 
                      dataKey="count" 
                      fill="#2DD4BF" 
                      radius={[4, 4, 0, 0]}
                      maxBarSize={56}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
            </Card>
          </BlurFade>
        </div>
        
        {/* Recent Missions Table with Filter & Search */}
        <BlurFade delay={0.36} duration={0.4}>
          <Card>
            <CardHeader>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                  <CardTitle className="text-base">Recent Mission Operations</CardTitle>
                </div>
                
                {/* Filter Pills & Search */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {['ALL', 'COMPLETED', 'ACTIVE', 'HIGH RISK'].map(status => (
                      <button
                        key={status}
                        onClick={() => setFilterStatus(status)}
                        className={`px-3 py-1 text-xs font-mono rounded transition-colors ${
                          filterStatus === status
                            ? 'bg-tactical-sonar-teal text-tactical-canvas'
                            : 'bg-tactical-structure text-text-muted hover:bg-tactical-mw4-olive'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                  
                  <div className="relative">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted" strokeWidth={1.75} />
                    <Input
                      type="text"
                      placeholder="Search missions..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-8 pr-3 py-1 text-sm w-full sm:w-48"
                    />
                  </div>
                </div>
              </div>
            </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="min-w-[640px] w-full">
                <thead>
                  <tr className="border-b border-tactical-border bg-tactical-structure">
                    <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                      Mission Name
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                      Type
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                      Risk Score
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                      Success Rate
                    </th>
                    <th className="px-4 py-3 text-left text-xs font-mono text-text-muted uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-4 py-3"></th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMissions.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="px-4 py-8 text-center">
                        <p className="text-sm text-text-muted font-mono">
                          {searchQuery || filterStatus !== 'ALL' 
                            ? 'No missions match current filters' 
                            : 'No active missions'}
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredMissions.map((m) => (
                      <tr 
                        key={m.id} 
                        onClick={() => handleMissionClick(m)}
                        className="border-b border-tactical-border hover:bg-tactical-structure transition-colors cursor-pointer"
                      >
                        <td className="px-4 py-3 text-sm text-text-primary font-mono font-semibold">
                          {m.name}
                        </td>
                        <td className="px-4 py-3 text-sm text-text-secondary capitalize font-mono">
                          {m.mission_type}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={
                            m.risk_score >= 70 ? 'critical' : 
                            m.risk_score >= 40 ? 'caution' : 
                            'nominal'
                          } className="font-mono tabular-nums">
                            {m.risk_score?.toFixed(0) || 0}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="nominal" className="font-mono tabular-nums">
                            {m.success_probability?.toFixed(0) || 0}%
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="neutral" className="font-mono uppercase">
                            {m.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <ChevronRight className="w-5 h-5 text-text-muted" strokeWidth={1.75} />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
          </Card>
        </BlurFade>
      </div>
      
      {/* Mission Intelligence Drawer */}
      <Sheet
        isOpen={isSheetOpen}
        onClose={() => setIsSheetOpen(false)}
        title="Mission Intelligence Record"
        side="right"
        showBackdrop={true}
        backdropBlocking={true}
      >
        {selectedMission && (
          <div className="p-6 space-y-4">
            <div>
              <h3 className="text-lg font-semibold text-text-primary mb-1">{selectedMission.name}</h3>
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="neutral" className="font-mono text-xs">
                  {selectedMission.mission_type}
                </Badge>
                <Badge 
                  variant={
                    selectedMission.risk_score >= 70 ? 'critical' : 
                    selectedMission.risk_score >= 40 ? 'caution' : 
                    'nominal'
                  } 
                  className="font-mono text-xs"
                >
                  Risk: {selectedMission.risk_score?.toFixed(0) || 0}/100
                </Badge>
                <Badge variant="neutral" className="font-mono text-xs uppercase">
                  {selectedMission.status}
                </Badge>
              </div>
            </div>
            
            <div className="space-y-3">
              <div className="p-3 bg-tactical-structure rounded">
                <p className="text-xs text-text-muted mb-1 uppercase tracking-wider">Success Rate</p>
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 bg-tactical-surface rounded-full overflow-hidden">
                    <div
                      className="h-full bg-tactical-sonar-teal rounded-full"
                      style={{ width: `${selectedMission.success_probability || 0}%` }}
                    />
                  </div>
                  <span className="text-sm font-mono text-text-primary tabular-nums">
                    {selectedMission.success_probability?.toFixed(0) || 0}%
                  </span>
                </div>
              </div>
              
              {selectedMission.threat_level && (
                <div className="p-3 bg-tactical-structure rounded">
                  <p className="text-xs text-text-muted mb-1 uppercase tracking-wider">Threat Level</p>
                  <p className="text-sm text-text-primary font-mono capitalize">{selectedMission.threat_level}</p>
                </div>
              )}
              
              {selectedMission.duration_hours && (
                <div className="p-3 bg-tactical-structure rounded">
                  <p className="text-xs text-text-muted mb-1 uppercase tracking-wider">Duration</p>
                  <p className="text-sm text-text-primary font-mono">{selectedMission.duration_hours}h</p>
                </div>
              )}
              
              <div className="p-3 bg-tactical-structure rounded">
                <p className="text-xs text-text-muted mb-1 uppercase tracking-wider">Created</p>
                <p className="text-sm text-text-primary font-mono">
                  {new Date(selectedMission.created_at).toLocaleString()}
                </p>
              </div>
              
              {selectedMission.route_suggestion && (
                <div className="p-3 bg-tactical-structure rounded">
                  <p className="text-xs text-text-muted mb-1 uppercase tracking-wider">Route Summary</p>
                  <p className="text-sm text-text-primary leading-relaxed">
                    {selectedMission.route_suggestion}
                  </p>
                </div>
              )}
            </div>
            
            {/* Action Buttons */}
            <div className="pt-4 border-t border-tactical-border space-y-2">
              <Button
                variant="primary"
                className="w-full"
                onClick={() => exportMissionBrief(selectedMission)}
              >
                <Download className="w-4 h-4" strokeWidth={1.75} />
                Export Brief (.md)
              </Button>
              
              <Button
                variant="secondary"
                className="w-full"
                onClick={() => analyzeMissionInChat(selectedMission)}
              >
                <MessageSquare className="w-4 h-4" strokeWidth={1.75} />
                Analyze in Tactical Chat
              </Button>
            </div>
          </div>
        )}
      </Sheet>
    </div>
  );
}
