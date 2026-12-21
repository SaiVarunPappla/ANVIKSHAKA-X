# Design Document

## Overview

This design implements a **Hybrid RAG (Retrieval-Augmented Generation) Knowledge Base** and **Real Tactical Tools** for the ANVIKSHAKA-X naval mission planning system. The feature adds three major capabilities:

1. **Semantic + Keyword Search** over naval doctrine documents stored in Neon PostgreSQL with pgvector
2. **Live Marine Weather Tool** fetching real-time ocean conditions from Open-Meteo APIs
3. **Nautical Route Analysis Tool** calculating distances, bearings, and battery consumption using pure Python geometry

All components are designed to run on **Vercel Python serverless** with zero heavy ML dependencies (no PyTorch, no sentence-transformers, no Shapely).

### Key Educational Concepts

**What is RAG (Retrieval-Augmented Generation)?**
RAG is a technique where we first *retrieve* relevant information from a knowledge base, then *augment* an AI prompt with that information to generate better answers. Think of it like giving the AI a textbook to reference before answering questions.

**What are Embeddings?**
Embeddings are numerical representations of text as vectors (arrays of numbers). Similar concepts have similar vectors. For example, "storm" and "hurricane" would have nearby vectors, allowing semantic search beyond exact keyword matching.

**What is Hybrid Search?**
Hybrid search combines two retrieval methods:
- **Vector search**: Find semantically similar content (understands "abort mission" ≈ "cancel deployment")
- **Keyword search**: Find exact term matches (finds "Douglas Sea State 7" precisely)
- **RRF (Reciprocal Rank Fusion)**: Merge both result lists by giving higher scores to items ranked higher in either list

**What are Tools?**
Tools are reusable functions that AI agents can call to perform specific calculations or fetch external data. They turn the AI from a pure text generator into an action-taking system.

## Architecture

### High-Level Component Diagram

```mermaid
graph TB
    subgraph Frontend
        UI[React UI]
    end
    
    subgraph Backend["FastAPI Backend (Vercel Serverless)"]
        KnowledgeRouter["/api/knowledge/*<br/>Knowledge Base Router"]
        ToolsRouter["/api/tools/*<br/>Tactical Tools Router"]
        
        subgraph RAG["RAG System"]
            Chunker[Markdown Chunker]
            Embedder[Gemini Embeddings<br/>768-dim vectors]
            HybridSearch[Hybrid Search Engine<br/>Vector + Keyword + RRF]
        end
        
        subgraph Tools["Tactical Tools"]
            Weather[Marine Weather Tool<br/>Open-Meteo API]
            Route[Nautical Math Tool<br/>Pure Python Haversine]
        end
    end
    
    subgraph External["External Services"]
        GeminiAPI[Google Gemini API<br/>Text Embeddings]
        OpenMeteo[Open-Meteo APIs<br/>Marine + Weather]
    end
    
    subgraph Database["Neon PostgreSQL"]
        KBTable[(knowledge_chunks<br/>+ pgvector index)]
        ExistingTables[(missions, assets, etc.)]
    end
    
    UI -->|Upload SOPs, Search| KnowledgeRouter
    UI -->|Check Weather, Analyze Route| ToolsRouter
    
    KnowledgeRouter --> Chunker
    KnowledgeRouter --> HybridSearch
    Chunker --> Embedder
    Embedder --> KBTable
    HybridSearch --> KBTable
    
    Embedder -.->|embedContent API| GeminiAPI
    
    ToolsRouter --> Weather
    ToolsRouter --> Route
    Weather -.->|HTTP GET| OpenMeteo
    
    KBTable -.-> Database
    ExistingTables -.-> Database
```

### Data Flow: Knowledge Base Ingestion

```mermaid
sequenceDiagram
    participant OP as Operator
    participant API as /api/knowledge/ingest
    participant Chunker as Markdown Chunker
    participant Embedder as Gemini Embeddings
    participant DB as Neon PostgreSQL
    
    OP->>API: POST /api/knowledge/ingest
    API->>API: Scan backend/knowledge_base/*.md
    
    loop For each .md file
        API->>DB: Check if doc already indexed
        alt Already indexed
            API->>API: Skip (unless force=true)
        else New document
            API->>Chunker: Split by section headers
            Chunker-->>API: Return chunks with metadata
            API->>Embedder: embed_batch(chunk contents)
            Embedder->>Gemini API: embedContent request
            Gemini API-->>Embedder: 768-dim vectors
            Embedder-->>API: Embedding vectors
            API->>DB: INSERT chunks with embeddings
        end
    end
    
    API-->>OP: Summary (docs processed, chunks created)
```

### Data Flow: Hybrid Search Query

```mermaid
sequenceDiagram
    participant User as User/Agent
    participant API as /api/knowledge/search
    participant Embedder as Gemini Embeddings
    participant Search as Hybrid Search
    participant DB as PostgreSQL
    
    User->>API: POST {query: "wave height limit for drones"}
    
    API->>Embedder: embed_text(query)
    
    alt Embedding succeeds
        Embedder->>Gemini API: embedContent request
        Gemini API-->>Embedder: Query vector
        Embedder-->>API: 768-dim vector
        
        API->>Search: Run hybrid search
        
        par Vector Search
            Search->>DB: SELECT ... ORDER BY embedding <=> query_vector
            DB-->>Search: Top 20 by cosine similarity
        and Keyword Search
            Search->>DB: SELECT ... WHERE to_tsvector(content) @@ query
            DB-->>Search: Top 20 by text match
        end
        
        Search->>Search: Apply RRF (merge by rank)
        Search-->>API: Top 5 chunks with scores
        API-->>User: {results: [...], search_mode: "hybrid"}
        
    else Embedding fails
        API->>Search: Keyword-only search
        Search->>DB: SELECT ... WHERE to_tsvector(content) @@ query
        DB-->>Search: Top 5 by text match
        Search-->>API: Results with fallback scores
        API-->>User: {results: [...], search_mode: "keyword_fallback"}
    end
```

## Component Details

### 1. Embedding API Integration (`backend/ai_provider.py`)

**Purpose:** Generate 768-dimensional semantic vectors from text using Gemini's embedding API.

**Design Decisions:**
- Extend existing `AIProvider` class (already manages Gemini API client)
- Use `output_dimensionality=768` for compact, Vercel-friendly vectors (smaller than default 1536-dim)
- Auto-discover available embedding model at runtime to avoid hardcoded model 404 errors
- Provide both single (`embed_text`) and batch (`embed_batch`) methods for efficiency

**Implementation:**

