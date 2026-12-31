import axios from 'axios'

// Use environment variable for backend URL
// Development: http://localhost:8000/api (set in frontend/.env)
// Production: https://<backend-project>.vercel.app/api (set in Vercel dashboard)
const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000/api'

// Debug: Log the resolved API URL (helps verify production environment variable)
console.log('[ANVIKSHAKA-X] API Base URL:', API_BASE_URL)
console.log('[ANVIKSHAKA-X] Environment:', import.meta.env.MODE)
console.log('[ANVIKSHAKA-X] VITE_API_URL:', import.meta.env.VITE_API_URL)

// Expose API_BASE_URL to browser console for inspection
window.__ANVIKSHAKA_API_BASE_URL__ = API_BASE_URL
window.__ANVIKSHAKA_ENV__ = import.meta.env.MODE
window.__ANVIKSHAKA_VITE_API_URL__ = import.meta.env.VITE_API_URL

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// Request interceptor
api.interceptors.request.use(
  (config) => {
    // Debug: Log each request
    console.log('[ANVIKSHAKA-X] API Request:', config.method?.toUpperCase(), config.baseURL + config.url)
    return config
  },
  (error) => Promise.reject(error)
)

// Response interceptor
api.interceptors.response.use(
  (response) => response,
  (error) => {
    console.error('API Error:', error.response?.data || error.message)
    return Promise.reject(error)
  }
)

// ==================== 30-Second In-Memory Read Cache with Deduplication ====================

const cache = new Map(); // { cacheKey: { data, expiresAt } }
const inflightRequests = new Map(); // { cacheKey: Promise }

/**
 * Cached GET helper with 30s TTL and in-flight deduplication
 * @param {string} cacheKey - Unique cache key for this endpoint
 * @param {Function} fetchFn - Function that returns a promise (e.g., () => api.get('/health'))
 * @returns {Promise} - Resolves with response data
 */
const cachedGet = async (cacheKey, fetchFn) => {
  const now = Date.now();
  
  // 1. Check in-memory cache first (30s TTL)
  const cached = cache.get(cacheKey);
  if (cached && now < cached.expiresAt) {
    console.log(`[Cache HIT] ${cacheKey} (TTL: ${Math.round((cached.expiresAt - now) / 1000)}s)`);
    return cached.data;
  }
  
  // 2. Check if this exact request is already in-flight (dedupe)
  const inflight = inflightRequests.get(cacheKey);
  if (inflight) {
    console.log(`[Cache DEDUPE] ${cacheKey} - reusing in-flight request`);
    return inflight;
  }
  
  // 3. Fetch fresh data and cache result
  console.log(`[Cache MISS] ${cacheKey} - fetching fresh data`);
  const fetchPromise = fetchFn().then((response) => {
    const data = response.data;
    // Store in cache with 30s TTL
    cache.set(cacheKey, {
      data,
      expiresAt: now + 30000 // 30 seconds
    });
    // Clear in-flight marker
    inflightRequests.delete(cacheKey);
    return data;
  }).catch((error) => {
    // Clear in-flight marker on error
    inflightRequests.delete(cacheKey);
    throw error;
  });
  
  // Store in-flight promise to dedupe concurrent calls
  inflightRequests.set(cacheKey, fetchPromise);
  
  return fetchPromise;
};

/**
 * Invalidate specific cache entries after mutations
 * @param {string[]} keys - Array of cache keys to invalidate
 */
const invalidateCache = (...keys) => {
  keys.forEach(key => {
    cache.delete(key);
    console.log(`[Cache INVALIDATE] ${key}`);
  });
};

// ==================== V2 API Methods (Step 5A - Mission Command Center) ====================

/**
 * Check backend health and system telemetry (CACHED 30s)
 */
export const getHealth = async () => {
  return cachedGet('health', () => api.get('/health'));
};

/**
 * Get live marine weather for a location (NOT cached - location-specific)
 */
export const getLiveMarineWeather = async (lat, lon) => {
  const response = await api.get('/tools/marine-weather', {
    params: { lat, lon }
  });
  return response.data;
};

/**
 * Check route waypoints for distance, battery, and rule violations (NOT cached - request-specific)
 */
export const checkRoute = async (waypoints, assetType = 'uav', batteryPct = 100) => {
  const response = await api.post('/tools/route-check', {
    waypoints,
    asset_type: assetType,
    battery_pct: batteryPct
  });
  return response.data;
};

/**
 * Get LangGraph structure (nodes and edges for visualization) (CACHED 30s)
 */
export const getGraphStructure = async () => {
  return cachedGet('graph-structure', () => api.get('/v2/missions/graph-structure'));
};

/**
 * Stream mission execution (SSE) - returns a readable stream
 * @param {Object} payload - Mission parameters
 * @param {Function} onEvent - Callback for each SSE event (data: {...})
 * @param {Function} onDone - Callback when stream completes or errors (ALWAYS called in finally)
 * @returns {Function} cleanup function to abort stream
 */
