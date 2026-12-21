"""
Knowledge Base API Router - RAG System Endpoints

Provides REST API access to the Hybrid RAG knowledge base:
- List indexed documents
- Trigger ingestion
- Upload new SOP documents
- Search knowledge base
"""

import logging
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from pydantic import BaseModel, Field
from typing import List, Optional

from database import get_db
from models import KnowledgeChunk
from rag.rag_service import ingest_knowledge_base, hybrid_search, KNOWLEDGE_BASE_DIR

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/knowledge", tags=["knowledge"])


# === REQUEST/RESPONSE MODELS ===

class SearchRequest(BaseModel):
    """Search query request."""
    query: str = Field(..., description="Search query text", min_length=1)
    top_k: Optional[int] = Field(5, description="Number of results to return", ge=1, le=20)


class SearchResult(BaseModel):
    """Single search result chunk."""
    doc_name: str = Field(..., description="Source document name")
    section_title: str = Field(..., description="Section title within document")
    content: str = Field(..., description="Chunk content text")
    relevance_score: float = Field(..., description="Relevance score (higher = more relevant)")


class SearchResponse(BaseModel):
    """Search results response."""
    results: List[SearchResult] = Field(..., description="List of matching chunks")
    search_mode: str = Field(..., description="hybrid or keyword_fallback")
    query: str = Field(..., description="Original query text")
    total_results: int = Field(..., description="Number of results returned")


class IngestResponse(BaseModel):
    """Ingestion summary response."""
    docs_processed: int = Field(..., description="Number of documents successfully processed")
    chunks_created: int = Field(..., description="Total chunks created")
    docs_skipped: int = Field(..., description="Documents skipped (already indexed)")
    errors: List[dict] = Field(..., description="List of errors encountered")


class DocumentInfo(BaseModel):
    """Document metadata."""
    doc_name: str = Field(..., description="Document name")
    chunk_count: int = Field(..., description="Number of chunks in document")


class UploadResponse(BaseModel):
    """Upload confirmation response."""
    filename: str = Field(..., description="Uploaded filename")
    doc_name: str = Field(..., description="Document name (without extension)")
    chunks_created: int = Field(..., description="Number of chunks created")
    message: str = Field(..., description="Status message")


# === ENDPOINTS ===

@router.get("/documents", response_model=List[DocumentInfo])
async def list_documents(db: Session = Depends(get_db)):
    """
    List all indexed documents with chunk counts.
    
    Returns:
        List of documents with metadata
    
    Educational Note:
    This shows what SOPs are available in the knowledge base.
    Each document is split into multiple chunks for precise retrieval.
    """
    try:
        results = db.query(
            KnowledgeChunk.doc_name,
            func.count(KnowledgeChunk.id).label('chunk_count')
        ).group_by(KnowledgeChunk.doc_name).all()
        
        return [
            DocumentInfo(doc_name=row.doc_name, chunk_count=row.chunk_count)
            for row in results
        ]
    except Exception as e:
        logger.error(f"[Knowledge API] Failed to list documents: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to list documents: {str(e)}")


@router.post("/ingest", response_model=IngestResponse)
async def ingest_documents(
    force: bool = Query(False, description="If true, re-index already-indexed documents"),
    db: Session = Depends(get_db)
):
    """
    Ingest all documents from backend/knowledge_base/ directory.
    
    Args:
        force: If true, re-index already-indexed documents
    
    Returns:
        Ingestion summary with stats
    
    Educational Note:
    This scans the knowledge_base folder, chunks each document,
    generates embeddings, and stores them in PostgreSQL with pgvector.
    It's idempotent (safe to run multiple times) unless force=true.
    """
    logger.info(f"[Knowledge API] Ingestion triggered (force={force})")
    
    try:
        summary = await ingest_knowledge_base(db, force=force)
        return IngestResponse(**summary)
    except Exception as e:
        logger.error(f"[Knowledge API] Ingestion failed: {e}")
        raise HTTPException(status_code=500, detail=f"Ingestion failed: {str(e)}")


