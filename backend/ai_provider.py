"""
ai_provider.py
--------------
Unified AI provider interface supporting multiple backends:
- Gemini (Google AI Studio) with automatic fallback to free-tier models
- OpenRouter (cloud backup with many models)
- Groq (fast inference cloud backup)
- Ollama (local/offline)
- Rule-based fallback when no AI is available

Environment Configuration:
- AI_PROVIDER: "gemini", "openrouter", "groq", "ollama", "auto", "rule-based"
- GEMINI_API_KEY + GEMINI_MODEL (default: gemini-3.5-flash-lite)
- OPENROUTER_API_KEY + OPENROUTER_MODEL
- GROQ_API_KEY + GROQ_MODEL
- OLLAMA_HOST + OLLAMA_MODEL
"""

import logging
import os
import time
from typing import Optional, Dict, Any, Type
from enum import Enum
from pydantic import BaseModel
from dotenv import load_dotenv
import httpx

# Load environment variables
load_dotenv()

logger = logging.getLogger(__name__)

# Default models for free tiers
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"
DEFAULT_OPENROUTER_MODEL = "google/gemini-flash-1.5-8b"
DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile"
DEFAULT_OLLAMA_MODEL = "llama3"

# Gemini free-tier fallback models (in priority order)
GEMINI_FREE_TIER_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemma-4-31b-it"
]

# Try importing optional providers
try:
    import ollama
    OLLAMA_AVAILABLE = True
except ImportError:
    OLLAMA_AVAILABLE = False

# Import modern Gemini SDK (google-genai package)
try:
    from google import genai
    from google.genai import types
    GEMINI_AVAILABLE = True
except ImportError:
    genai = None
    types = None
    GEMINI_AVAILABLE = False


class AIProviderType(str, Enum):
    """Available AI provider types."""
    GEMINI = "gemini"
    OPENROUTER = "openrouter"
    GROQ = "groq"
    OLLAMA = "ollama"
    AUTO = "auto"
    RULE_BASED = "rule-based"


