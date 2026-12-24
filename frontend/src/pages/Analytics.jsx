import React, { useState, useEffect } from 'react';
import { 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  PieChart,
  Pie,
  Cell,
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Legend
} from 'recharts';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import { 
  BarChart3, 
  TrendingUp, 
  Activity, 
  Download, 
  RefreshCw 
} from 'lucide-react';
import api from '../lib/api';

/**
 * Analytics & Risk Overview
 * Fixed Mission Distribution chart + Export functionality
 */
export default function Analytics() {
  const [missions, setMissions] = useState([]);
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    Promise.all([
      api.get('/missions').then(res => setMissions(res.data || [])),
      api.get('/assets').then(res => setAssets(res.data || []))
    ]).finally(() => setLoading(false));
  }, []);
  
  // Group missions by type (case-insensitive) and count them
  const missionTypeData = missions.reduce((acc, mission) => {
    const type = (mission.mission_type || 'unknown').trim();
    // Normalize to Title Case for consistent grouping
    const normalized = type.charAt(0).toUpperCase() + type.slice(1).toLowerCase();
    if (!acc[normalized]) {
      acc[normalized] = { name: normalized, count: 0 };
    }
    acc[normalized].count += 1;
    return acc;
  }, {});
  
  const missionDistributionData = Object.values(missionTypeData);
  
  // Asset battery health data
  const assetBatteryData = assets.map(asset => ({
    name: asset.name?.substring(0, 15) || 'Asset',
    battery: asset.battery_health || 0,
  }));
  
  // Risk score distribution (bucket by risk ranges)
  const riskBuckets = { 
    'Low (0-30)': 0, 
    'Medium (31-60)': 0, 
    'High (61-80)': 0, 
    'Critical (81-100)': 0 
  };
  
  missions.forEach(m => {
    const risk = m.risk_score || 0;
    if (risk <= 30) riskBuckets['Low (0-30)'] += 1;
    else if (risk <= 60) riskBuckets['Medium (31-60)'] += 1;
    else if (risk <= 80) riskBuckets['High (61-80)'] += 1;
    else riskBuckets['Critical (81-100)'] += 1;
  });
  
  // Filter out zero-count buckets for cleaner pie chart
  const riskDistributionData = Object.entries(riskBuckets)
    .filter(([name, value]) => value > 0)
    .map(([name, value]) => ({ name, value }));
  
  const RISK_COLORS = ['#34D399', '#F59E0B', '#FB923C', '#EF4444'];
  
  const exportMissionBrief = (format) => {
    if (missions.length === 0) {
      alert('No missions to export');
      return;
    }
    
    const latestMission = missions[missions.length - 1];
    
    if (format === 'json') {
      const dataStr = JSON.stringify(latestMission, null, 2);
      const dataUri = 'data:application/json;charset=utf-8,' + encodeURIComponent(dataStr);
      const exportFileDefaultName = `mission_${latestMission.id}_brief.json`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    } else if (format === 'md') {
      const mdContent = `# Mission Brief: ${latestMission.name}

**Mission ID:** ${latestMission.id}
**Type:** ${latestMission.mission_type}
**Status:** ${latestMission.status}
**Threat Level:** ${latestMission.threat_level}
**Duration:** ${latestMission.duration_hours}h
**Risk Score:** ${latestMission.risk_score}/100
**Success Probability:** ${latestMission.success_probability}%

## Weather Conditions
${latestMission.weather}

## Asset Deployment
- Drones/UAVs: ${latestMission.num_drones}
- AUVs: ${latestMission.num_auvs}
- Torpedoes: ${latestMission.num_torpedoes}
- Launchers: ${latestMission.num_launchers}

## Mission Created
${new Date(latestMission.created_at).toLocaleString()}
`;
      
      const dataUri = 'data:text/markdown;charset=utf-8,' + encodeURIComponent(mdContent);
      const exportFileDefaultName = `mission_${latestMission.id}_brief.md`;
      
      const linkElement = document.createElement('a');
      linkElement.setAttribute('href', dataUri);
      linkElement.setAttribute('download', exportFileDefaultName);
      linkElement.click();
    }
  };
  
  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-12 h-12 text-tactical-sonar-teal mx-auto mb-3 animate-spin" strokeWidth={1.75} />
          <p className="text-text-muted font-mono">Analyzing fleet data...</p>
        </div>
      </div>
    );
  }
  
  return (
    <div className="flex-1 flex flex-col gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      <div className="relative z-10 space-y-4">
        {/* Page Header */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BarChart3 className="w-6 h-6 text-tactical-sonar-teal" strokeWidth={1.75} />
                <div>
                  <CardTitle>Analytics & Risk Overview</CardTitle>
                  <p className="text-sm text-text-muted mt-1 font-mono">
                    Real-time operational metrics & mission intelligence
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => exportMissionBrief('md')}
                  disabled={missions.length === 0}
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  Export .md
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => exportMissionBrief('json')}
                  disabled={missions.length === 0}
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  Export .json
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>
        
        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Asset Battery Health Chart */}
          <Card className="flex flex-col">
            <CardHeader>
              <div className="flex items-center gap-2">
                <TrendingUp className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                <CardTitle className="text-base">Asset Battery Health</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              {assetBatteryData.length === 0 ? (
                <div className="flex items-center justify-center h-64">
                  <p className="text-sm text-text-muted font-mono">No asset data available</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <LineChart data={assetBatteryData} margin={{ bottom: 40 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#223830" />
                    <XAxis 
                      dataKey="name" 
                      tick={{ fill: '#8BA39C', fontSize: 10, fontFamily: 'Geist Mono' }} 
                      stroke="#223830"
                      angle={-20}
                      textAnchor="end"
                      interval={0}
                      height={60}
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
                      dataKey="battery" 
                      stroke="#2DD4BF" 
                      strokeWidth={2}
                      dot={{ fill: '#2DD4BF', r: 3 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
          
          {/* Mission Count by Type (FIXED) */}
          <Card className="flex flex-col">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                <CardTitle className="text-base">Mission Distribution by Type</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              {missionDistributionData.length === 0 ? (
                <div className="flex items-center justify-center h-64">
                  <p className="text-sm text-text-muted font-mono">No mission data available</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={missionDistributionData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#223830" />
                    <XAxis 
                      dataKey="name" 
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
          
          {/* Risk Score Distribution */}
          <Card className="flex flex-col lg:col-span-2">
            <CardHeader>
              <div className="flex items-center gap-2">
                <Activity className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                <CardTitle className="text-base">Risk Score Distribution</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              {missions.length === 0 ? (
                <div className="flex items-center justify-center h-64">
                  <p className="text-sm text-text-muted font-mono">No mission data available</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie
                      data={riskDistributionData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => 
                        `${name}: ${(percent * 100).toFixed(0)}%`
                      }
                      outerRadius={100}
                      fill="#2DD4BF"
                      dataKey="value"
                    >
                      {riskDistributionData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={RISK_COLORS[index % RISK_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip 
                      contentStyle={{ 
                        background: '#0E1513', 
                        border: '1px solid #223830',
                        borderRadius: '4px',
                        fontFamily: 'Geist Mono',
                        color: '#E6F1EE'
                      }}
                    />
                    <Legend 
                      wrapperStyle={{ 
                        fontFamily: 'Geist Mono', 
                        fontSize: 11,
                        color: '#8BA39C'
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