@router.post("/upload", response_model=UploadResponse)
async def upload_document(
    file: UploadFile = File(..., description="Markdown or text file to upload"),
    db: Session = Depends(get_db)
):
    """
    Upload a new SOP document and immediately index it.
    
    Args:
        file: .md or .txt file upload (max 2 MB, UTF-8 text)
    
    Returns:
        Upload status and chunk count
    
    Educational Note:
    This allows operators to add new SOPs without restarting the system.
    The file is saved to the knowledge_base folder and immediately indexed.
    """
    # Validate file extension
    if not file.filename.endswith(('.md', '.txt')):
        raise HTTPException(
            status_code=400,
            detail="Only .md and .txt files are allowed"
        )
    
    # Read file content
    try:
        content = await file.read()
    except Exception as e:
        logger.error(f"[Knowledge API] Failed to read upload: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to read file: {str(e)}")
    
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
    try:
        file_path = KNOWLEDGE_BASE_DIR / file.filename
        file_path.write_text(text, encoding='utf-8')
        logger.info(f"[Knowledge API] Saved uploaded file: {file.filename}")
    except Exception as e:
        logger.error(f"[Knowledge API] Failed to save file: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to save file: {str(e)}")
    
    # Trigger ingestion for this document only (force=True to overwrite if exists)
    doc_name = file_path.stem
    
    try:
        # Delete existing chunks for this document
        db.query(KnowledgeChunk).filter(KnowledgeChunk.doc_name == doc_name).delete()
        db.commit()
        
        # Re-ingest (this will process only new/updated files)
        summary = await ingest_knowledge_base(db, force=True)
        
        # Find chunk count for this specific document
        chunk_count = db.query(func.count(KnowledgeChunk.id)).filter(
            KnowledgeChunk.doc_name == doc_name
        ).scalar() or 0
        
        return UploadResponse(
            filename=file.filename,
            doc_name=doc_name,
            chunks_created=chunk_count,
            message=f"Successfully uploaded and indexed '{file.filename}' ({chunk_count} chunks)"
        )
        
    except Exception as e:
        logger.error(f"[Knowledge API] Failed to index uploaded file: {e}")
        # Clean up the file if indexing failed
        try:
            file_path.unlink()
        except:
            pass
        raise HTTPException(status_code=500, detail=f"Failed to index file: {str(e)}")


@router.post("/search", response_model=SearchResponse)
async def search_knowledge_base(
    request: SearchRequest,
    db: Session = Depends(get_db)
):
    """
    Search the knowledge base using hybrid semantic + keyword search.
    
    Args:
        request: Search request with query and top_k
    
    Returns:
        Search results with relevance scores and search mode
    
    Educational Note:
    This performs HYBRID SEARCH:
    1. Semantic search: Finds chunks with similar MEANING to your query
    2. Keyword search: Finds chunks with exact keyword matches
    3. RRF fusion: Merges both result lists to find the most relevant chunks
    
    Example: Query "What are the wave limits for drones?"
    - Semantic: Finds sections about "UAV weather limits" (concept match)
    - Keyword: Finds exact mentions of "wave" and "drone"
    - RRF: Prioritizes sections that rank high in both searches
    """
    logger.info(f"[Knowledge API] Search query: '{request.query}' (top_k={request.top_k})")
    
    try:
        result = await hybrid_search(db, request.query, request.top_k)
        
        response = SearchResponse(
            results=[SearchResult(**r) for r in result['results']],
            search_mode=result['search_mode'],
            query=result['query'],
            total_results=result['total_results']
        )
        
        logger.info(
            f"[Knowledge API] Search returned {response.total_results} results "
            f"(mode: {response.search_mode})"
        )
        
        return response
        
    except Exception as e:
        logger.error(f"[Knowledge API] Search failed: {e}")
        raise HTTPException(status_code=500, detail=f"Search failed: {str(e)}")
