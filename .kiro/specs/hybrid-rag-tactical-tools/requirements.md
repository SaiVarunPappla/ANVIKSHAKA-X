# Requirements Document

## Introduction

This document specifies the requirements for building a Hybrid RAG (Retrieval-Augmented Generation) Knowledge Base and Real Tactical Tools for the ANVIKSHAKA-X naval mission planning system. This is Step 3 of the platform upgrade, adding persistent naval doctrine storage with semantic + keyword search capabilities, and two production-ready tactical calculation tools for live marine weather assessment and nautical route analysis.

The feature enables AI agents and human operators to query structured naval Standard Operating Procedures (SOPs), retrieve precise operational guidance with citations, fetch real-time ocean weather conditions, and validate mission routes against asset performance envelopes—all deployed on Vercel Python serverless infrastructure with zero heavy ML dependencies.

**Key Educational Concepts Introduced:**
- **Embeddings**: Numerical vector representations (768 dimensions) of text that capture semantic meaning, allowing "similar concept" searches beyond exact keyword matching
- **Chunking**: Splitting documents into smaller overlapping segments while preserving section metadata for precise retrieval and citation
- **Hybrid Search**: Combining vector similarity search (semantic) with PostgreSQL full-text search (keyword) for robust retrieval
- **Reciprocal Rank Fusion (RRF)**: A ranking algorithm that merges results from multiple search methods by reciprocal ranking positions
- **Tools**: Reusable computation modules that AI agents can invoke to fetch external data or perform calculations

## Glossary

- **RAG System**: The complete subsystem comprising document chunking, embedding generation, vector storage, and hybrid search retrieval
- **Knowledge Chunk**: A document fragment with metadata (doc_name, section_title, chunk_index, content, embedding vector) stored in Neon PostgreSQL
- **Hybrid Search**: The search method combining pgvector cosine similarity search with PostgreSQL full-text keyword search, merged via RRF
- **Naval SOP**: Standard Operating Procedure documents defining operational limits, safety protocols, and tactical doctrine
- **Douglas Sea State**: A standardized 0-9 scale measuring wave height and sea surface conditions for maritime operations
- **Operational Envelope**: The safe performance boundaries (battery, range, depth, weather) within which an asset can operate
- **Asset**: A deployable platform (UAV drone, AUV, torpedo, surface vessel, launcher) with specific operational constraints
- **Waypoint**: A geographic coordinate (latitude, longitude) defining a point along a mission route
- **Nautical Mile (NM)**: Maritime distance unit equal to 1.852 kilometers
- **WGS84**: World Geodetic System 1984, the global coordinate reference system for latitude/longitude
- **Haversine Formula**: Spherical geometry calculation for great-circle distance between two Earth coordinates
- **Battery Reserve Rule**: Operational safety requirement mandating minimum remaining battery capacity (e.g., 25%) for safe return-to-base
- **Open-Meteo API**: Free, no-authentication weather APIs providing marine and atmospheric forecast data
- **Embedding API**: The Gemini text embedding service generating 768-dimensional semantic vectors from text
- **pgvector**: PostgreSQL extension enabling efficient storage and similarity search of high-dimensional vectors
- **RRF Score**: Reciprocal Rank Fusion ranking score computed as sum of 1/(k + rank_i) across multiple result lists
- **Fallback Mode**: Degraded operation using keyword-only search when vector embeddings are unavailable

## Requirements

### Requirement 1: Embedding API Integration

**User Story:** As an AI platform developer, I need a verified, lightweight text embedding service integrated into the backend so the system can generate semantic vectors for knowledge base documents and search queries without deploying heavy ML models incompatible with Vercel serverless.

#### Acceptance Criteria

1.1 WHEN the system initializes, THE Embedding API SHALL verify the available Gemini embedding model by calling `client.models.list()` and selecting a model supporting `embedContent` (e.g., `gemini-embedding-001`)

1.2 THE Embedding API SHALL provide an `embed_text(text: str)` function that returns a 768-dimensional embedding vector for a single text input

