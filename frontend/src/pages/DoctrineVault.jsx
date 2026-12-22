import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import { 
  getKnowledgeDocuments, 
  ingestKnowledgeBase, 
  uploadKnowledgeDoc, 
  searchKnowledgeBase 
} from '../lib/api';

import {
  BookOpen,
  Upload,
  RefreshCw,
  Search,
  FileText,
  Layers,
  TrendingUp
} from 'lucide-react';

/**
 * Doctrine RAG Vault - Live Hybrid RAG Knowledge Base
 * Wired to backend /api/knowledge/* endpoints
 */
export const DoctrineVault = () => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reindexing, setReindexing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  
  // Load indexed documents on mount
  useEffect(() => {
    loadDocuments();
  }, []);
  
  const loadDocuments = async () => {
    setLoading(true);
    try {
      const data = await getKnowledgeDocuments();
      // Handle both array response and {documents: []} response
      const docList = Array.isArray(data) ? data : (data.documents || []);
      
      // Format documents with proper structure
      const formattedDocs = docList.map(doc => ({
        id: doc.doc_name || doc.id,
        filename: doc.doc_name || doc.filename || 'Unknown',
        chunk_count: doc.chunk_count || 0,
        indexed_at: doc.indexed_at || doc.created_at
      }));
      
      setDocuments(formattedDocs);
    } catch (err) {
      console.error('Failed to load documents:', err);
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  };
  
  const handleReindex = async () => {
    setReindexing(true);
    try {
      await ingestKnowledgeBase();
      await loadDocuments();
      alert('Knowledge base re-indexed successfully');
    } catch (err) {
      console.error('Re-index failed:', err);
      alert('Re-index failed: ' + err.message);
    } finally {
      setReindexing(false);
    }
  };
  
  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Check file size (2 MB max)
    if (file.size > 2 * 1024 * 1024) {
      alert('File too large. Max 2 MB.');
      return;
    }
    
    // Check file extension
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['md', 'txt'].includes(ext)) {
      alert('Only .md and .txt files supported');
      return;
    }
    
    setUploading(true);
    try {
      await uploadKnowledgeDoc(file);
      await loadDocuments();
      alert('Document uploaded successfully');
      e.target.value = ''; // Reset file input
    } catch (err) {
      console.error('Upload failed:', err);
      alert('Upload failed: ' + err.message);
    } finally {
      setUploading(false);
    }
  };
  
  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setSearching(true);
    try {
      const data = await searchKnowledgeBase(searchQuery, 5);
      // Handle both direct array and {results: []} response
      const resultList = Array.isArray(data) ? data : (data.results || []);
      
      // Format results with proper field mapping
      const formattedResults = resultList.map(r => ({
        document_name: r.doc_name || r.document_name || r.source,
        section: r.section_title || r.section || '',
        text: r.content || r.text || '',
        rrf_score: r.relevance_score || r.rrf_score || r.score || 0,
        search_mode: data.search_mode || 'hybrid'
      }));
      
      setSearchResults(formattedResults);
    } catch (err) {
      console.error('Search failed:', err);
      alert('Search failed: ' + err.message);
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };
  
  return (
    <div className="flex-1 flex flex-col gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      <div className="relative z-10 space-y-4">
        {/* Page Header */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <BookOpen className="w-6 h-6 text-tactical-sonar-teal" strokeWidth={1.75} />
                <div>
                  <CardTitle>Doctrine RAG Vault</CardTitle>
                  <p className="text-sm text-text-muted mt-1">Hybrid RAG Knowledge Base (pgvector + PostgreSQL FTS)</p>
                </div>
              </div>
              <Button
                variant="primary"
                size="sm"
                onClick={handleReindex}
                disabled={reindexing}
              >
                <RefreshCw className={`w-4 h-4 ${reindexing ? 'animate-spin' : ''}`} strokeWidth={1.75} />
                {reindexing ? 'Re-indexing...' : 'Re-index Knowledge Base'}
              </Button>
            </div>
          </CardHeader>
        </Card>
        
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* LEFT: Indexed Documents Library */}
          <Card className="flex flex-col">
            <CardHeader>
              <CardTitle className="text-base">Indexed Naval SOP Library</CardTitle>
            </CardHeader>
            <CardContent className="flex-1 overflow-auto">
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <RefreshCw className="w-6 h-6 text-tactical-sonar-teal animate-spin" strokeWidth={1.75} />
                  <span className="ml-2 text-sm text-text-muted">Loading documents...</span>
                </div>
              ) : documents.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <FileText className="w-12 h-12 text-text-muted mb-3" strokeWidth={1.5} />
                  <p className="text-sm text-text-muted">No documents indexed yet</p>
                  <p className="text-xs text-text-muted mt-1">Upload SOPs below to begin</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3 bg-tactical-surface border border-tactical-border rounded flex items-start justify-between hover:border-tactical-sonar-teal transition-colors"
                    >
                      <div className="flex items-start gap-3 flex-1">
                        <FileText className="w-5 h-5 text-tactical-sonar-teal flex-shrink-0 mt-0.5" strokeWidth={1.75} />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm text-text-primary font-medium truncate">{doc.filename}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant="neutral" className="font-mono text-xs">
                              <Layers className="w-3 h-3 mr-1" strokeWidth={1.75} />
                              {doc.chunk_count || 0} chunks
                            </Badge>
                            {doc.indexed_at && (
                              <span className="text-xs text-text-muted font-mono">
                                {new Date(doc.indexed_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
          
          {/* RIGHT: Upload Panel */}
          <Card className="flex flex-col">
            <CardHeader>
              <CardTitle className="text-base">Live SOP Upload Panel</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div className="p-4 bg-tactical-surface border border-tactical-border rounded">
                  <label className="flex flex-col items-center justify-center cursor-pointer">
                    <Upload className="w-8 h-8 text-tactical-sonar-teal mb-2" strokeWidth={1.75} />
                    <span className="text-sm text-text-primary font-medium mb-1">
                      {uploading ? 'Uploading...' : 'Click to upload SOP document'}
                    </span>
                    <span className="text-xs text-text-muted">
                      .md or .txt files, max 2 MB
                    </span>
                    <input
                      type="file"
                      accept=".md,.txt"
                      onChange={handleUpload}
                      disabled={uploading}
                      className="hidden"
                    />
                  </label>
                </div>
                
                <div className="p-3 bg-tactical-structure border border-tactical-border rounded">
                  <p className="text-xs text-text-muted leading-relaxed">
                    Uploaded documents are automatically chunked, embedded (if pgvector available), and indexed for hybrid RAG search combining semantic similarity and PostgreSQL full-text search.
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* Interactive Hybrid RAG Search Tester */}
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="text-base">Interactive Hybrid RAG Search Tester</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Search Input */}
              <div className="flex gap-2">
                <Input
                  type="text"
                  placeholder="Search naval doctrine, SOPs, tactical procedures..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  disabled={searching}
                  className="flex-1"
                />
                <Button
                  variant="primary"
                  onClick={handleSearch}
                  disabled={searching || !searchQuery.trim()}
                >
                  <Search className="w-4 h-4" strokeWidth={1.75} />
                  {searching ? 'Searching...' : 'Search'}
                </Button>
              </div>
              
              {/* Search Results */}
              {searchResults.length > 0 && (
                <div className="space-y-3 mt-4">
                  <div className="flex items-center gap-2">
                    <Badge variant="nominal">
                      {searchResults[0]?.search_mode === 'hybrid' 
                        ? 'HYBRID: PGVECTOR + FTS' 
                        : 'KEYWORD FALLBACK'}
                    </Badge>
                    <span className="text-xs text-text-muted font-mono">
                      {searchResults.length} results
                    </span>
                  </div>
                  
                  {searchResults.map((result, idx) => (
                    <div
                      key={idx}
                      className="p-4 bg-tactical-surface border border-tactical-border rounded hover:border-tactical-sonar-teal transition-colors"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="neutral" className="font-mono text-xs">
                            {result.document_name || result.source}
                          </Badge>
                          {result.section && (
                            <Badge variant="neutral" className="font-mono text-xs">
                              § {result.section}
                            </Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <TrendingUp className="w-3 h-3 text-tactical-sonar-teal" strokeWidth={1.75} />
                          <span className="text-xs text-tactical-sonar-teal font-mono font-semibold">
                            {result.rrf_score?.toFixed(3) || result.score?.toFixed(3) || 'N/A'}
                          </span>
                        </div>
                      </div>
                      
                      <p className="text-sm text-text-primary leading-relaxed">
                        {(result.text || result.content)
                          .replace(/^###\s+/gm, '')
                          .replace(/^\*\*([^*]+)\*\*$/gm, '$1')
                          .trim()}
                      </p>
                      
                      {result.metadata && (
                        <p className="text-xs text-text-muted mt-2 font-mono">
                          {JSON.stringify(result.metadata)}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
              
              {searching && (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="w-6 h-6 text-tactical-sonar-teal animate-spin" strokeWidth={1.75} />
                  <span className="ml-2 text-sm text-text-muted">Running hybrid RAG search...</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
