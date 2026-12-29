import { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import {
  Cloud,
  BookOpen,
  Compass,
  Wrench,
  ShieldAlert,
  UserCheck,
  Layers,
  FileText
} from 'lucide-react';
import BorderBeam from './ui/BorderBeam';

/**
 * TacticalGraphNode - Custom engineered LangGraph node cards
 * Displays icon, title, live status pill, elapsed time
 * BorderBeam animates ONLY when node is RUNNING (Teal) or AWAITING_APPROVAL (Amber)
 */

const nodeIcons = {
  weather_analyst: Cloud,
  doctrine_analyst: BookOpen,
  mission_planner: Compass,
  asset_checker: Wrench,
  risk_critic: ShieldAlert,
  supervisor: UserCheck,
  conditional_router: Layers,
  final_brief: FileText
};

const statusConfig = {
  IDLE: { color: 'bg-gray-600', text: 'IDLE' },
  RUNNING: { color: 'bg-[#2DD4BF]', text: 'RUNNING', beam: '#2DD4BF' },
  DONE: { color: 'bg-[#10B981]', text: 'DONE' },
  REPLAN: { color: 'bg-[#F59E0B]', text: 'REPLAN', beam: '#F59E0B' },
  AUTH_HOLD: { color: 'bg-[#F59E0B]', text: 'AUTH HOLD', beam: '#F59E0B' },
  ERROR: { color: 'bg-[#EF4444]', text: 'ERROR' }
};

function TacticalGraphNode({ data, selected }) {
  const Icon = nodeIcons[data.id] || Layers;
  const status = data.status || 'IDLE';
  const statusInfo = statusConfig[status] || statusConfig.IDLE;
  const elapsedMs = data.elapsedMs || 0;

  return (
    <div
      className={`relative min-w-[200px] rounded-lg bg-[#0E1513] border-2 transition-all ${
        selected ? 'border-[#2DD4BF]' : 'border-[#223830]'
      }`}
    >
      {/* BorderBeam for RUNNING or AUTH_HOLD */}
      {statusInfo.beam && <BorderBeam color={statusInfo.beam} duration={3} />}

      <Handle type="target" position={Position.Top} className="w-2 h-2 bg-[#2DD4BF]" />

      <div className="p-4 space-y-3">
        {/* Icon + Title */}
        <div className="flex items-center gap-3">
          <div className="flex-shrink-0 p-2 rounded-md bg-[#1B3B31]">
            <Icon className="w-5 h-5 text-[#2DD4BF]" />
          </div>
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-semibold text-white font-['Geist'] truncate">
              {data.label || data.id}
            </h3>
          </div>
        </div>

        {/* Status Pill + Elapsed Time */}
        <div className="flex items-center justify-between gap-2">
          <span
            className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold text-white ${statusInfo.color}`}
          >
            {statusInfo.text}
          </span>
          {elapsedMs > 0 && (
            <span className="text-[10px] font-mono text-gray-400 tabular-nums">
              {elapsedMs}ms
            </span>
          )}
        </div>
      </div>

      <Handle type="source" position={Position.Bottom} className="w-2 h-2 bg-[#2DD4BF]" />
    </div>
  );
}

export default memo(TacticalGraphNode);