```python
# In ai_provider.py

def verify_embedding_model(self) -> str:
    """
    Verify which Gemini embedding model supports embedContent.
    Returns the model name, or raises exception if none available.
    """
    if not self.gemini_client:
        raise ValueError("Gemini client not initialized")
    
    # List all available models
    models = self.gemini_client.models.list()
    
    # Find first model supporting embedContent
    for model in models:
        if 'embedContent' in model.supported_generation_methods:
            logger.info(f"[Embeddings] Found embedding model: {model.name}")
            return model.name
    
    raise ValueError("No Gemini embedding model available with embedContent support")

def embed_text(self, text: str, dimensionality: int = 768) -> list[float]:
    """
    Generate embedding vector for a single text.
    
    Args:
        text: Input text to embed
        dimensionality: Vector dimension (default 768 for compact storage)
    
    Returns:
        List of floats representing the embedding vector
    
    Raises:
        ValueError: If embedding generation fails
    """
    if not self.gemini_client:
        raise ValueError("Gemini client not initialized")
    
    try:
        # Discover embedding model if not cached
        if not hasattr(self, '_embedding_model'):
            self._embedding_model = self.verify_embedding_model()
        
        result = self.gemini_client.models.embed_content(
            model=self._embedding_model,
            content=text,
            config=types.EmbedContentConfig(
                output_dimensionality=dimensionality
            )
        )
        
        return result.embeddings[0].values
        
    except Exception as e:
        logger.error(f"[Embeddings] Failed to generate embedding: {e}")
        raise ValueError(f"Embedding generation failed: {e}")

def embed_batch(self, texts: list[str], dimensionality: int = 768) -> list[list[float]]:
    """
    Generate embedding vectors for multiple texts in one API call.
    More efficient than calling embed_text() repeatedly.
    
    Args:
        texts: List of text strings to embed
        dimensionality: Vector dimension (default 768)
    
    Returns:
        List of embedding vectors (one per input text)
    """
    if not self.gemini_client:
        raise ValueError("Gemini client not initialized")
    
    try:
        if not hasattr(self, '_embedding_model'):
            self._embedding_model = self.verify_embedding_model()
        
        # Gemini batch embedding
        result = self.gemini_client.models.embed_content(
            model=self._embedding_model,
            content=texts,
            config=types.EmbedContentConfig(
                output_dimensionality=dimensionality
            )
        )
        
        return [emb.values for emb in result.embeddings]
        
    except Exception as e:
        logger.error(f"[Embeddings] Batch embedding failed: {e}")
        raise ValueError(f"Batch embedding failed: {e}")
```

**Key Features:**
- Runtime model discovery prevents hardcoded model names from breaking
- Batch API reduces latency and API call count during ingestion
- Clear error messages for debugging
- Dimensionality configurable but defaults to 768 for balance of quality vs. storage

**Validates:** Requirements 1.1, 1.2, 1.3, 1.4, 1.5, 1.6

---

### 2. Naval Doctrine Knowledge Base (`backend/knowledge_base/`)

**Purpose:** Provide realistic, structured naval SOPs as source material for RAG.

**Structure:**
```
backend/knowledge_base/
├── 01_weather_sea_state_limits.md
├── 02_asset_operational_envelopes.md
├── 03_maritime_colregs_navigation.md
└── 04_emergency_contingency_protocols.md
```

**Document Format Example (`01_weather_sea_state_limits.md`):**

```markdown
# Weather and Sea State Operational Limits

## Douglas Sea State Scale

The Douglas Sea State scale classifies sea conditions from 0 (calm) to 9 (phenomenal):

| State | Wave Height | Description |
|-------|-------------|-------------|
| 0 | 0 m | Calm (glassy) |
| 1 | 0-0.1 m | Calm (rippled) |
| 2 | 0.1-0.5 m | Smooth |
| 3 | 0.5-1.25 m | Slight |
| 4 | 1.25-2.5 m | Moderate |
| 5 | 2.5-4 m | Rough |
| 6 | 4-6 m | Very rough |
| 7 | 6-9 m | High |
| 8 | 9-14 m | Very high |
| 9 | >14 m | Phenomenal |

## UAV Drone Operating Limits

### Maximum Operating Conditions
- **Wind Speed Limit:** 25 knots sustained, 35 knots gust
- **Wave Height Limit:** 2.0 meters (Sea State 4)
- **Visibility:** Minimum 2 nautical miles
- **Temperature Range:** -10°C to 45°C

### Abort Thresholds
- Wind speed exceeding 35 knots
- Wave height exceeding 3.0 meters
- Lightning within 10 nautical miles
- Severe squall conditions

## AUV Operating Limits

### Surface Transit Limits
- **Wind Speed Limit:** 30 knots
- **Wave Height Limit:** 3.0 meters (Sea State 4-5 boundary)

### Submerged Operations
- Unaffected by surface conditions once below 15 meters depth
- Maximum operating depth: 300 meters
- Emergency ascent required if battery falls below 15%

## Surface Vessel Limits

### Small Craft (under 50 tons)
- **Wind Speed Limit:** 35 knots
- **Wave Height Limit:** 4.0 meters (Sea State 5)
- **Return-to-port trigger:** Sea State 6 forecast

### Standard Vessels
- **Operational up to:** Sea State 7 (6-9m waves)
- **Reduced speed required:** Sea State 6 and above
```

**Design Decisions:**
- Use Markdown for human readability and easy manual editing
- Include exact numeric thresholds for precise RAG retrieval
- Structure with clear section headers for chunk boundaries
- Realistic but demonstration-safe values

**Validates:** Requirements 2.1, 2.2, 2.3, 2.4, 2.5, 2.6

---

### 3. Knowledge Chunk Database Schema (`backend/models.py`)

**Purpose:** Store document fragments with embeddings in PostgreSQL + pgvector.

**Schema Definition:**

```python
from sqlalchemy import Column, Integer, String, Text, DateTime
from pgvector.sqlalchemy import Vector
from datetime import datetime
from database import Base

class KnowledgeChunk(Base):
    """
    Stores document chunks with vector embeddings for hybrid search.
    
    Each chunk represents a section of a source document with:
    - Original text content
    - 768-dimensional semantic embedding vector
    - Metadata for citation (doc_name, section_title, position)
    """
    __tablename__ = "knowledge_chunks"
    
    id = Column(Integer, primary_key=True, index=True)
    
    # Metadata for citation and filtering
    doc_name = Column(String(200), nullable=False, index=True)
    section_title = Column(String(500), nullable=False)
    chunk_index = Column(Integer, nullable=False)  # Position within document
    
    # Content
    content = Column(Text, nullable=False)
    
    # Vector embedding for semantic search
    embedding = Column(Vector(768), nullable=False)
    
    # Timestamp
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
```

**Indexes for Performance:**

```python
# In database initialization (backend/database.py or migration script):

# 1. B-tree index on doc_name for filtering by document
CREATE INDEX idx_knowledge_chunks_doc_name ON knowledge_chunks(doc_name);

# 2. pgvector HNSW index for fast nearest-neighbor search
CREATE INDEX idx_knowledge_chunks_embedding ON knowledge_chunks 
USING hnsw (embedding vector_cosine_ops);

# 3. Full-text search index on content for keyword search
CREATE INDEX idx_knowledge_chunks_content_fts ON knowledge_chunks 
USING gin (to_tsvector('english', content));
```