1.3 THE Embedding API SHALL provide an `embed_batch(texts: list[str])` function that returns embedding vectors for multiple text inputs in a single API call

1.4 WHEN embedding generation fails due to API errors or network issues, THE Embedding API SHALL raise a clear exception with the failure reason

1.5 THE Embedding API SHALL enforce `output_dimensionality=768` for all embedding requests to ensure compatibility with Neon pgvector storage

1.6 THE Embedding API SHALL be implemented in `backend/ai_provider.py` using the existing `GEMINI_API_KEY` environment variable

### Requirement 2: Naval Doctrine Knowledge Base

**User Story:** As a mission planner, I need a curated knowledge base of realistic naval SOPs stored as Markdown documents so the RAG system has authoritative operational guidance for asset deployment, weather limits, navigation safety, and emergency protocols.

#### Acceptance Criteria

2.1 THE Knowledge Base SHALL contain a document `backend/knowledge_base/01_weather_sea_state_limits.md` defining Douglas Sea State scale (0-9), exact wind speed (knots), wave height (meters), and go/no-go thresholds for UAV drones, AUVs, and surface vessels

2.2 THE Knowledge Base SHALL contain a document `backend/knowledge_base/02_asset_operational_envelopes.md` defining battery endurance, max range (NM), max operating depth, and mandatory return-to-base battery reserve percentages for all asset types

2.3 THE Knowledge Base SHALL contain a document `backend/knowledge_base/03_maritime_colregs_navigation.md` defining practical maritime navigation safety rules, coastal exclusion buffers, and collision-avoidance protocols

2.4 THE Knowledge Base SHALL contain a document `backend/knowledge_base/04_emergency_contingency_protocols.md` defining abort triggers, comms-loss procedures, battery-critical recovery, and severe weather fallback plans

2.5 THE Knowledge Base documents SHALL use Markdown formatting with hierarchical section headers (`#`, `##`, `###`) for structured chunking

2.6 THE Knowledge Base documents SHALL contain realistic numeric thresholds, operational limits, and safety margins suitable for demonstration and testing

### Requirement 3: Knowledge Chunk Database Schema

**User Story:** As a backend developer, I need a PostgreSQL table with pgvector support to store document chunks and their embeddings so the system can persist and query the knowledge base efficiently.

#### Acceptance Criteria

3.1 THE system SHALL define a SQLAlchemy model `KnowledgeChunk` in `backend/models.py` with the following columns: `id` (integer primary key), `doc_name` (string, indexed), `section_title` (string), `chunk_index` (integer), `content` (text), `embedding` (pgvector Vector(768)), `created_at` (timestamp with timezone)

3.2 THE `embedding` column SHALL use `pgvector.sqlalchemy.Vector(768)` type for 768-dimensional vector storage

3.3 THE system SHALL create a database index on `doc_name` for efficient document filtering

3.4 THE system SHALL create a pgvector IVFFlat or HNSW index on the `embedding` column for efficient similarity search

3.5 THE database schema SHALL be compatible with Neon PostgreSQL serverless with pgvector extension enabled

### Requirement 4: Markdown-Aware Document Chunking

**User Story:** As a RAG system developer, I need an intelligent chunking strategy that splits documents by semantic boundaries while preserving metadata so retrieval results maintain context and citation accuracy.

#### Acceptance Criteria

4.1 THE chunker SHALL split Markdown documents by section headers (`#`, `##`, `###`, `####`, `#####`) as primary chunk boundaries

4.2 WHEN a section exceeds the maximum chunk size, THE chunker SHALL split the section into sub-chunks with configurable overlap (e.g., 100 characters) to preserve context

4.3 THE chunker SHALL extract and store the `doc_name` from the filename (without extension) for each chunk

4.4 THE chunker SHALL extract and store the `section_title` from the nearest preceding header for each chunk

4.5 THE chunker SHALL assign sequential `chunk_index` values (0, 1, 2, ...) to chunks from the same document

