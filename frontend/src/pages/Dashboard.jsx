import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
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
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import SpotlightCard from '../components/ui/SpotlightCard';
import NumberTicker from '../components/ui/NumberTicker';
import { 
  Activity, 
  Shield, 
  Battery, 
  Wrench, 
  TrendingUp, 
  ChevronRight,
  AlertTriangle 
} from 'lucide-react';
import api from '../lib/api';

/**
 * Tactical Dashboard - Zero glassmorphism, 100% real data from Neon
 */
export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  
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
  
  return (
    <div className="flex-1 flex flex-col gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      <div className="relative z-10 space-y-4">
        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Active Missions */}
          <SpotlightCard className="p-5">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-2 font-['Geist']">
                  Active Missions
                </p>
                <p className="text-4xl font-bold text-white font-['Geist_Mono'] tabular-nums">
                  <NumberTicker value={data.active_missions || 0} decimals={0} />
                </p>
                <p className="text-xs text-gray-500 mt-2 font-['Geist_Mono']">
                  of <NumberTicker value={data.total_missions || 0} decimals={0} /> total operations
                </p>
              </div>
              <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                <Activity className="w-6 h-6 text-[#2DD4BF]" strokeWidth={1.75} />
              </div>
            </div>
          </SpotlightCard>
          
          {/* Fleet Readiness */}
          <SpotlightCard className="p-5">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-2 font-['Geist']">
                  Fleet Readiness
                </p>
                <p className="text-4xl font-bold text-white font-['Geist_Mono'] tabular-nums">
                  <NumberTicker value={data.fleet_health_pct || 0} decimals={0} suffix="%" />
                </p>
                <p className="text-xs text-gray-500 mt-2 font-['Geist_Mono']">
                  <NumberTicker value={data.total_assets || 0} decimals={0} /> assets deployed
                </p>
              </div>
              <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                <Shield className="w-6 h-6 text-[#10B981]" strokeWidth={1.75} />
              </div>
            </div>
          </SpotlightCard>
          
          {/* Average Battery */}
          <SpotlightCard className="p-5">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-2 font-['Geist']">
                  Average Battery
                </p>
                <p className="text-4xl font-bold text-white font-['Geist_Mono'] tabular-nums">
                  <NumberTicker value={data.fleet_health_pct || 0} decimals={0} suffix="%" />
                </p>
                <p className="text-xs text-gray-500 mt-2 font-['Geist_Mono']">
                  Fleet power reserve
                </p>
              </div>
              <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                <Battery className="w-6 h-6 text-[#10B981]" strokeWidth={1.75} />
              </div>
            </div>
          </SpotlightCard>
          
          {/* Critical Alerts */}
          <SpotlightCard className="p-5">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <p className="text-xs text-gray-400 uppercase tracking-wider font-semibold mb-2 font-['Geist']">
                  Critical Alerts
                </p>
                <p className="text-4xl font-bold text-[#EF4444] font-['Geist_Mono'] tabular-nums">
                  <NumberTicker value={data.assets_needing_maintenance || 0} decimals={0} />
                </p>
                <p className="text-xs text-gray-500 mt-2 font-['Geist_Mono']">
                  Assets require service
                </p>
              </div>
              <div className="flex items-center justify-center w-12 h-12 bg-[#1B3B31] border border-[#223830] rounded-md">
                <Wrench className="w-6 h-6 text-[#EF4444]" strokeWidth={1.75} />
              </div>
            </div>
          </SpotlightCard>
        </div>
        
        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Fleet Health Chart */}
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
          
          {/* Mission Distribution Chart */}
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
                      // Normalize to Title Case for consistent grouping
                      const normalized = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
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
        </div>
        
        {/* Recent Missions Table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                <CardTitle className="text-base">Recent Mission Operations</CardTitle>
              </div>
              <Link to="/">
                <Badge variant="nominal" className="cursor-pointer hover:bg-tactical-sonar-teal hover:text-tactical-canvas transition-colors">
                  VIEW COMMAND CENTER
                </Badge>
              </Link>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full">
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
                  {!data.recent_missions || data.recent_missions.length === 0 ? (
                    <tr>
                      <td colSpan="6" className="px-4 py-8 text-center">
                        <p className="text-sm text-text-muted font-mono">No active missions</p>
                      </td>
                    </tr>
                  ) : (
                    data.recent_missions.map((m) => (
                      <tr 
                        key={m.id} 
                        className="border-b border-tactical-border hover:bg-tactical-structure transition-colors"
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
                          <Link to="/">
                            <ChevronRight className="w-5 h-5 text-text-muted hover:text-tactical-sonar-teal transition-colors" strokeWidth={1.75} />
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
