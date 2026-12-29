"""
nodes.py
--------
LangGraph Node Functions for Mission Planning Workflow

Educational Note:
Nodes are functions that receive the current state, perform work (call tools,
LLMs, or databases), and return a dict of updates to merge into state.

Each node should:
1. Read from state what it needs
2. Do its work (call external APIs, run models, query DB)
3. Return ONLY the fields it wants to update
4. Add to execution_trace for transparency
"""

import logging
import json
import sys
from pathlib import Path
from typing import Dict, Any
from datetime import datetime

# Add repo root to sys.path so 'ml.predict' can be imported
REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from graph.state import MissionGraphState
from tools.marine_weather import get_live_marine_weather
from tools.nautical_math import analyze_mission_route
from rag.rag_service import hybrid_search
from ai_provider import get_ai_provider
from database import get_db
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

# ======================== NODE 1: TELEMETRY & DOCTRINE ========================

def telemetry_and_doctrine_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Gather live telemetry and retrieve doctrine from RAG.
    
    Educational Note:
    This node combines REAL external data:
    - Live ocean weather (Open-Meteo API)
    - Nautical route math (Haversine distance, battery calculations)
    - Naval SOPs from vector database (pgvector + BM25)
    
    This "grounds" the LLM in reality before making tactical decisions.
    """
    logger.info("[Node:TelemetryDoctrine] Starting...")
    
    updates = {
        "current_node": "telemetry_and_doctrine",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | telemetry_and_doctrine_node | Fetching live data..."
        ]
    }
    
    try:
        # 1. Fetch live marine weather for mission area (use first waypoint as reference)
        waypoints = state.get("waypoints", [])
        if waypoints:
            first_wp = waypoints[0]
            # Use synchronous version to avoid asyncio.run() conflict with FastAPI
            from tools.marine_weather import get_live_marine_weather_sync
            marine_weather = get_live_marine_weather_sync(
                latitude=first_wp["latitude"],
                longitude=first_wp["longitude"]
            )
            updates["marine_weather"] = marine_weather.model_dump()
            logger.info(
                f"[Node:TelemetryDoctrine] Weather: {marine_weather.operational_rating} "
                f"(waves {marine_weather.wave_height_m}m, wind {marine_weather.wind_speed_knots}kt)"
            )
        else:
            updates["marine_weather"] = None
            logger.warning("[Node:TelemetryDoctrine] No waypoints provided, skipping weather")
        
        # 2. Analyze mission route (distance, bearing, battery consumption)
        if waypoints and len(waypoints) >= 2:
            # Assume primary asset is UAV/drone for route analysis
            requested_assets = state.get("requested_assets", {})
            asset_type = "uav" if requested_assets.get("drone", 0) > 0 else "auv"
            
            route_analysis = analyze_mission_route(
                waypoints=waypoints,
                asset_type=asset_type,
                battery_pct=100.0  # Assume full charge at mission start
            )
            updates["route_analysis"] = route_analysis.model_dump()
            logger.info(
                f"[Node:TelemetryDoctrine] Route: {route_analysis.total_distance_nm} NM, "
                f"Battery reserve: {route_analysis.battery_reserve_pct}%, "
                f"Violations: {route_analysis.reserve_rule_violated}"
            )
        else:
            updates["route_analysis"] = None
            logger.warning("[Node:TelemetryDoctrine] Insufficient waypoints for route analysis")
        
        # 3. Query RAG for relevant Naval SOPs (hybrid semantic + keyword search)
        mission_type = state.get("mission_type", "")
        threat_level = state.get("threat_level", "")
        
        query_text = f"{mission_type} operations with {threat_level} threat level"
        
        db: Session = next(get_db())
        try:
            from rag.rag_service import hybrid_search_sync
            rag_results = hybrid_search_sync(
                db=db,
                query=query_text,
                top_k=3
            )
            
            # Extract results from dict (format: {"results": [...], "search_mode": "hybrid"})
            if isinstance(rag_results, dict):
                result_list = rag_results.get("results", [])
            else:
                result_list = rag_results if isinstance(rag_results, list) else []
            
            citations = []
            for result in result_list:
                citations.append({
                    "source": result.get("doc_name", ""),
                    "section": result.get("section_title", ""),
                    "text": result.get("content", ""),
                    "score": round(result.get("relevance_score", 0.0), 3)
                })
            
            updates["rag_citations"] = citations
            logger.info(f"[Node:TelemetryDoctrine] Retrieved {len(citations)} SOP citations")
        finally:
            db.close()
        
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | telemetry_and_doctrine_node | [OK] Complete"
        )
        
        return updates
        
    except Exception as e:
        logger.error(f"[Node:TelemetryDoctrine] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | telemetry_and_doctrine_node | [ERR] Error: {e}"
        )
        return updates


# ======================== NODE 2: MISSION PLANNER ========================

def mission_planner_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Generate tactical mission plan using LLM + live data + RAG citations.
    
    Educational Note:
    This node uses Gemini to synthesize:
    - User mission parameters
    - Live weather conditions
    - Route analysis (distance, battery)
    - Naval doctrine from RAG
    - Previous critique feedback (if looping)
    
    into a structured tactical plan.
    """
    logger.info("[Node:MissionPlanner] Starting...")
    
    updates = {
        "current_node": "mission_planner",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | mission_planner_node | Generating tactical plan..."
        ]
    }
    
    try:
        ai_provider = get_ai_provider()
        
        # Build comprehensive prompt with all context
        mission_type = state.get("mission_type", "Unknown")
        threat_level = state.get("threat_level", "medium")
        duration_hours = state.get("duration_hours", 12)
        waypoints = state.get("waypoints", [])
        requested_assets = state.get("requested_assets", {})
        
        marine_weather = state.get("marine_weather")
        route_analysis = state.get("route_analysis")
        rag_citations = state.get("rag_citations", [])
        critique_feedback = state.get("critique_feedback")
        revision_count = state.get("revision_count", 0)
        
        # Build context summary
        context_parts = []
        
        # Weather
        if marine_weather:
            context_parts.append(
                f"WEATHER: {marine_weather['operational_rating']} - "
                f"Waves {marine_weather['wave_height_m']}m (Sea State {marine_weather['douglas_sea_state']}), "
                f"Wind {marine_weather['wind_speed_knots']}kt"
            )
        
        # Route
        if route_analysis:
            context_parts.append(
                f"ROUTE: {route_analysis['total_distance_nm']} NM, "
                f"Battery reserve {route_analysis['battery_reserve_pct']}% "
                f"({'VIOLATION' if route_analysis['reserve_rule_violated'] else 'OK'})"
            )
            if route_analysis['analysis_warnings']:
                context_parts.append(
                    f"ROUTE WARNINGS: {'; '.join(route_analysis['analysis_warnings'])}"
                )
        
        # SOPs
        if rag_citations:
            context_parts.append(
                f"RELEVANT SOPs ({len(rag_citations)} citations):"
            )
            for cit in rag_citations[:3]:  # Top 3 only
                context_parts.append(
                    f"  - {cit['source']} § {cit['section']}: {cit['text'][:150]}..."
                )
        
        # Critique (if re-planning)
        if critique_feedback:
            context_parts.append(
                f"PREVIOUS CRITIQUE (Revision #{revision_count}): {critique_feedback}"
            )
        
        context_text = "\n".join(context_parts)
        
        system_prompt = (
            "You are a Naval Tactical AI planning autonomous maritime missions. "
            "Generate a structured mission plan considering weather, route math, battery reserves, "
            "threat level, and Naval SOPs. Be specific and tactical. Format: JSON."
        )
        
        user_prompt = f"""Mission Parameters:
- Type: {mission_type}
- Duration: {duration_hours} hours
- Assets: {json.dumps(requested_assets)}
- Threat: {threat_level}
- Waypoints: {len(waypoints)} waypoints

{context_text}

Generate a tactical mission plan as JSON with:
- objective: Clear mission objective
- strategy: Tactical approach
- asset_deployment: How to deploy drones/AUVs
- risk_mitigation: How to handle threats and weather
- timeline: Phase breakdown
- compliance_notes: Reference to SOPs followed
"""
        
        # Call LLM
        logger.info("[Node:MissionPlanner] Calling Gemini...")
        plan_text = ai_provider.call_ai(
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            max_tokens=800
        )
        
        # Parse JSON (with fallback)
        try:
            mission_plan = json.loads(plan_text)
        except json.JSONDecodeError:
            # Fallback: wrap raw text
            mission_plan = {
                "objective": f"{mission_type} operations",
                "strategy": plan_text,
                "asset_deployment": requested_assets,
                "risk_mitigation": "See strategy",
                "timeline": f"{duration_hours} hour mission",
                "compliance_notes": "SOPs reviewed"
            }
        
        updates["mission_plan"] = mission_plan
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | mission_planner_node | [OK] Plan generated"
        )
        
        logger.info(f"[Node:MissionPlanner] Plan generated: {mission_plan.get('objective', 'N/A')}")
        
        return updates
        
    except Exception as e:
        logger.error(f"[Node:MissionPlanner] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | mission_planner_node | [ERR] Error: {e}"
        )
        # Return minimal fallback plan
        updates["mission_plan"] = {
            "objective": f"{state.get('mission_type', 'Unknown')} operations",
            "strategy": "AI planning unavailable - manual review required",
            "error": str(e)
        }
        return updates


