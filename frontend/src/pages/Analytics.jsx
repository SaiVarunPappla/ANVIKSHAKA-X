import React, { useState, useEffect } from 'react';
import { 
  BarChart, 
  Bar, 
  LineChart, 
  Line, 
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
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
import MagicCard from '../components/ui/MagicCard';
import BlurFade from '../components/ui/BlurFade';
import NumberTicker from '../components/ui/NumberTicker';
import { 
  BarChart3, 
  TrendingUp, 
  Activity, 
  Download, 
  RefreshCw,
  Target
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
  const [missionTypeFilter, setMissionTypeFilter] = useState('All');
  
  useEffect(() => {
    Promise.all([
      api.get('/missions').then(res => setMissions(res.data || [])),
      api.get('/assets').then(res => setAssets(res.data || []))
    ]).finally(() => setLoading(false));
  }, []);
  
  // Filter missions by type
  const filteredMissions = missionTypeFilter === 'All' 
    ? missions 
    : missions.filter(m => m.mission_type?.toLowerCase().includes(missionTypeFilter.toLowerCase()));
  
  // Live 4-Card KPI Ribbon computed from filtered missions
  const totalOperations = filteredMissions.length;
  const meanRiskScore = filteredMissions.length > 0
    ? filteredMissions.reduce((sum, m) => sum + (m.risk_score || 0), 0) / filteredMissions.length
    : 0;
  const avgFleetBattery = assets.length > 0
    ? assets.reduce((sum, a) => sum + (a.battery_health || 0), 0) / assets.length
    : 0;
  const highRiskShare = filteredMissions.length > 0
    ? (filteredMissions.filter(m => 
        (m.risk_score >= 60) || 
        (String(m.risk_category).toUpperCase() === 'HIGH')
      ).length / filteredMissions.length) * 100
    : 0;
  
  // Group filtered missions by type (case-insensitive) and count them
  const missionTypeData = filteredMissions.reduce((acc, mission) => {
    const type = (mission.mission_type || 'unknown').trim();
    // Normalize to Title Case (capitalize every word) for consistent grouping
    const normalized = type.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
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
  
  // Risk score distribution (bucket by risk ranges) from filtered missions
  const riskBuckets = { 
    'Low (0-30)': 0, 
    'Medium (31-60)': 0, 
    'High (61-80)': 0, 
    'Critical (81-100)': 0 
  };
  
  filteredMissions.forEach(m => {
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
    if (filteredMissions.length === 0) {
      alert('No missions to export');
      return;
    }
    
    const latestMission = filteredMissions[filteredMissions.length - 1];
    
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
        {/* Page Header with Mission Type Filter */}
        <Card>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <BarChart3 className="w-6 h-6 text-tactical-sonar-teal" strokeWidth={1.75} />
                <div>
                  <CardTitle>Analytics & Risk Overview</CardTitle>
                  <p className="text-sm text-text-muted mt-1 font-mono">
                    Real-time operational metrics & mission intelligence
                  </p>
                </div>
              </div>
              
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                {/* Mission Type Filter Pills */}
                <div className="flex items-center gap-2 flex-wrap">
                  {['All', 'Reconnaissance', 'Coastal Surveillance', 'Patrol'].map(type => (
                    <button
                      key={type}
                      onClick={() => setMissionTypeFilter(type)}
                      className={`px-3 py-1 text-xs font-mono rounded transition-colors ${
                        missionTypeFilter === type
                          ? 'bg-[#2DD4BF] text-[#070B0A] font-semibold'
                          : 'bg-[#0E1513] text-[#A7C4BC] border border-[#223830] hover:border-[#2DD4BF]/50 hover:text-[#E6F1EE]'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
                
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => exportMissionBrief('md')}
                  disabled={filteredMissions.length === 0}
                  className="w-full sm:w-auto"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  Export .md
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => exportMissionBrief('json')}
                  disabled={filteredMissions.length === 0}
                  className="w-full sm:w-auto"
                >
                  <Download className="w-4 h-4" strokeWidth={1.75} />
                  Export .json
                </Button>
              </div>
            </div>
          </CardHeader>
        </Card>
        
        {/* Live 4-Card KPI Ribbon with BlurFade + MagicCard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <BlurFade delay={0} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                    Total Operations
                  </p>
                  <p className="text-3xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={totalOperations} decimals={0} />
                  </p>
                </div>
                <Target className="w-8 h-8 text-tactical-sonar-teal" strokeWidth={1.75} />
              </div>
            </MagicCard>
          </BlurFade>
          
          <BlurFade delay={0.06} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                    Mean Risk Score
                  </p>
                  <p className="text-3xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={meanRiskScore} decimals={1} />
                  </p>
                </div>
                <Activity className="w-8 h-8 text-[#F59E0B]" strokeWidth={1.75} />
              </div>
            </MagicCard>
          </BlurFade>
          
          <BlurFade delay={0.12} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                    Avg Fleet Battery
                  </p>
                  <p className="text-3xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={avgFleetBattery} decimals={0} suffix="%" />
                  </p>
                </div>
                <TrendingUp className="w-8 h-8 text-[#34D399]" strokeWidth={1.75} />
              </div>
            </MagicCard>
          </BlurFade>
          
          <BlurFade delay={0.18} duration={0.4}>
            <MagicCard gradientFrom="#2DD4BF" gradientTo="#1B3B31" className="p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#A7C4BC] font-mono uppercase tracking-wider font-semibold mb-1">
                    High-Risk Share
                  </p>
                  <p className="text-3xl font-bold text-text-primary font-mono tabular-nums">
                    <NumberTicker value={highRiskShare} decimals={1} suffix="%" />
                  </p>
                </div>
                <BarChart3 className="w-8 h-8 text-[#EF4444]" strokeWidth={1.75} />
              </div>
            </MagicCard>
          </BlurFade>
        </div>
        
        {/* Charts Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Asset Battery Health Chart */}
          <BlurFade delay={0.24} duration={0.4}>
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
          </BlurFade>
          
          {/* Mission Count by Type (FIXED) */}
          <BlurFade delay={0.30} duration={0.4}>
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
          </BlurFade>
        </div>
        
        {/* 2-Column Bottom Intelligence Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Risk Score Distribution (Donut Chart) */}
          <BlurFade delay={0.36} duration={0.4}>
            <Card className="flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <Activity className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                  <CardTitle className="text-base">Risk Score Distribution</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="flex-1">
                {filteredMissions.length === 0 ? (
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
                        innerRadius={56}
                        outerRadius={86}
                        labelLine={false}
                        label={({ name, percent, value }) => {
                          const percentage = (percent * 100).toFixed(0);
                          return percentage !== '0' ? `${name.split(' ')[0]}: ${percentage}%` : null;
                        }}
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
          </BlurFade>
          
          {/* Mission Risk & Success Trend (Area Chart) */}
          <BlurFade delay={0.42} duration={0.4}>
            <Card className="flex flex-col">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                  <CardTitle className="text-base">Mission Risk & Success Trend</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="flex-1">
                {filteredMissions.length === 0 ? (
                  <div className="flex items-center justify-center h-64">
                    <p className="text-sm text-text-muted font-mono">No mission data available</p>
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={280}>
                    <AreaChart 
                      data={filteredMissions.slice(-10).map((m, idx) => ({
                        name: `M${idx + 1}`,
                        risk: m.risk_score || 0,
                        success: m.success_probability || 0
                      }))}
                    >
                      <defs>
                        <linearGradient id="colorRisk" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#F59E0B" stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorSuccess" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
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
                      />
                      <Legend 
                        wrapperStyle={{ 
                          fontFamily: 'Geist Mono', 
                          fontSize: 11,
                          color: '#8BA39C'
                        }}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="risk" 
                        stroke="#F59E0B" 
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#colorRisk)"
                        name="Risk Score"
                      />
                      <Area 
                        type="monotone" 
                        dataKey="success" 
                        stroke="#2DD4BF" 
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#colorSuccess)"
                        name="Success Rate %"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </BlurFade>
        </div>
      </div>
    </div>
  );
}
