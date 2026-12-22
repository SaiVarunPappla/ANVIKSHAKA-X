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
 * @returns {Function} cleanup function to abort stream
 */
export const streamMission = async (payload, onEvent) => {
  const controller = new AbortController();
  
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
    let buffer = '';
    
    // Read stream chunks
    const readStream = async () => {
      try {
        while (true) {
          const { done, value } = await reader.read();
          
          if (done) {
            console.log('[SSE] Stream ended');
            break;
          }
          
          // Decode chunk and add to buffer
          buffer += decoder.decode(value, { stream: true });
          
          // Process complete lines (SSE format: "data: {...}\n\n")
          const lines = buffer.split('\n\n');
          buffer = lines.pop() || ''; // Keep incomplete line in buffer
          
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const dataStr = line.substring(6).trim();
              
              if (dataStr === '[DONE]') {
                console.log('[SSE] Mission complete');
                break;
              }
              
              try {
                const eventData = JSON.parse(dataStr);
                onEvent(eventData);
              } catch (err) {
                console.error('[SSE] Failed to parse event:', dataStr, err);
              }
            }
          }
        }
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.error('[SSE] Stream read error:', err);
        }
      }
    };
    
    readStream();
    
  } catch (err) {
    if (err.name !== 'AbortError') {
      console.error('[SSE] Stream setup error:', err);
      throw err;
    }
  }
  
  // Return cleanup function
  return () => {
    controller.abort();
    console.log('[SSE] Stream aborted');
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