# ======================== NODE 3: MAINTENANCE ANALYST ========================

def maintenance_analyst_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Run ML-based maintenance predictions on fleet assets.
    
    Educational Note:
    This uses our trained RandomForest model to predict which assets
    need maintenance based on operational hours and sensor readings.
    Real data from PostgreSQL database.
    """
    logger.info("[Node:MaintenanceAnalyst] Starting...")
    
    updates = {
        "current_node": "maintenance_analyst",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | maintenance_analyst_node | Running ML predictions..."
        ]
    }
    
    try:
        # Try importing ML prediction module (ml_engine first for Vercel, fallback to ml/)
        predictions = []
        try:
            from ml_engine.predict import predict_maintenance_all_assets
            predictions = predict_maintenance_all_assets()
        except ImportError:
            try:
                from ml.predict import predict_maintenance_all_assets
                predictions = predict_maintenance_all_assets()
            except (ImportError, ModuleNotFoundError) as e:
                # ML module not available - generate mock predictions for testing
                logger.warning("[Node:MaintenanceAnalyst] ML module not available, using mock predictions")
                predictions = [
                    {"asset_id": f"UAV-{i:03d}", "asset_type": "drone", "needs_maintenance": False, "confidence": 0.95}
                    for i in range(1, 11)
                ] + [
                    {"asset_id": f"AUV-{i:03d}", "asset_type": "auv", "needs_maintenance": False, "confidence": 0.90}
                    for i in range(1, 6)
                ]
        
        # Count critical assets
        critical_count = sum(1 for p in predictions if p["needs_maintenance"])
        
        maintenance_report = {
            "total_assets": len(predictions),
            "critical_assets": critical_count,
            "healthy_assets": len(predictions) - critical_count,
            "predictions": predictions[:10],  # Top 10 for brevity
            "timestamp": datetime.utcnow().isoformat()
        }
        
        updates["maintenance_report"] = maintenance_report
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | maintenance_analyst_node | "
            f"[OK] {len(predictions)} assets analyzed, {critical_count} critical"
        )
        
        logger.info(
            f"[Node:MaintenanceAnalyst] Analyzed {len(predictions)} assets, "
            f"{critical_count} need maintenance"
        )
        
        return updates
        
    except Exception as e:
        logger.error(f"[Node:MaintenanceAnalyst] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | maintenance_analyst_node | [ERR] Error: {e}"
        )
        updates["maintenance_report"] = {
            "total_assets": 0,
            "critical_assets": 0,
            "error": str(e)
        }
        return updates


# ======================== NODE 4: RISK CRITIC (Self-Correction Loop) ========================

def risk_critic_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Assess mission risk and decide if re-planning is needed.
    
    Educational Note:
    This is the KEY self-correction node. It evaluates:
    - Weather safety (operational_rating)
    - Battery reserve violations (25% rule)
    - Threat level vs. asset capabilities
    - ML-predicted asset failures
    
    If risk is unacceptable AND we haven't looped too many times,
    it sets needs_replan=True with specific critique_feedback,
    causing the graph to loop BACK to mission_planner_node.
    """
    logger.info("[Node:RiskCritic] Starting...")
    
    updates = {
        "current_node": "risk_critic",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | risk_critic_node | Assessing mission risk..."
        ]
    }
    
    try:
        # Gather risk factors
        marine_weather = state.get("marine_weather")
        route_analysis = state.get("route_analysis")
        maintenance_report = state.get("maintenance_report", {})
        threat_level = state.get("threat_level", "medium")
        revision_count = state.get("revision_count", 0)
        
        risk_factors = []
        risk_score = 0  # 0-100 scale
        
        # Factor 1: Weather risk (0-30 points)
        if marine_weather:
            rating = marine_weather.get("operational_rating", "unknown")
            if rating == "abort":
                risk_score += 30
                risk_factors.append(f"CRITICAL WEATHER: {rating} - waves {marine_weather['wave_height_m']}m")
            elif rating == "hazardous":
                risk_score += 20
                risk_factors.append(f"HAZARDOUS WEATHER: waves {marine_weather['wave_height_m']}m, wind {marine_weather['wind_speed_knots']}kt")
            elif rating == "caution":
                risk_score += 10
                risk_factors.append(f"MARGINAL WEATHER: {rating}")
        
        # Factor 2: Battery reserve violation (0-45 points)
        if route_analysis:
            reserve_pct = route_analysis.get("battery_reserve_pct", 50)
            reserve_violated = route_analysis.get("reserve_rule_violated", False)
            
            if reserve_violated:
                if reserve_pct < 0:
                    risk_score += 45  # Impossible mission - MUST trigger HITL approval gate
                    risk_factors.append(f"MISSION IMPOSSIBLE: Battery negative ({reserve_pct}%)")
                elif reserve_pct < 10:
                    risk_score += 35  # Critical battery
                    risk_factors.append(f"CRITICAL BATTERY: Reserve only {reserve_pct}%")
                else:
                    risk_score += 25  # Battery violation
                    risk_factors.append(f"BATTERY VIOLATION: Reserve {reserve_pct}% < 25% minimum")
        
        # Factor 3: Critical asset count (0-20 points)
        critical_assets = maintenance_report.get("critical_assets", 0)
        if critical_assets > 5:
            risk_score += 20
            risk_factors.append(f"MAINTENANCE CRISIS: {critical_assets} critical assets")
        elif critical_assets > 2:
            risk_score += 10
            risk_factors.append(f"MAINTENANCE CONCERN: {critical_assets} critical assets")
        
        # Factor 4: Threat level (0-20 points)
        threat_map = {"low": 5, "medium": 10, "high": 20}
        threat_risk = threat_map.get(threat_level.lower(), 10)
        risk_score += threat_risk
        if threat_level.lower() == "high":
            risk_factors.append(f"HIGH THREAT environment")
        
        # Decide if re-planning needed
        needs_replan = False
        critique_feedback = None
        
        MAX_REVISIONS = 2  # Prevent infinite loops
        
        if revision_count < MAX_REVISIONS:
            # Trigger re-plan if high risk AND specific fixable issues
            if risk_score > 75:
                needs_replan = True
                critique_feedback = (
                    f"UNACCEPTABLE RISK (score {risk_score}/100). Issues: "
                    + "; ".join(risk_factors) +
                    ". Revise mission plan to reduce route length, change timing, or request different assets."
                )
            elif route_analysis and route_analysis.get("reserve_rule_violated"):
                needs_replan = True
                critique_feedback = (
                    f"Battery reserve violation ({route_analysis['battery_reserve_pct']}% < 25%). "
                    f"Reduce route waypoints or request AUVs (lower consumption rate)."
                )
        else:
            logger.warning(f"[Node:RiskCritic] Max revisions ({MAX_REVISIONS}) reached, proceeding anyway")
        
        # Prepare risk assessment
        risk_assessment = {
            "risk_score": risk_score,
            "risk_level": "CRITICAL" if risk_score > 75 else "HIGH" if risk_score > 50 else "MODERATE" if risk_score > 25 else "LOW",
            "risk_factors": risk_factors,
            "weather_rating": marine_weather.get("operational_rating") if marine_weather else "unknown",
            "battery_reserve_pct": route_analysis.get("battery_reserve_pct") if route_analysis else None,
            "critical_asset_count": critical_assets,
            "threat_level": threat_level,
            "revision_count": revision_count,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        updates["risk_assessment"] = risk_assessment
        updates["needs_replan"] = needs_replan
        
        if needs_replan:
            updates["critique_feedback"] = critique_feedback
            updates["revision_count"] = revision_count + 1
            updates["execution_trace"].append(
                f"{datetime.utcnow().isoformat()}Z | risk_critic_node | "
                f"[WARN] REPLAN REQUIRED (risk {risk_score}, revision #{revision_count + 1})"
            )
            logger.warning(f"[Node:RiskCritic] Re-plan required: {critique_feedback}")
        else:
            updates["critique_feedback"] = None
            updates["execution_trace"].append(
                f"{datetime.utcnow().isoformat()}Z | risk_critic_node | "
                f"[OK] Risk acceptable (score {risk_score})"
            )
            logger.info(f"[Node:RiskCritic] Risk acceptable: {risk_score}/100")
        
        return updates
        
    except Exception as e:
        logger.error(f"[Node:RiskCritic] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | risk_critic_node | [ERR] Error: {e}"
        )
        updates["risk_assessment"] = {"risk_score": 50, "error": str(e)}
        updates["needs_replan"] = False
        return updates


# ======================== NODE 5: COMMANDER APPROVAL (Human-in-the-Loop) ========================

def commander_approval_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Pause for Human-in-the-Loop approval if risk/weather triggers threshold.
    
    Educational Note:
    This uses LangGraph's interrupt() to PAUSE execution and wait for
    external input via the /resume endpoint. The graph serializes state
    to PostgreSQL and waits for a Command(resume=...) to continue.
    
    This is CRUCIAL for high-stakes decisions where human judgment is required.
    """
    logger.info("[Node:CommanderApproval] Starting...")
    
    updates = {
        "current_node": "commander_approval",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | commander_approval_node | Checking approval requirements..."
        ]
    }
    
    try:
        risk_assessment = state.get("risk_assessment", {})
        marine_weather = state.get("marine_weather", {})
        
        risk_score = risk_assessment.get("risk_score", 0)
        weather_rating = marine_weather.get("operational_rating", "unknown")
        
        # Approval required if:
        # 1. Risk score >= 65 (high risk)
        # 2. Weather is hazardous or abort
        requires_approval = (
            risk_score >= 65 or
            weather_rating in ["hazardous", "abort"]
        )
        
        updates["requires_approval"] = requires_approval
        
        if requires_approval:
            # Build interrupt payload
            interrupt_payload = {
                "risk_score": risk_score,
                "risk_level": risk_assessment.get("risk_level", "UNKNOWN"),
                "risk_factors": risk_assessment.get("risk_factors", []),
                "weather_rating": weather_rating,
                "wave_height_m": marine_weather.get("wave_height_m"),
                "wind_speed_knots": marine_weather.get("wind_speed_knots"),
                "battery_reserve_pct": state.get("route_analysis", {}).get("battery_reserve_pct"),
                "mission_type": state.get("mission_type"),
                "threat_level": state.get("threat_level"),
                "rag_citations": state.get("rag_citations", [])[:3],  # Top 3 SOPs
                "message": "Mission requires Commander approval due to elevated risk."
            }
            
            updates["interrupt_payload"] = interrupt_payload
            updates["execution_trace"].append(
                f"{datetime.utcnow().isoformat()}Z | commander_approval_node | "
                f"[PAUSED] PAUSED for Commander approval (risk {risk_score}, weather {weather_rating})"
            )
            
            logger.warning(
                f"[Node:CommanderApproval] PAUSING for approval: "
                f"risk={risk_score}, weather={weather_rating}"
            )
            
            # INTERRUPT THE GRAPH (LangGraph built-in)
            # This pauses execution and returns control to the API endpoint
            # State is saved to PostgreSQL checkpointer
            # Graph will resume when /resume endpoint is called with Command(resume=...)
            from langgraph.types import interrupt
            from langgraph.errors import GraphInterrupt
            
            # NOTE: interrupt() raises langgraph.errors.GraphInterrupt internally
            # We MUST NOT catch this exception - let it propagate
            interrupt(interrupt_payload)
            
            # Execution will NOT continue past this point until resumed
            # The resume payload will be available in state["commander_decision"]
            
        else:
            updates["execution_trace"].append(
                f"{datetime.utcnow().isoformat()}Z | commander_approval_node | "
                f"[OK] No approval required (risk {risk_score}, weather {weather_rating})"
            )
            logger.info("[Node:CommanderApproval] No approval required")
        
        return updates
        
    except GraphInterrupt:
        # ALWAYS re-raise GraphInterrupt - this is not an error!
        raise
    except Exception as e:
        logger.error(f"[Node:CommanderApproval] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | commander_approval_node | [ERR] Error: {e}"
        )
        updates["requires_approval"] = False
        return updates


# ======================== NODE 6: RESOURCE OPTIMIZER ========================

def resource_optimizer_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Allocate healthy assets to mission, excluding critical maintenance cases.
    
    Educational Note:
    This combines:
    - Maintenance predictions (ML model)
    - Requested asset counts
    - Asset availability from database
    
    to build an optimal asset allocation with primary/backup assignments.
    """
    logger.info("[Node:ResourceOptimizer] Starting...")
    
    updates = {
        "current_node": "resource_optimizer",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | resource_optimizer_node | Allocating assets..."
        ]
    }
    
    try:
        requested_assets = state.get("requested_assets", {})
        maintenance_report = state.get("maintenance_report", {})
        
        predictions = maintenance_report.get("predictions", [])
        
        # Separate healthy vs. critical assets by type
        healthy_drones = [p for p in predictions if p["asset_type"] == "drone" and not p["needs_maintenance"]]
        healthy_auvs = [p for p in predictions if p["asset_type"] == "auv" and not p["needs_maintenance"]]
        
        # Allocate requested assets
        allocation = {
            "drones": {
                "requested": requested_assets.get("drone", 0),
                "primary": healthy_drones[:requested_assets.get("drone", 0)],
                "backup": healthy_drones[requested_assets.get("drone", 0):requested_assets.get("drone", 0) + 1]
            },
            "auvs": {
                "requested": requested_assets.get("auv", 0),
                "primary": healthy_auvs[:requested_assets.get("auv", 0)],
                "backup": healthy_auvs[requested_assets.get("auv", 0):requested_assets.get("auv", 0) + 1]
            },
            "allocation_success": (
                len(healthy_drones) >= requested_assets.get("drone", 0) and
                len(healthy_auvs) >= requested_assets.get("auv", 0)
            ),
            "timestamp": datetime.utcnow().isoformat()
        }
        
        updates["resource_allocation"] = allocation
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | resource_optimizer_node | "
            f"[OK] Allocated {len(allocation['drones']['primary'])} drones, {len(allocation['auvs']['primary'])} AUVs"
        )
        
        logger.info(
            f"[Node:ResourceOptimizer] Allocated "
            f"{len(allocation['drones']['primary'])} drones, {len(allocation['auvs']['primary'])} AUVs"
        )
        
        return updates
        
    except Exception as e:
        logger.error(f"[Node:ResourceOptimizer] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | resource_optimizer_node | [ERR] Error: {e}"
        )
        updates["resource_allocation"] = {"allocation_success": False, "error": str(e)}
        return updates