**Why These Indexes?**
- **doc_name index:** Fast document filtering and de-duplication checks
- **HNSW index:** Approximate nearest neighbor search (much faster than exact for large datasets)
- **GIN full-text index:** Fast keyword search using PostgreSQL's built-in text search

**Storage Estimates:**
- ~500 chunks at 500 chars each = 250 KB text
- ~500 chunks × 768 floats × 4 bytes = 1.5 MB vectors
- Total: ~2 MB for initial 4 documents (well within Neon free tier)

**Validates:** Requirements 3.1, 3.2, 3.3, 3.4, 3.5

---

### 4. Markdown-Aware Document Chunking (`backend/rag/rag_service.py`)

**Purpose:** Split documents intelligently by section boundaries while preserving context.

**Chunking Strategy:**

```python
import re
from typing import List, Dict

class MarkdownChunker:
    """
    Splits Markdown documents into chunks at section boundaries.
    Preserves metadata for accurate citation.
    """
    
    def __init__(self, max_chunk_size: int = 1000, overlap: int = 100):
        """
        Args:
            max_chunk_size: Maximum characters per chunk (approximate)
            overlap: Character overlap between adjacent chunks for context
        """
        self.max_chunk_size = max_chunk_size
        self.overlap = overlap
    
    def chunk_document(self, doc_name: str, content: str) -> List[Dict]:
        """
        Chunk a Markdown document by section headers.
        
        Args:
            doc_name: Document filename without extension (e.g., "01_weather_sea_state_limits")
            content: Full Markdown document text
        
        Returns:
            List of dicts with keys: doc_name, section_title, chunk_index, content
        """
        chunks = []
        
        # Split by headers (# to #####)
        # Pattern: One or more # followed by space and title
        section_pattern = re.compile(r'^(#{1,5})\s+(.+)$', re.MULTILINE)
        
        # Find all section boundaries
        sections = []
        for match in section_pattern.finditer(content):
            level = len(match.group(1))  # Number of # symbols
            title = match.group(2).strip()
            start_pos = match.start()
            sections.append({
                'level': level,
                'title': title,
                'start': start_pos
            })
        
        # Extract content between section headers
        for i, section in enumerate(sections):
            # Determine section end
            end_pos = sections[i + 1]['start'] if i + 1 < len(sections) else len(content)
            section_content = content[section['start']:end_pos].strip()
            
            # If section is small enough, use as single chunk
            if len(section_content) <= self.max_chunk_size:
                chunks.append({
                    'doc_name': doc_name,
                    'section_title': section['title'],
                    'chunk_index': len(chunks),
                    'content': section_content
                })
            else:
                # Split large section into sub-chunks with overlap
                sub_chunks = self._split_with_overlap(section_content)
                for sub_chunk in sub_chunks:
                    chunks.append({
                        'doc_name': doc_name,
                        'section_title': section['title'],
                        'chunk_index': len(chunks),
                        'content': sub_chunk
                    })
        
        return chunks
    
    def _split_with_overlap(self, text: str) -> List[str]:
        """
        Split text into overlapping chunks of max_chunk_size.
        Overlap preserves context between chunks.
        """
        chunks = []
        start = 0
        
        while start < len(text):
            end = start + self.max_chunk_size
            
            # Try to break at sentence boundary
            if end < len(text):
                # Look for period + space within last 100 chars
                break_point = text.rfind('. ', end - 100, end)
                if break_point > start:
                    end = break_point + 1
            
            chunks.append(text[start:end].strip())
            
            # Next chunk starts with overlap
            start = end - self.overlap if end < len(text) else len(text)
        
        return chunks
```

**Example Chunking:**

Input document:
```markdown
# Weather Limits

## UAV Drones
Max wind: 25 knots...

## AUVs
Max wind: 30 knots...
```

Output chunks:
```python
[
    {
        'doc_name': '01_weather_sea_state_limits',
        'section_title': 'UAV Drones',
        'chunk_index': 0,
        'content': '## UAV Drones\nMax wind: 25 knots...'
    },
    {
        'doc_name': '01_weather_sea_state_limits',
        'section_title': 'AUVs',
        'chunk_index': 1,
        'content': '## AUVs\nMax wind: 30 knots...'
    }
]
```

**Why Overlap?**
Consider a sentence split across chunk boundaries:
```
Chunk 1: "...wind speed exceeds 35 knots, the mission"
Chunk 2: "must be aborted immediately..."
```

With 100-character overlap, Chunk 2 would include the full sentence, ensuring context isn't lost.

**Validates:** Requirements 4.1, 4.2, 4.3, 4.4, 4.5, 4.6, 4.7, 4.8

---

### 5. Idempotent Knowledge Base Ingestion (`backend/rag/rag_service.py`)

**Purpose:** Safely index documents without duplicate work or wasted API calls.

**Implementation:**

```python
import os
from pathlib import Path
from sqlalchemy.orm import Session
from backend.models import KnowledgeChunk
from backend.ai_provider import get_ai_provider
import logging

logger = logging.getLogger(__name__)

KNOWLEDGE_BASE_DIR = Path(__file__).parent.parent / "knowledge_base"

async def ingest_knowledge_base(db: Session, force: bool = False) -> Dict:
    """
    Ingest all Markdown documents from backend/knowledge_base/.
    
    Args:
        db: Database session
        force: If True, re-index already-indexed documents
    
    Returns:
        Summary dict with: docs_processed, chunks_created, errors
    """
    summary = {
        'docs_processed': 0,
        'chunks_created': 0,
        'docs_skipped': 0,
        'errors': []
    }
    
    # Get AI provider for embeddings
    ai_provider = get_ai_provider()
    chunker = MarkdownChunker(max_chunk_size=1000, overlap=100)
    
    # Scan knowledge base directory
    md_files = list(KNOWLEDGE_BASE_DIR.glob("*.md"))
    logger.info(f"[Ingestion] Found {len(md_files)} Markdown files")
    
    for md_file in md_files:
        doc_name = md_file.stem  # Filename without .md extension
        
        try:
            # Check if already indexed (unless force=True)
            if not force:
                existing = db.query(KnowledgeChunk).filter(
                    KnowledgeChunk.doc_name == doc_name
                ).first()
                
                if existing:
                    logger.info(f"[Ingestion] Skipping '{doc_name}' (already indexed)")
                    summary['docs_skipped'] += 1
                    continue
            else:
                # Delete existing chunks for this document
                db.query(KnowledgeChunk).filter(
                    KnowledgeChunk.doc_name == doc_name
                ).delete()
                db.commit()
            
            # Read document content
            content = md_file.read_text(encoding='utf-8')
            
            # Chunk document
            chunks = chunker.chunk_document(doc_name, content)
            logger.info(f"[Ingestion] '{doc_name}' -> {len(chunks)} chunks")
            
            # Generate embeddings in batch
            chunk_texts = [c['content'] for c in chunks]
            embeddings = ai_provider.embed_batch(chunk_texts, dimensionality=768)
            
            # Insert chunks into database
            for chunk_data, embedding in zip(chunks, embeddings):
                chunk = KnowledgeChunk(
                    doc_name=chunk_data['doc_name'],
                    section_title=chunk_data['section_title'],
                    chunk_index=chunk_data['chunk_index'],
                    content=chunk_data['content'],
                    embedding=embedding
                )
                db.add(chunk)
            
            db.commit()
            
            summary['docs_processed'] += 1
            summary['chunks_created'] += len(chunks)
            
        except Exception as e:
            logger.error(f"[Ingestion] Failed to process '{doc_name}': {e}")
            summary['errors'].append({'doc': doc_name, 'error': str(e)})
            # Continue with next document
    
    logger.info(f"[Ingestion] Complete: {summary}")
    return summary
```

