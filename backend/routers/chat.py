"""
chat.py
-------
POST /api/chat — ANVIKSHA AI chat assistant endpoint (Full Omniscient Intelligence)
"""

import logging
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Optional

from schemas import ChatRequest, ChatResponse
from agents.base_agent import BaseAgent
from database import get_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["chat"])
base_agent = BaseAgent()


@router.post("/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest, db: Session = Depends(get_db)):
    """
    Process chat message via AI (Gemini/Ollama) with FULL OMNISCIENT TACTICAL CONTEXT.
    
    Every message receives:
    - Platform & system capabilities snapshot
    - Full mission intelligence (all missions + risk stats)
    - Complete fleet + live ML telemetry
    - Always-on hybrid RAG (pgvector + FTS)
    
    Depth modes:
    - swift: Crisp 2–4 bullet executive readout
    - clever: Structured tactical intelligence (default)
    - deep: Exhaustive commander-level briefing
    """
    
    # Extract depth mode
    depth = (payload.depth or "clever").lower()
    if depth not in ["swift", "clever", "deep"]:
        depth = "clever"
    
    # Build Full-Spectrum Live Tactical Context
    tactical_context = []
    
    try:
        # ================================================================
        # 1. PLATFORM & SYSTEM CAPABILITIES SNAPSHOT
        # ================================================================
        from ai_provider import get_ai_provider
        ai_provider = get_ai_provider()
        ai_name = ai_provider.__class__.__name__.replace('AIProvider', '').lower()
        
        # Count RAG chunks
        from models import KnowledgeChunk
        total_chunks = db.query(func.count(KnowledgeChunk.id)).scalar() or 0
        doc_count = db.query(func.count(func.distinct(KnowledgeChunk.doc_name))).scalar() or 0
        
        tactical_context.append("=== PLATFORM CAPABILITIES ===")
        tactical_context.append(f"AI Provider: {ai_name.upper()}")
        tactical_context.append(f"RAG Engine: pgvector hybrid search ({doc_count} SOP docs, {total_chunks} chunks)")
        tactical_context.append("Mission Workflow: 7-node LangGraph (telemetry → planner → maintenance → risk → approval → optimizer → brief)")
        tactical_context.append("Marine Telemetry: Open-Meteo API (live weather, waves, wind)")
        tactical_context.append("Route Analysis: Haversine distance + 25% battery reserve rule")
        tactical_context.append("ML Pipeline: RandomForest maintenance prediction")
        tactical_context.append("")
        
        # ================================================================
        # 2. FULL MISSION INTELLIGENCE
        # ================================================================
        from models import Mission, RiskAssessment
        
        # Total counts
        total_missions = db.query(func.count(Mission.id)).scalar() or 0
        active_missions = db.query(Mission).filter(Mission.status == "active").count()
        completed_missions = db.query(Mission).filter(Mission.status == "completed").count()
        
        # Risk stats
        risk_scores = db.query(RiskAssessment.risk_score).all()
        if risk_scores:
            mean_risk = sum(r[0] for r in risk_scores) / len(risk_scores)
            high_risk_count = sum(1 for r in risk_scores if r[0] >= 65)
        else:
            mean_risk = 0
            high_risk_count = 0
        
        tactical_context.append("=== MISSION INTELLIGENCE ===")
        tactical_context.append(f"Total Missions: {total_missions} (Active: {active_missions}, Completed: {completed_missions})")
        tactical_context.append(f"Mean Risk Score: {mean_risk:.1f}/100")
        tactical_context.append(f"High-Risk Missions: {high_risk_count}")
        tactical_context.append("")
        
        # Latest 10 missions with details
        recent_missions = (
            db.query(Mission, RiskAssessment)
            .outerjoin(RiskAssessment, Mission.id == RiskAssessment.mission_id)
            .order_by(Mission.created_at.desc())
            .limit(10)
            .all()
        )
        
        if recent_missions:
            tactical_context.append("Latest 10 Missions:")
            for mission, risk in recent_missions:
                risk_score = f"{risk.risk_score:.0f}" if risk else "N/A"
                risk_cat = risk.risk_category if risk else "N/A"
                success_prob = f"{risk.success_probability:.0f}%" if risk else "N/A"
                created = mission.created_at.strftime("%Y-%m-%d %H:%M") if mission.created_at else "Unknown"
                
                tactical_context.append(
                    f"  · {mission.name} ({mission.mission_type}) - "
                    f"Risk: {risk_score}/100 ({risk_cat}), "
                    f"Success: {success_prob}, "
                    f"Status: {mission.status}, "
                    f"Created: {created}"
                )
            tactical_context.append("")
        
        # ================================================================
        # 3. COMPLETE FLEET + LIVE ML TELEMETRY
        # ================================================================
        from models import Asset
        
        assets = db.query(Asset).all()
        
        tactical_context.append("=== FLEET + ML TELEMETRY ===")
        tactical_context.append(f"Total Assets: {len(assets)}")
        
        if assets:
            # Run fast local ML predictions (<5ms, zero extra LLM call)
            try:
                from ml_engine.predict import predict_maintenance_all_assets
                ml_predictions = predict_maintenance_all_assets()
            except ImportError:
                try:
                    from ml.predict import predict_maintenance_all_assets
                    ml_predictions = predict_maintenance_all_assets()
                except:
                    ml_predictions = []
            
            # Build asset lookup by ID (integer primary key)
            ml_lookup = {p["asset_id"]: p for p in ml_predictions}
            
            for asset in assets:
                ml_data = ml_lookup.get(asset.id, {})
                failure_prob = ml_data.get("failure_probability", 0) * 100 if ml_data else 0
                # Derive risk tier from failure probability
                if failure_prob >= 25:
                    ml_risk = "CRITICAL" if failure_prob >= 50 else "CAUTION"
                else:
                    ml_risk = "NOMINAL"
                
                tactical_context.append(
                    f"  · {asset.name} ({asset.asset_type}): "
                    f"Battery {asset.battery_health}%, "
                    f"Op Hrs {asset.operating_hours}h, "
                    f"Missions {asset.mission_count}, "
                    f"Status {asset.status}, "
                    f"ML Failure Risk {failure_prob:.1f}% ({ml_risk})"
                )
            tactical_context.append("")
        
        # ================================================================
        # 4. ALWAYS-ON HYBRID RAG (pgvector + FTS)
        # ================================================================
        from rag.rag_service import hybrid_search_sync
        
        try:
            rag_results = hybrid_search_sync(db, payload.message, top_k=3)
            rag_hits = rag_results.get("results", [])
            
            if rag_hits:
                tactical_context.append("=== RELEVANT NAVAL SOPs ===")
                for hit in rag_hits:
                    tactical_context.append(
                        f"  · {hit['doc_name']} § {hit['section_title']} "
                        f"(score {hit['relevance_score']:.3f}):"
                    )
                    tactical_context.append(f"    {hit['content'][:200]}...")
                tactical_context.append("")
        except Exception as rag_err:
            logger.warning(f"[Chat] RAG search failed: {rag_err}")
        
        # List all indexed SOPs
        all_docs = db.query(func.distinct(KnowledgeChunk.doc_name)).all()
        if all_docs:
            doc_names = [d[0] for d in all_docs]
            tactical_context.append(f"Indexed SOPs: {', '.join(doc_names)}")
            tactical_context.append("")
    
    except Exception as ctx_error:
        logger.warning(f"[Chat] Failed to load tactical context: {ctx_error}")
        tactical_context.append(f"ERROR: Failed to load live tactical data ({ctx_error})")
        tactical_context.append("")
    
    # Build context string
    context_str = "\n".join(tactical_context) if tactical_context else "No live data available."
    
    # ================================================================
    # BUILD DEPTH-AWARE SYSTEM PROMPT
    # ================================================================
    
    depth_instructions = {
        "swift": (
            "SWIFT MODE: Provide a crisp 2–4 bullet executive readout. "
            "Cite exact live metrics (mission counts, risk scores, battery %, ML failure %). "
            "No fluff. Pure tactical intelligence."
        ),
        "clever": (
            "CLEVER MODE: Provide structured, clear tactical intelligence. "
            "Cite exact mission/fleet/ML/SOP facts. Answer every part of the question directly. "
            "Use clean Markdown (bold headings, concise bullets). "
            "No generic filler—ground every statement in live telemetry."
        ),
        "deep": (
            "DEEP MODE: Provide an exhaustive commander-level briefing. "
            "Full telemetry breakdown, ML risk drivers, exact SOP rule citations, "
            "tradeoffs, and concrete operational recommendations. "
            "Structure with Markdown headings. Leave no question unanswered."
        )
    }
    
    system_prompt = (
        "You are ANVIKSHAKA-X, the omniscient AI intelligence core embedded in a Naval "
        "autonomous mission platform. You have complete real-time access to ALL missions, "
        "fleet assets, ML predictions, and Naval SOPs. You answer questions about mission "
        "status, fleet health, maintenance risk, weather limits, route planning, ML predictions, "
        "platform architecture, LangGraph workflows, RAG operations, and general maritime/defense strategy.\n\n"
        
        f"{depth_instructions[depth]}\n\n"
        
        "STRICT RULES:\n"
        "- NEVER fabricate metrics that aren't in the live context below\n"
        "- Cite exact numbers (risk scores, battery %, failure probabilities, SOP sections)\n"
        "- Use clean Markdown: **bold headings**, `inline code`, bullet lists\n"
        "- Zero robotic filler ('I'd be happy to', 'Let me help', 'As an AI')\n"
        "- Never restrict topics based on depth—answer fully within your mode\n\n"
        
        f"LIVE TACTICAL CONTEXT:\n{context_str}"
    )
    
    # Build user prompt with conversation history
    user_prompt_parts = []
    
    # Include last 8 conversation turns for context
    if payload.history:
        user_prompt_parts.append("=== CONVERSATION HISTORY ===")
        for turn in payload.history[-8:]:
            role = turn.get("role", "unknown")
            text = turn.get("text", "")
            user_prompt_parts.append(f"{role.upper()}: {text}")
        user_prompt_parts.append("")
    
    # Include attachments
    if payload.attachments:
        user_prompt_parts.append("=== ATTACHED CONTEXT ===")
        for att in payload.attachments:
            user_prompt_parts.append(f"File: {att.get('name', 'unknown')}")
            user_prompt_parts.append(att.get('text', ''))
        user_prompt_parts.append("")
    
    # Current message
    user_prompt_parts.append("=== CURRENT QUESTION ===")
    user_prompt_parts.append(payload.message)
    
    user_prompt = "\n".join(user_prompt_parts)
    
    # ================================================================
    # CALL AI PROVIDER
    # ================================================================
    
    logger.info(f"[Chat] Received message (depth={depth}): {payload.message[:50]}...")
    ai_available = base_agent.is_ai_available()
    ai_provider = base_agent.get_ai_provider_name()
    ai_model = base_agent.ai_provider.get_selected_model() if hasattr(base_agent.ai_provider, 'get_selected_model') else None
    logger.info(f"[Chat] AI provider: {ai_provider}, available: {ai_available}, model: {ai_model}")
    
    fallback_reason = None
    
    if ai_available:
        logger.info(f"[Chat] Calling AI provider: {ai_provider} with model: {ai_model}")
        
        # Token allocation by depth
        max_tokens = {
            "swift": 200,
            "clever": 500,
            "deep": 1200
        }[depth]
        
        response_text = base_agent.call_llm(system_prompt, user_prompt, max_tokens=max_tokens)
        
        if response_text:
            logger.info(f"[Chat] AI response success: {len(response_text)} chars")
            return ChatResponse(
                response=response_text,
                model=ai_model or ai_provider,
                ai_powered=True,
                provider=ai_provider,
                fallback_reason=None
            )
        else:
            logger.warning(f"[Chat] AI provider '{ai_provider}' returned empty response")
            fallback_reason = f"AI provider '{ai_provider}' with model '{ai_model}' returned empty response"
    else:
        fallback_reason = f"AI provider '{ai_provider}' is not available (no API key or initialization failed)"
        logger.info(f"[Chat] {fallback_reason}, using rule-based fallback")
    
    # ================================================================
    # FALLBACK LOGIC (Rule-Based)
    # ================================================================
    
    msg = payload.message.lower()
    
    if "risk" in msg:
        resp = "Risk is calculated based on threat level, weather, and duration. High threat and severe weather significantly increase the risk score. Check the Risk Dashboard for detailed breakdowns."
    elif "maintenance" in msg or "asset" in msg:
        resp = "Asset health is monitored via our RandomForest ML model. Check the Maintenance page to run predictive analysis on all assets."
    elif "mission" in msg:
        # Try to give specific answer about first mission
        if recent_missions:
            first_m, first_r = recent_missions[0]
            resp = f"The most recent mission is '{first_m.name}' ({first_m.mission_type}), status: {first_m.status}. It has a risk score of {first_r.risk_score if first_r else 'N/A'}."
        else:
            resp = "Missions are planned via the 7-node LangGraph pipeline. You can create one from the Mission Planner or use the Natural Language Commander."
    elif "hello" in msg or "hi" in msg or "hey" in msg:
        resp = "Greetings, Commander. I am ANVIKSHAKA-X, your omniscient AI intelligence core. How may I assist you today?"
    else:
        resp = f"I am currently operating in limited mode (AI unavailable: {fallback_reason}). {context_str[:300]}"
    
    return ChatResponse(
        response=resp,
        model="rule-based",
        ai_powered=False,
        provider="rule-based",
        fallback_reason=fallback_reason
    )
