"""
mission_v2.py
-------------
LangGraph Mission Planning API with SSE Streaming & Human-in-the-Loop

Educational Note:
This router demonstrates:
1. Stateful graph execution with thread_id-based persistence
2. Server-Sent Events (SSE) for live streaming
3. Human-in-the-Loop (HITL) pause/resume via Command
4. Graph structure export for visualization
"""

import logging
import json
import uuid
from typing import Dict, Any, Optional, List
from datetime import datetime

from fastapi import APIRouter, HTTPException, Body
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from graph.workflow import get_compiled_workflow
from graph.state import MissionGraphState
from langgraph.types import Command

logger = logging.getLogger(__name__)

router = APIRouter()


# ======================== REQUEST/RESPONSE MODELS ========================

class MissionRunRequest(BaseModel):
    """Request to run a mission through LangGraph workflow."""
    mission_name: str = Field(..., description="Human-readable mission name")
    mission_type: str = Field(..., description="Type of mission (Coastal Surveillance, etc.)")
    waypoints: List[Dict[str, float]] = Field(..., description="List of {latitude, longitude} waypoints")
    threat_level: str = Field(default="medium", description="low, medium, high")
    requested_assets: Dict[str, int] = Field(default_factory=dict, description='{"drone": 2, "auv": 1}')
    duration_hours: float = Field(default=12.0, description="Mission duration in hours")
    thread_id: Optional[str] = Field(default=None, description="Optional thread ID for resuming")


class MissionRunResponse(BaseModel):
    """Response from mission run."""
    status: str = Field(..., description="completed or awaiting_approval")
    thread_id: str = Field(..., description="Thread ID for resume/retrieval")
    supervisor_brief: Optional[Dict[str, Any]] = Field(default=None, description="Final brief if completed")
    interrupt_payload: Optional[Dict[str, Any]] = Field(default=None, description="Approval data if paused")
    execution_trace: List[str] = Field(default_factory=list, description="Node execution log")


class MissionResumeRequest(BaseModel):
    """Commander's decision to resume a paused mission."""
    decision: str = Field(..., description="approve or abort")
    commander_note: Optional[str] = Field(default=None, description="Optional Commander's note")


class MissionResumeResponse(BaseModel):
    """Response after resuming a mission."""
    status: str = Field(..., description="completed or error")
    supervisor_brief: Optional[Dict[str, Any]] = Field(default=None)
    execution_trace: List[str] = Field(default_factory=list)


class GraphStructureResponse(BaseModel):
    """Graph structure for visualization."""
    nodes: List[str] = Field(..., description="List of node names")
    edges: List[Dict[str, str]] = Field(..., description="List of {source, target} edges")


# ======================== ENDPOINT 1: RUN MISSION ========================

@router.post("/run", response_model=MissionRunResponse)
async def run_mission(request: MissionRunRequest):
    """
    Run a mission through the LangGraph workflow.
    
    Educational Note:
    This endpoint:
    1. Builds initial state from request
    2. Runs the compiled graph with a thread_id
    3. Returns either:
       - Completed mission brief (if no HITL pause)
       - Interrupt payload (if paused for approval)
    
    State is PERSISTED in PostgreSQL by thread_id, allowing pause/resume.
    """
    logger.info(f"[API:MissionV2] Running mission: {request.mission_name}")
    
    try:
        # Generate or reuse thread_id
        thread_id = request.thread_id or f"mission_{uuid.uuid4().hex[:12]}"
        
        # Build initial state
        initial_state: MissionGraphState = {
            "mission_name": request.mission_name,
            "mission_type": request.mission_type,
            "waypoints": request.waypoints,
            "threat_level": request.threat_level,
            "requested_assets": request.requested_assets,
            "duration_hours": request.duration_hours,
            "revision_count": 0,
            "needs_replan": False,
            "requires_approval": False,
            "execution_trace": [
                f"{datetime.utcnow().isoformat()}Z | mission_v2/run | Started mission run"
            ]
        }
        
        # Get compiled workflow
        workflow = get_compiled_workflow()
        
        # Configure execution
        # Educational Note: config contains thread_id and recursion_limit.
        # thread_id is KEY for checkpointing (state persistence).
        # recursion_limit prevents infinite loops (default 25).
        config = {
            "configurable": {"thread_id": thread_id},
            "recursion_limit": 50  # Allow for self-correction loops
        }
        
        # Run the graph
        # Educational Note: .invoke() runs synchronously to completion OR interrupt.
        # If a node calls interrupt(), execution pauses and returns current state.
        # State is saved to PostgreSQL checkpointer by thread_id.
        logger.info(f"[API:MissionV2] Invoking workflow with thread_id={thread_id}")
        
        result_state = workflow.invoke(initial_state, config=config)
        
        # Check if interrupted (HITL pause)
        requires_approval = result_state.get("requires_approval", False)
        interrupt_payload = result_state.get("interrupt_payload")
        
        if requires_approval and interrupt_payload:
            # Mission paused for approval
            logger.warning(
                f"[API:MissionV2] Mission paused for approval (thread_id={thread_id})"
            )
            return MissionRunResponse(
                status="awaiting_approval",
                thread_id=thread_id,
                supervisor_brief=None,
                interrupt_payload=interrupt_payload,
                execution_trace=result_state.get("execution_trace", [])
            )
        else:
            # Mission completed
            logger.info(f"[API:MissionV2] Mission completed (thread_id={thread_id})")
            return MissionRunResponse(
                status="completed",
                thread_id=thread_id,
                supervisor_brief=result_state.get("supervisor_brief"),
                interrupt_payload=None,
                execution_trace=result_state.get("execution_trace", [])
            )
        
    except Exception as e:
        logger.error(f"[API:MissionV2] Error running mission: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Mission run failed: {str(e)}")


