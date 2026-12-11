-- ============================================================================
-- Secret Santa Kids — Supabase Row Level Security (RLS) Policies
-- ============================================================================

-- Helper functions reading verified JWT claims minted by auth-login Edge Function
CREATE OR REPLACE FUNCTION public.current_participant_id()
RETURNS UUID
LANGUAGE SQL
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'participant_id', '')::UUID;
$$;

CREATE OR REPLACE FUNCTION public.current_event_id()
RETURNS UUID
LANGUAGE SQL
STABLE
AS $$
  SELECT NULLIF(current_setting('request.jwt.claims', true)::jsonb ->> 'event_id', '')::UUID;
$$;

CREATE OR REPLACE FUNCTION public.is_event_organizer()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.participants p
    WHERE p.id = public.current_participant_id()
      AND p.event_id = public.current_event_id()
      AND p.role = 'organizer'
      AND p.is_active = TRUE
  );
$$;

ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wishlist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.draw_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_rate_limits ENABLE ROW LEVEL SECURITY;

-- EVENTS: Participants in event can view; only organizer can update settings
CREATE POLICY events_select_member ON public.events
  FOR SELECT USING (id = public.current_event_id());

CREATE POLICY events_update_organizer ON public.events
  FOR UPDATE USING (id = public.current_event_id() AND public.is_event_organizer());

-- PARTICIPANTS:
-- Safe public-to-event fields should be queried via a restricted view or Edge Function so access_code_hash is never returned.
CREATE POLICY participants_select_self_or_organizer ON public.participants
  FOR SELECT USING (
    event_id = public.current_event_id()
    AND (
      id = public.current_participant_id()
      OR public.is_event_organizer()
      OR id IN (
        SELECT da.recipient_id FROM public.draw_assignments da
        WHERE da.giver_id = public.current_participant_id()
      )
    )
  );

CREATE POLICY participants_update_self ON public.participants
  FOR UPDATE USING (id = public.current_participant_id())
  WITH CHECK (id = public.current_participant_id());

CREATE POLICY participants_manage_organizer ON public.participants
  FOR ALL USING (event_id = public.current_event_id() AND public.is_event_organizer());

-- WISHLIST ITEMS:
-- Strict privacy: Only owner (CRUD) OR their assigned Secret Santa after draw (SELECT only).
-- Organizers CANNOT view other participants' wishlist items unless they drew that person.
CREATE POLICY wishlist_owner_all ON public.wishlist_items
  FOR ALL USING (participant_id = public.current_participant_id())
  WITH CHECK (participant_id = public.current_participant_id());

CREATE POLICY wishlist_assigned_santa_select ON public.wishlist_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1
      FROM public.draw_assignments da
      JOIN public.events e ON e.id = da.event_id
      WHERE da.giver_id = public.current_participant_id()
        AND da.recipient_id = wishlist_items.participant_id
        AND e.event_status IN ('drawn', 'locked')
    )
  );

-- DRAW ASSIGNMENTS:
-- Strict secrecy: Every participant (including the Organizer) can ONLY select their own giver_id row.
-- Direct client inserts/updates/deletes are denied; only the service-role run-draw Edge Function writes assignments.
CREATE POLICY draw_select_own_only ON public.draw_assignments
  FOR SELECT USING (giver_id = public.current_participant_id());

-- ANNOUNCEMENTS:
CREATE POLICY announcements_select_event ON public.announcements
  FOR SELECT USING (event_id = public.current_event_id());

CREATE POLICY announcements_manage_organizer ON public.announcements
  FOR ALL USING (event_id = public.current_event_id() AND public.is_event_organizer());

-- SOCIAL POSTS & CHEERS (Event-wide sharing for authenticated participants):
ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.social_cheers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.secret_chats ENABLE ROW LEVEL SECURITY;

CREATE POLICY social_posts_select_event ON public.social_posts
  FOR SELECT USING (event_id = public.current_event_id());

CREATE POLICY social_posts_insert_self ON public.social_posts
  FOR INSERT WITH CHECK (
    event_id = public.current_event_id()
    AND author_id = public.current_participant_id()
  );

CREATE POLICY social_posts_delete_owner_or_organizer ON public.social_posts
  FOR DELETE USING (
    event_id = public.current_event_id()
    AND (author_id = public.current_participant_id() OR public.is_event_organizer())
  );

CREATE POLICY social_cheers_select_event ON public.social_cheers
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.social_posts sp
      WHERE sp.id = social_cheers.post_id
        AND sp.event_id = public.current_event_id()
    )
  );

CREATE POLICY social_cheers_manage_self ON public.social_cheers
  FOR ALL USING (participant_id = public.current_participant_id())
  WITH CHECK (participant_id = public.current_participant_id());

-- SECRET SANTA CHAT:
-- Strict anonymity: Only participants in the assignment can read/write, and wisher queries must strip giver_id via view/RPC.
CREATE POLICY secret_chats_select_member ON public.secret_chats
  FOR SELECT USING (
    event_id = public.current_event_id()
    AND EXISTS (
      SELECT 1 FROM public.draw_assignments da
      WHERE da.id = secret_chats.assignment_id
        AND (da.giver_id = public.current_participant_id() OR da.recipient_id = public.current_participant_id())
    )
  );

CREATE POLICY secret_chats_insert_member ON public.secret_chats
  FOR INSERT WITH CHECK (
    event_id = public.current_event_id()
    AND (
      (sender_role = 'santa' AND EXISTS (
        SELECT 1 FROM public.draw_assignments da
        WHERE da.id = secret_chats.assignment_id
          AND da.giver_id = public.current_participant_id()
      ))
      OR
      (sender_role = 'wisher' AND EXISTS (
        SELECT 1 FROM public.draw_assignments da
        WHERE da.id = secret_chats.assignment_id
          AND da.recipient_id = public.current_participant_id()
      ))
    )
  );

-- STORAGE BUCKET (wishlist-images): Private bucket, max 2MB, JPEG/PNG/WebP
-- Create bucket 'wishlist-images' (public = false) in Supabase Dashboard, then apply:
-- Owner uploads to folder '<participant_id>/*'; assigned Secret Santa can create signed URLs for their recipient's folder.