**Key Features:**
- **Idempotency:** Skips already-indexed docs (checks by `doc_name`)
- **Force re-index:** `force=True` deletes old chunks and re-processes
- **Batch embeddings:** One API call per document (not per chunk)
- **Error isolation:** Failure on one document doesn't block others
- **Summary reporting:** Returns stats for observability

**Validates:** Requirements 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7

---

### 6. Hybrid Search with Reciprocal Rank Fusion (`backend/rag/rag_service.py`)

**Purpose:** Combine semantic and keyword search for robust retrieval.

**How RRF Works (Beginner Explanation):**

Imagine two experts ranking documents:
- **Vector Expert:** Ranks by semantic similarity (concept matching)
- **Keyword Expert:** Ranks by exact term matches

RRF merges their rankings by giving each result a score based on its position:
```
score = 1/(k + rank_in_list)
```

Where `k=60` is a constant (standard RRF parameter).

Example:
```
Query: "abort mission due to high waves"

Vector Search Results:          Keyword Search Results:
1. Doc A (rank 1)                1. Doc C (rank 1)
2. Doc B (rank 2)                2. Doc A (rank 2)
3. Doc C (rank 3)                3. Doc D (rank 3)

RRF Scores:
Doc A: 1/(60+1) + 1/(60+2) = 0.0164 + 0.0161 = 0.0325 ✓ TOP
Doc B: 1/(60+2) = 0.0161
Doc C: 1/(60+3) + 1/(60+1) = 0.0159 + 0.0164 = 0.0323
Doc D: 1/(60+3) = 0.0159

Final ranking: A, C, B, D
```

Doc A appears high in both lists → highest combined score.

**Implementation:**

```python
from sqlalchemy import text, func
from typing import List, Dict, Optional

async def hybrid_search(
    db: Session,
    query: str,
    top_k: int = 5
) -> Dict:
    """
    Hybrid search combining vector similarity and keyword matching.
    Falls back to keyword-only if embedding generation fails.
    
    Args:
        db: Database session
        query: User query string
        top_k: Number of results to return
    
    Returns:
        Dict with 'results' (list of chunks) and 'search_mode' (hybrid or keyword_fallback)
    """
    ai_provider = get_ai_provider()
    
    # Try to generate query embedding
    try:
        query_embedding = ai_provider.embed_text(query, dimensionality=768)
        search_mode = "hybrid"
    except Exception as e:
        logger.warning(f"[Search] Embedding failed, falling back to keyword-only: {e}")
        query_embedding = None
        search_mode = "keyword_fallback"
    
    results = []
    
    if query_embedding:
        # === HYBRID SEARCH: Vector + Keyword + RRF ===
        
        # 1. Vector similarity search (cosine distance)
        vector_query = text("""
            SELECT id, doc_name, section_title, content,
                   1 - (embedding <=> :query_vec) AS similarity,
                   ROW_NUMBER() OVER (ORDER BY embedding <=> :query_vec) AS rank
            FROM knowledge_chunks
            ORDER BY embedding <=> :query_vec
            LIMIT 20
        """)
        vector_results = db.execute(
            vector_query,
            {'query_vec': query_embedding}
        ).fetchall()
        
        # 2. Keyword full-text search
        keyword_query = text("""
            SELECT id, doc_name, section_title, content,
                   ts_rank(to_tsvector('english', content), query) AS rank_score,
                   ROW_NUMBER() OVER (ORDER BY ts_rank(to_tsvector('english', content), query) DESC) AS rank
            FROM knowledge_chunks, plainto_tsquery('english', :query) query
            WHERE to_tsvector('english', content) @@ query
            ORDER BY rank_score DESC
            LIMIT 20
        """)
        keyword_results = db.execute(
            keyword_query,
            {'query': query}
        ).fetchall()
        
        # 3. Apply Reciprocal Rank Fusion (RRF)
        rrf_scores = {}
        k = 60  # Standard RRF constant
        
        # Add vector search scores
        for row in vector_results:
            chunk_id = row.id
            rank = row.rank
            rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0) + 1 / (k + rank)
        
        # Add keyword search scores
        for row in keyword_results:
            chunk_id = row.id
            rank = row.rank
            rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0) + 1 / (k + rank)
        
        # Sort by combined RRF score (descending)
        sorted_ids = sorted(rrf_scores.keys(), key=lambda x: rrf_scores[x], reverse=True)
        
        # Fetch top-k chunks with metadata
        for chunk_id in sorted_ids[:top_k]:
            chunk = db.query(KnowledgeChunk).filter(KnowledgeChunk.id == chunk_id).first()
            if chunk:
                results.append({
                    'doc_name': chunk.doc_name,
                    'section_title': chunk.section_title,
                    'content': chunk.content,
                    'relevance_score': round(rrf_scores[chunk_id], 4)
                })
    
    else:
        # === KEYWORD-ONLY FALLBACK ===
        
        keyword_query = text("""
            SELECT id, doc_name, section_title, content,
                   ts_rank(to_tsvector('english', content), query) AS relevance_score
            FROM knowledge_chunks, plainto_tsquery('english', :query) query
            WHERE to_tsvector('english', content) @@ query
            ORDER BY relevance_score DESC
            LIMIT :top_k
        """)
        keyword_results = db.execute(
            keyword_query,
            {'query': query, 'top_k': top_k}
        ).fetchall()
        
        for row in keyword_results:
            results.append({
                'doc_name': row.doc_name,
                'section_title': row.section_title,
                'content': row.content,
                'relevance_score': round(row.relevance_score, 4)
            })
    
    return {
        'results': results,
        'search_mode': search_mode,
        'query': query,
        'total_results': len(results)
    }
```

**Why This Works:**
- **Vector search:** Finds "storm" when query says "bad weather"
- **Keyword search:** Finds "35 knots" when query asks for exact threshold
- **RRF:** Prioritizes chunks that both methods agree are relevant
- **Fallback:** System stays operational even if Gemini API is down

**Validates:** Requirements 6.1, 6.2, 6.3, 6.4, 6.5, 6.6, 6.7, 6.8, 6.9, 6.10

---

