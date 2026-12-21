"""
test_step2.py
-------------
Verification script for Step 2 upgrades:
1. Neon PostgreSQL + pgvector
2. Gemini AI with free-tier model support
3. Real ML model loaded
4. .env file ignored by git

Run from backend directory: python test_step2.py
"""

import os
import sys
from pathlib import Path

# Add parent directory to path for ml imports
sys.path.insert(0, str(Path(__file__).parent.parent))

print("=" * 70)
print(" ANVIKSHAKA-X Step 2 Verification")
print("=" * 70)
print()

# =============================================================================
# TEST 1: Git .env Protection
# =============================================================================
print("TEST 1: Verify .env is ignored by git")
print("-" * 70)

try:
    import subprocess
    result = subprocess.run(
        ["git", "check-ignore", "-v", "backend/.env"],
        capture_output=True,
        text=True,
        cwd=Path(__file__).parent.parent
    )
    
    if result.returncode == 0 and "backend/.env" in result.stdout:
        print("[PASS] backend/.env is properly ignored by git")
        print(f"  Rule: {result.stdout.strip()}")
    else:
        print("[FAIL] backend/.env is NOT ignored!")
        print("  This is a security risk - add it to .gitignore immediately")
except Exception as e:
    print(f"[WARN] Could not check git ignore status: {e}")

print()

# =============================================================================
# TEST 2: Database Connection + pgvector
# =============================================================================
print("TEST 2: Neon PostgreSQL + pgvector Extension")
print("-" * 70)

try:
    from dotenv import load_dotenv
    load_dotenv()
    
    from database import engine, DATABASE_URL, enable_pgvector, Base
    from sqlalchemy import text
    
    # Check database type
    if DATABASE_URL.startswith("postgresql"):
        print(f"[INFO] Database type: PostgreSQL (Neon)")
        print(f"  Host: {DATABASE_URL.split('@')[1].split('/')[0] if '@' in DATABASE_URL else '***'}")
    else:
        print(f"[WARN] Database type: SQLite (local fallback)")
        print(f"  Note: This will switch to PostgreSQL on Vercel")
    
    # Test 2a: Connection
    print()
    print("  Test 2a: Database connection...")
    with engine.connect() as conn:
        result = conn.execute(text("SELECT 1"))
        assert result.fetchone()[0] == 1
        print("  [PASS] Database connection successful")
    
    # Test 2b: pgvector extension (only for PostgreSQL)
    if DATABASE_URL.startswith("postgresql"):
        print()
        print("  Test 2b: pgvector extension...")
        pgvector_ok = enable_pgvector()
        
        # Verify extension exists and get version
        with engine.connect() as conn:
            result = conn.execute(text("SELECT extname, extversion FROM pg_extension WHERE extname = 'vector';"))
            row = result.fetchone()
            
            if row:
                print(f"  [PASS] pgvector extension enabled")
                print(f"    Extension: {row[0]}")
                print(f"    Version: {row[1]}")
            else:
                print("  [FAIL] pgvector extension not found in pg_extension")
        
        # Test 2c: Create all tables
        print()
        print("  Test 2c: Create database tables...")
        Base.metadata.create_all(bind=engine)
        
        # Verify tables exist
        with engine.connect() as conn:
            result = conn.execute(text("""
                SELECT table_name FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name IN ('missions', 'assets', 'agent_logs', 'risk_assessments', 'maintenance_predictions')
                ORDER BY table_name;
            """))
            tables = [row[0] for row in result.fetchall()]
            
            expected_tables = ['agent_logs', 'assets', 'maintenance_predictions', 
                             'missions', 'risk_assessments']
            
            if all(t in tables for t in expected_tables):
                print(f"  [PASS] All {len(expected_tables)} tables created successfully")
                print(f"    Tables: {', '.join(expected_tables)}")
            else:
                missing = [t for t in expected_tables if t not in tables]
                print(f"  [FAIL] Missing tables: {missing}")
                print(f"    Found: {tables}")
    else:
        print()
        print("  [SKIP] pgvector and table tests (not using PostgreSQL)")
    
except Exception as e:
    print(f"[FAIL] Database test failed")
    print(f"  Error: {type(e).__name__}: {e}")

print()

# =============================================================================
# TEST 3: Gemini AI Integration
# =============================================================================
print("TEST 3: Gemini AI Integration (Free Tier)")
print("-" * 70)

