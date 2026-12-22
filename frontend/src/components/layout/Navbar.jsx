import React, { useState, useEffect } from 'react';
import { Activity, Database, Cpu, AlertCircle } from 'lucide-react';
import { getHealth } from '../../lib/api';
import { Badge } from '../ui/Badge';

/**
 * Top Live System Telemetry Bar
 * Wired directly to GET /api/health showing live status dots
 */
export const Navbar = () => {
  const [health, setHealth] = useState(null);
  const [loading, setLoading] = useState(true);
  
  useEffect(() => {
    const fetchHealth = async () => {
      try {
        const data = await getHealth();
        setHealth(data);
        setLoading(false);
      } catch (err) {
        console.error('Failed to fetch health:', err);
        setLoading(false);
      }
    };
    
    fetchHealth();
    const interval = setInterval(fetchHealth, 60000); // Refresh every 60s
    
    return () => clearInterval(interval);
  }, []);
  
  return (
    <nav className="h-16 bg-tactical-panel border-b border-tactical-border flex items-center justify-between px-6">
      <div className="flex items-center gap-3">
        <Activity className="w-6 h-6 text-tactical-sonar-teal" strokeWidth={1.75} />
        <h1 className="text-xl font-semibold text-text-primary">ANVIKSHAKA-X</h1>
        <span className="text-xs text-text-muted font-mono">Mission Intelligence Platform</span>
      </div>
      
      {/* Live System Telemetry */}
      <div className="flex items-center gap-6">
        {loading ? (
          <span className="text-text-muted text-sm font-mono">Loading system status...</span>
        ) : health ? (
          <>
            {/* Database + pgvector Status */}
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-text-secondary" strokeWidth={1.75} />
              <Badge variant={
                health.database === 'connected' && health.pgvector_enabled 
                  ? 'nominal' 
                  : health.database === 'connected' 
                    ? 'caution' 
                    : 'critical'
              }>
                {health.database === 'connected' && health.pgvector_enabled 
                  ? 'NEON PGVECTOR: ONLINE' 
                  : health.database === 'connected' 
                    ? 'DB ONLINE (NO PGVECTOR)' 
                    : 'DB OFFLINE'}
              </Badge>
            </div>
            
            {/* AI Provider Status */}
            <div className="flex items-center gap-2">
              <Cpu className="w-4 h-4 text-text-secondary" strokeWidth={1.75} />
              <Badge variant={health.ai_available ? 'nominal' : 'critical'}>
                {health.ai_available 
                  ? `${(health.ai_model || health.ai_provider || 'AI').toUpperCase()}: READY`
                  : 'AI OFFLINE'}
              </Badge>
            </div>
            
            {/* ML Model Status */}
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-text-secondary" strokeWidth={1.75} />
              <Badge variant={health.ml_model_loaded ? 'nominal' : 'caution'}>
                {health.ml_model_loaded ? 'RF ML: ACTIVE' : 'ML: FALLBACK'}
              </Badge>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2 text-status-critical">
            <AlertCircle className="w-4 h-4" strokeWidth={1.75} />
            <span className="text-sm font-mono">System Offline</span>
          </div>
        )}
      </div>
    </nav>
  );
};