### 7. Knowledge Base API Endpoints (`backend/routers/knowledge.py`)

**Purpose:** Expose RAG system to frontend and AI agents via REST API.

**Implementation:**

```python
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session
from sqlalchemy import func
from backend.database import get_db
from backend.models import KnowledgeChunk
from backend.rag.rag_service import ingest_knowledge_base, hybrid_search, KNOWLEDGE_BASE_DIR
from pydantic import BaseModel
from typing import List, Optional
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])

# === REQUEST/RESPONSE MODELS ===

class SearchRequest(BaseModel):
    query: str
    top_k: Optional[int] = 5

class SearchResult(BaseModel):
    doc_name: str
    section_title: str
    content: str
    relevance_score: float

class SearchResponse(BaseModel):
    results: List[SearchResult]
    search_mode: str
    query: str
    total_results: int

class IngestResponse(BaseModel):
    docs_processed: int
    chunks_created: int
    docs_skipped: int
    errors: List[dict]

class DocumentInfo(BaseModel):
    doc_name: str
    chunk_count: int

# === ENDPOINTS ===

@router.get("/documents", response_model=List[DocumentInfo])
async def list_documents(db: Session = Depends(get_db)):
    """
    List all indexed documents with chunk counts.
    
    Returns:
        List of documents with metadata
    """
    results = db.query(
        KnowledgeChunk.doc_name,
        func.count(KnowledgeChunk.id).label('chunk_count')
    ).group_by(KnowledgeChunk.doc_name).all()
    
    return [
        DocumentInfo(doc_name=row.doc_name, chunk_count=row.chunk_count)
        for row in results
    ]

@router.post("/ingest", response_model=IngestResponse)
async def ingest_documents(
    force: bool = False,
    db: Session = Depends(get_db)
):
    """
    Ingest all documents from backend/knowledge_base/ directory.
    
    Args:
        force: If true, re-index already-indexed documents
    
    Returns:
        Ingestion summary with stats
    """
    logger.info(f"[API] Ingestion triggered (force={force})")
    
    try:
        summary = await ingest_knowledge_base(db, force=force)
        return IngestResponse(**summary)
    except Exception as e:
        logger.error(f"[API] Ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")

@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db)
):
    """
    Upload a new SOP document and immediately index it.
    
    Args:
        file: .md or .txt file upload
    
    Returns:
        Upload status and chunk count
    """
    # Validate file extension
    if not file.filename.endswith(('.md', '.txt')):
        raise HTTPException(
            status_code=400,
            detail="Only .md and .txt files are allowed"
        )
    
    # Read file content
    content = await file.read()
    
    # Validate UTF-8 and non-empty
    try:
        text = content.decode('utf-8')
        if not text.strip():
            raise HTTPException(status_code=400, detail="File is empty")
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="File must be valid UTF-8 text")
    
    # Validate file size (2 MB max)
    if len(content) > 2 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="File size exceeds 2 MB limit")
    
    # Save to knowledge base directory
    file_path = KNOWLEDGE_BASE_DIR / file.filename
    file_path.write_text(text, encoding='utf-8')
    
    logger.info(f"[API] Uploaded '{file.filename}', triggering ingestion")
    
    # Trigger ingestion for this specific document
    summary = await ingest_knowledge_base(db, force=True)
    
    return {
        'filename': file.filename,
        'size_bytes': len(content),
        'chunks_created': summary['chunks_created'],
        'status': 'indexed'
    }

@router.post("/search", response_model=SearchResponse)
async def search_knowledge(
    request: SearchRequest,
    db: Session = Depends(get_db)
):
    """
    Search the knowledge base with hybrid vector + keyword search.
    
    Args:
        request: Search query and optional top_k
    
    Returns:
        Ranked search results with citations
    """
    logger.info(f"[API] Search query: '{request.query}' (top_k={request.top_k})")
    
    try:
        result = await hybrid_search(
            db=db,
            query=request.query,
            top_k=request.top_k
        )
        return SearchResponse(**result)
    except Exception as e:
        logger.error(f"[API] Search failed: {e}")
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")
```

**Register Router in `backend/main.py`:**

```python
from backend.routers import knowledge

app.include_router(knowledge.router)
```

**Validates:** Requirements 7.1, 7.2, 7.3, 7.4, 7.5, 7.6, 7.7, 7.8, 7.9, 7.10, 7.11

---

### 8. Live Marine Weather Tool (`backend/tools/marine_weather.py`)

**Purpose:** Fetch real-time ocean conditions and calculate operational safety ratings.

**What is the Douglas Sea State?**
It's a standard 0-9 scale used globally by navies and coast guards to classify sea roughness:
- 0-2: Calm to smooth (safe for all operations)
- 3-4: Slight to moderate (caution for small craft)
- 5-6: Rough to very rough (hazardous for UAVs)
- 7-9: High to phenomenal (abort all surface operations)

**Implementation:**

