"""
main.py
-------
FastAPI application entry point for ANVIKSHAKA-X.
"""

import os, sys, logging, httpx
from datetime import datetime
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from database import engine, Base, SessionLocal, enable_pgvector, DATABASE_URL
from models import Mission, Asset
from routers import mission, risk, maintenance, dashboard, chat, commander, knowledge, tools, mission_v2
from agents.base_agent import BaseAgent

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

_PROJECT_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _PROJECT_ROOT not in sys.path: sys.path.insert(0, _PROJECT_ROOT)

app = FastAPI(title="ANVIKSHAKA-X", version="2.0.0")

# CORS - allow frontend origins
# For development: http://localhost:5173
# For production: FRONTEND_URL environment variable
frontend_url = os.getenv("FRONTEND_URL", "")
allowed_origins = [
    "http://localhost:5173",  # Local dev
    "http://localhost:3000",  # Alternative local dev
    "https://anvikshaka-x-frontend.vercel.app",  # Production frontend
]

# Add custom frontend URL if provided
if frontend_url and frontend_url not in allowed_origins:
    allowed_origins.append(frontend_url)
    logger.info(f"[CORS] Added custom frontend URL: {frontend_url}")

logger.info(f"[CORS] Allowed origins: {allowed_origins}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(mission.router)
app.include_router(mission_v2.router, prefix="/api/v2/missions", tags=["Mission V2 (LangGraph)"])
app.include_router(risk.router)
app.include_router(maintenance.router)
app.include_router(dashboard.router)
app.include_router(chat.router)
app.include_router(commander.router)
app.include_router(knowledge.router)
app.include_router(tools.router)

@app.on_event("startup")
async def startup_init():
    """Initialize on startup - serverless compatible."""
    logger.info("[Startup] ========================================")
    logger.info("[Startup] ANVIKSHAKA-X backend initializing...")
    logger.info("[Startup] ========================================")
    
    # Mask database password in startup log
    db_url = os.getenv('DATABASE_URL', 'sqlite:///./anvikshaka.db')
    if db_url.startswith('postgresql'):
        # Mask password: postgresql://user:PASSWORD@host/db -> postgresql://user:***@host/db
        import re
        masked_url = re.sub(r'://([^:]+):([^@]+)@', r'://\1:***@', db_url)
        logger.info(f"[Startup] Database URL: {masked_url[:60]}...")
    else:
        logger.info(f"[Startup] Database URL: {db_url[:30]}")
    
    # Log AI configuration
    logger.info(f"[Startup] AI_PROVIDER: {os.getenv('AI_PROVIDER', 'auto')}")
    logger.info(f"[Startup] GEMINI_API_KEY present: {bool(os.getenv('GEMINI_API_KEY'))}")
    logger.info(f"[Startup] GEMINI_MODEL: {os.getenv('GEMINI_MODEL', 'gemini-pro')}")
    
    # Initialize AI provider to trigger configuration logging
    try:
        base_agent = BaseAgent()
        logger.info(f"[Startup] Active AI provider: {base_agent.get_ai_provider_name()}")
        logger.info(f"[Startup] AI available: {base_agent.is_ai_available()}")
    except Exception as e:
        logger.error(f"[Startup] AI initialization failed: {e}")
    
    # On Vercel, skip expensive startup DDL (tables/pgvector/seed already exist in Neon)
    # Unless FORCE_INIT_DB=true (for local dev or one-time production setup)
    is_vercel = bool(os.getenv("VERCEL"))
    force_init = os.getenv("FORCE_INIT_DB", "false").lower() == "true"
    
    if is_vercel and not force_init:
        logger.info("[Startup] Vercel serverless mode: skipping startup DDL (FORCE_INIT_DB not set)")
        logger.info("[Startup] Assuming Neon DB already initialized (tables, pgvector, seed)")
    else:
        # Local dev or forced init: run full startup initialization
        try:
            logger.info("[Startup] Creating database tables...")
            Base.metadata.create_all(bind=engine)
            logger.info("[Startup] Database tables created successfully")
            
            # Enable pgvector for RAG (Step 3)
            pgvector_enabled = enable_pgvector()
            if pgvector_enabled:
                logger.info("[Startup] pgvector extension ready for RAG")
            
            # Only seed if explicitly enabled
            if os.getenv("SEED_DATABASE", "false").lower() == "true":
                seed_database()
                logger.info("[Startup] Database seeded")
            else:
                logger.info("[Startup] Database seeding disabled (SEED_DATABASE not set)")
        except Exception as e:
            logger.error(f"[Startup] Initialization failed: {e}", exc_info=True)
            # Don't crash the app - let individual endpoints handle DB errors
    
    logger.info("[Startup] ========================================")
    logger.info("[Startup] Initialization complete")
    logger.info("[Startup] ========================================")

@app.get("/")
async def root():
    return {"system": "ANVIKSHAKA-X", "status": "online", "version": "2.0.0"}

@app.get("/api/routes")
async def list_routes():
    """Debug endpoint to list all registered routes."""
    routes = []
    for route in app.routes:
        if hasattr(route, "methods") and hasattr(route, "path"):
            routes.append({
                "path": route.path,
                "methods": list(route.methods),
                "name": route.name
            })
    return {"routes": sorted(routes, key=lambda x: x["path"])}

@app.get("/api/health")
async def health(test_ai: bool = False):
    """Health check endpoint with comprehensive system status.
    
    Args:
        test_ai: If True, runs a live AI test (consumes quota). Default: False.
    """
    from sqlalchemy import text
    import os
    from fastapi import Query
    
    health_status = {
        "status": "healthy", 
        "timestamp": datetime.utcnow().isoformat(),
    }
    
    # Test database connectivity
    try:
        db = SessionLocal()
        db.execute(text("SELECT 1"))
        db.close()
        health_status["database"] = "connected"
        health_status["database_type"] = "postgresql" if DATABASE_URL.startswith("postgresql") else "sqlite"
    except Exception as e:
        logger.error(f"[Health] Database check failed: {e}")
        health_status["database"] = "error"
        health_status["database_error"] = str(e)
        health_status["status"] = "degraded"
    
    # Test pgvector extension
    if DATABASE_URL.startswith("postgresql"):
        try:
            db = SessionLocal()
            result = db.execute(text("SELECT extname FROM pg_extension WHERE extname = 'vector';"))
            pgvector_enabled = result.fetchone() is not None
            db.close()
            health_status["pgvector_enabled"] = pgvector_enabled
        except Exception as e:
            logger.error(f"[Health] pgvector check failed: {e}")
            health_status["pgvector_enabled"] = False
    else:
        health_status["pgvector_enabled"] = False
    
    # Test AI provider (configuration only - no quota burn unless test_ai=true)
    try:
        base_agent = BaseAgent()
        ai_provider = base_agent.ai_provider
        ai_provider_name = base_agent.get_ai_provider_name()
        
        # Build providers object with structured info
        providers = {
            "gemini_configured": bool(ai_provider.gemini_api_key) if hasattr(ai_provider, 'gemini_api_key') else False,
            "openrouter_configured": bool(ai_provider.openrouter_api_key) if hasattr(ai_provider, 'openrouter_api_key') else False,
            "groq_configured": bool(ai_provider.groq_api_key) if hasattr(ai_provider, 'groq_api_key') else False,
            "ollama_reachable": False,
            "ollama_model": None,
            "active_provider": ai_provider_name,
        }
        
        # Check Ollama reachability (fast probe, no hanging)
        if hasattr(ai_provider, 'ollama_base_url') and hasattr(ai_provider, 'ollama_model'):
            try:
                probe_response = httpx.get(
                    f"{ai_provider.ollama_base_url}/api/tags",
                    timeout=1.5,
                    follow_redirects=False
                )
                if probe_response.status_code == 200:
                    providers["ollama_reachable"] = True
                    providers["ollama_model"] = ai_provider.ollama_model
                    providers["ollama_base_url"] = ai_provider.ollama_base_url
            except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPError, Exception):
                pass  # Ollama not reachable - leave as False
        
        health_status["providers"] = providers
        health_status["ai_provider"] = ai_provider_name
        health_status["ai_available"] = base_agent.is_ai_available()
        health_status["ai_model"] = ai_provider.get_selected_model() if hasattr(ai_provider, 'get_selected_model') else None
        
        # Only run live AI test if explicitly requested
        if test_ai and health_status["ai_available"] and health_status["ai_provider"] == "gemini":
            try:
                logger.info("[Health] Testing Gemini with tiny prompt (test_ai=true)...")
                test_response = base_agent.call_llm("You are a test assistant.", "Reply with: OK", max_tokens=10)
                if test_response:
                    health_status["ai_test"] = "success"
                    logger.info(f"[Health] AI test SUCCESS: {len(test_response)} chars")
                else:
                    health_status["ai_test"] = "empty_response"
                    logger.warning(f"[Health] AI test returned empty response")
            except Exception as test_err:
                health_status["ai_test"] = f"error: {type(test_err).__name__}"
                health_status["ai_available"] = False
                logger.error(f"[Health] AI test call failed: {type(test_err).__name__}: {test_err}")
        else:
            health_status["ai_test"] = "skipped (not requested)"
            
    except Exception as e:
        logger.error(f"[Health] AI provider check failed: {e}")
        health_status["ai_provider"] = "error"
        health_status["ai_available"] = False
        health_status["ai_error"] = str(e)
        health_status["ai_test"] = f"error: {type(e).__name__}"
    
    # Test ML model
    try:
        import sys
        sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
        try:
            from ml_engine.predict import predict_failure, _model, _load_model
        except ImportError:
            from ml.predict import predict_failure, _model, _load_model
        
        # Try to load model
        model = _load_model()
        
        health_status["ml_model_loaded"] = model is not None
        if model is not None:
            health_status["ml_model_type"] = type(model).__name__
        else:
            health_status["ml_model_type"] = "heuristic_fallback"
    except Exception as e:
        logger.error(f"[Health] ML model check failed: {e}")
        health_status["ml_model_loaded"] = False
        health_status["ml_model_error"] = str(e)
    
    return health_status

