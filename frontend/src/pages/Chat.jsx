import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import TacticalCommsDeck from '../components/ui/TacticalCommsDeck';
import TextType from '../components/ui/TextType';
import { motion } from 'framer-motion';
import { 
  Cpu, 
  User,
  RefreshCw,
  Trash2
} from 'lucide-react';
import { sendChatMessage } from '../lib/api';
import api from '../lib/api';

// Module-level constant for TextType datalink lines (prevents re-render resets)
const DATALINK_LINES = [
  "ALL-DOMAIN AI INTELLIGENCE · LIVE NEON + PGVECTOR + RF ML SYNCED",
  "7-NODE LANGGRAPH CORE · HYBRID SOP RAG · REAL-TIME FLEET TELEMETRY"
];

/**
 * /chat — AI Intelligence & Tactical Chat Console
 * 
 * Layout:
 * - Compact hero header with pulsing LED + live TextType datalink ticker + AI status pill
 * - Scrollable conversation stream (#040C07 card with #82CB15 border, clean Markdown rendering)
 * - Bottom hardware console (TacticalCommsDeck 3D unit)
 * 
 * Features:
 * - Full conversation history passed to backend for context-aware follow-ups
 * - Attachment support (.md/.txt files via ATTACH hardware key)
 * - Depth mode selection (SWIFT / CLEVER / DEEP via rotary knob)
 * - Clean Markdown rendering with remark-gfm (tables, lists, inline code, tactical callouts)
 * - Prefill support via location.state.prefill (from Dashboard "Analyze" / Fleet "Dispatch")
 * - Clear Session button when messages exist
 * - ZERO Ctrl+K conflict (global Command Palette must keep working)
 */