4.6 THE chunker SHALL preserve the original content text without stripping Markdown formatting

4.7 THE chunker SHALL handle empty sections and documents gracefully by skipping or generating a single chunk

4.8 THE chunker SHALL be implemented in `backend/rag/rag_service.py` with configurable chunk size and overlap parameters

### Requirement 5: Idempotent Knowledge Base Ingestion

**User Story:** As a system operator, I need an ingestion function that safely indexes knowledge base documents without duplicate processing or wasted API calls so I can re-run ingestion during development and updates.

#### Acceptance Criteria

5.1 THE ingestion function SHALL scan the `backend/knowledge_base/` directory for all `.md` files

5.2 WHEN a document with the same `doc_name` already exists in the database, THE ingestion function SHALL skip re-indexing that document UNLESS a `force=True` parameter is provided

5.3 WHEN ingesting a document, THE ingestion function SHALL: chunk the document, generate embeddings for all chunks in batch, and insert all chunks into the `KnowledgeChunk` table

5.4 THE ingestion function SHALL log the number of chunks created for each document

5.5 THE ingestion function SHALL be named `ingest_knowledge_base()` and located in `backend/rag/rag_service.py`

5.6 WHEN ingestion fails for a document (e.g., embedding API error), THE ingestion function SHALL log the error and continue processing remaining documents

5.7 THE ingestion function SHALL return a summary dictionary with total documents processed, total chunks created, and any errors encountered

### Requirement 6: Hybrid Search with Reciprocal Rank Fusion

**User Story:** As an AI agent developer, I need a robust hybrid search function combining semantic and keyword retrieval so queries return the most relevant knowledge chunks regardless of exact phrasing.

#### Acceptance Criteria

6.1 THE Hybrid Search SHALL accept a query string and top_k parameter (default 5) and return the top_k most relevant chunks

6.2 THE Hybrid Search SHALL perform vector similarity search using pgvector cosine distance (`<=>`) on the `embedding` column

6.3 THE Hybrid Search SHALL perform keyword full-text search using PostgreSQL `to_tsvector(content)` and `plainto_tsquery(query)`

6.4 THE Hybrid Search SHALL merge results from both search methods using Reciprocal Rank Fusion (RRF) with k=60

6.5 THE RRF calculation SHALL compute a combined score for each chunk as: `sum(1 / (60 + rank_i))` across all result lists where the chunk appears

6.6 THE Hybrid Search SHALL return results sorted by descending RRF score

6.7 THE Hybrid Search results SHALL include: `doc_name`, `section_title`, `content`, and `relevance_score` (RRF score) for each chunk

6.8 WHEN vector embeddings are unavailable or embedding generation fails, THE Hybrid Search SHALL fall back to keyword-only search and continue operation

6.9 THE Hybrid Search results SHALL include a `search_mode` field indicating `"hybrid"` or `"keyword_fallback"`

6.10 THE Hybrid Search SHALL be implemented as a function `hybrid_search(query: str, top_k: int)` in `backend/rag/rag_service.py`

### Requirement 7: Knowledge Base API Endpoints

**User Story:** As a frontend developer and AI agent, I need REST API endpoints to manage and query the knowledge base so I can list documents, trigger ingestion, upload new SOPs, and perform searches.

#### Acceptance Criteria

7.1 THE system SHALL provide a `GET /api/knowledge/documents` endpoint that returns a list of unique document names with chunk counts

7.2 THE system SHALL provide a `POST /api/knowledge/ingest` endpoint that triggers `ingest_knowledge_base()` with an optional `force` query parameter

7.3 THE system SHALL provide a `POST /api/knowledge/upload` endpoint that accepts a file upload (`.md` or `.txt`), saves it to `backend/knowledge_base/`, and immediately indexes it

7.4 THE upload endpoint SHALL validate that uploaded files are `.md` or `.txt` extensions

7.5 THE upload endpoint SHALL validate that uploaded files contain valid non-empty UTF-8 text

