"""
chat.py
-------
POST /api/chat — ANVIKSHA AI chat assistant endpoint (Full Omniscient Intelligence)
"""

import logging
import time
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Optional, Dict, List

from schemas import ChatRequest, ChatResponse
from agents.base_agent import BaseAgent
from database import get_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["chat"])
base_agent = BaseAgent()

# In-memory 30-second TTL cache for platform context (avoid repeated Neon round trips)
_context_cache: Dict[str, any] = {"data": None, "expires_at": 0}


def _should_run_rag(message: str) -> bool:
    """Smart keyword check: only run RAG when query relates to SOPs/doctrine/weather/assets."""
    msg_lower = message.lower()
    keywords = [
        "sop", "doctrine", "weather", "sea state", "wind", "wave", "colreg", "navigation",
        "emergency", "battery", "reserve", "limit", "comms", "maintenance", "asset",
        "protocol", "procedure", "contingency", "envelope", "operational"
    ]
    return any(kw in msg_lower for kw in keywords)


@router.post("/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest, db: Session = Depends(get_db)):
    """
    Process chat message via AI (Gemini/Ollama) with SMART OMNISCIENT CONTEXT.
    
    Features:
    - Natural, versatile LLM system prompt (like Gemini/ChatGPT + live app awareness)
    - Smart 30s TTL context cache (missions, fleet, ML) — avoid repeated Neon round trips
    - Selective RAG (only when query relates to SOPs/doctrine/weather/assets)
    - Fixed token budgets: swift=450, clever=1400, deep=2800 (no truncation)
    
    Depth modes:
    - swift: Crisp 2–5 sentences/bullets (450 tokens)
    - clever: Clear, complete, well-structured answer (1400 tokens, default)
    - deep: Thorough deep-dive (2800 tokens)
    """
    
    # Extract depth mode
    depth = (payload.depth or "clever").lower()
    if depth not in ["swift", "clever", "deep"]:
        depth = "clever"
    
    # Build Omniscient Live Tactical Context (with 30s cache)
    tactical_context = []
    current_time = time.time()
    
    # Check if cached context is still fresh (30-second TTL)
    if _context_cache["data"] and current_time < _context_cache["expires_at"]:
        logger.info(f"[Chat] Using cached platform context (TTL: {_context_cache['expires_at'] - current_time:.1f}s remaining)")
        tactical_context = _context_cache["data"]
    else:
        logger.info("[Chat] Refreshing platform context (cache expired)")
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
                high_risk_count = sum(1 for r in risk_scores if r[0] >= 60)  # Align with Commander gate
            else:
                mean_risk = 0
                high_risk_count = 0
            
            tactical_context.append("=== MISSION INTELLIGENCE ===")
            tactical_context.append(f"Total Missions: {total_missions} (Active: {active_missions}, Completed: {completed_missions})")
            tactical_context.append(f"Mean Risk Score: {mean_risk:.1f}/100")
            tactical_context.append(f"High-Risk Missions (≥60): {high_risk_count}")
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
            
            # List all indexed SOPs (not full RAG yet, just doc list)
            all_docs = db.query(func.distinct(KnowledgeChunk.doc_name)).all()
            if all_docs:
                doc_names = [d[0] for d in all_docs]
                tactical_context.append(f"Indexed SOPs: {', '.join(doc_names)}")
                tactical_context.append("")
            
            # Cache for 30 seconds
            _context_cache["data"] = tactical_context
            _context_cache["expires_at"] = current_time + 30.0
            logger.info("[Chat] Platform context cached (30s TTL)")
            
        except Exception as ctx_error:
            logger.warning(f"[Chat] Failed to load tactical context: {ctx_error}")
            tactical_context.append(f"ERROR: Failed to load live tactical data ({ctx_error})")
            tactical_context.append("")
            # Cache error state for 10s to avoid hammering DB
            _context_cache["data"] = tactical_context
            _context_cache["expires_at"] = current_time + 10.0
    
    # Build context string from cached/fresh data
    context_str = "\n".join(tactical_context) if tactical_context else "No live data available."
    
    # ================================================================
    # 4. SELECTIVE RAG (only when query relates to SOPs/doctrine/weather/assets)
    # ================================================================
    rag_context_str = ""
    if _should_run_rag(payload.message):
        logger.info("[Chat] Running selective RAG (SOP/doctrine query detected)")
        from rag.rag_service import hybrid_search_sync
        
        try:
            rag_results = hybrid_search_sync(db, payload.message, top_k=3)
            rag_hits = rag_results.get("results", [])
            
            if rag_hits:
                rag_lines = ["=== RELEVANT NAVAL SOPs ==="]
                for hit in rag_hits:
                    rag_lines.append(
                        f"  · {hit['doc_name']} § {hit['section_title']} "
                        f"(score {hit['relevance_score']:.3f}):"
                    )
                    rag_lines.append(f"    {hit['content'][:200]}...")
                rag_context_str = "\n".join(rag_lines)
        except Exception as rag_err:
            logger.warning(f"[Chat] RAG search failed: {rag_err}")
    else:
        logger.info("[Chat] Skipping RAG (general/meta question, no SOP keywords)")
    
    # Combine platform context + selective RAG
    full_context_str = context_str
    if rag_context_str:
        full_context_str += "\n\n" + rag_context_str
    
    # ================================================================
    # BUILD DEPTH-AWARE SYSTEM PROMPT
    # ================================================================
    
    depth_instructions = {
        "swift": (
            "SWIFT MODE: Concise 2–5 sentences or bullets. Direct, accurate, conversational. "
            "Cite exact live metrics when relevant (mission counts, risk scores, battery %, ML failure %). "
            "Skip elaboration—answer the question cleanly."
        ),
        "clever": (
            "CLEVER MODE: Clear, complete, well-structured answer. "
            "Answer ANY question naturally and directly (general knowledge, coding, debugging, system design, math, "
            "maritime strategy, app architecture, or live fleet/mission ops). "
            "Only cite live Neon mission/fleet/ML/SOP metrics when the question actually involves ANVIKSHAKA-X, "
            "missions, assets, maintenance, weather, or naval SOPs—and when citing them, always be 100% accurate to the live context. "
            "NEVER force theatrical uppercase military headers or dump unrelated fleet/mission numbers when the user asks a general, "
            "conversational, or coding question! "
            "Use clean Markdown (`inline code`, **bold**, bullets) naturally—not forced."
        ),
        "deep": (
            "DEEP MODE: Thorough deep-dive. "
            "Answer ANY question exhaustively with full context, examples, and reasoning (general knowledge, coding, debugging, "
            "system design, math, maritime strategy, app architecture, or live fleet/mission ops). "
            "Only cite live Neon mission/fleet/ML/SOP metrics when the question actually involves ANVIKSHAKA-X, missions, assets, "
            "maintenance, weather, or naval SOPs—and when citing them, always be 100% accurate to the live context. "
            "NEVER force theatrical uppercase military headers or dump unrelated fleet/mission numbers when the user asks a general, "
            "conversational, or coding question! "
            "Use clean Markdown headings, code blocks, and structured sections naturally."
        )
    }
    
    system_prompt = (
        "You are an intelligent, articulate, all-purpose AI assistant (like Gemini or ChatGPT) embedded in ANVIKSHAKA-X, "
        "a Naval autonomous mission platform. You answer ANY question accurately, naturally, and directly:\n"
        "- General knowledge (science, history, math, coding, debugging, system design)\n"
        "- Live ANVIKSHAKA-X operations (missions, fleet, maintenance, weather, SOPs)\n"
        "- Platform architecture (LangGraph, RAG, ML, pgvector, React, FastAPI)\n\n"
        
        f"{depth_instructions[depth]}\n\n"
        
        "STRICT RULES:\n"
        "- Answer conversationally and naturally—be articulate, helpful, and direct\n"
        "- NEVER use LaTeX syntax such as $...$, \\ge, \\le, or \\approx. Always write plain readable symbols like >= 60, <= 25%, or ~30%\n"
        "- NEVER force theatrical uppercase military headers or dump unrelated fleet/mission numbers when the user asks a general, "
        "conversational, or coding question (e.g., 'explain binary search', 'how does React work', 'what is LangGraph')\n"
        "- Only cite live Neon mission/fleet/ML/SOP metrics when the question ACTUALLY involves ANVIKSHAKA-X operations "
        "(missions, assets, maintenance, weather, or naval SOPs)\n"
        "- When citing live metrics, always be 100% accurate to the context below\n"
        "- Use clean Markdown naturally: `inline code`, **bold**, bullets, headings (not forced)\n"
        "- Zero robotic filler ('I'd be happy to', 'Let me help', 'As an AI')\n\n"
        
        f"LIVE TACTICAL CONTEXT (cite ONLY when relevant to the question):\n{full_context_str}"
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
        
        # Fixed token budgets by depth (no truncation)
        max_tokens = {
            "swift": 450,       # Concise 2–5 sentences/bullets
            "clever": 1400,     # Clear, complete, well-structured answer
            "deep": 2800        # Thorough deep-dive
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
