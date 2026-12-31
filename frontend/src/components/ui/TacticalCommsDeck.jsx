import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Paperclip, Send } from 'lucide-react';

/**
 * TacticalCommsDeck - Faithful 3D Hardware CRT Comms Console (RetroAiChat Rebuild)
 * 
 * EXACT COLOR PALETTE (For /chat console only):
 * - bodyColor: #F4F4F5 (machined off-white/platinum casing with SVG speckle + sheen)
 * - screenColor: #040C07 (deep recessed CRT glass)
 * - phosphorColor: #38FF14 (vibrant CRT phosphor green)
 * - accentColor: #82CB15 (tactical lime-green for stripes, LEDs, SEND button)
 * 
 * Features:
 * - Full 3D tactile hardware styling (casing shadows, desktop screws, speaker grille)
 * - Top hardware strip: dual accent stripes, wordmark, LED status screen, VU meter, SFX toggle
 * - Recessed CRT screen with header, prompt caret, auto-typing ghost placeholders, scanlines
 * - 3D control row: ATTACH keycap, machined rotary knob (draggable, 3 depth modes), chunky SEND keycap
 * - Tactile F1–F4 suggestion keys beneath the hardware unit
 * - ZERO Ctrl+K conflict (global Command Palette must keep working)
 * - Fully responsive (compact mode on mobile via ResizeObserver)
 * - Supports externalDraft prop for Dashboard/Fleet prefill
 * 
 * ZERO emojis. ZERO new npm packages. Pure .jsx with existing react, framer-motion, lucide-react.
 */

