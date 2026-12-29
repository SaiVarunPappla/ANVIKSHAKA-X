import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from './ui/Dialog';
import { Button } from './ui/Button';
import { Badge } from './ui/Badge';
import { Input } from './ui/Input';
import { AlertTriangle, CheckCircle, XCircle } from 'lucide-react';

/**
 * Human-in-the-Loop Commander Authorization Modal
 * Automatically opens when SSE stream emits interrupt_required
 */
export const CommanderApprovalModal = ({ open, payload, onApprove, onAbort }) => {
  const [commanderNote, setCommanderNote] = useState('');
  
  if (!payload) return null;
  
  const handleApprove = () => {
    onApprove(commanderNote);
    setCommanderNote('');
  };
  
  const handleAbort = () => {
    onAbort(commanderNote);
    setCommanderNote('');
  };
  
  const riskVariant = 
    payload.risk_level === 'CRITICAL' ? 'critical' :
    payload.risk_level === 'HIGH' ? 'caution' : 'nominal';
  
  return (
    <Dialog open={open}>
      <DialogContent>
        <DialogHeader>
          <div className="flex items-center gap-3">
            <AlertTriangle className="w-6 h-6 text-status-caution" />
            <DialogTitle>COMMANDER AUTHORIZATION REQUIRED</DialogTitle>
          </div>
        </DialogHeader>
        
        <DialogBody>
          <div className="space-y-4">
            {/* Mission Header */}
            <div>
              <p className="text-xs sm:text-sm text-text-muted mb-1">Mission Type</p>
              <p className="text-sm sm:text-base text-text-primary font-semibold">{payload.mission_type}</p>
            </div>
            
            {/* Risk Assessment */}
            <div>
              <p className="text-xs sm:text-sm text-text-muted mb-2">Risk Assessment</p>
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <Badge variant={riskVariant}>
                  {payload.risk_level} RISK
                </Badge>
                <span className="text-sm font-mono text-text-primary">
                  Score: {payload.risk_score}/100
                </span>
              </div>
              
              {payload.risk_factors && payload.risk_factors.length > 0 && (
                <div className="space-y-1 mt-2">
                  {payload.risk_factors.map((factor, idx) => (
                    <div key={idx} className="flex items-start gap-2 text-xs sm:text-sm">
                      <XCircle className="w-4 h-4 text-status-critical mt-0.5 flex-shrink-0" />
                      <span className="text-text-primary">{factor}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            {/* Weather Conditions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-3 bg-tactical-surface border border-tactical-border">
              <div>
                <p className="text-xs text-text-muted">Weather Rating</p>
                <Badge variant={
                  payload.weather_rating === 'abort' || payload.weather_rating === 'hazardous' 
                    ? 'critical' 
                    : 'caution'
                }>
                  {payload.weather_rating || 'Unknown'}
                </Badge>
              </div>
              
              {payload.wave_height_m !== undefined && (
                <div>
                  <p className="text-xs text-text-muted">Wave Height</p>
                  <p className="text-sm font-mono text-text-primary">{payload.wave_height_m}m</p>
                </div>
              )}
              
              {payload.wind_speed_knots !== undefined && (
                <div>
                  <p className="text-xs text-text-muted">Wind Speed</p>
                  <p className="text-sm font-mono text-text-primary">{payload.wind_speed_knots}kt</p>
                </div>
              )}
              
              {payload.battery_reserve_pct !== undefined && (
                <div>
                  <p className="text-xs text-text-muted">Battery Reserve</p>
                  <p className={`text-sm font-mono font-semibold ${
                    payload.battery_reserve_pct < 25 
                      ? 'text-status-critical' 
                      : 'text-status-nominal'
                  }`}>
                    {payload.battery_reserve_pct}%
                  </p>
                </div>
              )}
            </div>
            
            {/* Naval SOP Citations */}
            {payload.rag_citations && payload.rag_citations.length > 0 && (
              <div>
                <p className="text-xs sm:text-sm text-text-muted mb-2">Relevant Naval SOPs</p>
                <div className="space-y-2">
                  {payload.rag_citations.map((cit, idx) => (
                    <div key={idx} className="text-xs border-l-2 border-tactical-sonar-teal pl-2">
                      <p className="text-text-muted font-mono">
                        {cit.source} § {cit.section}
                      </p>
                      <p className="text-text-primary mt-1">
                        {cit.text?.replace(/^#{1,3}\s+/gm, '').replace(/\*\*/g, '')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {/* Commander Note Input */}
            <div>
              <label className="text-xs sm:text-sm text-text-muted block mb-2">
                Commander's Note (Optional)
              </label>
              <Input
                value={commanderNote}
                onChange={(e) => setCommanderNote(e.target.value)}
                placeholder="Justification for decision..."
                className="font-sans"
              />
            </div>
            
            {/* Warning Message */}
            <div className="p-3 bg-status-caution bg-opacity-10 border border-status-caution text-status-caution text-xs sm:text-sm">
              <p className="font-semibold">Mission authorization required due to elevated risk factors.</p>
              <p className="mt-1">Review all telemetry and doctrine citations before proceeding.</p>
            </div>
          </div>
        </DialogBody>
        
        <DialogFooter className="flex flex-col sm:flex-row gap-2 sm:gap-3">
          <Button
            variant="danger"
            onClick={handleAbort}
            className="w-full sm:w-auto"
          >
            <XCircle className="w-4 h-4" />
            ABORT MISSION
          </Button>
          
          <Button
            variant="primary"
            onClick={handleApprove}
            className="w-full sm:w-auto"
          >
            <CheckCircle className="w-4 h-4" />
            AUTHORIZE & RESUME
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