```python
import httpx
from pydantic import BaseModel
from typing import Optional
from datetime import datetime
import logging

logger = logging.getLogger(__name__)

class MarineWeatherData(BaseModel):
    """Real-time marine weather conditions with operational assessment."""
    latitude: float
    longitude: float
    wave_height_m: float
    swell_period_s: Optional[float]
    wind_speed_knots: float
    wind_direction_deg: Optional[float]
    sea_surface_temp_c: Optional[float]
    douglas_sea_state: int  # 0-9 scale
    operational_rating: str  # favorable, caution, hazardous, abort
    timestamp: datetime

async def get_live_marine_weather(latitude: float, longitude: float) -> MarineWeatherData:
    """
    Fetch live marine weather from Open-Meteo APIs.
    
    Args:
        latitude: WGS84 latitude (-90 to 90)
        longitude: WGS84 longitude (-180 to 180)
    
    Returns:
        MarineWeatherData with current conditions and safety assessment
    
    Raises:
        ValueError: If coordinates are invalid or API request fails
    """
    # Validate coordinates
    if not (-90 <= latitude <= 90):
        raise ValueError(f"Invalid latitude: {latitude} (must be -90 to 90)")
    if not (-180 <= longitude <= 180):
        raise ValueError(f"Invalid longitude: {longitude} (must be -180 to 180)")
    
    try:
        # Fetch marine data (waves, swell, currents)
        marine_params = "wave_height,swell_wave_height,swell_wave_period"
        marine_url = (
            f"https://marine-api.open-meteo.com/v1/marine"
            f"?latitude={latitude}&longitude={longitude}"
            f"&current={marine_params}"
        )
        
        # Fetch atmospheric data (wind)
        weather_params = "wind_speed_10m,wind_direction_10m,temperature_2m"
        weather_url = (
            f"https://api.open-meteo.com/v1/forecast"
            f"?latitude={latitude}&longitude={longitude}"
            f"&current={weather_params}"
        )
        
        async with httpx.AsyncClient(timeout=10.0) as client:
            marine_resp = await client.get(marine_url)
            weather_resp = await client.get(weather_url)
        
        marine_resp.raise_for_status()
        weather_resp.raise_for_status()
        
        marine_data = marine_resp.json()
        weather_data = weather_resp.json()
        
        # Extract values
        current_marine = marine_data.get('current', {})
        current_weather = weather_data.get('current', {})
        
        wave_height = current_marine.get('wave_height', 0.0) or 0.0
        swell_period = current_marine.get('swell_wave_period')
        wind_speed_ms = current_weather.get('wind_speed_10m', 0.0) or 0.0
        wind_direction = current_weather.get('wind_direction_10m')
        sea_temp = current_weather.get('temperature_2m')
        
        # Convert wind speed from m/s to knots (1 m/s = 1.944 knots)
        wind_speed_knots = wind_speed_ms * 1.944
        
        # Calculate Douglas Sea State from wave height
        douglas_state = calculate_douglas_sea_state(wave_height)
        
        # Assess operational safety
        rating = assess_operational_rating(wave_height, wind_speed_knots)
        
        return MarineWeatherData(
            latitude=latitude,
            longitude=longitude,
            wave_height_m=round(wave_height, 2),
            swell_period_s=round(swell_period, 1) if swell_period else None,
            wind_speed_knots=round(wind_speed_knots, 1),
            wind_direction_deg=round(wind_direction, 0) if wind_direction else None,
            sea_surface_temp_c=round(sea_temp, 1) if sea_temp else None,
            douglas_sea_state=douglas_state,
            operational_rating=rating,
            timestamp=datetime.utcnow()
        )
        
    except httpx.HTTPError as e:
        logger.error(f"[Weather] HTTP request failed: {e}")
        raise ValueError(f"Failed to fetch weather data: {e}")
    except Exception as e:
        logger.error(f"[Weather] Unexpected error: {e}")
        raise ValueError(f"Weather tool error: {e}")

def calculate_douglas_sea_state(wave_height_m: float) -> int:
    """
    Convert wave height to Douglas Sea State (0-9).
    
    Scale:
    0: 0 m (calm)
    1: 0-0.1 m
    2: 0.1-0.5 m
    3: 0.5-1.25 m
    4: 1.25-2.5 m
    5: 2.5-4 m
    6: 4-6 m
    7: 6-9 m
    8: 9-14 m
    9: >14 m
    """
    if wave_height_m == 0:
        return 0
    elif wave_height_m <= 0.1:
        return 1
    elif wave_height_m <= 0.5:
        return 2
    elif wave_height_m <= 1.25:
        return 3
    elif wave_height_m <= 2.5:
        return 4
    elif wave_height_m <= 4.0:
        return 5
    elif wave_height_m <= 6.0:
        return 6
    elif wave_height_m <= 9.0:
        return 7
    elif wave_height_m <= 14.0:
        return 8
    else:
        return 9

def assess_operational_rating(wave_height_m: float, wind_speed_knots: float) -> str:
    """
    Assess operational safety based on combined wave and wind conditions.
    
    Ratings:
    - favorable: Safe for all operations
    - caution: Marginal conditions, monitor closely
    - hazardous: Unsafe for small UAVs/craft
    - abort: Dangerous for all assets
    """
    # Abort conditions (critical thresholds)
    if wave_height_m > 4.0 or wind_speed_knots > 35:
        return "abort"
    
    # Hazardous conditions
    if wave_height_m > 2.0 or wind_speed_knots > 25:
        return "hazardous"
    
    # Caution conditions
    if wave_height_m > 1.0 or wind_speed_knots > 15:
        return "caution"
    
    # Favorable
    return "favorable"
```

**Key Features:**
- Zero API keys required (Open-Meteo is free and unrestricted)
- Combines marine + atmospheric data for complete picture
- Standard Douglas Sea State calculation (globally recognized)
- Clear operational ratings aligned with naval doctrine
- Proper error handling with timeout protection

**Validates:** Requirements 8.1, 8.2, 8.3, 8.4, 8.5, 8.6, 8.7, 8.8, 8.9

---

### 9. Nautical Distance and Endurance Tool (`backend/tools/nautical_math.py`)

**Purpose:** Calculate mission routes using pure Python geometry (no heavy GIS libraries).

**What is the Haversine Formula?**
It's a mathematical formula for calculating the shortest distance between two points on a sphere (like Earth). It treats Earth as a perfect sphere with radius ≈ 3440 nautical miles.

**Why Not Use a GIS Library?**
Libraries like Shapely and GeoPandas have huge dependencies (GDAL, GEOS) that don't work well in Vercel serverless. Pure Python math is fast, lightweight, and accurate enough for naval operations (error < 0.5% for typical mission ranges).

**Implementation:**