7.6 THE upload endpoint SHALL enforce a maximum file size of 2 MB

7.7 THE upload endpoint SHALL reject files failing validation with a 400 Bad Request response and descriptive error message

7.8 THE system SHALL provide a `POST /api/knowledge/search` endpoint that accepts a JSON body with `query` (string) and optional `top_k` (integer) fields

7.9 THE search endpoint SHALL return JSON with `results` (array of chunks with doc_name, section_title, content, relevance_score) and `search_mode` fields

7.10 THE knowledge base router SHALL be implemented in `backend/routers/knowledge.py` and registered in `backend/main.py`

7.11 THE knowledge base endpoints SHALL NOT require authentication, matching the existing API security model

### Requirement 8: Live Marine Weather Tool

**User Story:** As a mission planner and AI agent, I need a real-time ocean weather tool that fetches current wave, wind, and sea conditions for any coordinates so I can assess operational safety before deploying assets.

#### Acceptance Criteria

8.1 THE Marine Weather Tool SHALL provide a function `get_live_marine_weather(latitude: float, longitude: float)` in `backend/tools/marine_weather.py`

8.2 THE Marine Weather Tool SHALL fetch data from the free Open-Meteo Marine API (`https://marine-api.open-meteo.com/v1/marine`) with parameters: `latitude`, `longitude`, `current=wave_height,swell_wave_height,swell_wave_period,ocean_current_velocity`

8.3 THE Marine Weather Tool SHALL fetch data from the free Open-Meteo Weather API (`https://api.open-meteo.com/v1/forecast`) with parameters: `latitude`, `longitude`, `current=wind_speed_10m,wind_direction_10m`

8.4 THE Marine Weather Tool SHALL use the `httpx` library for HTTP requests with a 10-second timeout

8.5 THE Marine Weather Tool SHALL return a Pydantic model `MarineWeatherData` containing: `latitude`, `longitude`, `wave_height_m`, `swell_period_s`, `wind_speed_knots`, `wind_direction_deg`, `sea_surface_temp_c`, `douglas_sea_state` (integer 0-9), `operational_rating` (string: "favorable", "caution", "hazardous", "abort"), `timestamp`

8.6 THE Marine Weather Tool SHALL calculate the Douglas Sea State (0-9) from wave height using the standard scale: 0 (0m), 1 (0-0.1m), 2 (0.1-0.5m), 3 (0.5-1.25m), 4 (1.25-2.5m), 5 (2.5-4m), 6 (4-6m), 7 (6-9m), 8 (9-14m), 9 (>14m)

8.7 THE Marine Weather Tool SHALL calculate the operational rating based on combined wave height and wind speed thresholds: "favorable" (waves <1m AND wind <15kt), "caution" (waves 1-2m OR wind 15-25kt), "hazardous" (waves 2-4m OR wind 25-35kt), "abort" (waves >4m OR wind >35kt)

8.8 WHEN the API request fails due to network errors or invalid coordinates, THE Marine Weather Tool SHALL raise a clear exception with the failure reason

8.9 THE Marine Weather Tool SHALL NOT block mission creation based on operational rating, only return structured warning data

### Requirement 9: Nautical Distance and Endurance Tool

**User Story:** As a mission planner and AI agent, I need a route analysis tool that calculates distances, bearings, and battery consumption for multi-waypoint missions so I can validate asset performance against operational envelopes.

#### Acceptance Criteria

9.1 THE Nautical Math Tool SHALL provide a function `analyze_mission_route(waypoints: list[dict], asset_type: str, battery_pct: float)` in `backend/tools/nautical_math.py`

9.2 THE waypoints parameter SHALL accept a list of dictionaries with `latitude` and `longitude` keys

9.3 THE Nautical Math Tool SHALL validate that latitude values are between -90 and 90 (WGS84)

9.4 THE Nautical Math Tool SHALL validate that longitude values are between -180 and 180 (WGS84)