@app.post("/api/seed")
async def trigger_seed():
    """Manually trigger database seeding (for production setup)."""
    try:
        seed_database()
        return {
            "status": "success",
            "message": "Database seeded with sample data",
            "timestamp": datetime.utcnow().isoformat()
        }
    except Exception as e:
        logger.error(f"[Seed] Failed to seed database: {e}", exc_info=True)
        return {
            "status": "error",
            "message": str(e),
            "timestamp": datetime.utcnow().isoformat()
        }

def seed_database():
    """Seed database with sample data (idempotent)."""
    db = SessionLocal()
    try:
        # Seed assets
        if db.query(Asset).count() == 0:
            sample_assets = [
                Asset(name="Drone Alpha", asset_type="drone", battery_health=85.0, operating_hours=120, mission_count=18, status="active"),
                Asset(name="Drone Bravo", asset_type="drone", battery_health=62.0, operating_hours=280, mission_count=35, status="active"),
                Asset(name="Drone Charlie", asset_type="drone", battery_health=91.0, operating_hours=55, mission_count=8, status="active"),
                Asset(name="AUV-01 Neptune", asset_type="auv", battery_health=78.0, operating_hours=190, mission_count=22, status="active"),
                Asset(name="AUV-02 Poseidon", asset_type="auv", battery_health=45.0, operating_hours=350, mission_count=47, status="maintenance"),
                Asset(name="Torpedo T-90", asset_type="torpedo", battery_health=100.0, operating_hours=5, mission_count=2, status="active"),
                Asset(name="Launcher VLS-01", asset_type="launcher", battery_health=95.0, operating_hours=80, mission_count=12, status="active"),
            ]
            db.add_all(sample_assets)
            db.commit()
            logger.info("[SEED] 7 sample assets inserted.")
        
        # Seed sample missions
        if db.query(Mission).count() == 0:
            from datetime import datetime, timedelta
            sample_missions = [
                Mission(
                    name="Operation Sea Hawk",
                    mission_type="Reconnaissance",
                    duration_hours=6,
                    threat_level="medium",
                    weather="moderate",
                    num_drones=2,
                    num_auvs=1,
                    num_torpedoes=0,
                    num_launchers=0,
                    status="completed",
                    created_at=datetime.utcnow() - timedelta(days=3)
                ),
                Mission(
                    name="Coastal Patrol Alpha",
                    mission_type="Patrol",
                    duration_hours=12,
                    threat_level="low",
                    weather="calm",
                    num_drones=3,
                    num_auvs=1,
                    num_torpedoes=0,
                    num_launchers=0,
                    status="active",
                    created_at=datetime.utcnow() - timedelta(days=1)
                ),
                Mission(
                    name="Strike Mission Delta",
                    mission_type="Strike",
                    duration_hours=4,
                    threat_level="high",
                    weather="severe",
                    num_drones=1,
                    num_auvs=0,
                    num_torpedoes=2,
                    num_launchers=1,
                    status="planned",
                    created_at=datetime.utcnow() - timedelta(hours=6)
                ),
            ]
            db.add_all(sample_missions)
            db.commit()
            logger.info("[SEED] 3 sample missions inserted.")
            
    except Exception as e:
        logger.error(f"[SEED] Failed to seed database: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    # Local development only
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)