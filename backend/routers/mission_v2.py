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
    nodes: List[Dict[str, str]] = Field(..., description="List of {id, label, type} node objects")
    edges: List[Dict[str, str]] = Field(..., description="List of {source, target, label} edges")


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
            # Mission completed - persist to database
            logger.info(f"[API:MissionV2] Mission completed (thread_id={thread_id})")
            
            # Persist mission to database
            try:
                from database import get_db
                from models import Mission, RiskAssessment
                
                # Helper to sanitize datetime objects recursively
                def sanitize_for_json(obj):
                    """Recursively convert datetime objects to ISO strings"""
                    if isinstance(obj, datetime):
                        return obj.isoformat()
                    elif isinstance(obj, dict):
                        return {k: sanitize_for_json(v) for k, v in obj.items()}
                    elif isinstance(obj, list):
                        return [sanitize_for_json(item) for item in obj]
                    else:
                        return obj
                
                db = next(get_db())
                try:
                    # Create mission record
                    mission_record = Mission(
                        name=request.mission_name,
                        mission_type=request.mission_type,
                        duration_hours=int(request.duration_hours),
                        threat_level=request.threat_level,
                        weather=result_state.get("marine_weather", {}).get("operational_rating", "unknown"),
                        num_drones=request.requested_assets.get("drone", 0),
                        num_auvs=request.requested_assets.get("auv", 0),
                        num_torpedoes=request.requested_assets.get("torpedo", 0),
                        num_launchers=request.requested_assets.get("launcher", 0),
                        status="completed"
                    )
                    db.add(mission_record)
                    db.flush()  # Get mission ID
                    
                    # Create risk assessment record with sanitized JSON
                    risk_data = result_state.get("risk_assessment", {})
                    risk_record = RiskAssessment(
                        mission_id=mission_record.id,
                        risk_score=risk_data.get("risk_score", 0.0),
                        risk_category=risk_data.get("risk_level", "LOW"),
                        success_probability=100.0 - risk_data.get("risk_score", 0.0),
                        high_risk_zones=json.dumps(sanitize_for_json(risk_data.get("risk_factors", []))),
                        route_suggestion=json.dumps(sanitize_for_json(result_state.get("route_analysis", {}))),
                        agent_output_json=json.dumps(sanitize_for_json(result_state.get("supervisor_brief", {})))
                    )
                    db.add(risk_record)
                    db.commit()
                    
                    logger.info(f"[API:MissionV2] Persisted mission ID={mission_record.id} to database")
                finally:
                    db.close()
            except Exception as db_error:
                logger.error(f"[API:MissionV2] Failed to persist mission: {db_error}")
                # Don't fail the whole request if DB save fails
            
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
    
    CRITICAL: Regular `def` (not `async def`) generator + proper headers = instant chunk flushing!
    """
    logger.info(f"[API:MissionV2] Streaming mission: {request.mission_name}")
    
    def event_generator():
        """
        Synchronous generator that yields SSE events as the graph executes.
        
        Educational Note:
        Regular `def` (not `async def`) ensures each `yield` flushes immediately
        to the client without being buffered. Combined with proper SSE headers,
        this gives true real-time streaming where each node completion arrives
        in the browser the INSTANT it finishes.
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
            
            # Emit start event
            start_event = {
                'type': 'start',
                'thread_id': thread_id,
                'mission_name': request.mission_name
            }
            yield f"data: {json.dumps(start_event)}\n\n"
            
            # Stream execution
            # Educational Note: .stream() yields DICTS with node updates as:
            # {"node_name": state_update_dict} or {"__interrupt__": (interrupt_data, config)}
            
            for chunk in workflow.stream(initial_state, config=config, stream_mode="updates"):
                # Check for interrupt signal
                if "__interrupt__" in chunk:
                    interrupt_data = chunk["__interrupt__"]
                    # Extract and unwrap Interrupt objects
                    payload = {}
                    if isinstance(interrupt_data, (tuple, list)):
                        for item in interrupt_data:
                            if hasattr(item, 'value'):
                                payload = item.value if isinstance(item.value, dict) else {}
                                break
                            elif isinstance(item, dict):
                                payload = item
                                break
                    elif isinstance(interrupt_data, dict):
                        payload = interrupt_data
                    elif hasattr(interrupt_data, 'value'):
                        payload = interrupt_data.value if isinstance(interrupt_data.value, dict) else {}
                    
                    interrupt_event = {
                        'type': 'interrupt_required',
                        'thread_id': thread_id,
                        'node': 'commander_approval',
                        'payload': payload
                    }
                    yield f"data: {json.dumps(interrupt_event)}\n\n"
                    # Do NOT emit 'complete' - mission is awaiting approval (DO NOT save as COMPLETED yet)
                    return
                
                # Regular node updates: iterate over all keys in the dict
                for node_name, state_update in chunk.items():
                    # Build trace line with timestamp
                    trace_line = f"[{datetime.utcnow().strftime('%H:%M:%S')}] {node_name} → completed"
                    
                    # Helper to sanitize datetime objects recursively
                    def sanitize_value(obj):
                        if isinstance(obj, datetime):
                            return obj.isoformat()
                        elif isinstance(obj, dict):
                            return {k: sanitize_value(v) for k, v in obj.items()}
                        elif isinstance(obj, list):
                            return [sanitize_value(item) for item in obj]
                        else:
                            return obj
                    
                    # Extract key state fields (safe JSON serialization)
                    state_snapshot = {}
                    
                    if "marine_weather" in state_update:
                        state_snapshot["marine_weather"] = sanitize_value(state_update["marine_weather"])
                    if "route_analysis" in state_update:
                        state_snapshot["route_analysis"] = sanitize_value(state_update["route_analysis"])
                    if "risk_assessment" in state_update:
                        state_snapshot["risk_assessment"] = sanitize_value(state_update["risk_assessment"])
                    if "maintenance_report" in state_update:
                        state_snapshot["maintenance_report"] = sanitize_value(state_update["maintenance_report"])
                    if "rag_citations" in state_update:
                        state_snapshot["rag_citations"] = sanitize_value(state_update["rag_citations"])
                    if "supervisor_brief" in state_update:
                        state_snapshot["supervisor_brief"] = sanitize_value(state_update["supervisor_brief"])
                    
                    # Emit node completion event with standardized schema
                    event_data = {
                        "type": "node_update",
                        "node": node_name,
                        "status": "completed",
                        "state": state_snapshot,
                        "trace": [trace_line],
                        "elapsed_ms": 0  # Could track timing if needed
                    }
                    
                    yield f"data: {json.dumps(event_data)}\n\n"
                    
                    # Check for interrupt in state update
                    if state_update.get("requires_approval"):
                        interrupt_event = {
                            'type': 'interrupt_required',
                            'thread_id': thread_id,
                            'node': 'commander_approval',
                            'payload': state_update.get('interrupt_payload', {})
                        }
                        yield f"data: {json.dumps(interrupt_event)}\n\n"
                        # Do NOT emit 'complete' - mission is awaiting approval (DO NOT save as COMPLETED yet)
                        return
            
            # Persist completed mission to database
            final_state = None
            
            # Helper to sanitize datetime objects recursively (defined once at top)
            def sanitize_for_json(obj):
                """Recursively convert datetime objects to ISO strings"""
                if isinstance(obj, datetime):
                    return obj.isoformat()
                elif isinstance(obj, dict):
                    return {k: sanitize_for_json(v) for k, v in obj.items()}
                elif isinstance(obj, list):
                    return [sanitize_for_json(item) for item in obj]
                else:
                    return obj
            
            try:
                # Get final state from checkpointer
                from langgraph.checkpoint.base import empty_checkpoint
                final_state_tuple = workflow.get_state(config)
                if final_state_tuple and hasattr(final_state_tuple, 'values'):
                    final_state = final_state_tuple.values
                elif isinstance(final_state_tuple, dict):
                    final_state = final_state_tuple
                
                if final_state and not final_state.get("requires_approval"):
                    # Mission completed without interrupt - save to DB
                    from database import get_db
                    from models import Mission, RiskAssessment
                    
                    db = next(get_db())
                    try:
                        # Create mission record
                        mission_record = Mission(
                            name=final_state.get("mission_name", "Streamed Mission"),
                            mission_type=final_state.get("mission_type", "unknown"),
                            duration_hours=int(final_state.get("duration_hours", 12)),
                            threat_level=final_state.get("threat_level", "medium"),
                            weather=final_state.get("marine_weather", {}).get("operational_rating", "unknown"),
                            num_drones=final_state.get("requested_assets", {}).get("drone", 0),
                            num_auvs=final_state.get("requested_assets", {}).get("auv", 0),
                            num_torpedoes=final_state.get("requested_assets", {}).get("torpedo", 0),
                            num_launchers=final_state.get("requested_assets", {}).get("launcher", 0),
                            status="completed"
                        )
                        db.add(mission_record)
                        db.flush()  # Get mission ID
                        
                        # Create risk assessment record
                        risk_data = final_state.get("risk_assessment", {})
                        
                        risk_record = RiskAssessment(
                            mission_id=mission_record.id,
                            risk_score=risk_data.get("risk_score", 0.0),
                            risk_category=risk_data.get("risk_level", "LOW"),
                            success_probability=100.0 - risk_data.get("risk_score", 0.0),
                            high_risk_zones=json.dumps(sanitize_for_json(risk_data.get("risk_factors", []))),
                            route_suggestion=json.dumps(sanitize_for_json(final_state.get("route_analysis", {}))),
                            agent_output_json=json.dumps(sanitize_for_json(final_state.get("supervisor_brief", {})))
                        )
                        db.add(risk_record)
                        db.commit()
                        
                        logger.info(f"[API:MissionV2] Streamed mission persisted: ID={mission_record.id}")
                        
                        # Emit final complete event with mission_id and final_brief
                        final_brief = sanitize_for_json(final_state.get("supervisor_brief", {}))
                        complete_event = {
                            'type': 'complete',
                            'thread_id': thread_id,
                            'mission_id': mission_record.id,
                            'final_brief': final_brief
                        }
                        yield f"data: {json.dumps(complete_event)}\n\n"
                    finally:
                        db.close()
                else:
                    # Interrupt occurred or state unavailable - should not reach here
                    complete_event = {'type': 'complete', 'thread_id': thread_id}
                    yield f"data: {json.dumps(complete_event)}\n\n"
            except Exception as db_error:
                logger.error(f"[API:MissionV2] Failed to persist streamed mission: {db_error}")
                # Still emit complete event even if DB save fails
                complete_event = {'type': 'complete', 'thread_id': thread_id}
                yield f"data: {json.dumps(complete_event)}\n\n"
            
        except Exception as e:
            logger.error(f"[API:MissionV2] Stream error: {e}", exc_info=True)
            error_event = {'type': 'error', 'message': str(e)}
            yield f"data: {json.dumps(error_event)}\n\n"
    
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
            
            # Persist completed mission to database
            try:
                from database import get_db
                from models import Mission, RiskAssessment
                
                # Helper to sanitize datetime objects recursively
                def sanitize_for_json(obj):
                    """Recursively convert datetime objects to ISO strings"""
                    if isinstance(obj, datetime):
                        return obj.isoformat()
                    elif isinstance(obj, dict):
                        return {k: sanitize_for_json(v) for k, v in obj.items()}
                    elif isinstance(obj, list):
                        return [sanitize_for_json(item) for item in obj]
                    else:
                        return obj
                
                # Extract mission metadata from state
                mission_name = result_state.get("mission_name", "Resumed Mission")
                mission_type = result_state.get("mission_type", "unknown")
                threat_level = result_state.get("threat_level", "medium")
                duration_hours = result_state.get("duration_hours", 12)
                requested_assets = result_state.get("requested_assets", {})
                
                db = next(get_db())
                try:
                    # Create mission record
                    mission_record = Mission(
                        name=mission_name,
                        mission_type=mission_type,
                        duration_hours=int(duration_hours),
                        threat_level=threat_level,
                        weather=result_state.get("marine_weather", {}).get("operational_rating", "unknown"),
                        num_drones=requested_assets.get("drone", 0),
                        num_auvs=requested_assets.get("auv", 0),
                        num_torpedoes=requested_assets.get("torpedo", 0),
                        num_launchers=requested_assets.get("launcher", 0),
                        status="completed"
                    )
                    db.add(mission_record)
                    db.flush()
                    
                    # Create risk assessment with sanitized JSON
                    risk_data = result_state.get("risk_assessment", {})
                    risk_record = RiskAssessment(
                        mission_id=mission_record.id,
                        risk_score=risk_data.get("risk_score", 0.0),
                        risk_category=risk_data.get("risk_level", "LOW"),
                        success_probability=100.0 - risk_data.get("risk_score", 0.0),
                        high_risk_zones=json.dumps(sanitize_for_json(risk_data.get("risk_factors", []))),
                        route_suggestion=json.dumps(sanitize_for_json(result_state.get("route_analysis", {}))),
                        agent_output_json=json.dumps(sanitize_for_json(supervisor_brief))
                    )
                    db.add(risk_record)
                    db.commit()
                    
                    logger.info(f"[API:MissionV2] Persisted resumed mission ID={mission_record.id}")
                finally:
                    db.close()
            except Exception as db_error:
                logger.error(f"[API:MissionV2] Failed to persist resumed mission: {db_error}")
            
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
    
    LangGraph's compiled.get_graph() returns Graph objects where:
    - nodes is a dict: {node_id: Node} where Node has .id, .name, .data attributes
    - edges is a list: [Edge] where Edge has .source, .target, .conditional attributes
    
    We CANNOT use .get() on Node objects - must access attributes directly.
    """
    logger.info("[API:MissionV2] Fetching graph structure")
    
    try:
        workflow = get_compiled_workflow()
        
        # Get graph structure from LangGraph
        graph_data = workflow.get_graph()
        
        # Extract nodes - filter out internal __start__/__end__ nodes
        nodes_list = []
        for node_id, node_obj in graph_data.nodes.items():
            # LangGraph Node objects have .id attribute (not dict)
            # Filter out internal routing nodes
            if not node_id.startswith("__"):
                # Create clean display label
                label = node_id.replace("_", " ").title()
                nodes_list.append({
                    "id": node_id,
                    "label": label,
                    "type": "agent"  # all nodes are agent nodes in our workflow
                })
        
        # Extract edges from graph
        edges_list = []
        for edge_obj in graph_data.edges:
            # LangGraph Edge objects have .source, .target, .conditional attributes (not dict)
            source = edge_obj.source
            target = edge_obj.target
            
            # Filter out edges connected to internal nodes
            if not source.startswith("__") and not target.startswith("__"):
                edge_label = "conditional" if getattr(edge_obj, "conditional", False) else ""
                edges_list.append({
                    "source": source,
                    "target": target,
                    "label": edge_label
                })
        
        logger.info(f"[API:MissionV2] Graph structure: {len(nodes_list)} nodes, {len(edges_list)} edges")
        
        return {
            "nodes": nodes_list,
            "edges": edges_list
        }
        
    except Exception as e:
        logger.error(f"[API:MissionV2] Error getting graph structure: {e}", exc_info=True)
        raise HTTPException(status_code=500, detail=f"Graph structure fetch failed: {str(e)}")
