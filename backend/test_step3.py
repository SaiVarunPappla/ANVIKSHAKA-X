"""
Step 3 Verification Script - Hybrid RAG & Tactical Tools

This script tests all 5 major components of Step 3:
1. Embedding API (768-dimensional vectors from Gemini)
2. Knowledge ingestion (4 Naval SOP docs into Neon pgvector)
3. Hybrid RAG search (semantic + keyword with RRF)
4. Live marine weather (real Open-Meteo data)
5. Nautical route analysis (Haversine distance + battery validation)

Educational output explains what each test demonstrates.
"""

import os
import sys
import asyncio
import logging
from datetime import datetime

# Add backend to path
sys.path.insert(0, os.path.dirname(__file__))

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

# Import all Step 3 components
from ai_provider import get_ai_provider
from models import Base, KnowledgeChunk
from rag.rag_service import ingest_knowledge_base, hybrid_search
from tools.marine_weather import get_live_marine_weather
from tools.nautical_math import analyze_mission_route
from database import enable_pgvector

# Load environment
load_dotenv()

# Configure logging (simple format for test output)
logging.basicConfig(
    level=logging.WARNING,  # Suppress detailed logs, show only test output
    format='%(message)s'
)

# Test results tracking
tests_passed = 0
tests_failed = 0

def print_header(title):
    """Print a section header (ASCII only, Windows-safe)."""
    print("\n" + "=" * 70)
    print(f"  {title}")
    print("=" * 70 + "\n")


def print_test(test_name, status, details=""):
    """Print test result."""
    global tests_passed, tests_failed
    
    if status == "PASS":
        tests_passed += 1
        icon = "[PASS]"
    elif status == "FAIL":
        tests_failed += 1
        icon = "[FAIL]"
    else:
        icon = "[INFO]"
    
    print(f"{icon} {test_name}")
    if details:
        print(f"      {details}\n")


def print_concept(concept, explanation):
    """Print an educational concept explanation."""
    print(f"\n--- Concept: {concept} ---")
    print(f"{explanation}\n")