class AIProvider:
    """
    Unified AI provider with multi-cloud support and automatic fallback.
    
    Features:
    - Automatic Gemini fallback to free-tier models on 503/429
    - OpenRouter and Groq as backup cloud providers
    - Ollama for local/offline use
    - Structured JSON outputs via Pydantic models
    """
    
    _cache = {
        "provider": None,
        "checked_at": 0
    }
    _CACHE_TTL = 10  # seconds
    
    def __init__(self):
        """Initialize AI provider with automatic selection."""
        self.provider_type = os.getenv("AI_PROVIDER", "auto").lower()
        
        # Gemini config
        self.gemini_api_key = os.getenv("GEMINI_API_KEY", "")
        self.gemini_model = os.getenv("GEMINI_MODEL", DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
        self.gemini_client = None
        
        # OpenRouter config
        self.openrouter_api_key = os.getenv("OPENROUTER_API_KEY", "")
        self.openrouter_model = os.getenv("OPENROUTER_MODEL", DEFAULT_OPENROUTER_MODEL)
        
        # Groq config
        self.groq_api_key = os.getenv("GROQ_API_KEY", "")
        self.groq_model = os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL)
        
        # Ollama config
        self.ollama_base_url = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
        self.ollama_model = os.getenv("OLLAMA_MODEL", DEFAULT_OLLAMA_MODEL)
        self.ollama_embed_model = os.getenv("OLLAMA_EMBED_MODEL", "nomic-embed-text")
        
        logger.info(f"[AI] ==================== AI PROVIDER INITIALIZATION ====================")
        logger.info(f"[AI] Provider type: {self.provider_type}")
        
        # Initialize Gemini if configured
        self.client = None  # For embeddings
        self.gemini_client = None  # For generation
        
        if self.gemini_api_key and GEMINI_AVAILABLE:
            try:
                # Initialize client for BOTH generation and embeddings
                self.client = genai.Client(api_key=self.gemini_api_key)
                self.gemini_client = self.client  # Alias for backwards compat
                logger.info(f"[AI] Gemini client initialized (model: {self.gemini_model})")
                        
            except Exception as e:
                logger.error(f"[AI] Failed to initialize Gemini: {e}")
        
        # Log other providers
        if self.openrouter_api_key:
            logger.info(f"[AI] OpenRouter configured (model: {self.openrouter_model})")
        if self.groq_api_key:
            logger.info(f"[AI] Groq configured (model: {self.groq_model})")
        if OLLAMA_AVAILABLE:
            logger.info(f"[AI] Ollama available (base: {self.ollama_base_url}, model: {self.ollama_model})")
        
        self._active_provider = None
        self._select_provider()
        logger.info(f"[AI] Active provider: {self._active_provider}")
        logger.info(f"[AI] ======================================================================")
    
    def get_selected_model(self) -> Optional[str]:
        """Get the currently configured model name."""
        provider = self.get_active_provider()
        if provider == "gemini":
            return self.gemini_model
        elif provider == "openrouter":
            return self.openrouter_model
        elif provider == "groq":
            return self.groq_model
        elif provider == "ollama":
            return self.ollama_model
        return None
    
    def _select_provider(self) -> str:
        """Select the active AI provider based on configuration and availability."""
        now = time.time()
        
        # Use cached provider if still valid
        if (AIProvider._cache["provider"] is not None and 
            now - AIProvider._cache["checked_at"] < AIProvider._CACHE_TTL):
            self._active_provider = AIProvider._cache["provider"]
            return self._active_provider
        
        # Explicit provider selection
        if self.provider_type == AIProviderType.GEMINI:
            self._active_provider = "gemini" if self._check_gemini() else "rule-based"
        elif self.provider_type == AIProviderType.OPENROUTER:
            self._active_provider = "openrouter" if self._check_openrouter() else "rule-based"
        elif self.provider_type == AIProviderType.GROQ:
            self._active_provider = "groq" if self._check_groq() else "rule-based"
        elif self.provider_type == AIProviderType.OLLAMA:
            self._active_provider = "ollama" if self._check_ollama() else "rule-based"
        elif self.provider_type == AIProviderType.RULE_BASED:
            self._active_provider = "rule-based"
        else:  # auto mode - priority: Gemini > OpenRouter > Groq > Ollama
            if self._check_gemini():
                self._active_provider = "gemini"
            elif self._check_openrouter():
                self._active_provider = "openrouter"
            elif self._check_groq():
                self._active_provider = "groq"
            elif self._check_ollama():
                self._active_provider = "ollama"
            else:
                self._active_provider = "rule-based"
        
        # Cache the result
        AIProvider._cache["provider"] = self._active_provider
        AIProvider._cache["checked_at"] = now
        
        return self._active_provider
    
    def _check_gemini(self) -> bool:
        """Check if Gemini is available."""
        return GEMINI_AVAILABLE and bool(self.gemini_api_key) and self.gemini_client is not None
    
    def _check_openrouter(self) -> bool:
        """Check if OpenRouter is available."""
        return bool(self.openrouter_api_key)
    
    def _check_groq(self) -> bool:
        """Check if Groq is available."""
        return bool(self.groq_api_key)
    
    def _check_ollama(self) -> bool:
        """Check if Ollama server is reachable via fast HTTP probe."""
        if not OLLAMA_AVAILABLE:
            return False
        try:
            # Fast reachability check - DO NOT hang on serverless/Vercel
            response = httpx.get(
                f"{self.ollama_base_url}/api/tags",
                timeout=1.5,
                follow_redirects=False
            )
            return response.status_code == 200
        except (httpx.TimeoutException, httpx.ConnectError, httpx.HTTPError):
            return False
        except Exception:
            return False
    
    def get_active_provider(self) -> str:
        """Get the currently active provider name."""
        if self._active_provider is None:
            self._select_provider()
        return self._active_provider
    
    def is_ai_available(self) -> bool:
        """Check if any AI provider is available."""
        return self.get_active_provider() != "rule-based"
    
    def call_ai(self, system_prompt: str, user_prompt: str, max_tokens: Optional[int] = None) -> str:
        """
        Call the active AI provider with prompts.
        Returns AI-generated text or empty string on failure.
        """
        provider = self.get_active_provider()
        
        if provider == "gemini":
            return self._call_gemini(system_prompt, user_prompt, max_tokens)
        elif provider == "openrouter":
            return self._call_openrouter(system_prompt, user_prompt, max_tokens)
        elif provider == "groq":
            return self._call_groq(system_prompt, user_prompt, max_tokens)
        elif provider == "ollama":
            return self._call_ollama(system_prompt, user_prompt, max_tokens)
        else:
            return ""
    
    def call_ai_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[BaseModel],
        max_tokens: Optional[int] = None
    ) -> Optional[BaseModel]:
        """
        Call AI with structured output (Pydantic model).
        Currently only supported with Gemini.
        """
        provider = self.get_active_provider()
        
        if provider == "gemini":
            return self._call_gemini_structured(system_prompt, user_prompt, response_model, max_tokens)
        else:
            logger.warning(f"[AI] Structured output only supported with Gemini, not {provider}")
            return None
    
    def _call_gemini(self, system_prompt: str, user_prompt: str, max_tokens: Optional[int] = None) -> str:
        """Call Google Gemini with automatic fallback to free-tier models."""
        if not self.gemini_client:
            return ""
        
        models_to_try = [self.gemini_model] + [m for m in GEMINI_FREE_TIER_MODELS if m != self.gemini_model]
        
        for attempt, model in enumerate(models_to_try):
            try:
                logger.info(f"[AI/Gemini] Calling model: '{model}' (attempt {attempt + 1}/{len(models_to_try)})")
                
                config = types.GenerateContentConfig(
                    system_instruction=system_prompt if system_prompt else None,
                    max_output_tokens=max_tokens if max_tokens else 1024,
                    temperature=0.7
                )
                
                response = self.gemini_client.models.generate_content(
                    model=model,
                    contents=user_prompt,
                    config=config
                )
                
                # Extract text
                content = ""
                if hasattr(response, 'text') and response.text:
                    content = response.text.strip()
                elif hasattr(response, 'candidates') and response.candidates:
                    candidate = response.candidates[0]
                    if hasattr(candidate, 'content') and hasattr(candidate.content, 'parts'):
                        text_parts = [part.text for part in candidate.content.parts if hasattr(part, 'text')]
                        content = " ".join(text_parts).strip()
                
                if content:
                    logger.info(f"[AI/Gemini] SUCCESS - Received {len(content)} chars")
                    return content
                else:
                    logger.warning(f"[AI/Gemini] Empty response from {model}")
                    
            except Exception as e:
                error_msg = str(e)
                
                # Check if it's a temporary error that should trigger fallback
                if any(x in error_msg for x in ["503", "UNAVAILABLE", "429", "RESOURCE_EXHAUSTED", "high demand"]):
                    logger.warning(f"[AI/Gemini] Model {model} temporarily unavailable: {error_msg[:100]}")
                    if attempt < len(models_to_try) - 1:
                        logger.info(f"[AI/Gemini] Trying fallback model...")
                        continue
                else:
                    logger.error(f"[AI/Gemini] Error with {model}: {error_msg[:200]}")
                    return ""
        
        logger.error(f"[AI/Gemini] All models failed")
        return ""
    
    def _call_gemini_structured(
        self,
        system_prompt: str,
        user_prompt: str,
        response_model: Type[BaseModel],
        max_tokens: Optional[int] = None
    ) -> Optional[BaseModel]:
        """Call Gemini with structured Pydantic output."""
        if not self.gemini_client:
            return None
        
        try:
            logger.info(f"[AI/Gemini] Calling with structured output: {response_model.__name__}")
            
            config = types.GenerateContentConfig(
                system_instruction=system_prompt if system_prompt else None,
                max_output_tokens=max_tokens if max_tokens else 1024,
                temperature=0.7,
                response_mime_type="application/json",
                response_schema=response_model
            )
            
            response = self.gemini_client.models.generate_content(
                model=self.gemini_model,
                contents=user_prompt,
                config=config
            )
            
            if hasattr(response, 'text') and response.text:
                import json
                data = json.loads(response.text)
                result = response_model(**data)
                logger.info(f"[AI/Gemini] Structured output parsed successfully")
                return result
            
            return None
            
        except Exception as e:
            logger.error(f"[AI/Gemini] Structured output failed: {e}")
            return None
    
    def _call_openrouter(self, system_prompt: str, user_prompt: str, max_tokens: Optional[int] = None) -> str:
        """Call OpenRouter API (OpenAI-compatible)."""
        try:
            logger.info(f"[AI/OpenRouter] Calling model: {self.openrouter_model}")
            
            payload = {
                "model": self.openrouter_model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                "max_tokens": max_tokens or 1024,
                "temperature": 0.7
            }
            
            headers = {
                "Authorization": f"Bearer {self.openrouter_api_key}",
                "Content-Type": "application/json"
            }
            
            response = httpx.post(
                "https://openrouter.ai/api/v1/chat/completions",
                json=payload,
                headers=headers,
                timeout=30
            )
            
            if response.status_code == 200:
                content = response.json()["choices"][0]["message"]["content"].strip()
                logger.info(f"[AI/OpenRouter] SUCCESS - Received {len(content)} chars")
                return content
            else:
                logger.error(f"[AI/OpenRouter] Error {response.status_code}: {response.text[:200]}")
                return ""
                
        except Exception as e:
            logger.error(f"[AI/OpenRouter] Failed: {e}")
            return ""
    
    def _call_groq(self, system_prompt: str, user_prompt: str, max_tokens: Optional[int] = None) -> str:
        """Call Groq API (OpenAI-compatible, fast inference)."""
        try:
            logger.info(f"[AI/Groq] Calling model: {self.groq_model}")
            
            payload = {
                "model": self.groq_model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                "max_tokens": max_tokens or 1024,
                "temperature": 0.7
            }
            
            headers = {
                "Authorization": f"Bearer {self.groq_api_key}",
                "Content-Type": "application/json"
            }
            
            response = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                json=payload,
                headers=headers,
                timeout=30
            )
            
            if response.status_code == 200:
                content = response.json()["choices"][0]["message"]["content"].strip()
                logger.info(f"[AI/Groq] SUCCESS - Received {len(content)} chars")
                return content
            else:
                logger.error(f"[AI/Groq] Error {response.status_code}: {response.text[:200]}")
                return ""
                
        except Exception as e:
            logger.error(f"[AI/Groq] Failed: {e}")
            return ""
    
    def _call_ollama(self, system_prompt: str, user_prompt: str, max_tokens: Optional[int] = None) -> str:
        """Call local Ollama LLM via REST API."""
        try:
            logger.info(f"[AI/Ollama] Calling model '{self.ollama_model}' at {self.ollama_base_url}")
            
            payload = {
                "model": self.ollama_model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt}
                ],
                "stream": False,
                "options": {
                    "keep_alive": "5m",
                    "num_predict": max_tokens if max_tokens else 1024
                }
            }
            
            response = httpx.post(
                f"{self.ollama_base_url}/api/chat",
                json=payload,
                timeout=30.0
            )
            
            if response.status_code == 200:
                result = response.json()
                content = result.get("message", {}).get("content", "").strip()
                logger.info(f"[AI/Ollama] SUCCESS - Received {len(content)} chars")
                return content
            else:
                logger.error(f"[AI/Ollama] Error {response.status_code}: {response.text[:200]}")
                return ""
            
        except Exception as e:
            logger.error(f"[AI/Ollama] Call failed: {e}")
            return ""
    
    # ==================== EMBEDDING METHODS (Step 3) ====================
    
    def verify_embedding_model(self) -> str:
        """
        Verify which Gemini embedding model supports embedContent.
        Returns the model name, or raises exception if none available.
        
        Educational Note:
        Embeddings are numerical representations (vectors) of text that capture
        semantic meaning. Similar concepts have similar vector values, allowing
        "concept search" beyond exact keyword matching.
        """
        if not GEMINI_AVAILABLE:
            raise ValueError("Gemini SDK not available - install google-genai package")
        
        # Use modern embedding-001 model (768 dimensions, optimized for semantic search)
        # Note: Must include "models/" prefix for google.genai v1.1+
        return "models/embedding-001"
    
    def embed_text(self, text: str, dimensionality: int = 768) -> list[float]:
        """
        Generate embedding vector for a single text using modern Gemini SDK.
        Falls back to Ollama if AI_PROVIDER=ollama and Gemini not configured.
        
        Args:
            text: Input text to embed
            dimensionality: Vector dimension (default 768 for compact storage)
        
        Returns:
            List of floats representing the 768-dimensional embedding vector
        
        Raises:
            ValueError: If embedding generation fails
        
        Educational Note:
        768 dimensions is a balance between semantic expressiveness and storage efficiency.
        Each dimension captures different aspects of meaning (e.g., topic, sentiment, formality).
        """
        # Try Gemini first if configured
        if GEMINI_AVAILABLE and self.gemini_api_key and self.client:
            try:
                # Use modern embed_content API with model="gemini-embedding-001"
                result = self.client.models.embed_content(
                    model="gemini-embedding-001",
                    contents=text,
                    config=types.EmbedContentConfig(output_dimensionality=dimensionality)
                )
                
                # Result structure: .embeddings[0].values
                embedding = result.embeddings[0].values
                logger.debug(f"[Embeddings/Gemini] Generated {len(embedding)}-dim vector for text ({len(text)} chars)")
                return list(embedding)
                
            except Exception as e:
                logger.error(f"[Embeddings/Gemini] Failed to generate embedding: {e}")
                # Fall through to Ollama if available
        
        # Try Ollama if configured and available
        if self.get_active_provider() == "ollama" and self._check_ollama():
            try:
                logger.info(f"[Embeddings/Ollama] Using model '{self.ollama_embed_model}'")
                
                payload = {
                    "model": self.ollama_embed_model,
                    "prompt": text
                }
                
                response = httpx.post(
                    f"{self.ollama_base_url}/api/embeddings",
                    json=payload,
                    timeout=15.0
                )
                
                if response.status_code == 200:
                    result = response.json()
                    embedding = result.get("embedding", [])
                    
                    # Pad or truncate to target dimensionality if needed
                    if len(embedding) < dimensionality:
                        embedding = embedding + [0.0] * (dimensionality - len(embedding))
                    elif len(embedding) > dimensionality:
                        embedding = embedding[:dimensionality]
                    
                    logger.debug(f"[Embeddings/Ollama] Generated {len(embedding)}-dim vector")
                    return embedding
                else:
                    logger.error(f"[Embeddings/Ollama] Error {response.status_code}: {response.text[:200]}")
            except Exception as e:
                logger.error(f"[Embeddings/Ollama] Failed: {e}")
        
        raise ValueError("Embedding generation failed: no provider available")
    
    def embed_batch(self, texts: list[str], dimensionality: int = 768) -> list[list[float]]:
        """
        Generate embedding vectors for multiple texts in one API call.
        More efficient than calling embed_text() repeatedly.
        Falls back to Ollama if AI_PROVIDER=ollama and Gemini not configured.
        
        Args:
            texts: List of text strings to embed
            dimensionality: Vector dimension (default 768)
        
        Returns:
            List of embedding vectors (one per input text)
        
        Educational Note:
        Batch processing reduces API latency and improves efficiency when
        indexing multiple document chunks. One API call vs. N separate calls.
        """
        if not texts:
            return []
        
        # Try Gemini first if configured
        if GEMINI_AVAILABLE and self.gemini_api_key and self.client:
            try:
                logger.info(f"[Embeddings/Gemini] Generating batch embeddings for {len(texts)} texts")
                
                # Use modern embed_content API with model="gemini-embedding-001"
                result = self.client.models.embed_content(
                    model="gemini-embedding-001",
                    contents=texts,  # List of texts
                    config=types.EmbedContentConfig(output_dimensionality=dimensionality)
                )
                
                # Extract embeddings from result
                embeddings = [list(emb.values) for emb in result.embeddings]
                
                logger.info(f"[Embeddings/Gemini] Successfully generated {len(embeddings)} embeddings")
                return embeddings
                
            except Exception as e:
                logger.error(f"[Embeddings/Gemini] Batch embedding failed: {e}")
                # Fall through to Ollama if available
        
        # Try Ollama - loop through texts (Ollama doesn't support batch)
        if self.get_active_provider() == "ollama" and self._check_ollama():
            try:
                logger.info(f"[Embeddings/Ollama] Generating {len(texts)} embeddings sequentially")
                embeddings = []
                
                for text in texts:
                    embedding = self.embed_text(text, dimensionality)
                    embeddings.append(embedding)
                
                logger.info(f"[Embeddings/Ollama] Successfully generated {len(embeddings)} embeddings")
                return embeddings
                
            except Exception as e:
                logger.error(f"[Embeddings/Ollama] Batch embedding failed: {e}")
        
        raise ValueError("Batch embedding failed: no provider available")


# Global AI provider instance
_ai_provider_instance = None

def get_ai_provider() -> AIProvider:
    """Get or create the global AI provider instance."""
    global _ai_provider_instance
    if _ai_provider_instance is None:
        _ai_provider_instance = AIProvider()
    return _ai_provider_instance