export default function Chat() {
  const location = useLocation();
  const [datalinkIndex, setDatalinkIndex] = useState(0);
  const [messages, setMessages] = useState([
    { 
      id: 1, 
      role: 'assistant', 
      text: 'ANVIKSHAKA-X omniscient intelligence core online. Live telemetry synced. Standing by for transmission, Commander.',
      depth: 'clever',
      timestamp: new Date().toISOString()
    }
  ]);
  const [loading, setLoading] = useState(false);
  const [aiStatus, setAiStatus] = useState({ 
    online: false, 
    provider: 'unknown', 
    checking: true 
  });
  const messagesEndRef = useRef(null);
  
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);
  
  // Cycle datalink lines every 8 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setDatalinkIndex((prev) => (prev + 1) % DATALINK_LINES.length);
    }, 8000);
    return () => clearInterval(interval);
  }, []);
  
  // Check AI status on mount
  useEffect(() => {
    const checkAiStatus = async () => {
      try {
        const res = await api.get('/health');
        setAiStatus({
          online: res.data.ai_available || false,
          provider: (res.data.ai_model || res.data.ai_provider || 'unknown').toUpperCase(),
          checking: false
        });
      } catch (err) {
        setAiStatus({ online: false, provider: 'ERROR', checking: false });
      }
    };
    checkAiStatus();
  }, []);
  
  const handleSubmit = async ({ message, depth, attachments }) => {
    if (!message.trim()) return;
    
    const userMessage = {
      id: Date.now(),
      role: 'user',
      text: message,
      depth,
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, userMessage]);
    setLoading(true);
    
    try {
      // Build conversation history (last 8 turns for context)
      const recentHistory = messages.slice(-8).map(m => ({
        role: m.role,
        text: m.text
      }));
      
      // Package attachments
      const parsedAttachments = attachments.map(att => ({
        name: att.name,
        text: att.text
      }));
      
      // Call upgraded chat endpoint with depth, history, attachments
      const res = await sendChatMessage(message, depth, recentHistory, parsedAttachments);
      
      const assistantMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        text: res.response,
        depth,
        timestamp: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, assistantMessage]);
      
      // Update AI status from response
      if (res.ai_powered !== undefined) {
        setAiStatus(prev => ({
          ...prev,
          online: res.ai_powered,
          provider: (res.model || res.provider || prev.provider).toUpperCase()
        }));
      }
    } catch (err) {
      const errorMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        text: `CONNECTION ERROR: Unable to reach backend. ${err.message || 'Unknown error.'}`,
        depth: 'clever',
        timestamp: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, errorMessage]);
      setAiStatus(prev => ({ ...prev, online: false }));
    } finally {
      setLoading(false);
    }
  };
  
  const clearSession = () => {
    setMessages([
      { 
        id: 1, 
        role: 'assistant', 
        text: 'Session cleared. ANVIKSHAKA-X omniscient intelligence core online. Standing by for transmission, Commander.',
        depth: 'clever',
        timestamp: new Date().toISOString()
      }
    ]);
  };
  
  return (
    <div className="flex-1 flex flex-col relative overflow-hidden" style={{ backgroundColor: '#070B0A' }}>
      {/* Dark Canvas Dot-Grid Backdrop */}
      <TacticalDotGrid />
      
      <div className="relative z-10 flex-1 flex flex-col max-w-4xl mx-auto w-full px-4 py-4 gap-4">
        {/* Top Compact Hero Header */}
        <Card style={{ backgroundColor: '#0E1513', borderColor: '#223830' }}>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex-1 min-w-0">
                {/* Pill Badge: Pulsing LED + Status + Active Model Pill */}
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <div className="flex items-center gap-1.5 px-2 py-1 rounded-full border" style={{
                    backgroundColor: '#1B3B31',
                    borderColor: aiStatus.checking ? '#7C968E' : aiStatus.online ? '#82CB15' : '#A7C4BC'
                  }}>
                    <div
                      className="w-1.5 h-1.5 rounded-full"
                      style={{
                        backgroundColor: aiStatus.checking ? '#7C968E' : aiStatus.online ? '#82CB15' : '#A7C4BC',
                        animation: aiStatus.online ? 'pulse 2s infinite' : 'none'
                      }}
                    />
                    <span className="text-[10px] font-mono font-bold tracking-wider" style={{ color: '#E6F1EE' }}>
                      {aiStatus.checking 
                        ? 'LINKING...' 
                        : aiStatus.online 
                          ? 'AI TERMINAL · ONLINE'
                          : 'AI TERMINAL · OFFLINE'}
                    </span>
                  </div>
                  
                  {!aiStatus.checking && aiStatus.online && (
                    <div className="px-2 py-1 rounded text-[10px] font-mono font-bold tracking-wider border" style={{
                      backgroundColor: '#0E1513',
                      borderColor: '#223830',
                      color: '#82CB15'
                    }}>
                      {aiStatus.provider}
                    </div>
                  )}
                </div>
                
                {/* Headline */}
                <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-wider mb-2" style={{ color: '#F4F4F5' }}>
                  ANVIKSHAKA-AI
                </h1>
                
                {/* Live TextType Datalink Ticker */}
                <div className="text-xs font-mono overflow-hidden" style={{ color: '#38FF14' }}>
                  <TextType
                    key={datalinkIndex}
                    typingSpeed={35}
                    pauseDuration={2000}
                    loop={false}
                    cursorStyle="block"
                  >
                    {DATALINK_LINES[datalinkIndex]}
                  </TextType>
                </div>
              </div>
            </div>
          </CardHeader>
        </Card>
        
        {/* Conversation Stream (Scrollable) */}
        <div
          className="flex-1 overflow-y-auto rounded-lg border p-4 space-y-3 min-h-0"
          style={{
            backgroundColor: '#040C07',
            borderColor: 'rgba(130, 203, 21, 0.25)'
          }}
        >
          {/* Clear Session Button (shown when messages > 1) */}
          {messages.length > 1 && (
            <div className="flex justify-end mb-2">
              <button
                onClick={clearSession}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-mono font-bold transition-colors"
                style={{
                  backgroundColor: '#1B3B31',
                  color: '#A7C4BC',
                  border: '1px solid #223830'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = '#82CB15';
                  e.currentTarget.style.color = '#E6F1EE';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = '#223830';
                  e.currentTarget.style.color = '#A7C4BC';
                }}
              >
                <Trash2 className="w-3 h-3" strokeWidth={1.75} />
                CLEAR SESSION
              </button>
            </div>
          )}
          
          {messages.map((msg) => (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 30 }}
              className={`flex flex-col ${
                msg.role === 'user' ? 'items-end' : 'items-start'
              }`}
            >
              {/* Transmission Header */}
              <div className="flex items-center gap-2 mb-1">
                {msg.role === 'user' ? (
                  <User className="w-3 h-3" style={{ color: '#2DD4BF' }} strokeWidth={1.75} />
                ) : (
                  <Cpu className="w-3 h-3" style={{ color: '#34D399' }} strokeWidth={1.75} />
                )}
                <span className="text-xs font-mono uppercase tracking-wider" style={{ color: '#A7C4BC' }}>
                  {msg.role === 'user' 
                    ? 'COMMANDER'
                    : `ANVIKSHAKA-X // ${(msg.depth || 'clever').toUpperCase()}`}
                </span>
                <span className="text-xs font-mono" style={{ color: '#7C968E' }}>
                  {new Date(msg.timestamp).toLocaleTimeString()}
                </span>
              </div>
              
              {/* Message Block */}
              <div
                className={`w-full sm:max-w-[85%] px-4 py-3 rounded border`}
                style={{
                  backgroundColor: msg.role === 'user' ? '#1B3B31' : '#0E1513',
                  borderColor: msg.role === 'user' ? '#2DD4BF' : '#223830'
                }}
              >
                {msg.role === 'user' ? (
                  <p className="text-sm leading-relaxed whitespace-pre-wrap" style={{ color: '#E6F1EE' }}>
                    {msg.text}
                  </p>
                ) : (
                  <div className="text-sm leading-relaxed prose prose-invert prose-sm max-w-none" style={{ color: '#E6F1EE' }}>
                    <ReactMarkdown
                      remarkPlugins={[remarkGfm]}
                      components={{
                        // Fenced code blocks (pre + code)
                        pre: ({node, children, ...props}) => (
                          <pre 
                            className="my-3 overflow-x-auto rounded border border-[#82CB15]/30 bg-[#07120B] p-3 font-mono text-xs" 
                            style={{ color: '#38FF14' }}
                            {...props}
                          >
                            {children}
                          </pre>
                        ),
                        // Inline code (react-markdown v9: check className or \n to detect block vs inline)
                        code: ({node, className, children, ...props}) => {
                          const isBlock = Boolean(className?.includes('language-')) || String(children).includes('\n');
                          if (isBlock) {
                            // Render as block code (inside <pre>)
                            return <code className={className} {...props}>{children}</code>;
                          } else {
                            // Render as crisp inline code (NO giant green banner!)
                            return (
                              <code
                                className="inline rounded bg-[#112418] px-1.5 py-0.5 font-mono text-[0.88em] border border-[#82CB15]/25"
                                style={{ color: '#38FF14' }}
                                {...props}
                              >
                                {children}
                              </code>
                            );
                          }
                        },
                        p: ({node, ...props}) => <p className="mb-2 last:mb-0" {...props} />,
                        ul: ({node, ...props}) => <ul className="list-none mb-2 space-y-1" {...props} />,
                        ol: ({node, ...props}) => <ol className="list-decimal list-inside mb-2 space-y-1" {...props} />,
                        li: ({node, ...props}) => (
                          <li className="flex items-start gap-2" {...props}>
                            <span style={{ color: '#82CB15' }}>·</span>
                            <span className="flex-1" {...props} />
                          </li>
                        ),
                        strong: ({node, ...props}) => <strong className="font-bold" style={{ color: '#82CB15' }} {...props} />,
                        em: ({node, ...props}) => <em className="italic" {...props} />,
                        h1: ({node, ...props}) => <h1 className="text-lg font-bold mb-2" style={{ color: '#82CB15' }} {...props} />,
                        h2: ({node, ...props}) => <h2 className="text-base font-bold mb-2" style={{ color: '#82CB15' }} {...props} />,
                        h3: ({node, ...props}) => <h3 className="text-sm font-bold mb-1" style={{ color: '#82CB15' }} {...props} />
                      }}
                    >
                      {msg.text}
                    </ReactMarkdown>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
          
          {/* Loading Indicator */}
          {loading && (
            <div className="flex items-start">
              <div className="flex items-center gap-2 mb-1">
                <RefreshCw className="w-3 h-3 animate-spin" style={{ color: '#34D399' }} strokeWidth={1.75} />
                <span className="text-xs font-mono uppercase tracking-wider" style={{ color: '#A7C4BC' }}>
                  ANVIKSHAKA-X // PROCESSING
                </span>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>
        
        {/* Bottom Hardware Console: TacticalCommsDeck */}
        <TacticalCommsDeck
          onSubmit={handleSubmit}
          disabled={loading}
          externalDraft={location.state?.prefill || ''}
        />
      </div>
      
      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
