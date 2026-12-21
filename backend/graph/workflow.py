"""
workflow.py
-----------
LangGraph Workflow Builder - Stateful Multi-Agent Graph

Educational Note:
StateGraph is LangGraph's core abstraction for building multi-agent workflows.
Key concepts:
- **Nodes**: Functions that do work (call LLMs, tools, DBs)
- **Edges**: Define execution flow (linear or conditional)
- **State**: Shared memory (TypedDict) that flows through the graph
- **Checkpointer**: Persists state to PostgreSQL for pause/resume
- **Conditional Edges**: Dynamic routing based on state values
"""

import logging
import os
from typing import Literal

from langgraph.graph import StateGraph, END
from langgraph.checkpoint.memory import MemorySaver  # Fallback only
from langgraph.checkpoint.postgres import PostgresSaver  # Real persistence
import psycopg
from psycopg_pool import ConnectionPool

from graph.state import MissionGraphState
from graph.nodes import (
    telemetry_and_doctrine_node,
    mission_planner_node,
    maintenance_analyst_node,
    risk_critic_node,
    commander_approval_node,
    resource_optimizer_node,
    supervisor_brief_node
)

logger = logging.getLogger(__name__)


def create_mission_graph() -> StateGraph:
    """
    Build the mission planning StateGraph with all nodes and edges.
    
    Educational Note:
    This function defines the TOPOLOGY of our multi-agent system:
    1. Linear nodes for sequential steps
    2. Conditional edges for loops and branching
    3. START and END nodes to mark entry/exit points
    
    The graph is a DAG (Directed Acyclic Graph) with ONE special cycle:
    the self-correction loop from risk_critic back to mission_planner.
    """
    
    logger.info("[Graph] Building mission planning StateGraph...")
    
    # Create the graph with our state schema
    # Educational Note: StateGraph automatically handles state merging.
    # Each node returns a dict of updates, which are merged into the main state.
    graph = StateGraph(MissionGraphState)
    
    # ========== ADD NODES ==========
    # Educational Note: add_node registers a function as a graph node.
    # Node names are strings; functions are the actual work units.
    
    graph.add_node("telemetry_and_doctrine", telemetry_and_doctrine_node)
    graph.add_node("mission_planner", mission_planner_node)
    graph.add_node("maintenance_analyst", maintenance_analyst_node)
    graph.add_node("risk_critic", risk_critic_node)
    graph.add_node("commander_approval", commander_approval_node)
    graph.add_node("resource_optimizer", resource_optimizer_node)
    graph.add_node("final_brief", supervisor_brief_node)  # Renamed to avoid conflict with state key
    
    # ========== SET ENTRY POINT ==========
    # Educational Note: set_entry_point defines where execution begins.
    # This is equivalent to: START -> telemetry_and_doctrine
    graph.set_entry_point("telemetry_and_doctrine")
    
    # ========== ADD LINEAR EDGES ==========
    # Educational Note: add_edge creates a simple A -> B transition.
    # After node A completes, node B runs next (no branching).
    
    graph.add_edge("telemetry_and_doctrine", "mission_planner")
    graph.add_edge("mission_planner", "maintenance_analyst")
    graph.add_edge("maintenance_analyst", "risk_critic")
    
    # ========== ADD CONDITIONAL EDGE (Self-Correction Loop) ==========
    # Educational Note: add_conditional_edges allows BRANCHING based on state.
    # The routing function examines state and returns a string key,
    # which maps to the next node via the path_map dict.
    
    def route_after_risk_critic(state: MissionGraphState) -> Literal["mission_planner", "commander_approval"]:
        """
        Decide: Loop back to planner OR continue to approval?
        
        Educational Note:
        This is the SELF-CORRECTION LOOP. If needs_replan=True,
        we route BACK to mission_planner with critique_feedback,
        allowing the LLM to revise its plan based on risk assessment.
        
        Max 2 revisions to prevent infinite loops.
        """
        needs_replan = state.get("needs_replan", False)
        revision_count = state.get("revision_count", 0)
        
        MAX_REVISIONS = 2
        
        if needs_replan and revision_count < MAX_REVISIONS:
            logger.info(
                f"[Graph:Route] Self-correction loop triggered "
                f"(revision #{revision_count + 1})"
            )
            return "mission_planner"  # Loop back for revision
        else:
            if needs_replan and revision_count >= MAX_REVISIONS:
                logger.warning(
                    f"[Graph:Route] Max revisions reached ({MAX_REVISIONS}), "
                    "proceeding to approval"
                )
            return "commander_approval"  # Continue forward
    
    graph.add_conditional_edges(
        "risk_critic",
        route_after_risk_critic,
        {
            "mission_planner": "mission_planner",  # Loop back
            "commander_approval": "commander_approval"  # Continue
        }
    )
    
    # ========== CONTINUE LINEAR FLOW ==========
    
    graph.add_edge("commander_approval", "resource_optimizer")
    graph.add_edge("resource_optimizer", "final_brief")
    
    # ========== SET FINISH POINT ==========
    # Educational Note: add_edge to END marks the graph terminus.
    # After final_brief, execution stops and returns final state.
    graph.add_edge("final_brief", END)
    
    logger.info("[Graph] StateGraph structure complete")
    
    return graph