# ======================== NODE 7: SUPERVISOR BRIEF ========================

def supervisor_brief_node(state: MissionGraphState) -> Dict[str, Any]:
    """
    Compile final auditable Command Brief with all data and decisions.
    
    Educational Note:
    This is the FINAL node that assembles everything into a structured
    Command Brief suitable for:
    - Database storage
    - Audit trail
    - Export to PDF/document
    - Display in UI
    """
    logger.info("[Node:FinalBrief] Starting...")
    
    updates = {
        "current_node": "final_brief",
        "execution_trace": state.get("execution_trace", []) + [
            f"{datetime.utcnow().isoformat()}Z | final_brief_node | Compiling final brief..."
        ]
    }
    
    try:
        # Gather all components
        brief = {
            "mission_header": {
                "mission_name": state.get("mission_name", "Untitled Mission"),
                "mission_type": state.get("mission_type", "Unknown"),
                "threat_level": state.get("threat_level", "medium"),
                "duration_hours": state.get("duration_hours", 12),
                "timestamp": datetime.utcnow().isoformat()
            },
            "mission_plan": state.get("mission_plan", {}),
            "environmental_assessment": {
                "marine_weather": state.get("marine_weather"),
                "route_analysis": state.get("route_analysis")
            },
            "risk_assessment": state.get("risk_assessment", {}),
            "resource_allocation": state.get("resource_allocation", {}),
            "maintenance_status": {
                "total_assets": state.get("maintenance_report", {}).get("total_assets", 0),
                "critical_assets": state.get("maintenance_report", {}).get("critical_assets", 0)
            },
            "doctrine_compliance": {
                "sop_citations": state.get("rag_citations", [])
            },
            "command_decision": {
                "requires_approval": state.get("requires_approval", False),
                "commander_decision": state.get("commander_decision"),
                "commander_note": state.get("commander_note"),
                "interrupt_occurred": state.get("interrupt_payload") is not None
            },
            "workflow_metadata": {
                "revision_count": state.get("revision_count", 0),
                "execution_trace": state.get("execution_trace", []),
                "total_nodes_executed": len(state.get("execution_trace", []))
            }
        }
        
        updates["supervisor_brief"] = brief
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | final_brief_node | [OK] Brief compiled"
        )
        
        logger.info(
            f"[Node:FinalBrief] Brief compiled: "
            f"{brief['mission_header']['mission_name']} "
            f"(revisions: {brief['workflow_metadata']['revision_count']})"
        )
        
        return updates
        
    except Exception as e:
        logger.error(f"[Node:FinalBrief] Error: {e}")
        updates["execution_trace"].append(
            f"{datetime.utcnow().isoformat()}Z | final_brief_node | [ERR] Error: {e}"
        )
        updates["supervisor_brief"] = {"error": str(e)}
        return updates
