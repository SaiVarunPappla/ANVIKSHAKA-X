"""
database.py
-----------
SQLAlchemy engine, session factory, and Base declarative model.
Uses Neon PostgreSQL in production, SQLite for local fallback.
Automatically enables pgvector extension for RAG capabilities.
"""

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker, declarative_base
import os
import logging
import re
from dotenv import load_dotenv

# Load environment variables from .env file
load_dotenv()

logger = logging.getLogger(__name__)


def get_database_url():
    """
    Select and sanitize database URL from environment variables.
    Priority: DATABASE_URL > POSTGRES_URL_NON_POOLING > POSTGRES_URL > sqlite default
    
    Handles Neon-specific connection parameters:
    - Automatically converts postgres:// to postgresql://
    - Strips channel_binding=require if it causes local driver issues
    - Keeps sslmode=require for secure connections
    """
    # Try environment variables in priority order
    for env_var in ["DATABASE_URL", "POSTGRES_URL_NON_POOLING", "POSTGRES_URL"]:
        raw_value = os.getenv(env_var, "").strip()
        
        if not raw_value:
            continue
            
        # Remove surrounding quotes if present
        raw_value = raw_value.strip('"').strip("'")
        
        # Remove accidental "ENV_VAR_NAME=" prefix if present
        if "=" in raw_value and raw_value.split("=")[0].isupper():
            raw_value = raw_value.split("=", 1)[1].strip()
        
        # Check if this looks like a valid database URL
        if raw_value.startswith(("postgres://", "postgresql://", "sqlite://")):
            logger.info(f"[DATABASE] Selected URL from: {env_var}")
            
            # Normalize postgres:// to postgresql:// for SQLAlchemy
            if raw_value.startswith("postgres://"):
                raw_value = raw_value.replace("postgres://", "postgresql://", 1)
                logger.info("[DATABASE] Normalized postgres:// to postgresql://")
            
            # Handle Neon's channel_binding parameter
            # Some local psycopg2 versions don't support channel_binding=require
            # Strip it while keeping sslmode=require for security
            if "channel_binding=require" in raw_value:
                logger.info("[DATABASE] Detected channel_binding=require (Neon parameter)")
                # Try to strip channel_binding for local compatibility
                # but keep sslmode=require
                raw_value_modified = raw_value.replace("&channel_binding=require", "")
                raw_value_modified = raw_value_modified.replace("channel_binding=require&", "")
                raw_value_modified = raw_value_modified.replace("?channel_binding=require", "?")
                
                if raw_value_modified != raw_value:
                    logger.info("[DATABASE] Stripped channel_binding=require for local psycopg2 compatibility")
                    raw_value = raw_value_modified
            
            # Log scheme and masked connection info (hide password)
            scheme = raw_value.split("://")[0]
            has_ssl = "sslmode=require" in raw_value
            
            # Mask credentials for security
            if "@" in raw_value:
                # Extract host part for logging
                host_part = raw_value.split("@")[1].split("/")[0] if "@" in raw_value else "***"
                masked = f"{scheme}://*****:*****@{host_part}/***"
            else:
                masked = raw_value[:30] + "..."
                
            logger.info(f"[DATABASE] Scheme: {scheme}, SSL enabled: {has_ssl}")
            logger.info(f"[DATABASE] Connection: {masked}")
            
            return raw_value
    
    # Fallback to SQLite for local development
    logger.info("[DATABASE] No PostgreSQL URL found, using SQLite default")
    return "sqlite:///./anvikshaka.db"


# Get and normalize database URL
DATABASE_URL = get_database_url()

# Configure engine based on database type
connect_args = {}
if DATABASE_URL.startswith("sqlite"):
    # check_same_thread=False is required for SQLite + FastAPI threading
    connect_args = {"check_same_thread": False}

try:
    engine = create_engine(
        DATABASE_URL,
        connect_args=connect_args,
        echo=False,
        pool_pre_ping=True,  # Verify connections before using them
    )
    logger.info("[DATABASE] Engine created successfully")
except Exception as e:
    logger.error(f"[DATABASE] Failed to create engine: {e}")
    raise

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    """FastAPI dependency that yields a database session and closes it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def enable_pgvector():
    """
    Enable pgvector extension in PostgreSQL database.
    Required for RAG (Retrieval-Augmented Generation) in Step 3.
    Silently skips if using SQLite.
    """
    if not DATABASE_URL.startswith("postgresql"):
        logger.debug("[DATABASE] Skipping pgvector (not using PostgreSQL)")
        return False
    
    try:
        with engine.connect() as conn:
            conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
            conn.commit()
        logger.info("[DATABASE] ✓ pgvector extension enabled")
        return True
    except Exception as e:
        logger.warning(f"[DATABASE] Could not enable pgvector: {e}")
        return False