def create_postgresql_checkpointer():
    """
    Create PostgreSQL checkpointer for persistent state storage.
    Falls back to MemorySaver if PostgreSQL unavailable.
    
    Educational Note:
    PostgresSaver stores LangGraph state in a Neon PostgreSQL table.
    This enables:
    - Pause/Resume (Human-in-the-Loop)
    - Crash recovery
    - Distributed execution (multiple workers can share state)
    - Audit trail (inspect historical runs)
    
    Neon's PgBouncer pooler requires:
    - autocommit=True (no explicit transactions)
    - prepare_threshold=0 (no prepared statements)
    """
    try:
        # Get Neon database URL
        database_url = os.getenv("DATABASE_URL_DIRECT") or os.getenv("DATABASE_URL")
        
        if not database_url:
            logger.warning("[Checkpointer] No DATABASE_URL found, falling back to MemorySaver")
            return MemorySaver()
        
        # Strip channel_binding if present (Neon pooler doesn't support it)
        if "?sslmode=" in database_url and "channel_binding=" in database_url:
            database_url = database_url.split("channel_binding=")[0].rstrip("&")
        
        # Sanitize URL for logging (mask password)
        from urllib.parse import urlparse, urlunparse
        parsed = urlparse(database_url)
        if parsed.password:
            sanitized_netloc = f"{parsed.username}:****@{parsed.hostname}"
            if parsed.port:
                sanitized_netloc += f":{parsed.port}"
            sanitized_url = urlunparse((
                parsed.scheme,
                sanitized_netloc,
                parsed.path,
                parsed.params,
                parsed.query,
                parsed.fragment
            ))
        else:
            sanitized_url = database_url
        
        logger.info(f"[Checkpointer] Connecting to PostgreSQL: {sanitized_url}")
        
        # Create connection pool with Neon-compatible settings
        pool = ConnectionPool(
            conninfo=database_url,
            min_size=1,
            max_size=5,
            kwargs={
                "autocommit": True,  # Required for Neon PgBouncer
                "prepare_threshold": 0  # No prepared statements
            }
        )
        
        # Create PostgresSaver
        checkpointer = PostgresSaver(pool)
        
        # Setup checkpoint tables (creates if not exists)
        logger.info("[Checkpointer] Setting up checkpoint tables...")
        checkpointer.setup()
        
        logger.info("[Checkpointer] PostgreSQL checkpointer initialized successfully")
        return checkpointer
        
    except Exception as e:
        logger.error(f"[Checkpointer] PostgreSQL setup failed: {e}")
        logger.warning("[Checkpointer] Falling back to MemorySaver (non-persistent)")
        return MemorySaver()


def compile_mission_workflow():
    """
    Compile the graph with PostgreSQL checkpointer for state persistence.
    
    Educational Note:
    Compilation does TWO things:
    1. Validates the graph structure (no dead ends, cycles are intentional)
    2. Attaches a checkpointer for state persistence
    
    **Checkpointer** is KEY for:
    - Pause/resume (Human-in-the-Loop)
    - Crash recovery
    - Debugging (inspect state at any node)
    - Serverless compatibility (state survives across Lambda invocations)
    """
    
    logger.info("[Graph] Compiling workflow with PostgreSQL checkpointer...")
    
    # Build the graph structure
    graph = create_mission_graph()
    
    # Create PostgreSQL checkpointer (or fallback to MemorySaver)
    checkpointer = create_postgresql_checkpointer()
    
    # Compile with checkpointer
    # Educational Note: interrupt_before=[] means we DON'T pre-interrupt any nodes.
    # Nodes call interrupt() internally when needed (commander_approval_node).
    compiled_graph = graph.compile(
        checkpointer=checkpointer,
        interrupt_before=[],  # Manual interrupts via interrupt()
        interrupt_after=[]
    )
    
    logger.info("[Graph] Workflow compiled successfully")
    
    return compiled_graph


# ========== HELPER: Get Compiled Graph (Singleton Pattern) ==========

_compiled_workflow = None

def get_compiled_workflow():
    """
    Get the compiled workflow (singleton).
    
    Educational Note:
    We cache the compiled graph to avoid recompiling on every request.
    This is safe because the graph structure is STATIC (defined at module load).
    Only the state changes per mission run (stored in checkpointer by thread_id).
    """
    global _compiled_workflow
    
    if _compiled_workflow is None:
        _compiled_workflow = compile_mission_workflow()
    
    return _compiled_workflow