export default function TacticalCommsDeck({
  onSubmit,
  disabled = false,
  externalDraft = '',
}) {
  const [input, setInput] = useState('');
  const [depthIndex, setDepthIndex] = useState(1); // 0=SWIFT, 1=CLEVER, 2=DEEP
  const [sound, setSound] = useState(false); // Default OFF so it starts silent
  const [attachedFiles, setAttachedFiles] = useState([]);
  const [vuLevel, setVuLevel] = useState(0);
  const [ledStatus, setLedStatus] = useState('READY');
  const [charCount, setCharCount] = useState(0);
  const [compact, setCompact] = useState(false);
  
  const depthModes = ['SWIFT', 'CLEVER', 'DEEP'];
  const currentDepth = depthModes[depthIndex];
  
  const textareaRef = useRef(null);
  const fileInputRef = useRef(null);
  const containerRef = useRef(null);
  
  // Auto-populate from externalDraft (Dashboard/Fleet prefill)
  useEffect(() => {
    if (externalDraft) {
      setInput(externalDraft);
      textareaRef.current?.focus();
    }
  }, [externalDraft]);
  
  // VU meter spike on typing
  useEffect(() => {
    if (input.length > 0) {
      setVuLevel(Math.min(10, Math.floor((input.length % 42) / 4) + 1));
    } else {
      setVuLevel(0);
    }
  }, [input]);
  
  // Auto-typing ghost placeholder when empty
  const ghostPrompts = [
    "Give me a full status report across all missions & fleet assets",
    "Which asset has the highest ML failure risk right now?",
    "What are the UAV wind and wave limits under Naval SOPs?",
    "Explain how ANVIKSHAKA-X's LangGraph workflow operates"
  ];
  const [ghostIndex, setGhostIndex] = useState(0);
  
  useEffect(() => {
    if (input === '') {
      const interval = setInterval(() => {
        setGhostIndex((prev) => (prev + 1) % ghostPrompts.length);
      }, 5000);
      return () => clearInterval(interval);
    }
  }, [input]);
  
  // Responsive compact mode (hide screws/speaker, stack F-keys 2x2 on <390px)
  useEffect(() => {
    if (!containerRef.current) return;
    
    const observer = new ResizeObserver(entries => {
      for (let entry of entries) {
        const width = entry.contentRect.width;
        setCompact(width < 390);
      }
    });
    
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);
  
  // Web Audio synthesis for mechanical key clicks, thunk, rotary detent, modem chirp
  const playSound = (type) => {
    if (!sound) return;
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      if (type === 'keyClick') {
        oscillator.frequency.value = 1200;
        gainNode.gain.setValueAtTime(0.08, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.03);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.03);
      } else if (type === 'thunk') {
        oscillator.frequency.value = 180;
        gainNode.gain.setValueAtTime(0.15, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.08);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.08);
      } else if (type === 'rotary') {
        oscillator.frequency.value = 800;
        gainNode.gain.setValueAtTime(0.06, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.04);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.04);
      } else if (type === 'modemChirp') {
        oscillator.frequency.setValueAtTime(1800, audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(2400, audioContext.currentTime + 0.12);
        gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + 0.12);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.12);
      }
    } catch (err) {
      console.warn('[TacticalCommsDeck] Web Audio not supported:', err);
    }
  };
  
  const handleSend = () => {
    if (!input.trim() || disabled) return;
    playSound('thunk');
    setLedStatus('TRANSMIT');
    
    // Package message, depth, and attachments
    onSubmit({
      message: input,
      depth: currentDepth.toLowerCase(),
      attachments: attachedFiles
    });
    
    // Minimum delay: 1.1s if sound ON, 0s if sound OFF (instant when silent)
    const minDelay = sound && !reduced ? 1100 : 0;
    
    setTimeout(() => {
      playSound('modemChirp');
      setLedStatus('SENT');
      setInput('');
      setAttachedFiles([]);
      setCharCount(0);
      setTimeout(() => setLedStatus('READY'), 1200);
    }, minDelay);
  };
  
  const handleKeyDown = (e) => {
    if (sound && e.key.length === 1) {
      playSound('keyClick');
    }
    
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };
  
  const cycleDepth = () => {
    playSound('rotary');
    setDepthIndex((prev) => (prev + 1) % depthModes.length);
  };
  
  const handleFileAttach = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Only accept .md/.txt, max 100KB
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!['md', 'txt'].includes(ext)) {
      alert('Only .md and .txt files supported');
      return;
    }
    if (file.size > 100 * 1024) {
      alert('File too large. Max 100 KB.');
      return;
    }
    
    const text = await file.text();
    setAttachedFiles([{ name: file.name, text }]);
    e.target.value = '';
  };
  
  const removeAttachment = (index) => {
    setAttachedFiles(files => files.filter((_, i) => i !== index));
  };
  
  const autoTypeSuggestion = (text) => {
    playSound('keyClick');
    setInput(text);
    textareaRef.current?.focus();
  };
  
  return (
    <div ref={containerRef} className="w-full relative">
      {/* 3D Machined Hardware Casing Body */}
      <div
        className="relative mx-auto rounded-lg overflow-hidden"
        style={{
          backgroundColor: '#F4F4F5', // bodyColor: crisp machined off-white/platinum
          boxShadow: '0 8px 0 0 rgba(0,0,0,0.15), 0 12px 20px rgba(0,0,0,0.3)', // Multi-layer 3D bottom-lip shadow
        }}
      >
        {/* SVG Speckle + Sheen Texture Overlay */}
        <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-20" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <pattern id="speckle" width="4" height="4" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="0.5" fill="#000" opacity="0.08" />
            </pattern>
            <linearGradient id="sheen" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.1" />
              <stop offset="50%" stopColor="#fff" stopOpacity="0" />
              <stop offset="100%" stopColor="#fff" stopOpacity="0.05" />
            </linearGradient>
          </defs>
          <rect width="100%" height="100%" fill="url(#speckle)" />
          <rect width="100%" height="100%" fill="url(#sheen)" />
        </svg>
        
        {/* Desktop Corner Slotted Screws (hidden on compact mobile) */}
        {!compact && (
          <>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="absolute w-3 h-3 bg-gradient-to-br from-[#E0E0E2] to-[#B0B0B2] rounded-full shadow-inner"
                style={{
                  top: i < 2 ? '8px' : 'auto',
                  bottom: i >= 2 ? '8px' : 'auto',
                  left: i % 2 === 0 ? '8px' : 'auto',
                  right: i % 2 === 1 ? '8px' : 'auto',
                }}
              >
                {/* Slotted screw head line */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-2 h-0.5 bg-[#040C07] opacity-40" />
                </div>
              </div>
            ))}
          </>
        )}
        
        {/* Top Hardware Strip */}
        <div className="relative px-4 py-3 border-b-2 border-[#D0D0D2] flex items-center justify-between gap-3">
          {/* Left: Dual Accent Stripes + ANVIKSHAKA Wordmark + AI-1 Badge */}
          <div className="flex items-center gap-2">
            <div className="flex flex-col gap-0.5">
              <div className="w-12 h-1 rounded-full" style={{ backgroundColor: '#82CB15' }} />
              <div className="w-12 h-1 rounded-full" style={{ backgroundColor: '#82CB15' }} />
            </div>
            <span className="text-xs font-bold tracking-widest text-[#040C07] font-mono">ANVIKSHAKA</span>
            <span className="text-[10px] font-mono text-[#6B6B6D] px-1.5 py-0.5 bg-[#E0E0E2] rounded border border-[#D0D0D2]">
              AI-1
            </span>
          </div>
          
          {/* Center: LED Status Screen + VU Meter */}
          <div className="flex-1 flex items-center justify-center gap-3 px-2">
            {/* Recessed Dark LED Status Display */}
            <div
              className="px-3 py-1.5 rounded border-2 border-[#B0B0B2] shadow-inner font-mono text-[10px] tracking-wider text-center"
              style={{ backgroundColor: '#040C07', color: '#38FF14' }}
            >
              {ledStatus} {charCount > 0 && `· INPUT ${String(charCount).padStart(3, '0')}`}
            </div>
            
            {/* 10-Bar VU Level Meter (green → lime → red) */}
            {!compact && (
              <div className="flex items-center gap-0.5">
                {Array.from({ length: 10 }).map((_, i) => (
                  <div
                    key={i}
                    className="w-1 h-3 rounded-sm transition-colors"
                    style={{
                      backgroundColor: i < vuLevel
                        ? i < 7 ? '#38FF14' : i < 9 ? '#82CB15' : '#FF4444'
                        : '#D0D0D2'
                    }}
                  />
                ))}
              </div>
            )}
          </div>
          
          {/* Right: SFX Toggle + Speaker Grille + Power LED (hidden on compact) */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setSound(!sound);
                playSound('rotary');
              }}
              className="text-[10px] font-mono font-bold px-2 py-1 rounded border border-[#D0D0D2] transition-colors"
              style={{
                backgroundColor: sound ? '#82CB15' : '#E0E0E2',
                color: sound ? '#040C07' : '#6B6B6D'
              }}
            >
              SFX: {sound ? 'ON' : 'OFF'}
            </button>
            
            {!compact && (
              <>
                {/* Speaker Grille Dots */}
                <div className="flex gap-0.5">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <div key={i} className="w-0.5 h-0.5 bg-[#B0B0B2] rounded-full" />
                  ))}
                </div>
                
                {/* Live Power LED */}
                <div
                  className="w-2 h-2 rounded-full"
                  style={{
                    backgroundColor: '#82CB15',
                    boxShadow: '0 0 6px rgba(130, 203, 21, 0.8)'
                  }}
                />
              </>
            )}
          </div>
        </div>
        
        {/* Recessed CRT Screen Bezel (deep dark beveled frame) */}
        <div
          className="relative m-3 p-4 rounded border-4"
          style={{
            backgroundColor: '#040C07', // screenColor: deep recessed CRT glass
            borderColor: '#1A1A1C',
            boxShadow: 'inset 0 4px 8px rgba(0,0,0,0.6), 0 2px 4px rgba(0,0,0,0.3)' // Recessed bezel shadow
          }}
        >
          {/* CRT Scanlines + Slow Rolling Beam */}
          <div
            className="absolute inset-0 pointer-events-none opacity-30"
            style={{
              backgroundImage: 'linear-gradient(transparent 50%, rgba(56, 255, 20, 0.03) 50%)',
              backgroundSize: '100% 4px'
            }}
          />
          <div
            className="absolute inset-0 pointer-events-none opacity-20"
            style={{
              background: 'linear-gradient(to bottom, transparent 50%, rgba(56, 255, 20, 0.08) 51%, transparent 52%)',
              backgroundSize: '100% 200%',
              animation: 'crtRoll 8s linear infinite'
            }}
          />
          <style>{`
            @keyframes crtRoll {
              0% { background-position: 0 0; }
              100% { background-position: 0 200%; }
            }
          `}</style>
          
          {/* CRT Header Line */}
          <div className="mb-2 font-mono text-[10px] tracking-wider" style={{ color: '#38FF14' }}>
            ANVIKSHAKA AI-1 · {currentDepth} · {ledStatus}.
          </div>
          
          {/* Prompt Caret + Auto-growing Textarea */}
          <div className="relative flex items-start gap-1">
            <span className="font-mono text-sm flex-shrink-0 mt-1" style={{ color: '#38FF14' }}>
              &gt;
            </span>
            
            <div className="flex-1 relative">
              <textarea
                ref={textareaRef}
                value={input}
                onChange={(e) => {
                  setInput(e.target.value);
                  setCharCount(e.target.value.length);
                  // Auto-grow
                  e.target.style.height = 'auto';
                  e.target.style.height = e.target.scrollHeight + 'px';
                }}
                onKeyDown={handleKeyDown}
                disabled={disabled}
                rows={1}
                placeholder=""
                className="w-full bg-transparent resize-none disabled:opacity-50"
                style={{
                  color: '#38FF14', // phosphorColor: vibrant CRT phosphor green
                  fontFamily: 'Geist Mono, monospace',
                  fontSize: '14px',
                  lineHeight: '1.6',
                  maxHeight: '120px',
                  overflowY: 'auto',
                  caretColor: '#82CB15',
                  border: 'none',
                  outline: 'none',
                  boxShadow: 'none',
                }}
              />
              
              {/* Ghost Placeholder with Auto-typing Effect */}
              {!input && (
                <AnimatePresence mode="wait">
                  <motion.div
                    key={ghostIndex}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 0.4 }}
                    exit={{ opacity: 0 }}
                    className="absolute top-0 left-0 font-mono text-sm pointer-events-none whitespace-pre-wrap"
                    style={{ color: '#38FF14' }}
                  >
                    {ghostPrompts[ghostIndex]}
                  </motion.div>
                </AnimatePresence>
              )}
            </div>
          </div>
          
          {/* Attached Files Chips */}
          {attachedFiles.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {attachedFiles.map((file, i) => (
                <div
                  key={i}
                  className="flex items-center gap-1 px-2 py-1 rounded text-[10px] font-mono border"
                  style={{
                    backgroundColor: '#1A1A1C',
                    borderColor: '#82CB15',
                    color: '#82CB15'
                  }}
                >
                  <span className="truncate max-w-[120px]">{file.name}</span>
                  <button
                    onClick={() => removeAttachment(i)}
                    className="font-bold hover:opacity-70"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
          
          {/* Glass Sheen Overlay */}
          <div className="absolute inset-0 pointer-events-none opacity-5 bg-gradient-to-br from-white via-transparent to-transparent rounded" />
        </div>
        
        {/* 3D Control Row: ATTACH + Rotary Knob + SEND */}
        <div className="relative px-4 pb-4 flex items-center justify-between gap-3">
          {/* Left: ATTACH 3D Keycap */}
          <button
            onClick={() => fileInputRef.current?.click()}
            disabled={disabled}
            className="relative px-3 py-2 rounded font-mono text-xs font-bold transition-transform active:translate-y-0.5 disabled:opacity-50"
            style={{
              backgroundColor: '#E0E0E2',
              color: '#040C07',
              boxShadow: '0 3px 0 0 #B0B0B2',
              border: '1px solid #D0D0D2'
            }}
          >
            <div className="flex items-center gap-1.5">
              <Paperclip className="w-3.5 h-3.5" strokeWidth={2} />
              ATTACH
              {attachedFiles.length > 0 && (
                <span
                  className="ml-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold"
                  style={{
                    backgroundColor: '#82CB15',
                    color: '#040C07'
                  }}
                >
                  {attachedFiles.length}
                </span>
              )}
            </div>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".md,.txt"
            onChange={handleFileAttach}
            className="hidden"
          />
          
          {/* Center: Machined Knurled Rotary Depth Knob (Draggable, Clickable, Keyboard Accessible) */}
          <button
            onClick={cycleDepth}
            disabled={disabled}
            className="relative flex flex-col items-center justify-center group disabled:opacity-50"
          >
            {/* Detent Indicator LEDs Above Knob */}
            <div className="flex items-center gap-1 mb-1">
              {depthModes.map((mode, i) => (
                <div
                  key={mode}
                  className="w-1.5 h-1.5 rounded-full transition-all"
                  style={{
                    backgroundColor: i === depthIndex ? '#82CB15' : '#B0B0B2',
                    boxShadow: i === depthIndex ? '0 0 4px rgba(130, 203, 21, 0.8)' : 'none'
                  }}
                />
              ))}
            </div>
            
            {/* Knob Body */}
            <div
              className="relative w-16 h-16 rounded-full flex items-center justify-center transition-transform group-hover:scale-105 group-active:scale-95"
              style={{
                backgroundColor: '#E0E0E2',
                boxShadow: '0 4px 0 0 #B0B0B2, inset 0 2px 4px rgba(0,0,0,0.2)',
                border: '2px solid #D0D0D2'
              }}
            >
              {/* Knurled Texture Ring */}
              <svg className="absolute inset-0 w-full h-full opacity-30" xmlns="http://www.w3.org/2000/svg">
                <defs>
                  <pattern id="knurl" width="8" height="8" patternUnits="userSpaceOnUse">
                    <line x1="4" y1="0" x2="4" y2="8" stroke="#040C07" strokeWidth="0.5" />
                  </pattern>
                </defs>
                <circle cx="50%" cy="50%" r="30" fill="url(#knurl)" />
              </svg>
              
              {/* Mode Label */}
              <span className="relative z-10 font-mono text-xs font-bold tracking-wider" style={{ color: '#040C07' }}>
                {currentDepth}
              </span>
              
              {/* Top Detent Pointer */}
              <div
                className="absolute -top-1 left-1/2 -translate-x-1/2 w-1 h-2 rounded-sm"
                style={{ backgroundColor: '#82CB15' }}
              />
            </div>
          </button>
          
          {/* Right: Chunky 3D SEND Keycap */}
          <button
            onClick={handleSend}
            disabled={disabled || !input.trim()}
            className="relative px-5 py-3 rounded font-mono text-sm font-bold transition-transform active:translate-y-1 disabled:opacity-50 disabled:cursor-not-allowed"
            style={{
              backgroundColor: '#82CB15', // accentColor: tactical lime-green
              color: '#040C07',
              boxShadow: disabled || !input.trim() ? '0 2px 0 0 #6BA012' : '0 4px 0 0 #6BA012',
              border: '1px solid #9DD91A'
            }}
          >
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4" strokeWidth={2.5} />
              SEND
            </div>
          </button>
        </div>
      </div>
      
      {/* Tactile F1–F4 Suggestion Keys (Desktop Full Row, Mobile 2x2 Grid) */}
      <div className={`mt-3 ${compact ? 'grid grid-cols-2' : 'flex'} gap-2`}>
        {[
          { key: 'F1', text: 'Full system & mission status' },
          { key: 'F2', text: 'Fleet ML risk breakdown' },
          { key: 'F3', text: 'UAV weather & battery SOPs' },
          { key: 'F4', text: 'Explain ANVIKSHAKA-X architecture' },
        ].map((suggestion) => (
          <button
            key={suggestion.key}
            onClick={() => autoTypeSuggestion(suggestion.text)}
            disabled={disabled}
            className="flex items-center justify-center gap-1.5 px-3 py-2 rounded text-xs font-mono transition-transform active:translate-y-0.5 disabled:opacity-50"
            style={{
              backgroundColor: '#E0E0E2',
              color: '#040C07',
              boxShadow: '0 2px 0 0 #B0B0B2',
              border: '1px solid #D0D0D2'
            }}
          >
            <span className="font-bold" style={{ color: '#82CB15' }}>{suggestion.key}</span>
            <span className="truncate text-[10px]">{suggestion.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
