import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Card, CardHeader, CardTitle, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { TacticalDotGrid } from '../components/TacticalDotGrid';
import { 
  MessageSquare, 
  Send, 
  User, 
  Cpu, 
  Zap, 
  RefreshCw 
} from 'lucide-react';
import api from '../lib/api';

/**
 * Commander AI Terminal - Clean Naval Ops Comms Terminal
 * Zero emojis, zero glassmorphism, zero cartoonish chat bubbles
 */
export default function Chat() {
  const [messages, setMessages] = useState([
    { 
      id: 1, 
      role: 'assistant', 
      text: 'ANVIKSHAKA-X online. How can I assist, Commander?',
      timestamp: new Date().toISOString()
    }
  ]);
  const [input, setInput] = useState('');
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
  
  // Check AI status on mount
  useEffect(() => {
    const checkAiStatus = async () => {
      try {
        const res = await api.get('/health');
        setAiStatus({
          online: res.data.ai_available || false,
          provider: res.data.ai_model || res.data.ai_provider || 'unknown',
          checking: false
        });
      } catch (err) {
        setAiStatus({ online: false, provider: 'error', checking: false });
      }
    };
    checkAiStatus();
  }, []);
  
  const sendMessage = async (text) => {
    if (!text.trim()) return;
    
    const userMessage = {
      id: Date.now(),
      role: 'user',
      text,
      timestamp: new Date().toISOString()
    };
    
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setLoading(true);
    
    try {
      const res = await api.post('/chat', { message: text });
      
      const assistantMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        text: res.data.response,
        timestamp: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, assistantMessage]);
      
      // Update AI status from response
      if (res.data.ai_powered !== undefined) {
        setAiStatus(prev => ({
          ...prev,
          online: res.data.ai_powered,
          provider: res.data.model || res.data.provider || prev.provider
        }));
      }
    } catch (err) {
      const errorMessage = {
        id: Date.now() + 1,
        role: 'assistant',
        text: 'Connection error. Unable to reach backend.',
        timestamp: new Date().toISOString()
      };
      
      setMessages(prev => [...prev, errorMessage]);
      setAiStatus(prev => ({ ...prev, online: false }));
    } finally {
      setLoading(false);
    }
  };
  
  const quickCommands = [
    { id: 1, text: 'Fleet readiness check', query: 'What is the current fleet readiness status?' },
    { id: 2, text: 'High-risk maintenance summary', query: 'Which assets require immediate maintenance?' },
    { id: 3, text: 'Coastal surveillance mission brief', query: 'Generate a brief for a coastal surveillance mission' }
  ];
  
  return (
    <div className="flex-1 flex flex-col gap-4 p-4 relative overflow-hidden">
      <TacticalDotGrid />
      
      <div className="relative z-10 h-full flex flex-col gap-4">
        {/* Page Header */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <MessageSquare className="w-6 h-6 text-tactical-sonar-teal" strokeWidth={1.75} />
                <div>
                  <CardTitle>Commander AI Terminal</CardTitle>
                  <p className="text-sm text-text-muted mt-1 font-mono">
                    Naval Ops Comms Terminal
                  </p>
                </div>
              </div>
              <Badge variant={aiStatus.online ? 'nominal' : 'critical'} className="font-mono">
                {aiStatus.checking 
                  ? 'CHECKING' 
                  : aiStatus.online 
                    ? `AI ONLINE: ${aiStatus.provider.toUpperCase()}`
                    : 'AI OFFLINE'}
              </Badge>
            </div>
          </CardHeader>
        </Card>
        
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 flex-1 min-h-[calc(100vh-14rem)] overflow-hidden">
          {/* Main Chat Terminal */}
          <Card className="lg:col-span-2 flex flex-col overflow-hidden min-h-[calc(100vh-16rem)]">
            <CardHeader className="border-b border-tactical-border">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                  <CardTitle className="text-base">ANVIKSHAKA-X Comms Link</CardTitle>
                </div>
                <div className={`w-2 h-2 rounded-full ${
                  aiStatus.online ? 'bg-status-nominal' : 'bg-status-critical'
                } animate-pulse`} />
              </div>
            </CardHeader>
            
            {/* Messages Area */}
            <CardContent className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  {/* Transmission Header */}
                  <div className="flex items-center gap-2 mb-1">
                    {msg.role === 'user' ? (
                      <User className="w-3 h-3 text-tactical-sonar-teal" strokeWidth={1.75} />
                    ) : (
                      <Cpu className="w-3 h-3 text-status-nominal" strokeWidth={1.75} />
                    )}
                    <span className="text-xs text-text-muted font-mono uppercase tracking-wider">
                      {msg.role === 'user' ? 'COMMANDER' : 'ANVIKSHAKA-X // GEMINI'}
                    </span>
                    <span className="text-xs text-text-muted font-mono">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  
                  {/* Message Block */}
                  <div className={`max-w-[85%] px-4 py-3 rounded border ${
                    msg.role === 'user'
                      ? 'bg-tactical-structure border-tactical-sonar-teal'
                      : 'bg-tactical-surface border-tactical-border'
                  }`}>
                    {msg.role === 'user' ? (
                      <p className="text-sm text-text-primary leading-relaxed whitespace-pre-wrap">
                        {msg.text}
                      </p>
                    ) : (
                      <div className="text-sm text-text-primary leading-relaxed prose prose-invert prose-sm max-w-none">
                        <ReactMarkdown
                          remarkPlugins={[remarkGfm]}
                          components={{
                            p: ({node, ...props}) => <p className="mb-2 last:mb-0" {...props} />,
                            ul: ({node, ...props}) => <ul className="list-disc list-inside mb-2 space-y-1" {...props} />,
                            ol: ({node, ...props}) => <ol className="list-decimal list-inside mb-2 space-y-1" {...props} />,
                            li: ({node, ...props}) => <li className="text-text-primary" {...props} />,
                            strong: ({node, ...props}) => <strong className="font-bold text-text-primary" {...props} />,
                            em: ({node, ...props}) => <em className="italic text-text-primary" {...props} />,
                            code: ({node, inline, ...props}) => 
                              inline 
                                ? <code className="px-1 py-0.5 bg-tactical-structure rounded text-tactical-sonar-teal font-mono text-xs" {...props} />
                                : <code className="block p-2 bg-tactical-structure rounded font-mono text-xs overflow-x-auto" {...props} />,
                            h1: ({node, ...props}) => <h1 className="text-lg font-bold mb-2 text-tactical-sonar-teal" {...props} />,
                            h2: ({node, ...props}) => <h2 className="text-base font-bold mb-2 text-tactical-sonar-teal" {...props} />,
                            h3: ({node, ...props}) => <h3 className="text-sm font-bold mb-1 text-tactical-sonar-teal" {...props} />
                          }}
                        >
                          {msg.text}
                        </ReactMarkdown>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              
              {/* Loading Indicator */}
              {loading && (
                <div className="flex items-start">
                  <div className="flex items-center gap-2 mb-1">
                    <RefreshCw className="w-3 h-3 text-status-nominal animate-spin" strokeWidth={1.75} />
                    <span className="text-xs text-text-muted font-mono uppercase tracking-wider">
                      ANVIKSHAKA-X // PROCESSING
                    </span>
                  </div>
                </div>
              )}
              
              <div ref={messagesEndRef} />
            </CardContent>
            
            {/* Input Area - Sticky Footer */}
            <div className="p-4 border-t border-tactical-border sticky bottom-0 bg-tactical-canvas">
              <div className="flex gap-2">
                <Input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !loading && sendMessage(input)}
                  placeholder="Type command or query..."
                  disabled={loading}
                  className="flex-1 font-mono"
                />
                <Button
                  variant="primary"
                  onClick={() => sendMessage(input)}
                  disabled={loading || !input.trim()}
                >
                  <Send className="w-4 h-4" strokeWidth={1.75} />
                </Button>
              </div>
            </div>
          </Card>
          
          {/* Quick Commands Panel */}
          <Card className="flex flex-col">
            <CardHeader className="border-b border-tactical-border">
              <div className="flex items-center gap-2">
                <Zap className="w-5 h-5 text-tactical-sonar-teal" strokeWidth={1.75} />
                <CardTitle className="text-base">Quick Commands</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="p-4 space-y-2">
              {quickCommands.map(cmd => (
                <button
                  key={cmd.id}
                  onClick={() => sendMessage(cmd.query)}
                  disabled={loading}
                  className="w-full text-left px-3 py-2 bg-tactical-surface border border-tactical-border rounded hover:border-tactical-sonar-teal hover:bg-tactical-structure transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <p className="text-sm text-text-primary font-mono">{cmd.text}</p>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