# ======================== ENDPOINT 2: STREAM MISSION (SSE) ========================

@router.post("/stream")
async def stream_mission(request: MissionRunRequest):
    """
    Run a mission with Server-Sent Events (SSE) streaming.
    
    Educational Note:
    SSE (Server-Sent Events) is a standard for streaming text from server to client.
    Each event is a text line starting with "data: " followed by JSON.
    The client (browser/frontend) receives events in real-time as nodes execute.
    
    This is PERFECT for showing live progress: "Fetching weather...", "Planning route...", etc.
    """
    logger.info(f"[API:MissionV2] Streaming mission: {request.mission_name}")
    
    async def event_generator():
        """
        Generator that yields SSE events as the graph executes.
        
        Educational Note:
        .stream() is LangGraph's streaming API. It yields state updates
        after each node execution, allowing us to emit SSE events in real-time.
        """
        try:
            # Generate thread_id
            thread_id = request.thread_id or f"mission_{uuid.uuid4().hex[:12]}"
            
            # Build initial state
            initial_state: MissionGraphState = {
                "mission_name": request.mission_name,
                "mission_type": request.mission_type,
                "waypoints": request.waypoints,
                "threat_level": request.threat_level,
                "requested_assets": request.requested_assets,
                "duration_hours": request.duration_hours,
                "revision_count": 0,
                "needs_replan": False,
                "requires_approval": False,
                "execution_trace": []
            }
            
            # Get workflow
            workflow = get_compiled_workflow()
            
            config = {
                "configurable": {"thread_id": thread_id},
                "recursion_limit": 50
            }
            
            # Stream execution
            # Educational Note: .stream() yields DICTS with node updates as:
            # {"node_name": state_update_dict} or {"__interrupt__": (interrupt_data, config)}
            # NOT tuples like (node_name, state_update)
            
            yield f"data: {json.dumps({'event': 'start', 'thread_id': thread_id, 'mission_name': request.mission_name})}\n\n"
            
            for chunk in workflow.stream(initial_state, config=config, stream_mode="updates"):
                # Check for interrupt signal
                if "__interrupt__" in chunk:
                    interrupt_data = chunk["__interrupt__"]
                    # Extract interrupt payload if available
                    if isinstance(interrupt_data, tuple) and len(interrupt_data) > 0:
                        payload = interrupt_data[0] if len(interrupt_data) > 0 else {}
                    else:
                        payload = {}
                    
                    yield f"data: {json.dumps({'event': 'interrupt_required', 'thread_id': thread_id, 'payload': payload})}\n\n"
                    break
                
                # Regular node updates: iterate over all keys in the dict
                for node_name, state_update in chunk.items():
                    # Sanitize state_updates to ensure JSON serializability
                    sanitized_updates = {}
                    for k, v in state_update.items():
                        if k in ["current_node", "marine_weather", "route_analysis",
                                "risk_assessment", "needs_replan", "requires_approval",
                                "interrupt_payload"]:
                            # Convert datetime objects to strings
                            if isinstance(v, dict):
                                sanitized_v = {}
                                for sub_k, sub_v in v.items():
                                    if isinstance(sub_v, datetime):
                                        sanitized_v[sub_k] = sub_v.isoformat()
                                    else:
                                        sanitized_v[sub_k] = sub_v
                                sanitized_updates[k] = sanitized_v
                            elif isinstance(v, datetime):
                                sanitized_updates[k] = v.isoformat()
                            else:
                                sanitized_updates[k] = v
                    
                    # Emit node completion event
                    event_data = {
                        "event": "node_update",
                        "node": node_name,
                        "timestamp": datetime.utcnow().isoformat(),
                        "state_updates": sanitized_updates
                    }
                    
                    yield f"data: {json.dumps(event_data)}\n\n"
                    
                    # Check for interrupt in state update
                    if state_update.get("requires_approval"):
                        yield f"data: {json.dumps({'event': 'interrupt_required', 'thread_id': thread_id, 'payload': state_update.get('interrupt_payload')})}\n\n"
                        break
            
            # Final event
            yield f"data: {json.dumps({'event': 'complete', 'thread_id': thread_id})}\n\n"
            
        except Exception as e:
            logger.error(f"[API:MissionV2] Stream error: {e}", exc_info=True)
            yield f"data: {json.dumps({'event': 'error', 'error': str(e)})}\n\n"
    
    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no"  # Disable nginx buffering
        }
    )


