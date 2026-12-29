# Tasks - Hybrid RAG & Tactical Tools

## Build Order Summary

This document outlines the implementation sequence for Step 3: Hybrid RAG Knowledge Base and Real Tactical Tools.

### Task 1: Verify Gemini Embedding Model
**Goal:** Confirm available Gemini embedding model that supports `embedContent`

**Steps:**
1. Create quick test script to list Gemini models via `client.models.list()`
2. Verify at least one model supports `embedContent` method
3. Document the model name for integration

**Validation:** Script prints available embedding model name

---

### Task 2: Extend AI Provider with Embedding API
**Goal:** Add embedding generation functions to `backend/ai_provider.py`

**Files:**
- `backend/ai_provider.py` (extend existing `AIProvider` class)

**Implementation:**
1. Add `verify_embedding_model()` method (runtime model discovery)
2. Add `embed_text(text: str)` method (single embedding, 768-dim)
3. Add `embed_batch(texts: list[str])` method (batch embeddings, 768-dim)
4. Use `output_dimensionality=768` for compact vectors
5. Add error handling with clear exceptions

**Validation:** 
- Call `embed_text("test query")` returns 768-float list
- Call `embed_batch(["query1", "query2"])` returns 2 vectors

---

### Task 3: Create Naval SOP Knowledge Base
**Goal:** Write 4 realistic naval doctrine Markdown documents

**Files:**
- `backend/knowledge_base/01_weather_sea_state_limits.md`
- `backend/knowledge_base/02_asset_operational_envelopes.md`
- `backend/knowledge_base/03_maritime_colregs_navigation.md`
- `backend/knowledge_base/04_emergency_contingency_protocols.md`

**Content Requirements:**
- Douglas Sea State scale (0-9) with wave heights
- UAV, AUV, surface vessel operational limits
- Battery reserve rules (25% minimum)
- Wind speed, wave height, depth thresholds
- Markdown formatting with clear section headers

**Validation:** All 4 files exist, well-structured, realistic values

---

### Task 4: Add KnowledgeChunk Database Model
**Goal:** Define SQLAlchemy model for storing document chunks with embeddings

**Files:**
- `backend/models.py` (add new model)

**Implementation:**
1. Import `pgvector.sqlalchemy.Vector`
2. Define `KnowledgeChunk` model with:
   - `id`, `doc_name`, `section_title`, `chunk_index`
   - `content` (text), `embedding` (Vector(768))
   - `created_at` (timestamp)
3. Add indexes: `doc_name` (B-tree), `embedding` (HNSW), `content` (GIN full-text)

**Validation:** Model compiles, table created in Neon PostgreSQL

---

### Task 5: Implement RAG Service
**Goal:** Build chunking, ingestion, and hybrid search logic

**Files:**
- `backend/rag/rag_service.py` (new module)

**Implementation:**
1. **MarkdownChunker class:**
   - Split by section headers (`#`, `##`, `###`, etc.)
   - Max 1000 chars per chunk, 100-char overlap
   - Preserve `doc_name`, `section_title`, `chunk_index`

2. **ingest_knowledge_base() function:**
   - Scan `backend/knowledge_base/*.md`
   - Skip already-indexed docs (unless `force=True`)
   - Chunk documents, batch-generate embeddings
   - Insert into `KnowledgeChunk` table
   - Return summary (docs processed, chunks created, errors)

3. **hybrid_search() function:**
   - Generate query embedding
   - Perform vector search (pgvector cosine distance)
   - Perform keyword search (PostgreSQL full-text)
   - Merge with Reciprocal Rank Fusion (k=60)
   - Fallback to keyword-only if embedding fails
   - Return top-k results with citations

**Validation:** 
- Ingest 4 docs creates ~20-50 chunks
- Search "wave height limit for UAVs" returns relevant section

---

### Task 6: Create Knowledge Base API Router
**Goal:** Expose RAG system via REST endpoints

**Files:**
- `backend/routers/knowledge.py` (new router)
- `backend/main.py` (register router)

**Endpoints:**
- `GET /api/knowledge/documents` → list indexed docs with chunk counts
- `POST /api/knowledge/ingest?force=false` → trigger ingestion
- `POST /api/knowledge/upload` → upload new .md/.txt file (2MB max, UTF-8)
- `POST /api/knowledge/search` → hybrid search with query + top_k

**Validation:** 
- `/documents` returns 4 docs after ingestion
- `/search` with query returns relevant chunks with scores

---

### Task 7: Build Marine Weather Tool
**Goal:** Fetch live ocean conditions from Open-Meteo APIs

**Files:**
- `backend/tools/marine_weather.py` (new module)