```python
import math
from pydantic import BaseModel
from typing import List, Dict

# Earth radius in nautical miles
EARTH_RADIUS_NM = 3440.065

# Asset-specific battery consumption rates (% per nautical mile)
BATTERY_CONSUMPTION_RATES = {
    'drone': 2.0,      # UAV drones: 2% per NM (high due to hovering)
    'auv': 1.5,        # AUVs: 1.5% per NM (efficient underwater)
    'torpedo': 5.0,    # Torpedoes: 5% per NM (high-speed sprint)
    'surface_vessel': 0.8,  # Surface vessels: 0.8% per NM (most efficient)
    'launcher': 0.0    # Launchers don't move
}

class RouteAnalysis(BaseModel):
    """Mission route analysis with distance, bearing, and battery projections."""
    waypoints: List[Dict[str, float]]
    asset_type: str
    total_distance_nm: float
    leg_distances_nm: List[float]
    leg_bearings_deg: List[float]
    estimated_duration_hours: float
    projected_battery_consumption_pct: float
    battery_reserve_pct: float
    reserve_rule_violated: bool
    analysis_warnings: List[str]

def analyze_mission_route(
    waypoints: List[Dict[str, float]],
    asset_type: str,
    battery_pct: float
) -> RouteAnalysis:
    """
    Analyze a multi-waypoint mission route.
    
    Args:
        waypoints: List of dicts with 'latitude' and 'longitude' keys
        asset_type: Asset type ('drone', 'auv', 'torpedo', 'surface_vessel', 'launcher')
        battery_pct: Current battery level (0-100)
    
    Returns:
        RouteAnalysis with distances, bearings, and safety assessment
    
    Raises:
        ValueError: If waypoints are invalid or insufficient
    """
    # Validate inputs
    if len(waypoints) < 2:
        raise ValueError("Route must have at least 2 waypoints")
    
    for i, wp in enumerate(waypoints):
        if 'latitude' not in wp or 'longitude' not in wp:
            raise ValueError(f"Waypoint {i} missing latitude or longitude")
        
        lat = wp['latitude']
        lon = wp['longitude']
        
        if not (-90 <= lat <= 90):
            raise ValueError(f"Invalid latitude at waypoint {i}: {lat}")
        if not (-180 <= lon <= 180):
            raise ValueError(f"Invalid longitude at waypoint {i}: {lon}")
    
    if asset_type not in BATTERY_CONSUMPTION_RATES:
        raise ValueError(f"Unknown asset type: {asset_type}")
    
    if not (0 <= battery_pct <= 100):
        raise ValueError(f"Invalid battery percentage: {battery_pct}")
    
    # Calculate leg-by-leg distances and bearings
    leg_distances = []
    leg_bearings = []
    
    for i in range(len(waypoints) - 1):
        wp1 = waypoints[i]
        wp2 = waypoints[i + 1]
        
        distance = haversine_distance(
            wp1['latitude'], wp1['longitude'],
            wp2['latitude'], wp2['longitude']
        )
        
        bearing = calculate_bearing(
            wp1['latitude'], wp1['longitude'],
            wp2['latitude'], wp2['longitude']
        )
        
        leg_distances.append(round(distance, 2))
        leg_bearings.append(round(bearing, 1))
    
    total_distance = sum(leg_distances)
    
    # Calculate battery consumption
    consumption_rate = BATTERY_CONSUMPTION_RATES[asset_type]
    projected_consumption = total_distance * consumption_rate
    
    # Calculate remaining reserve
    battery_reserve = battery_pct - projected_consumption
    
    # Check 25% reserve rule
    reserve_violated = battery_reserve < 25.0
    
    # Generate warnings
    warnings = []
    if reserve_violated:
        warnings.append(
            f"RESERVE RULE VIOLATION: Route requires {projected_consumption:.1f}% "
            f"battery, leaving only {battery_reserve:.1f}% reserve (minimum 25% required)"
        )
    if total_distance > 100:
        warnings.append(
            f"Long-range mission: {total_distance:.1f} NM exceeds typical operational envelope"
        )
    if len(waypoints) > 10:
        warnings.append(
            f"Complex route: {len(waypoints)} waypoints may increase navigation error"
        )
    
    # Estimate duration (assume average speeds)
    avg_speeds = {
        'drone': 30,          # 30 knots cruise speed
        'auv': 5,             # 5 knots submerged
        'torpedo': 50,        # 50 knots sprint
        'surface_vessel': 20, # 20 knots transit
        'launcher': 0
    }
    duration_hours = total_distance / avg_speeds[asset_type] if avg_speeds[asset_type] > 0 else 0
    
    return RouteAnalysis(
        waypoints=waypoints,
        asset_type=asset_type,
        total_distance_nm=round(total_distance, 2),
        leg_distances_nm=leg_distances,
        leg_bearings_deg=leg_bearings,
        estimated_duration_hours=round(duration_hours, 2),
        projected_battery_consumption_pct=round(projected_consumption, 1),
        battery_reserve_pct=round(battery_reserve, 1),
        reserve_rule_violated=reserve_violated,
        analysis_warnings=warnings
    )

def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate great-circle distance between two points using Haversine formula.
    
    Args:
        lat1, lon1: First point (degrees)
        lat2, lon2: Second point (degrees)
    
    Returns:
        Distance in nautical miles
    """
    # Convert to radians
    lat1_rad = math.radians(lat1)
    lon1_rad = math.radians(lon1)
    lat2_rad = math.radians(lat2)
    lon2_rad = math.radians(lon2)
    
    # Haversine formula
    dlat = lat2_rad - lat1_rad
    dlon = lon2_rad - lon1_rad
    
    a = math.sin(dlat / 2) ** 2 + math.cos(lat1_rad) * math.cos(lat2_rad) * math.sin(dlon / 2) ** 2
    c = 2 * math.asin(math.sqrt(a))
    
    distance_nm = EARTH_RADIUS_NM * c
    return distance_nm

def calculate_bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """
    Calculate initial compass bearing (forward azimuth) from point 1 to point 2.
    
    Args:
        lat1, lon1: Start point (degrees)
        lat2, lon2: End point (degrees)
    
    Returns:
        Bearing in degrees (0-360, where 0=North, 90=East, 180=South, 270=West)
    """
    # Convert to radians
    lat1_rad = math.radians(lat1)
    lon1_rad = math.radians(lon1)
    lat2_rad = math.radians(lat2)
    lon2_rad = math.radians(lon2)
    
    # Bearing formula
    dlon = lon2_rad - lon1_rad
    
    x = math.sin(dlon) * math.cos(lat2_rad)
    y = math.cos(lat1_rad) * math.sin(lat2_rad) - math.sin(lat1_rad) * math.cos(lat2_rad) * math.cos(dlon)
    
    bearing_rad = math.atan2(x, y)
    bearing_deg = math.degrees(bearing_rad)
    
    # Normalize to 0-360
    bearing_deg = (bearing_deg + 360) % 360
    
    return bearing_deg
```

**Key Features:**
- **Pure Python math:** No numpy, no Shapely, no GDAL
- **Global coordinate support:** Works anywhere on Earth (WGS84)
- **Asset-specific models:** Different consumption rates per platform
- **Safety validation:** Flags 25% reserve rule violations
- **Realistic speeds:** Duration estimates based on typical platform performance

**Validates:** Requirements 9.1, 9.2, 9.3, 9.4, 9.5, 9.6, 9.7, 9.8, 9.9, 9.10, 9.11, 9.12, 9.13

---

### 10. Tools API Endpoints (`backend/routers/tools.py`)

**Purpose:** Expose tactical tools via REST API for frontend and AI agents.

**Implementation:**

```python
from fastapi import APIRouter, HTTPException, Query
from backend.tools.marine_weather import get_live_marine_weather, MarineWeatherData
from backend.tools.nautical_math import analyze_mission_route, RouteAnalysis
from pydantic import BaseModel
from typing import List, Dict
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tools", tags=["tools"])

# === REQUEST MODELS ===

class RouteCheckRequest(BaseModel):
    waypoints: List[Dict[str, float]]
    asset_type: str
    battery_pct: float

# === ENDPOINTS ===

@router.get("/marine-weather", response_model=MarineWeatherData)
async def get_marine_weather(
    lat: float = Query(..., description="Latitude (-90 to 90)"),
    lon: float = Query(..., description="Longitude (-180 to 180)")
):
    """
    Fetch live marine weather conditions with operational assessment.
    
    Args:
        lat: Latitude in decimal degrees
        lon: Longitude in decimal degrees
    
    Returns:
        Current wave height, wind speed, Douglas Sea State, and safety rating
    """
    logger.info(f"[Tools] Marine weather request: lat={lat}, lon={lon}")
    
    try:
        weather = await get_live_marine_weather(lat, lon)
        return weather
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"[Tools] Weather tool failed: {e}")
        raise HTTPException(status_code=500, detail=f"Weather tool error: {str(e)}")

@router.post("/route-check", response_model=RouteAnalysis)
async def check_mission_route(request: RouteCheckRequest):
    """
    Analyze a multi-waypoint mission route for distance, bearing, and battery feasibility.
    
    Args:
        request: Waypoints, asset type, and current battery level
    
    Returns:
        Route analysis with distances, bearings, projected consumption, and warnings
    """
    logger.info(
        f"[Tools] Route check: {len(request.waypoints)} waypoints, "
        f"asset={request.asset_type}, battery={request.battery_pct}%"
    )
    
    try:
        analysis = analyze_mission_route(
            waypoints=request.waypoints,
            asset_type=request.asset_type,
            battery_pct=request.battery_pct
        )
        return analysis
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"[Tools] Route check failed: {e}")
        raise HTTPException(status_code=500, detail=f"Route tool error: {str(e)}")
```

