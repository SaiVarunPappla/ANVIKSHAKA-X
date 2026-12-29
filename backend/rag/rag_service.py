"""
RAG Service - Document Chunking, Ingestion, and Hybrid Search

Educational Concepts:
- **Chunking**: Breaking documents into smaller pieces while preserving context
- **Embeddings**: Converting text to 768-dimensional vectors that capture meaning
- **Hybrid Search**: Combining semantic (vector) and keyword (full-text) search
- **RRF**: Reciprocal Rank Fusion merges ranked results from multiple search methods
"""

import re
import logging
from pathlib import Path
from typing import List, Dict, Optional
from sqlalchemy.orm import Session
from sqlalchemy import text, func

from models import KnowledgeChunk
from ai_provider import get_ai_provider

logger = logging.getLogger(__name__)

# Knowledge base directory path
KNOWLEDGE_BASE_DIR = Path(__file__).parent.parent / "knowledge_base"


class MarkdownChunker:
    """
    Splits Markdown documents into chunks at section boundaries.
    Preserves metadata for accurate citation.
    
    Educational Note:
    Chunking is important because:
    1. Embeddings work best on focused, coherent text segments
    2. We need citations pointing to specific sections, not entire documents
    3. Smaller chunks mean more precise retrieval
    """
    
    def __init__(self, max_chunk_size: int = 1000, overlap: int = 100):
        """
        Args:
            max_chunk_size: Maximum characters per chunk (approximate)
            overlap: Character overlap between adjacent chunks for context preservation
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
        
        Educational Note:
        We split at section headers (# to #####) because they represent logical boundaries.
        Each chunk keeps its section_title for citation purposes.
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
        
        # Handle documents with no headers
        if not sections:
            # Treat entire document as one section
            if content.strip():
                sub_chunks = self._split_with_overlap(content.strip())
                for sub_chunk in sub_chunks:
                    chunks.append({
                        'doc_name': doc_name,
                        'section_title': doc_name,  # Use doc name as section title
                        'chunk_index': len(chunks),
                        'content': sub_chunk
                    })
            return chunks
        
        # Extract content between section headers
        for i, section in enumerate(sections):
            # Determine section end
            end_pos = sections[i + 1]['start'] if i + 1 < len(sections) else len(content)
            section_content = content[section['start']:end_pos].strip()
            
            # Skip empty sections
            if not section_content:
                continue
            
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
        
        Educational Note:
        Overlap preserves context between chunks. If a sentence is split across
        chunk boundaries, the overlap ensures the full sentence appears in at least one chunk.
        """
        chunks = []
        start = 0
        
        while start < len(text):
            end = start + self.max_chunk_size
            
            # Try to break at sentence boundary (period + space)
            if end < len(text):
                # Look for period + space within last 100 chars
                break_point = text.rfind('. ', max(start, end - 100), end)
                if break_point > start:
                    end = break_point + 1  # Include the period
            
            chunk_text = text[start:end].strip()
            if chunk_text:
                chunks.append(chunk_text)
            
            # Next chunk starts with overlap
            start = end - self.overlap if end < len(text) else len(text)
        
        return chunks


