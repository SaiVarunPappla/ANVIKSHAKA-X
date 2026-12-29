"""
state.py
--------
LangGraph State Definition for Mission Planning Workflow

Educational Note:
TypedDict defines the shape of state that flows through the graph.
Each node can read and update this shared state, creating a conversation
memory that persists across multiple LLM calls and tool executions.
"""

from typing import TypedDict, Optional, List, Dict, Any


class MissionGraphState(TypedDict, total=False):
    """
    Stateful mission planning graph state.
    
    Educational Note:
    total=False allows optional fields. Each node updates only the fields
    it's responsible for, leaving others unchanged. This is key to
    building composable, modular agent workflows.
    """
    
    # ========== INPUT DATA (from user request) ==========
    mission_name: str
    mission_type: str
    waypoints: List[Dict[str, Any]]  # [{"lat": ..., "lon": ...}, ...]
    threat_level: str  # low, medium, high
    requested_assets: Dict[str, int]  # {"drone": 2, "auv": 1}
    duration_hours: float
    
    # ========== LIVE TOOL RESULTS ==========
    marine_weather: Optional[Dict[str, Any]]  # from get_live_marine_weather()
    route_analysis: Optional[Dict[str, Any]]  # from analyze_mission_route()
    rag_citations: Optional[List[Dict[str, Any]]]  # from hybrid_search()
    
    # ========== AGENT OUTPUTS ==========
    mission_plan: Optional[Dict[str, Any]]  # from mission_planner_node
    maintenance_report: Optional[Dict[str, Any]]  # from maintenance_analyst_node
    risk_assessment: Optional[Dict[str, Any]]  # from risk_critic_node
    resource_allocation: Optional[Dict[str, Any]]  # from resource_optimizer_node
    supervisor_brief: Optional[Dict[str, Any]]  # final output from supervisor_brief_node
    
    # ========== CONTROL FLOW & SELF-CORRECTION ==========
    revision_count: int  # How many times we've looped back to planner
    critique_feedback: Optional[str]  # Specific feedback from risk_critic_node
    needs_replan: bool  # True if risk_critic wants another iteration
    
    # ========== HUMAN-IN-THE-LOOP APPROVAL ==========
    requires_approval: bool  # True if risk/weather triggers HITL pause
    commander_decision: Optional[str]  # "approve" or "abort" from resume endpoint
    commander_note: Optional[str]  # Optional note from Commander
    interrupt_payload: Optional[Dict[str, Any]]  # Data shown to Commander during pause
    
    # ========== EXECUTION TRACE (for debugging & SSE streaming) ==========
    execution_trace: List[str]  # Node execution log for transparency
    current_node: Optional[str]  # Which node is currently executing (for SSE)