**Implementation:**
1. `get_live_marine_weather(lat: float, lon: float)` function
2. Call Open-Meteo Marine API for wave/swell data
3. Call Open-Meteo Weather API for wind speed/direction
4. Calculate Douglas Sea State from wave height
5. Calculate operational rating: "favorable" / "caution" / "hazardous" / "abort"
6. Return `MarineWeatherData` Pydantic model

**Thresholds:**
- Favorable: waves <1m AND wind <15kt
- Caution: waves 1-2m OR wind 15-25kt
- Hazardous: waves 2-4m OR wind 25-35kt
- Abort: waves >4m OR wind >35kt

**Validation:** Fetch weather for Visakhapatnam (17.6868, 83.2185) returns live data

---

### Task 8: Build Nautical Math Tool
**Goal:** Calculate route distances, bearings, battery consumption

**Files:**
- `backend/tools/nautical_math.py` (new module)

**Implementation:**
1. `analyze_mission_route(waypoints, asset_type, battery_pct)` function
2. Validate waypoints (WGS84 bounds)
3. Calculate great-circle distance with Haversine formula (Earth radius = 3440.065 NM)
4. Calculate initial bearing for each leg
5. Estimate battery consumption (UAV: 2% per NM, AUV: 1.5% per NM)
6. Check 25% battery reserve rule
7. Return `RouteAnalysis` Pydantic model with warnings

**Validation:** 
- Route Visakhapatnam → Port Blair (600+ NM) flags battery violation for UAV

---

### Task 9: Create Tools API Router
**Goal:** Expose tactical tools via REST endpoints

**Files:**
- `backend/routers/tools.py` (new router)
- `backend/main.py` (register router)

**Endpoints:**
- `GET /api/tools/marine-weather?lat=X&lon=Y` → fetch live ocean weather
- `POST /api/tools/route-check` → analyze route with waypoints, asset, battery

**Validation:** 
- `/marine-weather` returns real Open-Meteo data
- `/route-check` calculates distances and flags battery issues

---

### Task 10: Create Comprehensive Test Script
**Goal:** Verify all Step 3 components with educational output

**Files:**
- `backend/test_step3.py` (new test script)

**Tests:**
1. **Embedding API:** Generate 768-dim vector from text
2. **Knowledge Ingestion:** Index 4 SOP docs into Neon
3. **Hybrid Search (Test 1):** Query "wave height limit for drones" → retrieve relevant section
4. **Hybrid Search (Test 2):** Query "battery reserve for safe return" → retrieve policy section
5. **Marine Weather:** Fetch live data for Visakhapatnam (17.6868, 83.2185)
6. **Route Analysis:** Calculate distance and battery for multi-waypoint route

**Output:**
- ASCII-only (Windows-safe, no unicode box chars)
- Section headers for each test
- Pass/fail indicators
- Brief educational explanations of concepts
- Final summary (X/6 tests passed)

**Validation:** Script runs without errors, all tests pass

---

## Implementation Order

**Phase 1: Foundations**
1. Task 1 (Verify embedding model)
2. Task 2 (Embedding API integration)
3. Task 3 (Create SOP documents)
4. Task 4 (Database model)

**Phase 2: RAG System**
5. Task 5 (RAG service: chunking, ingestion, search)
6. Task 6 (Knowledge API endpoints)

**Phase 3: Tactical Tools**
7. Task 7 (Marine weather tool)
8. Task 8 (Nautical math tool)
9. Task 9 (Tools API endpoints)

**Phase 4: Verification**
10. Task 10 (Comprehensive test script)

---

## Dependencies

**Python Packages (already in project):**
- `google-generativeai` (Gemini API)
- `pgvector` (vector storage)
- `httpx` (HTTP requests)
- `sqlalchemy` (ORM)
- `pydantic` (data validation)

**External Services:**
- Neon PostgreSQL (pgvector extension enabled)
- Google Gemini API (GEMINI_API_KEY)
- Open-Meteo APIs (no key required)

**No Heavy Dependencies:**
- ❌ No `torch`, `sentence-transformers`, `transformers`
- ❌ No `shapely`, `geopy`, `gdal`
- ✅ Pure Python math and lightweight APIs

---

## Success Criteria

✅ Embedding API generates 768-dim vectors  
✅ 4 Naval SOP docs ingested into Neon pgvector  
✅ Hybrid search retrieves relevant sections with citations  
✅ Live marine weather fetched from Open-Meteo  
✅ Nautical route calculator validates battery reserves  
✅ All REST API endpoints functional  
✅ `backend/test_step3.py` passes all tests  
✅ Zero heavy ML dependencies (Vercel-compatible)
