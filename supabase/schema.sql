-- ============================================================================
-- Secret Santa Kids — PostgreSQL Database Schema (Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. EVENTS
CREATE TABLE IF NOT EXISTS public.events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  event_date TIMESTAMPTZ NOT NULL,
  venue TEXT NOT NULL,
  gift_budget TEXT NOT NULL DEFAULT '₱500 max',
  registration_deadline DATE,
  wishlist_deadline DATE,
  event_status TEXT NOT NULL DEFAULT 'open'
    CHECK (event_status IN ('open', 'drawn', 'locked')),
  organizer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. PARTICIPANTS
CREATE TABLE IF NOT EXISTS public.participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  access_code_hash TEXT NOT NULL,
  share_code TEXT DEFAULT '',
  auth_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  role TEXT NOT NULL DEFAULT 'participant'
    CHECK (role IN ('organizer', 'participant')),
  avatar TEXT NOT NULL DEFAULT 'elf',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  has_completed_wishlist BOOLEAN NOT NULL DEFAULT FALSE,
  has_viewed_assignment BOOLEAN NOT NULL DEFAULT FALSE,
  prep_stage TEXT NOT NULL DEFAULT 'not_started'
    CHECK (prep_stage IN ('not_started', 'picked', 'wrapped', 'ready')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_participants_unique_name_per_event
  ON public.participants (event_id, LOWER(TRIM(display_name)));

CREATE INDEX IF NOT EXISTS idx_participants_event_active
  ON public.participants (event_id, is_active);

-- 3. WISHLIST ITEMS
CREATE TABLE IF NOT EXISTS public.wishlist_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  item_name TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_path TEXT DEFAULT '',
  product_url TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Toys & Games',
  priority TEXT NOT NULL DEFAULT 'would_love'
    CHECK (priority IN ('must_have', 'would_love', 'anything')),
  preferred_color TEXT DEFAULT '',
  preferred_size TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_participant_order
  ON public.wishlist_items (participant_id, sort_order);

-- 4. DRAW ASSIGNMENTS (1-to-1 Secret Santa bijection, zero self-assignments)
CREATE TABLE IF NOT EXISTS public.draw_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  giver_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  recipient_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_no_self_assignment CHECK (giver_id <> recipient_id),
  CONSTRAINT uq_one_giver_per_event UNIQUE (event_id, giver_id),
  CONSTRAINT uq_one_recipient_per_event UNIQUE (event_id, recipient_id)
);

CREATE INDEX IF NOT EXISTS idx_draw_assignments_giver
  ON public.draw_assignments (event_id, giver_id);

-- 5. ANNOUNCEMENTS
CREATE TABLE IF NOT EXISTS public.announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_announcements_event_created
  ON public.announcements (event_id, created_at DESC);

-- 6. LOGIN RATE LIMITING TABLE (Server-Side Brute-Force Protection)
CREATE TABLE IF NOT EXISTS public.login_rate_limits (
  key TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. PARTY SOCIALS POSTS & CHEERS
CREATE TABLE IF NOT EXISTS public.social_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  author_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  message TEXT DEFAULT '',
  image_path TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_social_posts_event_created
  ON public.social_posts (event_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.social_cheers (
  post_id UUID NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  participant_id UUID NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (post_id, participant_id)
);

-- 8. ANONYMOUS SECRET SANTA <-> WISHER CHAT
CREATE TABLE IF NOT EXISTS public.secret_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  assignment_id UUID NOT NULL REFERENCES public.draw_assignments(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('santa', 'wisher')),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_secret_chats_assignment_created
  ON public.secret_chats (assignment_id, created_at ASC);