**Register Router in `backend/main.py`:**

```python
from backend.routers import tools

app.include_router(tools.router)
```

**Validates:** Requirements 10.1, 10.2, 10.3, 10.4, 10.5, 10.6, 10.7, 10.8

---

## Testing Strategy

### Unit Tests

**Embedding API (`test_embeddings.py`):**
- Verify model discovery returns valid embedding model
- Test single text embedding returns 768 dimensions
- Test batch embedding handles multiple texts
- Test error handling on API failure

**Chunking (`test_chunking.py`):**
- Verify section header splitting
- Test chunk size limits and overlap
- Verify metadata preservation (doc_name, section_title, chunk_index)
- Test edge cases (empty sections, very large sections)

**Hybrid Search (`test_hybrid_search.py`):**
- Test vector search returns semantically similar results
- Test keyword search returns exact matches
- Test RRF merges results correctly
- Test fallback to keyword-only when embeddings fail

**Marine Weather Tool (`test_marine_weather.py`):**
- Test valid coordinates return weather data
- Test Douglas Sea State calculation accuracy
- Test operational rating thresholds
- Test error handling on invalid coordinates or API failure

**Nautical Math Tool (`test_nautical_math.py`):**
- Test Haversine distance calculation accuracy (compare to known distances)
- Test bearing calculation (verify north, south, east, west directions)
- Test battery consumption calculation
- Test 25% reserve rule violation detection
- Test input validation (invalid coordinates, waypoints)

### Integration Test (`backend/test_step3.py`)

**Purpose:** End-to-end verification of all Step 3 components in a single script.

**Test Cases:**
1. **Embedding Generation**: Generate embedding for sample text, verify 768 dimensions
2. **Knowledge Base Ingestion**: Ingest 4 SOP documents, verify chunks created in Neon
3. **Hybrid Search Test 1**: Query "wave height abort limit for drones", verify correct SOP section retrieved
4. **Hybrid Search Test 2**: Query "minimum battery reserve rule", verify correct citation
5. **Live Weather Tool**: Fetch weather for Visakhapatnam (17.6868, 83.2185), verify data returned
6. **Route Analysis Tool**: Calculate 3-waypoint route, verify distance and battery warning

**Output Format:**
- ASCII-only (Windows safe, no unicode box characters)
- Clear pass/fail indicators per test
- Educational comments explaining what each test validates
- Final summary (X/6 tests passed)

**Validates:** Requirement 11.1, 11.2, 11.3, 11.4, 11.5, 11.6, 11.7

---

## Error Handling

### Embedding API Failures
- **Symptom:** Gemini API unavailable or model not found
- **Mitigation:** Hybrid search falls back to keyword-only mode
- **User Impact:** Search still works, just without semantic understanding

### Open-Meteo API Failures
- **Symptom:** Network timeout or service unavailable
- **Mitigation:** Return clear error message, don't crash backend
- **User Impact:** Weather tool unavailable, mission planning proceeds with manual weather input

### Database Connection Issues
- **Symptom:** Neon PostgreSQL connection lost
- **Mitigation:** FastAPI returns 500 with clear error message
- **User Impact:** Knowledge base temporarily unavailable, existing missions unaffected

### Invalid User Input
- **Symptom:** Malformed coordinates, missing waypoints, invalid file uploads
- **Mitigation:** Pydantic validation + explicit checks, return 400 Bad Request
- **User Impact:** Immediate feedback with actionable error message

---

## Deployment Considerations

### Vercel Python Serverless Constraints

**Function Timeout:** 10 seconds (Hobby), 60 seconds (Pro)
- **Impact:** Batch embedding of 50 chunks takes ~3 seconds ✓
- **Mitigation:** Chunk documents to max 50 chunks per ingestion call

**Memory Limit:** 1024 MB (Hobby), 3008 MB (Pro)
- **Impact:** pgvector queries with 768-dim vectors use ~50 MB ✓
- **Mitigation:** Use compact 768-dim embeddings (not 1536-dim)

**Package Size:** 250 MB uncompressed
- **Impact:** Excluding heavy ML libraries keeps deployment <100 MB ✓
- **Dependencies:** httpx, pgvector, google-genai, FastAPI, SQLAlchemy (all lightweight)

### Neon PostgreSQL Free Tier

**Storage:** 512 MB
- **Impact:** 1000 chunks = ~4 MB, well under limit ✓

**Compute:** 191.9 hours/month active time
- **Impact:** Serverless scaling means zero compute when idle ✓

**pgvector Extension:**
- **Requirement:** Enable in Neon dashboard under "Extensions"
- **Index Type:** HNSW (better for serverless than IVFFlat)

---

## Security Considerations

### API Keys
- **GEMINI_API_KEY:** Stored in Vercel environment variables, never exposed to frontend
- **Open-Meteo:** No API key required (free public service)

### Input Validation
- **Coordinates:** Validated against WGS84 bounds (-90 to 90, -180 to 180)
- **File Uploads:** Extension whitelist (.md, .txt), size limit (2 MB), UTF-8 validation
- **SQL Injection:** SQLAlchemy parameterized queries prevent injection

### Rate Limiting
- **Not implemented in Step 3** (defer to production deployment)
- **Future:** FastAPI middleware for per-IP rate limiting

---

## Future Enhancements (Out of Scope for Step 3)

1. **Multi-modal RAG:** Add support for PDF/DOCX document ingestion
2. **User feedback loop:** Let operators flag incorrect search results for retraining
3. **Weather forecasting:** Extend marine weather tool to predict conditions 24-72 hours ahead
4. **Route optimization:** Use weather forecasts to suggest optimal waypoint adjustments
5. **Authentication:** Add API key or JWT auth when moving to production

---

## Summary

This design implements a production-ready Hybrid RAG system and tactical tools for ANVIKSHAKA-X with:

✅ **Lightweight embeddings** via Gemini (768-dim, Vercel-compatible)
✅ **Intelligent chunking** preserving section structure and metadata  
✅ **Hybrid search** combining vector + keyword + RRF with graceful fallback  
✅ **Live marine weather** from free Open-Meteo APIs with Douglas Sea State calculation  
✅ **Pure Python nautical math** (Haversine distance, bearing, battery validation)  
✅ **REST APIs** for frontend and future AI agent integration  
✅ **Comprehensive testing** with educational Step 3 verification script  

All components are designed for Vercel Python serverless deployment with zero heavy dependencies.