async def ingest_knowledge_base(db: Session, force: bool = False) -> Dict:
    """
    Ingest all Markdown documents from backend/knowledge_base/.
    
    Args:
        db: Database session
        force: If True, re-index already-indexed documents
    
    Returns:
        Summary dict with: docs_processed, chunks_created, docs_skipped, errors
    
    Educational Note:
    This function:
    1. Scans for .md files
    2. Checks if already indexed (idempotent - safe to re-run)
    3. Chunks each document
    4. Generates embeddings in batch (efficient!)
    5. Stores chunks with embeddings in PostgreSQL
    """
    summary = {
        'docs_processed': 0,
        'chunks_created': 0,
        'docs_skipped': 0,
        'errors': []
    }
    
    # Get AI provider for embeddings
    try:
        ai_provider = get_ai_provider()
    except Exception as e:
        logger.error(f"[Ingestion] Failed to initialize AI provider: {e}")
        summary['errors'].append({'doc': 'system', 'error': f"AI provider init failed: {e}"})
        return summary
    
    chunker = MarkdownChunker(max_chunk_size=1000, overlap=100)
    
    # Scan knowledge base directory
    if not KNOWLEDGE_BASE_DIR.exists():
        logger.error(f"[Ingestion] Knowledge base directory not found: {KNOWLEDGE_BASE_DIR}")
        summary['errors'].append({'doc': 'system', 'error': 'Knowledge base directory not found'})
        return summary
    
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
                deleted_count = db.query(KnowledgeChunk).filter(
                    KnowledgeChunk.doc_name == doc_name
                ).delete()
                db.commit()
                if deleted_count > 0:
                    logger.info(f"[Ingestion] Deleted {deleted_count} old chunks for '{doc_name}'")
            
            # Read document content
            content = md_file.read_text(encoding='utf-8')
            
            # Chunk document
            chunks = chunker.chunk_document(doc_name, content)
            logger.info(f"[Ingestion] '{doc_name}' -> {len(chunks)} chunks")
            
            if not chunks:
                logger.warning(f"[Ingestion] No chunks generated for '{doc_name}'")
                continue
            
            # Generate embeddings in batch (efficient!)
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
            db.rollback()
            # Continue with next document
    
    logger.info(f"[Ingestion] Complete: {summary}")
    return summary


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
    
    Educational Note:
    **Why Hybrid Search?**
    - Vector search: Finds "storm" when you search "bad weather" (semantic)
    - Keyword search: Finds "35 knots" when you search "35 knots" (precise)
    - RRF: Combines both rankings, prioritizing chunks that rank high in both
    
    **How RRF Works:**
    For each chunk, calculate score = sum(1 / (60 + rank_i)) across all result lists.
    Higher score = chunk appears high in multiple ranking methods = more relevant!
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
        
        # Convert embedding list to string format for pgvector
        # pgvector expects format like '[0.1, 0.2, 0.3]'
        embedding_str = '[' + ','.join(str(x) for x in query_embedding) + ']'
        
        # 1. Vector similarity search (cosine distance)
        # Note: <=> is pgvector's cosine distance operator (0 = identical, 2 = opposite)
        vector_query = text(f"""
            SELECT id, doc_name, section_title, content,
                   1 - (embedding <=> '{embedding_str}'::vector) AS similarity,
                   ROW_NUMBER() OVER (ORDER BY embedding <=> '{embedding_str}'::vector) AS rank
            FROM knowledge_chunks
            ORDER BY embedding <=> '{embedding_str}'::vector
            LIMIT 20
        """)
        vector_results = db.execute(vector_query).fetchall()
        
        # 2. Keyword full-text search
        # Uses PostgreSQL's built-in full-text search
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
        k = 60  # Standard RRF constant (balances high and low ranks)
        
        # Add vector search scores
        for row in vector_results:
            chunk_id = row.id
            rank = row.rank
            rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0) + 1 / (k + rank)
        
        # Add keyword search scores
        for row in keyword_results:
            chunk_id = row.id
            rank = row.rank
            # If chunk already in rrf_scores, this adds to existing score (good!)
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
        # If embedding API is down, we can still search by keywords
        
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
            chunk = db.query(KnowledgeChunk).filter(KnowledgeChunk.id == row.id).first()
            if chunk:
                results.append({
                    'doc_name': chunk.doc_name,
                    'section_title': chunk.section_title,
                    'content': chunk.content,
                    'relevance_score': round(row.relevance_score, 4)
                })
    
    return {
        'results': results,
        'search_mode': search_mode,
        'query': query,
        'total_results': len(results)
    }


def hybrid_search_sync(
    db: Session,
    query: str,
    top_k: int = 5
) -> Dict:
    """
    Synchronous version of hybrid_search for use in synchronous contexts
    (e.g., FastAPI SSE, LangGraph nodes).
    
    Args:
        db: Database session
        query: User query string
        top_k: Number of results to return
    
    Returns:
        Dict with 'results' (list of chunks) and 'search_mode' (hybrid or keyword_fallback)
    
    Educational Note:
    This is a sync wrapper that directly calls the AI provider's sync methods
    and SQLAlchemy's sync operations. Use this inside LangGraph nodes to avoid
    asyncio.run() issues with FastAPI's event loop.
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
        
        # Convert embedding list to string format for pgvector
        embedding_str = '[' + ','.join(str(x) for x in query_embedding) + ']'
        
        # 1. Vector similarity search
        vector_query = text(f"""
            SELECT id, doc_name, section_title, content,
                   1 - (embedding <=> '{embedding_str}'::vector) AS similarity,
                   ROW_NUMBER() OVER (ORDER BY embedding <=> '{embedding_str}'::vector) AS rank
            FROM knowledge_chunks
            ORDER BY embedding <=> '{embedding_str}'::vector
            LIMIT 20
        """)
        vector_results = db.execute(vector_query).fetchall()
        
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
        k = 60
        
        for row in vector_results:
            chunk_id = row.id
            rank = row.rank
            rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0) + 1 / (k + rank)
        
        for row in keyword_results:
            chunk_id = row.id
            rank = row.rank
            rrf_scores[chunk_id] = rrf_scores.get(chunk_id, 0) + 1 / (k + rank)
        
        # Sort by combined RRF score
        sorted_ids = sorted(rrf_scores.keys(), key=lambda x: rrf_scores[x], reverse=True)
        
        # Fetch top-k chunks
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
            chunk = db.query(KnowledgeChunk).filter(KnowledgeChunk.id == row.id).first()
            if chunk:
                results.append({
                    'doc_name': chunk.doc_name,
                    'section_title': chunk.section_title,
                    'content': chunk.content,
                    'relevance_score': round(row.relevance_score, 4)
                })
    
    return {
        'results': results,
        'search_mode': search_mode,
        'query': query,
        'total_results': len(results)
    }