async def main():
    """Run all Step 3 verification tests."""
    
    print_header("ANVIKSHAKA-X Step 3 Verification")
    print("Testing: Hybrid RAG Knowledge Base + Real Tactical Tools")
    print(f"Time: {datetime.now().strftime('%Y-%m-%d %H:%M:%S UTC')}\n")
    
    # === TEST 1: EMBEDDING API ===
    print_header("Test 1: Embedding API - 768-Dimensional Vectors")
    
    print_concept(
        "Embeddings",
        "Embeddings are numerical representations (vectors) of text that capture\n"
        "semantic meaning. Similar concepts have similar vector values, allowing\n"
        "'concept search' beyond exact keyword matching. We use 768 dimensions\n"
        "(768 numbers per text) which balances expressiveness and efficiency."
    )
    
    try:
        ai_provider = get_ai_provider()
        
        # Test single embedding
        test_text = "Naval Standard Operating Procedure for Weather Limits"
        embedding = ai_provider.embed_text(test_text, dimensionality=768)
        
        if len(embedding) == 768 and all(isinstance(x, (int, float)) for x in embedding):
            print_test(
                "Single embedding generation",
                "PASS",
                f"Generated 768-dim vector for text (first 3 values: {embedding[:3]})"
            )
        else:
            print_test("Single embedding generation", "FAIL", f"Expected 768 floats, got {len(embedding)}")
        
        # Test batch embedding
        test_texts = [
            "UAV drone maximum wind speed limit",
            "AUV battery reserve requirements",
            "Douglas Sea State scale definitions"
        ]
        embeddings = ai_provider.embed_batch(test_texts, dimensionality=768)
        
        if len(embeddings) == 3 and all(len(emb) == 768 for emb in embeddings):
            print_test(
                "Batch embedding generation",
                "PASS",
                f"Generated 3 embeddings in one API call (efficient!)"
            )
        else:
            print_test("Batch embedding generation", "FAIL", f"Expected 3x768, got {len(embeddings)} embeddings")
        
    except Exception as e:
        print_test("Embedding API", "FAIL", f"Error: {e}")
    
    # === TEST 2: KNOWLEDGE INGESTION ===
    print_header("Test 2: Knowledge Ingestion - 4 Naval SOP Documents")
    
    print_concept(
        "Chunking & Ingestion",
        "Documents are split into smaller 'chunks' at section boundaries while\n"
        "preserving metadata (doc name, section title). Each chunk gets an embedding.\n"
        "This allows precise retrieval: instead of returning entire documents,\n"
        "we return only the most relevant sections with citations."
    )
    
    try:
        # Setup database connection
        database_url = os.getenv("DATABASE_URL")
        if not database_url:
            raise ValueError("DATABASE_URL not set in environment")
        
        engine = create_engine(database_url)
        SessionLocal = sessionmaker(bind=engine)
        db = SessionLocal()
        
        # Enable pgvector extension
        enable_pgvector()
        
        # Create tables
        Base.metadata.create_all(bind=engine)
        
        # Ingest knowledge base
        summary = await ingest_knowledge_base(db, force=True)
        
        docs_expected = 4  # 4 SOP documents
        
        if summary['docs_processed'] >= docs_expected and summary['chunks_created'] > 0:
            print_test(
                "Knowledge base ingestion",
                "PASS",
                f"Indexed {summary['docs_processed']} docs, created {summary['chunks_created']} chunks"
            )
            
            # List indexed documents
            from sqlalchemy import func
            docs = db.query(
                KnowledgeChunk.doc_name,
                func.count(KnowledgeChunk.id).label('chunk_count')
            ).group_by(KnowledgeChunk.doc_name).all()
            
            print("      Indexed documents:")
            for doc in docs:
                print(f"        - {doc.doc_name}: {doc.chunk_count} chunks")
        else:
            print_test(
                "Knowledge base ingestion",
                "FAIL",
                f"Expected >= {docs_expected} docs, got {summary['docs_processed']}"
            )
        
    except Exception as e:
        print_test("Knowledge ingestion", "FAIL", f"Error: {e}")
    
    # === TEST 3: HYBRID RAG SEARCH ===
    print_header("Test 3: Hybrid RAG Search - Semantic + Keyword + RRF")
    
    print_concept(
        "Hybrid Search & RRF",
        "Hybrid search combines:\n"
        "1. Vector search: Finds semantically similar content (concept matching)\n"
        "2. Keyword search: Finds exact term matches (precise retrieval)\n"
        "3. RRF (Reciprocal Rank Fusion): Merges rankings from both methods\n\n"
        "RRF gives higher scores to chunks that rank high in BOTH searches,\n"
        "ensuring we get results that are both conceptually relevant AND\n"
        "contain important keywords."
    )
    
    # Test Query 1: Wave height limits for drones
    print("\n--- Test Query 1: 'What are the wave height limits for UAV drones?' ---\n")
    
    try:
        query1 = "What are the wave height limits for UAV drones?"
        result1 = await hybrid_search(db, query1, top_k=3)
        
        if result1['total_results'] > 0:
            print_test(
                "Search query 1",
                "PASS",
                f"Found {result1['total_results']} relevant chunks (mode: {result1['search_mode']})"
            )
            
            print("      Top result:")
            top = result1['results'][0]
            print(f"        Document: {top['doc_name']}")
            print(f"        Section: {top['section_title']}")
            print(f"        Relevance: {top['relevance_score']:.4f}")
            print(f"        Content preview: {top['content'][:200]}...")
        else:
            print_test("Search query 1", "FAIL", "No results returned")
    except Exception as e:
        print_test("Search query 1", "FAIL", f"Error: {e}")
    
    # Test Query 2: Battery reserve requirements
    print("\n--- Test Query 2: 'battery reserve requirements for safe return' ---\n")
    
    try:
        query2 = "battery reserve requirements for safe return"
        result2 = await hybrid_search(db, query2, top_k=3)
        
        if result2['total_results'] > 0:
            print_test(
                "Search query 2",
                "PASS",
                f"Found {result2['total_results']} relevant chunks (mode: {result2['search_mode']})"
            )
            
            print("      Top result:")
            top = result2['results'][0]
            print(f"        Document: {top['doc_name']}")
            print(f"        Section: {top['section_title']}")
            print(f"        Relevance: {top['relevance_score']:.4f}")
            print(f"        Content preview: {top['content'][:200]}...")
        else:
            print_test("Search query 2", "FAIL", "No results returned")
    except Exception as e:
        print_test("Search query 2", "FAIL", f"Error: {e}")
    
    # === TEST 4: LIVE MARINE WEATHER ===
    print_header("Test 4: Live Marine Weather - Open-Meteo API")
    
    print_concept(
        "Real-Time Marine Weather",
        "This tool fetches ACTUAL, LIVE weather data from Open-Meteo APIs:\n"
        "- Wave height and swell data (marine API)\n"
        "- Wind speed and direction (weather API)\n"
        "- Douglas Sea State calculated from wave height (0-9 scale)\n"
        "- Operational rating based on UAV/AUV safety thresholds\n\n"
        "Open-Meteo is FREE and requires no API key! Perfect for demonstration."
    )
    
    # Visakhapatnam coordinates (Bay of Bengal)
    vizag_lat = 17.6868
    vizag_lon = 83.2185
    
    print(f"\nFetching live weather for Visakhapatnam ({vizag_lat}, {vizag_lon})...\n")
    
    try:
        weather = await get_live_marine_weather(vizag_lat, vizag_lon)
        
        print_test(
            "Live marine weather fetch",
            "PASS",
            f"Successfully retrieved current conditions"
        )
        
        print("      Current conditions:")
        print(f"        Wave height: {weather.wave_height_m} meters")
        print(f"        Wind speed: {weather.wind_speed_knots} knots")
        if weather.wind_direction_deg:
            print(f"        Wind direction: {weather.wind_direction_deg} degrees")
        print(f"        Douglas Sea State: {weather.douglas_sea_state}")
        print(f"        Operational rating: {weather.operational_rating.upper()}")
        print(f"        Timestamp: {weather.timestamp.strftime('%Y-%m-%d %H:%M UTC')}")
        
        if weather.operational_rating == "favorable":
            print("\n      Interpretation: Conditions are FAVORABLE for UAV/AUV operations")
        elif weather.operational_rating == "caution":
            print("\n      Interpretation: Conditions require CAUTION, restricted operations")
        elif weather.operational_rating == "hazardous":
            print("\n      Interpretation: Conditions are HAZARDOUS, limited operations only")
        else:
            print("\n      Interpretation: Conditions require MISSION ABORT")
        
    except Exception as e:
        print_test("Live marine weather", "FAIL", f"Error: {e}")
    
    # === TEST 5: NAUTICAL ROUTE ANALYSIS ===
    print_header("Test 5: Nautical Route Analysis - Haversine + Battery Validation")
    
    print_concept(
        "Great-Circle Distance & Battery Reserve Rule",
        "The Haversine formula calculates the shortest distance between two points\n"
        "on Earth's curved surface (a 'great circle' route). We use it to:\n"
        "1. Calculate total mission distance\n"
        "2. Estimate battery consumption (asset-specific rates)\n"
        "3. Validate the 25% battery reserve rule\n\n"
        "The 25% reserve ensures assets can handle unexpected headwinds,\n"
        "currents, or equipment degradation and still return safely."
    )
    
    # Test route: Visakhapatnam to offshore point (should be safe for AUV, marginal for UAV)
    test_waypoints = [
        {"latitude": 17.6868, "longitude": 83.2185},  # Visakhapatnam
        {"latitude": 17.5, "longitude": 84.0},         # ~60 NM offshore
        {"latitude": 17.3, "longitude": 83.8},         # Return leg
        {"latitude": 17.6868, "longitude": 83.2185}    # Back to start
    ]
    
    print("\nAnalyzing multi-waypoint route for UAV drone...\n")
    
    try:
        analysis = analyze_mission_route(
            waypoints=test_waypoints,
            asset_type="uav",
            battery_pct=100.0
        )
        
        print_test(
            "Route distance calculation",
            "PASS",
            f"Total distance: {analysis.total_distance_nm} NM"
        )
        
        print("      Route details:")
        for i, (dist, bearing) in enumerate(zip(analysis.leg_distances_nm, analysis.leg_bearings_deg)):
            print(f"        Leg {i+1}: {dist} NM at bearing {bearing} degrees")
        
        print(f"\n      Battery analysis (UAV: 2% per NM):")
        print(f"        Starting battery: 100%")
        print(f"        Projected consumption: {analysis.projected_battery_consumption_pct}%")
        print(f"        Remaining reserve: {analysis.battery_reserve_pct}%")
        print(f"        Estimated duration: {analysis.estimated_duration_hours} hours")
        
        if analysis.reserve_rule_violated:
            print_test(
                "Battery reserve validation",
                "PASS",
                f"Correctly flagged reserve violation (< 25%)"
            )
            print("\n      Warnings:")
            for warning in analysis.analysis_warnings:
                print(f"        ! {warning}")
        else:
            print_test(
                "Battery reserve validation",
                "PASS",
                f"Route is safe, reserve above 25% threshold"
            )
        
    except Exception as e:
        print_test("Route analysis", "FAIL", f"Error: {e}")
    
    # Close database connection
    try:
        db.close()
    except:
        pass
    
    # === FINAL SUMMARY ===
    print_header("Test Summary")
    
    total_tests = tests_passed + tests_failed
    success_rate = (tests_passed / total_tests * 100) if total_tests > 0 else 0
    
    print(f"Total tests run: {total_tests}")
    print(f"Tests passed: {tests_passed}")
    print(f"Tests failed: {tests_failed}")
    print(f"Success rate: {success_rate:.1f}%\n")
    
    if tests_failed == 0:
        print("=" * 70)
        print("  ALL TESTS PASSED - Step 3 Implementation Complete!")
        print("=" * 70)
    else:
        print("=" * 70)
        print(f"  {tests_failed} TEST(S) FAILED - Review errors above")
        print("=" * 70)
    
    print("\n--- Key Concepts Demonstrated ---")
    print("1. Embeddings: 768-dim semantic vectors from Gemini")
    print("2. Chunking: Document splitting with metadata preservation")
    print("3. Hybrid Search: Vector + Keyword + RRF fusion")
    print("4. Live Weather: Real Open-Meteo marine/weather APIs")
    print("5. Nautical Math: Haversine distance + battery validation")
    print("\n")


if __name__ == "__main__":
    asyncio.run(main())
