"""
chat.py
-------
POST /api/chat — ANVIKSHA AI chat assistant endpoint
"""

import logging
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from typing import Optional
from sqlalchemy.orm import Session
from agents.base_agent import BaseAgent
from database import get_db

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["chat"])
base_agent = BaseAgent()

class ChatRequest(BaseModel):
    message: str
    context: Optional[str] = None

@router.post("/chat")
async def chat(payload: ChatRequest, db: Session = Depends(get_db)):
    """Process chat message via AI (Gemini/Ollama) with live Neon DB context."""
    
    # Build tactical context from live database
    tactical_context = []
    
    try:
        # 1. Recent missions summary with risk scores
        from models import Mission, RiskAssessment
        recent_missions = (
            db.query(Mission, RiskAssessment)
            .outerjoin(RiskAssessment, Mission.id == RiskAssessment.mission_id)
            .order_by(Mission.created_at.desc())
            .limit(5)
            .all()
        )
        
        if recent_missions:
            tactical_context.append("RECENT MISSIONS:")
            for mission, risk in recent_missions:
                risk_score = f"{risk.risk_score:.0f}/100" if risk else "N/A"
                tactical_context.append(
                    f"- {mission.name} ({mission.mission_type}): Risk {risk_score}, Status {mission.status}"
                )
        
        # 2. Asset health summary
        from models import Asset
        assets = db.query(Asset).all()
        if assets:
            critical_assets = [a for a in assets if a.battery_health < 50 or a.status == "maintenance"]
            tactical_context.append(f"\nFLEET HEALTH: {len(assets)} total assets, {len(critical_assets)} need attention")
            if critical_assets:
                for a in critical_assets[:3]:  # Top 3
                    tactical_context.append(f"- {a.name}: Battery {a.battery_health}%, Status {a.status}")
        
        # 3. RAG lookup for doctrine questions
        msg_lower = payload.message.lower()
        if any(keyword in msg_lower for keyword in ["rule", "protocol", "sop", "colregs", "weather", "limit", "doctrine"]):
            from rag.rag_service import hybrid_search_sync
            rag_results = hybrid_search_sync(db, payload.message, top_k=2)
            if rag_results.get("results"):
                tactical_context.append("\nRELEVANT SOPs:")
                for r in rag_results["results"][:2]:
                    tactical_context.append(f"- {r['doc_name']} § {r['section_title']}: {r['content'][:100]}...")
    
    except Exception as ctx_error:
        logger.warning(f"[Chat] Failed to load tactical context: {ctx_error}")
        # Continue without context if DB query fails
    
    # Build system prompt with tactical context
    context_str = "\n".join(tactical_context) if tactical_context else "No live data available."
    
    system_prompt = (
        "You are ANVIKSHA, an AI military intelligence assistant embedded in the "
        "ANVIKSHAKA-X platform. You help operators analyze missions, interpret risk "
        "data, and understand asset health. Be helpful, professional, and concise. "
        "Always ground answers in the defence/naval domain.\n\n"
        f"LIVE TACTICAL DATA:\n{context_str}"
    )
    
    user_prompt = payload.message
    if payload.context:
        user_prompt = f"Context: {payload.context}\n\nQuestion: {payload.message}"

    logger.info(f"[Chat] Received message: {payload.message[:50]}...")
    ai_available = base_agent.is_ai_available()
    ai_provider = base_agent.get_ai_provider_name()
    ai_model = base_agent.ai_provider.get_selected_model() if hasattr(base_agent.ai_provider, 'get_selected_model') else None
    logger.info(f"[Chat] AI provider: {ai_provider}, available: {ai_available}, model: {ai_model}")
    
    fallback_reason = None
    
    if ai_available:
        logger.info(f"[Chat] Calling AI provider: {ai_provider} with model: {ai_model}")
        response_text = base_agent.call_llm(system_prompt, user_prompt, max_tokens=300)
        
        if response_text:
            logger.info(f"[Chat] AI response success: {len(response_text)} chars")
            return {
                "response": response_text, 
                "model": ai_model or ai_provider, 
                "ai_powered": True,
                "provider": ai_provider,
                "fallback_reason": None
            }
        else:
            logger.warning(f"[Chat] AI provider '{ai_provider}' returned empty response")
            fallback_reason = f"AI provider '{ai_provider}' with model '{ai_model}' returned empty response"
    else:
        fallback_reason = f"AI provider '{ai_provider}' is not available (no API key or initialization failed)"
        logger.info(f"[Chat] {fallback_reason}, using rule-based fallback")

    # Fallback logic with tactical context
    msg = payload.message.lower()
    if "risk" in msg:
        resp = "Risk is calculated based on threat level, weather, and duration. High threat and severe weather significantly increase the risk score. Check the Risk Dashboard for detailed breakdowns."
    elif "maintenance" in msg or "asset" in msg:
        resp = "Asset health is monitored via our RandomForest ML model. Check the Maintenance page to run predictive analysis on all assets."
    elif "mission" in msg:
        # Try to give specific answer about first mission
        if recent_missions:
            first = recent_missions[0]
            resp = f"The most recent mission is '{first.name}' ({first.mission_type}), status: {first.status}. It has a risk score of {getattr(first, 'risk_score', 'N/A')}."
        else:
            resp = "Missions are planned via the 5-agent pipeline. You can create one from the Mission Planner or use the Natural Language Commander."
    elif "hello" in msg or "hi" in msg or "hey" in msg:
        resp = "Greetings, Commander. I am ANVIKSHA, your AI assistant. How may I assist you today?"
    else:
        resp = f"I am currently operating in limited mode. {context_str[:200]}"
    
    return {
        "response": resp, 
        "model": "rule-based", 
        "ai_powered": False,
        "provider": "rule-based",
        "fallback_reason": fallback_reason
    }