try:
    from ai_provider import get_ai_provider
    from pydantic import BaseModel
    
    ai = get_ai_provider()
    
    # Check provider
    provider_name = ai.get_active_provider()
    is_available = ai.is_ai_available()
    model_name = ai.get_selected_model()
    
    print(f"  Provider: {provider_name}")
    print(f"  Available: {is_available}")
    print(f"  Model: {model_name}")
    
    # Check key type
    api_key = os.getenv("GEMINI_API_KEY", "")
    if api_key:
        key_prefix = api_key[:20] if len(api_key) > 20 else api_key[:10]
        print(f"  Key present: {key_prefix}... ({len(api_key)} chars)")
    else:
        print("  [WARN] No API key configured")
    
    if is_available and provider_name in ["gemini", "openrouter", "groq"]:
        # Test 3a: Basic text generation
        print()
        print("  Test 3a: Basic text generation...")
        response = ai.call_ai(
            system_prompt="You are a helpful assistant.",
            user_prompt="Say 'Hello from ANVIKSHAKA-X!' in one short sentence.",
            max_tokens=50
        )
        
        if response and len(response) > 5:
            print(f"  [PASS] Text generation working ({len(response)} chars)")
            print(f"    Response: {response[:80]}{'...' if len(response) > 80 else ''}")
            
            # Test 3b: Structured output with Pydantic (Gemini only)
            if provider_name == "gemini":
                print()
                print("  Test 3b: Structured JSON output (Pydantic)...")
                
                class MissionStatus(BaseModel):
                    status: str
                    confidence: float
                    recommendation: str
                
                structured_response = ai.call_ai_structured(
                    system_prompt="You are a naval mission analyst.",
                    user_prompt="Analyze a coastal patrol mission. Return JSON with status (ready/warning/critical), confidence (0.0-1.0), and a brief recommendation.",
                    response_model=MissionStatus,
                    max_tokens=150
                )
                
                if structured_response:
                    print(f"  [PASS] Structured output working")
                    print(f"    Status: {structured_response.status}")
                    print(f"    Confidence: {structured_response.confidence}")
                    print(f"    Recommendation: {structured_response.recommendation[:60]}...")
                else:
                    print("  [WARN] Structured output returned None")
            else:
                print()
                print(f"  [SKIP] Structured output (only supported with Gemini, using {provider_name})")
        else:
            print(f"  [FAIL] AI returned empty or invalid response")
            print(f"    Response: '{response}'")
    elif provider_name == "rule-based":
        print("[SKIP] AI not configured (using rule-based fallback)")
    else:
        print(f"[SKIP] Using {provider_name} provider")
    
except Exception as e:
    print(f"[FAIL] AI test failed")
    print(f"  Error: {type(e).__name__}: {e}")
    import traceback
    traceback.print_exc()

print()

# =============================================================================
# TEST 4: ML Model Loading
# =============================================================================
print("TEST 4: Real ML Model (maintenance_model.pkl)")
print("-" * 70)

try:
    from ml.predict import predict_failure, _load_model
    
    # Load model
    model = _load_model()
    
    if model is not None:
        print(f"[PASS] ML model loaded successfully")
        print(f"  Model type: {type(model).__name__}")
        print(f"  Model file: ml/models/maintenance_model.pkl")
        
        # Check sklearn version match
        import sklearn
        print(f"  sklearn version: {sklearn.__version__}")
        
        # Test prediction
        test_asset = {
            "battery_health": 45.0,
            "operating_hours": 350,
            "mission_count": 47,
            "temperature": 35.0,
            "humidity": 60.0,
            "vibration_level": 5.5,
            "pressure": 1.0,
        }
        
        failure_prob = predict_failure(test_asset)
        
        print()
        print("  Testing prediction on sample asset:")
        print(f"    Battery: {test_asset['battery_health']}%, Hours: {test_asset['operating_hours']}, Missions: {test_asset['mission_count']}")
        print(f"    Predicted failure probability: {failure_prob:.4f} ({failure_prob * 100:.2f}%)")
        
        if 0 <= failure_prob <= 1:
            print("  [PASS] Model returned valid probability")
        else:
            print(f"  [FAIL] Invalid probability {failure_prob} (should be 0-1)")
    else:
        print("[FAIL] ML model is None (using heuristic fallback)")
        print("  Run: cd ml && python train_model.py")
    
except Exception as e:
    print(f"[FAIL] ML model test failed")
    print(f"  Error: {type(e).__name__}: {e}")

print()

# =============================================================================
# Summary
# =============================================================================
print("=" * 70)
print(" Verification Complete")
print("=" * 70)
print()
print("Next steps:")
print("  1. All tests should show [PASS] before moving to Step 3")
print("  2. If any tests failed, review errors above")
print("  3. Start backend: python main.py")
print("  4. Test /api/health endpoint: http://localhost:8000/api/health")
print()
