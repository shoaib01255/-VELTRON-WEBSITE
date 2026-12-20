-- VELTRON Public Member System
-- Migration: 0006
-- Database: veltron-db

-- 1. Registered users
CREATE TABLE IF NOT EXISTS public_users (
    id TEXT PRIMARY KEY,

    full_name TEXT NOT NULL,

    username TEXT NOT NULL COLLATE NOCASE UNIQUE,

    email TEXT NOT NULL COLLATE NOCASE UNIQUE,

    password_hash TEXT NOT NULL,

    terms_accepted_at TEXT NOT NULL,

    created_at TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'disabled'))
);

-- 2. Login sessions
CREATE TABLE IF NOT EXISTS public_sessions (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    token_hash TEXT NOT NULL UNIQUE,

    created_at TEXT NOT NULL,

    expires_at TEXT NOT NULL,

    revoked_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES public_users(id)
        ON DELETE CASCADE
);

-- 3. Registration and login activity
CREATE TABLE IF NOT EXISTS public_user_activity (
    id TEXT PRIMARY KEY,

    user_id TEXT NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN ('registration', 'login')),

    created_at TEXT NOT NULL,

    FOREIGN KEY (user_id)
        REFERENCES public_users(id)
        ON DELETE RESTRICT
);

-- Indexes
CREATE INDEX IF NOT EXISTS
idx_public_sessions_user_id
ON public_sessions(user_id);

CREATE INDEX IF NOT EXISTS
idx_public_sessions_expires_at
ON public_sessions(expires_at);

CREATE INDEX IF NOT EXISTS
idx_public_user_activity_user_id
ON public_user_activity(user_id);

CREATE INDEX IF NOT EXISTS
idx_public_user_activity_created_at
ON public_user_activity(created_at DESC);

CREATE INDEX IF NOT EXISTS
idx_public_user_activity_event_type
ON public_user_activity(event_type);