9.5 THE Nautical Math Tool SHALL calculate great-circle distance between consecutive waypoints using the Haversine formula with Earth radius = 3440.065 nautical miles

9.6 THE Nautical Math Tool SHALL return a Pydantic model `RouteAnalysis` containing: `waypoints`, `asset_type`, `total_distance_nm`, `leg_distances_nm` (list), `leg_bearings_deg` (list of initial compass bearings), `estimated_duration_hours`, `projected_battery_consumption_pct`, `battery_reserve_pct`, `reserve_rule_violated` (boolean), `analysis_warnings` (list of strings)

9.7 THE Nautical Math Tool SHALL calculate initial compass bearing for each leg using the forward azimuth formula

9.8 THE Nautical Math Tool SHALL estimate battery consumption based on distance and asset-specific consumption rates (e.g., UAV: 2% per NM, AUV: 1.5% per NM)

9.9 THE Nautical Math Tool SHALL calculate remaining battery reserve as: `battery_pct - projected_battery_consumption_pct`

9.10 THE Nautical Math Tool SHALL flag `reserve_rule_violated=True` WHEN the battery reserve drops below 25%

9.11 THE Nautical Math Tool SHALL add a warning to `analysis_warnings` WHEN the reserve rule is violated

9.12 THE Nautical Math Tool SHALL accept any valid global WGS84 coordinates, not restricted to a specific region

9.13 THE Nautical Math Tool SHALL use pure Python mathematics without heavy GIS dependencies (no Shapely, GeoPandas, or GDAL)

### Requirement 10: Tools API Endpoints

**User Story:** As a frontend developer and AI agent, I need REST API endpoints exposing the tactical tools so I can fetch live weather and validate routes programmatically.

#### Acceptance Criteria

10.1 THE system SHALL provide a `GET /api/tools/marine-weather` endpoint that accepts `lat` and `lon` query parameters (floats)

10.2 THE marine-weather endpoint SHALL call `get_live_marine_weather(lat, lon)` and return the `MarineWeatherData` Pydantic model as JSON

10.3 THE marine-weather endpoint SHALL return a 400 Bad Request response WHEN `lat` or `lon` parameters are missing or invalid

10.4 THE system SHALL provide a `POST /api/tools/route-check` endpoint that accepts a JSON body with `waypoints` (list), `asset_type` (string), and `battery_pct` (float)

10.5 THE route-check endpoint SHALL call `analyze_mission_route(waypoints, asset_type, battery_pct)` and return the `RouteAnalysis` Pydantic model as JSON

10.6 THE route-check endpoint SHALL return a 400 Bad Request response WHEN required fields are missing or waypoints are invalid

10.7 THE tools router SHALL be implemented in `backend/routers/tools.py` and registered in `backend/main.py`

10.8 THE tools endpoints SHALL NOT require authentication, matching the existing API security model

### Requirement 11: Step 3 Verification Script

**User Story:** As a developer learning AI engineering, I need a comprehensive test script with educational explanations so I can verify all Step 3 components work correctly and understand what each test demonstrates.

#### Acceptance Criteria

11.1 THE verification script SHALL be named `backend/test_step3.py` and runnable via `python backend/test_step3.py`

11.2 THE verification script SHALL output ASCII text only (no unicode box characters) for Windows compatibility

11.3 THE verification script SHALL test: (1) Embedding API generates 768-dimensional vectors, (2) All 4 Naval SOP docs ingest into Neon, (3) Hybrid RAG search retrieves correct SOP sections with citations for two naval questions, (4) Live Marine Weather tool fetches real data for Bay of Bengal coordinates (17.6868, 83.2185), (5) Nautical Math tool calculates distances and flags battery violations

11.4 THE verification script SHALL print clear section headers and pass/fail indicators for each test

11.5 THE verification script SHALL include brief educational comments explaining embeddings, chunking, hybrid search, RRF, and tools

11.6 WHEN any test fails, THE verification script SHALL print the error details and continue with remaining tests

11.7 THE verification script SHALL print a final summary with total tests passed and failed