# ======================== ENDPOINT 3: RESUME MISSION (HITL) ========================

@router.post("/{thread_id}/resume", response_model=MissionResumeResponse)
async def resume_mission(
    thread_id: str,
    request: MissionResumeRequest = Body(...)
):
    """
    Resume a paused mission with Commander's decision.
    
    Educational Note:
    This is the HITL (Human-in-the-Loop) resume endpoint.
    When a mission is paused via interrupt(), state is saved to PostgreSQL.
    This endpoint:
    1. Loads the paused state via thread_id
    2. Injects Commander's decision via Command(resume=...)
    3. Continues graph execution from where it paused
    
    Command is LangGraph's way of injecting external data into a running graph.
    """
    logger.info(f"[API:MissionV2] Resuming mission {thread_id} with decision: {request.decision}")
    
    try:
        # Validate decision
        if request.decision not in ["approve", "abort"]:
            raise HTTPException(
                status_code=400,
                detail="Decision must be 'approve' or 'abort'"
            )
        
        # Get workflow
        workflow = get_compiled_workflow()
        
        config = {
            "configurable": {"thread_id": thread_id},
            "recursion_limit": 50
        }
        
        # Build resume command
        # Educational Note: Command(resume=...) tells LangGraph to:
        # 1. Load saved state from checkpointer
        # 2. Merge resume_data into state
        # 3. Continue execution from the interrupted node
        resume_command = Command(
            resume={
                "commander_decision": request.decision,
                "commander_note": request.commander_note,
                "resumed_at": datetime.utcnow().isoformat()
            }
        )
        
        # Resume execution
        logger.info(f"[API:MissionV2] Invoking workflow.invoke() with Command(resume=...)")
        result_state = workflow.invoke(resume_command, config=config)
        
        # Check if completed (should be, unless another interrupt)
        supervisor_brief = result_state.get("supervisor_brief")
        
        if supervisor_brief:
            logger.info(f"[API:MissionV2] Mission resumed and completed")
            return MissionResumeResponse(
                status="completed",
                supervisor_brief=supervisor_brief,
                execution_trace=result_state.get("execution_trace", [])
            )
        else:
            logger.warning(f"[API:MissionV2] Mission resumed but not completed (unexpected)")
            return MissionResumeResponse(
                status="incomplete",
                supervisor_brief=None,
                execution_trace=result_state.get("execution_trace", [])
            )
        
    except Exception as e:
        logger.error(f"[API:MissionV2] Error resuming mission: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Resume failed: {str(e)}")


# ======================== ENDPOINT 4: GET GRAPH STRUCTURE ========================

@router.get("/graph-structure", response_model=GraphStructureResponse)
async def get_graph_structure():
    """
    Return the graph structure for visualization (React Flow).
    
    Educational Note:
    This endpoint exports the graph topology as nodes and edges.
    Frontend can use this with React Flow or D3.js to visualize
    the multi-agent workflow interactively.
    """
    logger.info("[API:MissionV2] Fetching graph structure")
    
    try:
        workflow = get_compiled_workflow()
        
        # Educational Note: LangGraph compiled graphs expose .get_graph() method
        # which returns a Graph object with nodes and edges for introspection.
        graph_data = workflow.get_graph()
        
        # Extract nodes
        nodes = list(graph_data.nodes.keys())
        
        # Extract edges
        edges = []
        for node_id, node_data in graph_data.nodes.items():
            # Get outgoing edges
            for edge_target in node_data.get("next", []):
                edges.append({
                    "source": node_id,
                    "target": edge_target
                })
        
        logger.info(f"[API:MissionV2] Graph structure: {len(nodes)} nodes, {len(edges)} edges")
        
        return GraphStructureResponse(
            nodes=nodes,
            edges=edges
        )
        
    except Exception as e:
        logger.error(f"[API:MissionV2] Error getting graph structure: {e}")
        raise HTTPException(status_code=500, detail=f"Graph structure fetch failed: {str(e)}")
