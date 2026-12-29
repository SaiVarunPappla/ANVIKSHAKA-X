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

// ==================== V2 API Methods (Step 5A - Mission Command Center) ====================

/**
 * Check backend health and system telemetry
 */
export const getHealth = async () => {
  const response = await api.get('/health');
  return response.data;
};

/**
 * Get live marine weather for a location
 */
export const getLiveMarineWeather = async (lat, lon) => {
  const response = await api.get('/tools/marine-weather', {
    params: { lat, lon }
  });
  return response.data;
};

/**
 * Check route waypoints for distance, battery, and rule violations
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
 * Get LangGraph structure (nodes and edges for visualization)
 */
export const getGraphStructure = async () => {
  const response = await api.get('/v2/missions/graph-structure');
  return response.data;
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
  return response.data;
};

// ==================== Knowledge Base / Doctrine RAG Methods ====================

/**
 * Get all indexed knowledge base documents
 */
export const getKnowledgeDocuments = async () => {
  const response = await api.get('/knowledge/documents');
  return response.data;
};

/**
 * Re-ingest / re-index the entire knowledge base
 */
export const ingestKnowledgeBase = async () => {
  const response = await api.post('/knowledge/ingest');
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
  return response.data;
};

/**
 * Search knowledge base using hybrid RAG
 */
export const searchKnowledgeBase = async (query, limit = 5) => {
  const response = await api.post('/knowledge/search', {
    query,
    limit
  });
  return response.data;
};

export default api