export const streamMission = async (payload, onEvent, onDone) => {
  const controller = new AbortController();
  
  const readAndParse = async () => {
    let buffer = '';
    
    try {
      const response = await fetch(`${API_BASE_URL}/v2/missions/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      
      if (!response.ok) {
        throw new Error(`Stream failed: ${response.statusText}`);
      }
      
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      
      // Read stream chunks with proper buffer handling
      while (true) {
        const { done, value } = await reader.read();
        
        if (done) {
          console.log('[SSE] Stream ended');
          break;
        }
        
        // Decode chunk and add to buffer
        buffer += decoder.decode(value, { stream: true });
        
        // Process complete events (SSE format: "data: {...}\n\n")
        const lines = buffer.split('\n');
        buffer = ''; // Reset buffer
        
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i].trim();
          
          // If line doesn't start with "data:", it might be incomplete
          if (!line.startsWith('data: ')) {
            // Keep incomplete line in buffer for next chunk
            if (i === lines.length - 1 && line.length > 0) {
              buffer = line;
            }
            continue;
          }
          
          const dataStr = line.substring(6).trim();
          
          if (dataStr === '[DONE]') {
            console.log('[SSE] Mission complete marker');
            return; // Exit cleanly
          }
          
          if (dataStr.length === 0) {
            continue; // Skip empty data lines
          }
          
          try {
            const eventData = JSON.parse(dataStr);
            console.log('[SSE] Received event:', eventData);
            
            // Fire event callback
            onEvent(eventData);
            
            // Check for stream-ending events
            if (eventData.type === 'complete' || eventData.type === 'error') {
              console.log('[SSE] Stream ending event received:', eventData.type);
              return; // Exit cleanly
            }
            
            // For interrupt_required, do NOT end stream (user will resume)
            if (eventData.type === 'interrupt_required') {
              console.log('[SSE] Interrupt received, stopping stream but NOT calling onDone');
              return; // Exit cleanly
            }
          } catch (err) {
            console.error('[SSE] Failed to parse event:', dataStr, err);
          }
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error('[SSE] Stream error:', err);
        onEvent({ type: 'error', message: err.message });
      }
    } finally {
      // ALWAYS call onDone to reset isStreaming = false (critical for button unlock)
      console.log('[SSE] Stream cleanup - calling onDone()');
      if (onDone) {
        onDone();
      }
    }
  };
  
  // Start reading asynchronously
  readAndParse();
  
  // Invalidate relevant caches after mission completes
  invalidateCache('dashboard', 'missions', 'assets');
  
  // Return cleanup function
  return () => {
    controller.abort();
    console.log('[SSE] Stream aborted by user');
  };
};

/**
 * Resume a paused mission (Human-in-the-Loop approval)
 */
export const resumeMission = async (threadId, decision, commanderNote = '') => {
  const response = await api.post(`/v2/missions/${threadId}/resume`, {
    decision,
    commander_note: commanderNote
  });
  
  // Invalidate relevant caches after mission resumes
  invalidateCache('dashboard', 'missions', 'assets');
  
  return response.data;
};

// ==================== Knowledge Base / Doctrine RAG Methods ====================

/**
 * Get all indexed knowledge base documents (CACHED 30s)
 */
export const getKnowledgeDocuments = async () => {
  return cachedGet('knowledge-documents', () => api.get('/knowledge/documents'));
};

/**
 * Re-ingest / re-index the entire knowledge base
 */
export const ingestKnowledgeBase = async () => {
  const response = await api.post('/knowledge/ingest');
  
  // Invalidate knowledge cache after ingestion
  invalidateCache('knowledge-documents');
  
  return response.data;
};

/**
 * Upload a new knowledge document
 */
export const uploadKnowledgeDoc = async (file) => {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await api.post('/knowledge/upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  
  // Invalidate knowledge cache after upload
  invalidateCache('knowledge-documents');
  
  return response.data;
};

/**
 * Search knowledge base using hybrid RAG (NOT cached - query-specific)
 */
export const searchKnowledgeBase = async (query, limit = 5) => {
  const response = await api.post('/knowledge/search', {
    query,
    limit
  });
  return response.data;
};

// ==================== Dashboard & Fleet Methods ====================

/**
 * Get dashboard stats (CACHED 30s)
 */
export const getDashboard = async () => {
  return cachedGet('dashboard', () => api.get('/dashboard'));
};

/**
 * Get all assets (CACHED 30s)
 */
export const getAssets = async () => {
  return cachedGet('assets', () => api.get('/assets'));
};

/**
 * Get all missions (CACHED 30s)
 */
export const getMissions = async () => {
  return cachedGet('missions', () => api.get('/missions'));
};

/**
 * Run maintenance scan
 * @param {Object} payload - { asset_ids?: number[], include_ai?: boolean }
 */
export const runMaintenanceScan = async (payload = {}) => {
  const response = await api.post('/maintenance', payload);
  
  // Invalidate assets cache after maintenance scan
  invalidateCache('assets');
  
  return response.data;
};

// ==================== Chat Methods ====================

/**
 * Send chat message with optional depth mode, conversation history, and attachments
 * @param {string} message - User message
 * @param {string} depth - Depth mode: 'swift', 'clever', or 'deep'
 * @param {Array} history - Last 8 conversation turns [{role, text}, ...]
 * @param {Array} attachments - Attached files [{name, text}, ...]
 */
export const sendChatMessage = async (message, depth = 'clever', history = [], attachments = []) => {
  const response = await api.post('/chat', {
    message,
    depth,
    history,
    attachments
  });
  return response.data;
};

export default api